'use client';

import React, { useRef } from 'react';
import { customerDisplayName } from '@/lib/customerName';
import PageNumbers from '@/components/ui/PageNumbers';
import SelectDropdown from '@/components/ui/SelectDropdown';
import { RefreshCw, Search, User, X } from 'lucide-react';

export const CUSTOMERS_PER_PAGE = 20;

export type CustomerSort = 'recent' | 'chats' | 'name';

export interface Customer {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  total_chats: number;
  last_chat_at: string | null;
  company_names: string[];
}

interface CustomerListPanelProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  sort: CustomerSort;
  onSortChange: (sort: CustomerSort) => void;
  /** Customers after search and sort */
  customers: Customer[];
  page: number;
  onPageChange: (page: number) => void;
  loading: boolean;
  error: string;
  onRetry: () => void;
  selectedId: string | null;
  onSelect: (customer: Customer) => void;
  /** Off when one company is chosen in the sidebar: every row would say the same */
  showCompany: boolean;
  language: 'th' | 'en';
}

export function formatChatDate(value: string | null, language: 'th' | 'en', withTime = false): string {
  if (!value) return '-';
  return new Date(value).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB', {
    timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: '2-digit',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export default function CustomerListPanel({
  searchQuery, onSearchChange, sort, onSortChange, customers, page, onPageChange,
  loading, error, onRetry, selectedId, onSelect, showCompany, language,
}: CustomerListPanelProps) {
  const th = language === 'th';
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const first = (page - 1) * CUSTOMERS_PER_PAGE;
  const visible = customers.slice(first, first + CUSTOMERS_PER_PAGE);
  const total = customers.length.toLocaleString();

  const goToPage = (next: number) => {
    onPageChange(next);
    // Start the new page from its first row: the list scrolls by itself on computers, the whole page on phones
    if (listRef.current) listRef.current.scrollTop = 0;
    if (window.matchMedia('(max-width: 1023px)').matches) panelRef.current?.scrollIntoView();
  };

  return (
    <div ref={panelRef} className="scroll-mt-16 bg-white/80 dark:bg-neutral-900/70 border border-neutral-200/80 dark:border-neutral-800/80 rounded-xl shadow-xs overflow-hidden flex flex-col lg:h-[calc(100dvh-11rem)] lg:min-h-[420px]">
      <div className="p-3 space-y-2.5 border-b border-neutral-100 dark:border-neutral-800/60 shrink-0">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" size={16} />
          <input
            type="text"
            aria-label={th ? 'ค้นหาลูกค้า' : 'Search customers'}
            placeholder={th ? 'ค้นหาชื่อ เบอร์โทร อีเมล หรือรหัสลูกค้า' : 'Search name, phone, email or id'}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg pl-9 pr-9 py-2.5 text-sm focus:border-brand-600/70 focus:outline-none transition text-neutral-800 dark:text-neutral-100"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label={th ? 'ล้างคำค้นหา' : 'Clear search'}
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-neutral-500 dark:text-neutral-400" role="status">
            {loading || error
              ? ''
              : visible.length < customers.length
                ? th ? `${first + 1}–${first + visible.length} จาก ${total} คน` : `${first + 1}–${first + visible.length} of ${total}`
                : th ? `${total} คน` : `${total} customers`}
          </span>
          <div className="w-40 shrink-0">
            <SelectDropdown
              aria-label={th ? 'เรียงลำดับ' : 'Sort by'}
              value={sort}
              onChange={(value) => onSortChange(value as CustomerSort)}
              align="right"
              options={[
                { value: 'recent', label: th ? 'ติดต่อล่าสุด' : 'Latest contact' },
                { value: 'chats', label: th ? 'แชทมากที่สุด' : 'Most chats' },
                { value: 'name', label: th ? 'ชื่อ ก-ฮ' : 'Name' },
              ]}
            />
          </div>
        </div>
      </div>

      <div ref={listRef} className="flex-1 min-h-0 lg:overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center py-16 gap-2 text-sm text-neutral-500 dark:text-neutral-400">
            <RefreshCw size={18} className="animate-spin text-brand-600" />
            {th ? 'กำลังโหลดรายชื่อลูกค้า...' : 'Loading customers...'}
          </div>
        ) : error ? (
          <div className="px-6 py-12 text-center text-sm space-y-3">
            <p role="alert" className="text-rose-600 dark:text-rose-400">{error}</p>
            <button type="button" onClick={onRetry} className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer">
              {th ? 'ลองใหม่' : 'Try again'}
            </button>
          </div>
        ) : customers.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-neutral-500 dark:text-neutral-400 flex flex-col items-center gap-2">
            <User size={26} className="text-neutral-300 dark:text-neutral-700" />
            {searchQuery ? (th ? `ไม่พบลูกค้าที่ตรงกับ “${searchQuery}”` : `No customer matches “${searchQuery}”`) : th ? 'ยังไม่มีลูกค้า' : 'No customers yet'}
          </div>
        ) : (
          <ul className="divide-y divide-neutral-100 dark:divide-neutral-800/60">
            {visible.map((customer) => {
              const name = customerDisplayName(customer.name, customer.id, null, language);
              const isSelected = customer.id === selectedId;
              const company = showCompany ? customer.company_names[0] : '';
              const moreCompanies = customer.company_names.length - 1;
              return (
                <li key={customer.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(customer)}
                    aria-current={isSelected || undefined}
                    title={customer.id}
                    className={`w-full text-left px-3.5 py-2.5 lg:py-2 flex items-center gap-3 border-l-[3px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-brand-600 bg-brand-50/70 dark:bg-brand-955/30'
                        : 'border-transparent hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-neutral-800 dark:text-neutral-100">{name}</span>
                        {company && (
                        <span className="block truncate text-xs text-neutral-500 dark:text-neutral-400">
                          {company}{moreCompanies > 0 ? ` +${moreCompanies}` : ''}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">{formatChatDate(customer.last_chat_at, language)}</span>
                    <span className="shrink-0 min-w-12 text-right text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                      {customer.total_chats.toLocaleString()} {th ? 'แชท' : customer.total_chats === 1 ? 'chat' : 'chats'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {!loading && !error && customers.length > CUSTOMERS_PER_PAGE && (
        <div className="px-2 py-2.5 border-t border-neutral-100 dark:border-neutral-800/60 shrink-0">
          <PageNumbers page={page} totalPages={Math.ceil(customers.length / CUSTOMERS_PER_PAGE)} onChange={goToPage} language={language} />
        </div>
      )}
    </div>
  );
}
