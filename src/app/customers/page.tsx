'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MousePointerClick } from 'lucide-react';
import { useLanguage } from '@/components/LanguageContext';
import CustomerListPanel, { CUSTOMERS_PER_PAGE, type Customer, type CustomerSort } from '@/components/customers/CustomerListPanel';
import CustomerDetailPanel from '@/components/customers/CustomerDetailPanel';
import EraseCustomerModal from '@/components/customers/EraseCustomerModal';
import { customerDisplayName } from '@/lib/customerName';

// Reading a chat leaves this page: coming back opens the same customer. Kept for this browser tab only.
const SELECTED_KEY = 'customers_selected';

export default function CustomersPage() {
  const { language } = useLanguage();
  const th = language === 'th';
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sort, setSort] = useState<CustomerSort>('recent');
  // null until the user picks one: the page that holds the customer opened before
  const [chosenPage, setChosenPage] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [canErase, setCanErase] = useState(false);
  const [showCompany, setShowCompany] = useState(false);
  const listScroll = useRef(0);
  const [erasing, setErasing] = useState<Customer | null>(null);

  const load = useCallback(async (fresh = false) => {
    try {
      const res = await fetch(`/api/customers${fresh ? '?fresh=1' : ''}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      setCustomers(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let role = '';
    try {
      role = JSON.parse(localStorage.getItem('user_session') || 'null')?.role || '';
    } catch {}
    const company = localStorage.getItem('company_id');
    /* eslint-disable react-hooks/set-state-in-effect -- browser storage can only be read after the first render */
    // Only decides whether the button shows; the API checks the role itself
    setCanErase(role === 'system_admin');
    setShowCompany((role === 'system_admin' || role === 'super_admin') && (!company || company === 'all'));
    setSelectedId(sessionStorage.getItem(SELECTED_KEY));
    void load();
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [load]);

  const shown = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const name = (c: Customer) => customerDisplayName(c.name, c.id, null, language);
    const matches = q
      ? customers.filter((c) => [name(c), c.name, c.id, c.phone, c.email].some((value) => (value || '').toLowerCase().includes(q)))
      : [...customers];
    if (sort === 'chats') return matches.sort((a, b) => b.total_chats - a.total_chats);
    if (sort === 'name') return matches.sort((a, b) => name(a).localeCompare(name(b), 'th'));
    return matches; // the API sorts by latest contact
  }, [customers, searchQuery, sort, language]);

  const totalPages = Math.max(1, Math.ceil(shown.length / CUSTOMERS_PER_PAGE));
  const pageOfSelected = Math.floor(Math.max(0, shown.findIndex((c) => c.id === selectedId)) / CUSTOMERS_PER_PAGE) + 1;
  const page = Math.min(chosenPage ?? pageOfSelected, totalPages);

  const selected = customers.find((c) => c.id === selectedId) || null;

  const select = (id: string | null) => {
    // Phones: open the customer from the top, and return to the same place in the list
    const scroller = document.querySelector('main')?.parentElement;
    if (scroller && window.matchMedia('(max-width: 1023px)').matches) {
      if (id) listScroll.current = scroller.scrollTop;
      const top = id ? 0 : listScroll.current;
      requestAnimationFrame(() => requestAnimationFrame(() => scroller.scrollTo({ top })));
    }
    setChosenPage(page);
    setSelectedId(id);
    if (id) sessionStorage.setItem(SELECTED_KEY, id);
    else sessionStorage.removeItem(SELECTED_KEY);
  };

  const retry = () => {
    setLoading(true);
    setFailed(false);
    void load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-neutral-900 dark:text-neutral-100 tracking-tight font-display">
            {th ? 'ทะเบียนลูกค้า' : 'Customers'}
          </h1>
          <p className="text-neutral-500 dark:text-neutral-400 text-xs sm:text-sm mt-0.5">
            {th ? 'ค้นหาลูกค้าและดูประวัติแชทของแต่ละคน' : 'Find a customer and read their chat history'}
          </p>
        </div>
        <Link
          href="/chats"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200/80 dark:border-neutral-800/80 bg-white/70 dark:bg-neutral-900/70 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100/60 dark:hover:bg-neutral-800/60 transition-colors shadow-xs whitespace-nowrap"
        >
          <ArrowLeft size={13} />
          {th ? 'กลับไปรายการแชต' : 'Back to chats'}
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,2fr)_3fr] gap-5 items-start">
        <div className={selected ? 'hidden lg:block min-w-0' : 'min-w-0'}>
          <CustomerListPanel
            searchQuery={searchQuery}
            onSearchChange={(value) => { setSearchQuery(value); setChosenPage(1); }}
            sort={sort}
            onSortChange={(value) => { setSort(value); setChosenPage(1); }}
            customers={shown}
            page={page}
            onPageChange={setChosenPage}
            loading={loading}
            error={failed ? (th ? 'โหลดรายชื่อลูกค้าไม่สำเร็จ' : 'Could not load the customers') : ''}
            onRetry={retry}
            selectedId={selected?.id || null}
            onSelect={(customer) => select(customer.id)}
            showCompany={showCompany}
            language={language}
          />
        </div>

        <div className={selected ? 'min-w-0' : 'hidden lg:block min-w-0'}>
          {selected ? (
            <CustomerDetailPanel
              key={selected.id}
              customer={selected}
              onBack={() => select(null)}
              onErase={canErase ? () => setErasing(selected) : undefined}
              language={language}
            />
          ) : (
            <div className="h-[calc(100dvh-11rem)] min-h-[420px] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 flex flex-col items-center justify-center gap-3 text-sm text-neutral-500 dark:text-neutral-400">
              <MousePointerClick size={28} className="text-neutral-300 dark:text-neutral-600" />
              {th ? 'เลือกลูกค้าจากรายชื่อเพื่อดูประวัติแชท' : 'Choose a customer to see their chats'}
            </div>
          )}
        </div>
      </div>

      {erasing && (
        <EraseCustomerModal
          key={erasing.id}
          customer={erasing}
          onClose={() => setErasing(null)}
          onDone={() => { select(null); void load(true); }}
          language={language}
        />
      )}
    </div>
  );
}
