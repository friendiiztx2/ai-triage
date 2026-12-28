'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { customerDisplayName } from '@/lib/customerName';

interface EraseCustomerModalProps {
  customer: { id: string; name?: string | null };
  onClose: () => void;
  /** Called once data was deleted, so the list can drop the customer or reload */
  onDone: () => void;
  language?: 'th' | 'en';
}

interface Target {
  company_id: string | null;
  company_name: string | null;
  chats: number;
  counts: Record<string, number>;
  shortNames: string[];
}

const TEXT = {
  th: {
    title: 'ลบข้อมูลลูกค้าตามคำขอ',
    loading: 'กำลังตรวจรายการที่จะลบ...',
    company: 'บริษัท',
    noCompany: 'ไม่ได้ผูกกับบริษัท',
    willDelete: 'รายการที่จะถูกลบ',
    nothing: 'ไม่มีข้อมูลเหลือให้ลบ',
    labels: {
      chats: 'แชท', issues: 'ประเด็นที่ AI แยกไว้', analysis: 'บันทึกการวิเคราะห์',
      logs: 'บันทึกถามตอบของบอทที่พูดถึงลูกค้า', customers: 'ทะเบียนลูกค้า', other: 'ข้อมูลอื่นของแชท',
    },
    keepCustomer: 'ทะเบียนลูกค้าจะยังอยู่ เพราะยังมีแชทกับบริษัทอื่น',
    shortName: (names: string) => `ชื่อ “${names}” สั้นเกินกว่าจะค้นในบันทึกถามตอบได้แม่นยำ ระบบจึงค้นด้วยรหัสเท่านั้น`,
    notCovered: 'ระบบนี้ไม่ได้ลบ: แชทใน OneBoxx ข้อความในกลุ่ม Telegram ไฟล์ที่เคยส่งออก และข้อมูลสำรองของฐานข้อมูล',
    check: 'ฉันตรวจแล้วว่าเป็นลูกค้าคนที่ขอลบ และเข้าใจว่าลบแล้วกู้คืนไม่ได้',
    confirm: 'ลบถาวร', deleting: 'กำลังลบ...', cancel: 'ยกเลิก', close: 'ปิด',
    done: 'ลบข้อมูลแล้ว', reference: 'เลขอ้างอิง',
    notLogged: 'ลบแล้ว แต่บันทึกประวัติไม่สำเร็จ กรุณาจดเลขอ้างอิงไว้',
    failed: 'ทำรายการไม่สำเร็จ กรุณาลองใหม่',
    network: 'ติดต่อระบบไม่ได้ กรุณาตรวจรายการอีกครั้งก่อนลองใหม่',
    retry: 'ตรวจรายการอีกครั้ง',
  },
  en: {
    title: 'Delete customer data on request',
    loading: 'Checking what will be deleted...',
    company: 'Company',
    noCompany: 'Not linked to a company',
    willDelete: 'What will be deleted',
    nothing: 'Nothing left to delete',
    labels: {
      chats: 'Chats', issues: 'Issues found by AI', analysis: 'Analysis records',
      logs: 'Bot questions and answers that mention the customer', customers: 'Customer record', other: 'Other chat data',
    },
    keepCustomer: 'The customer record stays because another company still has chats with them.',
    shortName: (names: string) => `The name “${names}” is too short to search the bot logs reliably, so only ids were searched.`,
    notCovered: 'Not deleted here: chats in OneBoxx, messages in Telegram groups, exported files and database backups.',
    check: 'I checked that this is the customer who asked, and I understand this cannot be undone.',
    confirm: 'Delete permanently', deleting: 'Deleting...', cancel: 'Cancel', close: 'Close',
    done: 'Data deleted', reference: 'Reference',
    notLogged: 'Deleted, but the activity log could not be written. Please note the reference.',
    failed: 'Could not complete this. Please try again.',
    network: 'Could not reach the server. Check the list again before retrying.',
    retry: 'Check again',
  },
};

type Label = keyof (typeof TEXT)['th']['labels'];
const GROUP: Record<string, Label> = {
  chats: 'chats', chat_issues: 'issues', classification_audit_logs: 'analysis', training_examples: 'analysis',
  agent_audit_logs: 'logs', telegram_chat_logs: 'logs', activity_logs: 'logs', customers: 'customers',
};
const ORDER: Label[] = ['chats', 'issues', 'analysis', 'logs', 'other', 'customers'];

function groupCounts(counts: Record<string, number>): [Label, number][] {
  const totals: Partial<Record<Label, number>> = {};
  for (const [table, n] of Object.entries(counts)) {
    const label = GROUP[table] || 'other';
    totals[label] = (totals[label] || 0) + n;
  }
  return ORDER.filter((label) => totals[label]).map((label) => [label, totals[label]!]);
}

export default function EraseCustomerModal({ customer, onClose, onDone, language = 'th' }: EraseCustomerModalProps) {
  const t = TEXT[language];
  const url = `/api/customers/${encodeURIComponent(customer.id)}/erase`;
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [selected, setSelected] = useState(0);
  const [checked, setChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ counts: Record<string, number>; reference: string; logged: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (res.ok && data) setTargets(data.targets);
      else setError(data?.error || TEXT[language].failed);
    } catch {
      setError(TEXT[language].network);
    }
  }, [url, language]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the request, not during the effect
    void load();
  }, [load]);

  const target = targets?.[selected];
  const rows = groupCounts(result?.counts || target?.counts || {});

  const checkAgain = () => {
    setError('');
    setTargets(null);
    setSelected(0);
    setChecked(false);
    void load();
  };

  const handleDelete = async () => {
    if (!target) return;
    setDeleting(true);
    setError('');
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ company_id: target.company_id, expected_chats: target.chats, confirm: true }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setError(data?.error || t.failed);
        return;
      }
      setResult(data);
      onDone();
    } catch {
      setError(t.network);
    } finally {
      setDeleting(false);
    }
  };

  const close = deleting ? () => {} : onClose;
  const grey = 'px-4 py-2 rounded-lg text-xs font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer disabled:opacity-50';

  return (
    <Modal isOpen onClose={close} title={t.title} icon={<Trash2 size={16} />} draggable>
      <div className="p-5 space-y-4 text-sm select-text">
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/40 px-3.5 py-2.5">
          <div className="font-bold text-neutral-900 dark:text-neutral-100 break-words">{customerDisplayName(customer.name, customer.id, null, language)}</div>
          <div className="text-xs font-mono text-neutral-500 dark:text-neutral-400 break-all mt-0.5">ID: {customer.id}</div>
        </div>

        {!targets && !error && (
          <p className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400" role="status">
            <RefreshCw size={14} className="animate-spin" /> {t.loading}
          </p>
        )}

        {result && <p role="status" className="font-medium text-emerald-700 dark:text-emerald-400">{t.done}</p>}

        {target && (
          <>
            {!result && targets.length > 1 ? (
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-300">
                {t.company}
                <select
                  value={selected}
                  disabled={deleting}
                  onChange={(e) => { setSelected(Number(e.target.value)); setChecked(false); setError(''); }}
                  className="mt-1 w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100"
                >
                  {targets.map((item, index) => (
                    <option key={item.company_id || 'none'} value={index}>{item.company_name || t.noCompany}</option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-xs text-neutral-600 dark:text-neutral-300 break-words">{t.company}: {target.company_name || t.noCompany}</p>
            )}

            <div>
              {!result && <p className="text-xs font-bold text-neutral-700 dark:text-neutral-200 mb-1.5">{t.willDelete}</p>}
              {rows.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">{t.nothing}</p>
              ) : (
                <ul className="rounded-lg border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {rows.map(([label, n]) => (
                    <li key={label} className="flex justify-between gap-4 px-3.5 py-2 text-neutral-700 dark:text-neutral-300">
                      <span>{t.labels[label]}</span>
                      <span className="font-bold tabular-nums">{n.toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {!(result?.counts || target.counts).customers && target.company_id && rows.length > 0 && targets.length > 1 && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">{t.keepCustomer}</p>
            )}
            {target.shortNames.length > 0 && (
              <p className="text-xs text-amber-700 dark:text-amber-400">{t.shortName(target.shortNames.join(', '))}</p>
            )}
            <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">{t.notCovered}</p>

            {result ? (
              <p className="text-xs text-neutral-600 dark:text-neutral-300">
                {t.reference}: <code className="font-mono font-bold">{result.reference}</code>
                {!result.logged && <span className="block mt-1 text-amber-700 dark:text-amber-400">{t.notLogged}</span>}
              </p>
            ) : rows.length > 0 && (
              <label className="flex items-start gap-2.5 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300 cursor-pointer">
                <input type="checkbox" checked={checked} disabled={deleting} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-rose-600" />
                <span>{t.check}</span>
              </label>
            )}
          </>
        )}

        {error && <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={close} disabled={deleting} className={grey}>{result ? t.close : t.cancel}</button>
          {!result && error && <button type="button" onClick={checkAgain} disabled={deleting} className={grey}>{t.retry}</button>}
          {!result && !error && target && rows.length > 0 && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={!checked || deleting}
              className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {deleting ? t.deleting : t.confirm}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
