import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { verifyApiAuth, isGlobalAdmin, getScopedCompanyIds, getCompanyContext, PRIVATE_NO_STORE } from '@/lib/auth';
import { getCachedChats, setCachedChats } from '@/lib/serverCache';
import { isPlaceholderCustomerName } from '@/lib/customerName';

const PAGE = 1000; // Supabase returns at most 1,000 rows per request

/** Every row of a query. `build` must return a new query each time it is called. */
async function fetchAll(build: () => any): Promise<any[]> {
  const rows: any[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < PAGE) return rows;
  }
}

/**
 * GET /api/customers
 *   ?customer_id=   one customer, or null when there is none the user may see
 *   ?search=        filter by name, id, email or phone
 *   ?fresh=1        skip the 30 second cache
 * Follows the company chosen in the sidebar. Each customer has total_chats, last_chat_at and company_names,
 * counted only from chats the user may see.
 */
export async function GET(request: NextRequest) {
  const { session, errorResponse } = await verifyApiAuth(request);
  if (errorResponse || !session) return errorResponse!;

  const params = request.nextUrl.searchParams;
  const customerId = params.get('customer_id');
  const search = (params.get('customer_name') || params.get('search') || '').toLowerCase().trim();
  const db = supabaseAdmin || supabase;

  // SECURITY: Multi-tenant isolation. null = every company, only for global admins.
  // One customer is opened from a chat, which may belong to any company the user has.
  const context = customerId ? null : getCompanyContext(request, session);
  const companyIds = context ? [context] : isGlobalAdmin(session) ? null : getScopedCompanyIds(session);

  // Same cache as the chat lists, so changing or deleting chats clears it too
  const cacheKey = `customers_${customerId || ''}_comp_${companyIds?.join(',') || 'all'}`;

  try {
    let customers = params.get('fresh') ? null : getCachedChats(cacheKey);
    if (!customers) {
      const chatRows = () => {
        let query = db.from('chats').select('id, customer_id, customer_name, company_id, created_at');
        if (customerId) query = query.eq('customer_id', customerId);
        return companyIds ? query.in('company_id', companyIds) : query;
      };
      const customerRows = () => (customerId ? db.from('customers').select('*').eq('id', customerId) : db.from('customers').select('*'));
      const [rows, chats, { data: companies, error }] = await Promise.all([
        fetchAll(customerRows),
        fetchAll(chatRows),
        db.from('companies').select('id, name'),
      ]);
      if (error) throw error;
      customers = buildCustomers(rows, chats, companies || [], companyIds);
      setCachedChats(cacheKey, customers);
    }

    if (customerId) return NextResponse.json(customers[0] || null, { headers: PRIVATE_NO_STORE });
    const result = search
      ? customers.filter((c: any) => [c.name, c.id, c.email, c.phone].some((value) => String(value || '').toLowerCase().includes(search)))
      : customers;
    return NextResponse.json(result, { headers: PRIVATE_NO_STORE });
  } catch (err: any) {
    console.error('Customers API error:', err?.message);
    return NextResponse.json({ error: 'โหลดข้อมูลลูกค้าไม่สำเร็จ กรุณาลองใหม่' }, { status: 500, headers: PRIVATE_NO_STORE });
  }
}

function buildCustomers(rows: any[], chats: any[], companies: any[], companyIds: string[] | null) {
  const companyNames = new Map(companies.map((company) => [company.id, company.name]));
  const stats = new Map<string, { count: number; last: string; name: string; companies: Set<string> }>();
  for (const chat of chats) {
    if (!chat.customer_id) continue;
    const stat = stats.get(chat.customer_id) || { count: 0, last: '', name: '', companies: new Set<string>() };
    stat.count += 1;
    // The newest chat knows the current name, when the customer row only has a placeholder
    if (!isPlaceholderCustomerName(chat.customer_name) && (!stat.name || chat.created_at > stat.last)) stat.name = chat.customer_name;
    if (chat.created_at > stat.last) stat.last = chat.created_at;
    if (chat.company_id) stat.companies.add(chat.company_id);
    stats.set(chat.customer_id, stat);
  }

  const known = new Set(rows.map((row) => row.id));
  const all = [
    ...rows,
    ...[...stats.keys()].filter((id) => !known.has(id)).map((id) => ({ id, name: '', email: '', phone: '', company_id: null, created_at: null })),
  ];
  return all
    .filter((row) => !companyIds || stats.has(row.id) || companyIds.includes(row.company_id))
    .map((row) => {
      const stat = stats.get(row.id);
      const ids = new Set(stat?.companies);
      if (row.company_id && (!companyIds || companyIds.includes(row.company_id))) ids.add(row.company_id);
      return {
        ...row,
        name: isPlaceholderCustomerName(row.name) ? stat?.name || row.name || '' : row.name,
        total_chats: stat?.count || 0,
        last_chat_at: stat?.last || null,
        company_names: [...ids].map((id) => companyNames.get(id)).filter(Boolean),
      };
    })
    .sort((a, b) => (b.last_chat_at || '').localeCompare(a.last_chat_at || '') || a.id.localeCompare(b.id));
}
