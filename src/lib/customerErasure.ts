import { createHash } from 'crypto';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { isPlaceholderCustomerName } from '@/lib/customerName';

/**
 * Deletes one customer (a person who chatted) from one company, on that person's request.
 *
 * Three places hold a person's data:
 *  1. their chats, and rows that point at a chat;
 *  2. logs of bot questions and answers, which have no link to a chat and are found by searching their text
 *     for the person's name, phone, email, customer id or chat ids;
 *  3. the customer row, which stays while another company still has chats with the same customer id.
 *
 * Copies go before the chats and the customer goes last, so a run that fails half way can simply be repeated.
 */

const db = supabaseAdmin || supabase;
const ID_BATCH = 50;
const PAGE = 500;
const MIN_NAME_LENGTH = 4;

type Row = Record<string, any>;
export type ErasureCounts = Record<string, number>;

export interface ErasurePlan {
  /** Number of chats, sent back with the confirmation so a list that grew is shown again first */
  chats: number;
  counts: ErasureCounts;
  /** Names too short to search the logs for without deleting other people's rows */
  shortNames: string[];
}

/** Rows that belong to one chat. Same list as the bot's retentionService.js. */
const CHAT_CHILDREN: { table: string; column: string; action?: string }[] = [
  { table: 'chat_issues', column: 'chat_id' },
  { table: 'like_results', column: 'chat_id' },
  { table: 'audit_results', column: 'chat_id' },
  { table: 'ai_feedback_reports', column: 'chat_id' },
  { table: 'classification_audit_logs', column: 'chat_id' },
  { table: 'activity_logs', column: 'details->>chat_id', action: 'REPORT_AI_INACCURACY' },
];

/** Text logs without a link to a chat. Logins, settings and quota changes are the audit trail and are not searched. */
const TEXT_LOGS: { table: string; columns: string; only?: [string, string[]] }[] = [
  { table: 'agent_audit_logs', columns: 'user_query, reply, slots, rag_matches, fetched_data' },
  { table: 'telegram_chat_logs', columns: 'user_query, bot_reply' },
  { table: 'activity_logs', columns: 'details', only: ['action_type', ['AI_AGENT_QUERY', 'AGENT_QUERY', 'REPORT_AI_INACCURACY']] },
  { table: 'training_examples', columns: 'input_text, expected_output', only: ['task_type', ['triage']] },
];

const isMissingTable = (error: any) => error?.code === '42P01' || error?.code === 'PGRST205';

function check(table: string, error: any) {
  if (error) throw new Error(`${table}: ${error.message || error.code || 'request failed'}`);
}

/** All text inside a value. Old AGENT_QUERY rows stored a string as { 0: 'a', 1: 'b', … }. */
function textOf(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'object') return String(value);
  const parts = Object.values(value as object);
  const spreadString = '0' in (value as object) && parts.every((part) => typeof part === 'string' && part.length <= 2);
  return parts.map(textOf).join(spreadString ? '' : '\n');
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Matches any of the terms. A Latin or digit edge must be a word edge, so chat "1001" is not found in "10012". */
export function buildMatcher(terms: string[]): RegExp | null {
  const unique = [...new Set(terms.map((term) => term.trim()).filter(Boolean))];
  if (!unique.length) return null;
  const parts = unique.map(
    (term) => `${/^[0-9a-z]/i.test(term) ? '(?<![0-9a-z])' : ''}${escapeRegExp(term)}${/[0-9a-z]$/i.test(term) ? '(?![0-9a-z])' : ''}`
  );
  return new RegExp(parts.join('|'), 'i');
}

async function pages(table: string, build: () => any, onPage: (rows: Row[]) => Promise<void> | void) {
  for (let after: any = null; ; ) {
    let query = build();
    if (after !== null) query = query.gt('id', after);
    const { data, error } = await query.order('id').limit(PAGE);
    if (isMissingTable(error)) return;
    check(table, error);
    if (!data?.length) return;
    await onPage(data);
    if (data.length < PAGE) return;
    after = data[data.length - 1].id;
  }
}

/** The person's chats in this company, with every part of a conversation that was split. */
async function findChats(customerId: string, companyId: string): Promise<Row[]> {
  const found = new Map<string, Row>();
  const columns = 'id, customer_name, source_id';
  await pages('chats', () => db.from('chats').select(columns).eq('company_id', companyId).eq('customer_id', customerId), (rows) =>
    rows.forEach((row) => found.set(row.id, row))
  );
  const sources = [...new Set([...found.values()].map((chat) => chat.source_id).filter(Boolean))];
  for (let i = 0; i < sources.length; i += ID_BATCH) {
    const batch = sources.slice(i, i + ID_BATCH);
    await pages('chats', () => db.from('chats').select(columns).eq('company_id', companyId).in('source_id', batch), (rows) =>
      rows.forEach((row) => found.set(row.id, row))
    );
  }
  return [...found.values()];
}

async function removeIn(table: string, column: string, ids: string[], apply: boolean, narrow?: (query: any) => any) {
  let total = 0;
  for (let i = 0; i < ids.length; i += ID_BATCH) {
    const base: any = apply
      ? db.from(table).delete({ count: 'exact' })
      : db.from(table).select('id', { count: 'exact', head: true });
    const query = base.in(column, ids.slice(i, i + ID_BATCH));
    const { count, error } = await (narrow ? narrow(query) : query);
    if (isMissingTable(error)) return total;
    check(table, error);
    total += count || 0;
  }
  return total;
}

async function run(customer: Row, companyId: string | null, apply: boolean, expectedChats?: number): Promise<ErasurePlan | null> {
  const chats = companyId ? await findChats(customer.id, companyId) : [];
  if (apply && chats.length !== expectedChats) return null;

  const counts: ErasureCounts = {};
  const add = (table: string, n: number) => {
    if (n) counts[table] = (counts[table] || 0) + n;
  };
  const chatIds = chats.map((chat) => String(chat.id));
  const names = [...new Set([customer.name, ...chats.map((chat) => chat.customer_name)]
    .filter((name) => !isPlaceholderCustomerName(name))
    .map((name) => String(name).trim()))];
  const matcher = buildMatcher([
    customer.id, customer.phone || '', customer.email || '',
    ...chatIds, ...chats.map((chat) => chat.source_id || ''),
    ...names.filter((name) => name.length >= MIN_NAME_LENGTH),
  ]);

  if (companyId && matcher) {
    const inChats = new Set(chatIds);
    await Promise.all(
      TEXT_LOGS.map(async ({ table, columns, only }) => {
        const ids: string[] = [];
        const build = () => {
          // Questions asked by the Sift team have no company
          const query = db.from(table).select(`id, ${columns}`).or(`company_id.eq.${companyId},company_id.is.null`);
          return only ? query.in(only[0], only[1]) : query;
        };
        await pages(table, build, (rows) => {
          for (const { id, ...rest } of rows) {
            // Deleted below together with the chat: do not count it twice
            if (table === 'activity_logs' && inChats.has(String(rest.details?.chat_id))) {
              if (!('query' in (rest.details || {}))) continue;
            }
            if (matcher.test(textOf(rest))) ids.push(id);
          }
        });
        add(table, apply ? await removeIn(table, 'id', ids, true) : ids.length);
      })
    );
  }

  const children = await Promise.all(
    CHAT_CHILDREN.map(async ({ table, column, action }) =>
      [table, await removeIn(table, column, chatIds, apply, action ? (query) => query.eq('action_type', action) : undefined)] as const
    )
  );
  children.forEach(([table, n]) => add(table, n));
  add('chats', await removeIn('chats', 'id', chatIds, apply, (query) => query.eq('company_id', companyId)));

  // Keep the customer row while any other chat uses it, in this company or another
  if (customer.stored && (!customer.company_id || customer.company_id === companyId)) {
    const { data, error } = await db.from('chats').select('id').eq('customer_id', customer.id).limit(chatIds.length + 1);
    check('chats', error);
    const going = new Set(chatIds);
    if (!(data || []).some((chat: Row) => !going.has(String(chat.id)))) add('customers', await removeIn('customers', 'id', [customer.id], apply));
  }

  return { chats: chats.length, counts, shortNames: names.filter((name) => name.length < MIN_NAME_LENGTH) };
}

export interface ErasureCustomer {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  company_id: string | null;
  /** false when only chats mention this id and there is no row in `customers` */
  stored: boolean;
}

/** The customer and the companies holding their data, or null when nothing is stored under this id. */
export async function findCustomer(customerId: string): Promise<{ customer: ErasureCustomer; companyIds: (string | null)[] } | null> {
  const { data: row, error } = await db.from('customers').select('id, name, phone, email, company_id').eq('id', customerId).maybeSingle();
  check('customers', error);
  const companies = new Set<string | null>();
  await pages('chats', () => db.from('chats').select('id, company_id').eq('customer_id', customerId), (rows) =>
    rows.forEach((chat) => companies.add(chat.company_id))
  );
  companies.delete(null);
  if (row?.company_id) companies.add(row.company_id);
  if (row && !companies.size) companies.add(null); // a customer without chats or company
  if (!companies.size) return null;
  const customer = { ...(row || { id: customerId, name: null, phone: null, email: null, company_id: null }), stored: Boolean(row) } as ErasureCustomer;
  return { customer, companyIds: [...companies] };
}

/** Counts what would be deleted. Changes nothing. */
export async function previewErasure(customer: ErasureCustomer, companyId: string | null): Promise<ErasurePlan> {
  return (await run(customer, companyId, false))!;
}

/** Deletes. Returns null, deleting nothing, when the number of chats is no longer the one that was confirmed. */
export async function eraseCustomer(customer: ErasureCustomer, companyId: string | null, expectedChats: number) {
  return run(customer, companyId, true, expectedChats);
}

/** Lets the record of a deletion be matched to a request later, without keeping the person's id in it. */
export const erasureReference = (customerId: string) => createHash('sha256').update(customerId).digest('hex').slice(0, 12);
