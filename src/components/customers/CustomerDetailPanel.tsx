'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, ChevronRight, Copy, RefreshCw, Trash2 } from 'lucide-react';
import { customerDisplayName } from '@/lib/customerName';
import { getCategoryLabel } from '@/lib/categories';
import PageNumbers from '@/components/ui/PageNumbers';
import ChatPriorityBadge from '@/components/chats/table/ChatPriorityBadge';
import { formatChatDate, type Customer } from '@/components/customers/CustomerListPanel';

const PAGE_SIZE = 20;

interface CustomerDetailPanelProps {
  customer: Customer;
  /** Phones show the list and the customer one at a time */
  onBack: () => void;
  /** Only given to system admins */
  onErase?: () => void;
  language: 'th' | 'en';
}

/** Give it key={customer.id}, so that choosing another customer starts fresh. */
export default function CustomerDetailPanel({ customer, onBack, onErase, language }: CustomerDetailPanelProps) {
  const th = language === 'th';
  const [chats, setChats] = useState<any[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetch(`/api/chats?customer_id=${encodeURIComponent(customer.id)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data) => mounted && setChats(Array.isArray(data) ? data : []))
      .catch(() => mounted && setFailed(true));
    return () => {
      mounted = false;
    };
  }, [customer.id, attempt]);

  const goToPage = (next: number) => {
    setPage(next);
    if (listRef.current) listRef.current.scrollTop = 0;
    if (window.matchMedia('(max-width: 1023px)').matches) listRef.current?.scrollIntoView();
  };

  const copyId = async () => {
    await navigator.clipboard.writeText(customer.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const facts: [string, React.ReactNode][] = [
    [th ? 'แชททั้งหมด' : 'Chats', customer.total_chats.toLocaleString()],
    [th ? 'ติดต่อล่าสุด' : 'Latest contact', formatChatDate(customer.last_chat_at, language, true)],
    [th ? 'บริษัท' : 'Company', customer.company_names.join(', ') || '-'],
    ...(customer.email ? [[th ? 'อีเมล' : 'Email', customer.email] as [string, string]] : []),
  ];

  return (
    <div className="bg-white/80 dark:bg-neutral-900/70 border border-neutral-200/80 dark:border-neutral-800/80 rounded-xl shadow-xs overflow-hidden flex flex-col lg:h-[calc(100dvh-11rem)] lg:min-h-[420px]">
      <div className="p-4 sm:p-5 border-b border-neutral-100 dark:border-neutral-800/60 space-y-4 shrink-0">
        <button type="button" onClick={onBack} className="lg:hidden inline-flex items-center gap-1.5 py-1 text-sm font-medium text-brand-600 dark:text-brand-300 cursor-pointer">
          <ArrowLeft size={16} />
          {th ? 'กลับไปรายชื่อ' : 'Back to the list'}
        </button>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 break-words">
              {customerDisplayName(customer.name, customer.id, null, language)}
            </h2>
            <button
              type="button"
              onClick={copyId}
              title={th ? 'คัดลอกรหัสลูกค้า' : 'Copy the customer id'}
              className="mt-1 max-w-full inline-flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
            >
              <span className="truncate font-mono">{customer.id}</span>
              {copied ? <Check size={12} className="shrink-0 text-emerald-600" /> : <Copy size={12} className="shrink-0" />}
              <span className="sr-only" role="status">{copied ? (th ? 'คัดลอกแล้ว' : 'Copied') : ''}</span>
            </button>
          </div>
          {onErase && (
            <button
              type="button"
              onClick={onErase}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
            >
              <Trash2 size={13} />
              {th ? 'ลบข้อมูล' : 'Delete data'}
            </button>
          )}
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-3">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-neutral-500 dark:text-neutral-400">{label}</dt>
              <dd className="text-sm font-medium text-neutral-800 dark:text-neutral-100 break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div ref={listRef} className="scroll-mt-16 flex-1 min-h-0 lg:overflow-y-auto">
        <h3 className="px-4 sm:px-5 pt-4 pb-2 text-sm font-semibold text-neutral-800 dark:text-neutral-100">
          {th ? 'ประวัติแชท' : 'Chat history'}
          <span className="ml-2 font-normal text-xs text-neutral-500 dark:text-neutral-400">{th ? 'กดเพื่อเปิดอ่าน' : 'Select a chat to read it'}</span>
        </h3>

        {failed ? (
          <div className="px-6 py-10 text-center text-sm space-y-3">
            <p role="alert" className="text-rose-600 dark:text-rose-400">{th ? 'โหลดประวัติแชทไม่สำเร็จ' : 'Could not load the chats'}</p>
            <button
              type="button"
              onClick={() => { setFailed(false); setAttempt((n) => n + 1); }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
            >
              {th ? 'ลองใหม่' : 'Try again'}
            </button>
          </div>
        ) : !chats ? (
          <div className="flex justify-center py-12"><RefreshCw size={20} className="animate-spin text-brand-600" /></div>
        ) : chats.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">{th ? 'ลูกค้ารายนี้ยังไม่มีแชท' : 'This customer has no chats'}</p>
        ) : (
          <ul className="divide-y divide-neutral-100 dark:divide-neutral-800/60 border-t border-neutral-100 dark:border-neutral-800/60">
            {chats.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((chat) => (
              <li key={chat.id}>
                <Link href={`/chats?chat_id=${encodeURIComponent(chat.id)}`} className="flex items-center gap-3 px-4 sm:px-5 py-2 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors group">
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span className="text-neutral-500 dark:text-neutral-400">{formatChatDate(chat.created_at, language, true)}</span>
                      <span className="font-semibold text-neutral-700 dark:text-neutral-200">{getCategoryLabel(chat.category_id, language)}</span>
                      <ChatPriorityBadge priority={chat.priority} />
                    </span>
                    <span className="block text-sm text-neutral-700 dark:text-neutral-300 line-clamp-2">{chat.summary}</span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-neutral-300 dark:text-neutral-600 group-hover:text-brand-600" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {chats && chats.length > PAGE_SIZE && (
        <div className="px-2 py-2.5 border-t border-neutral-100 dark:border-neutral-800/60 shrink-0">
          <PageNumbers page={page} totalPages={Math.ceil(chats.length / PAGE_SIZE)} onChange={goToPage} language={language} />
        </div>
      )}
    </div>
  );
}
