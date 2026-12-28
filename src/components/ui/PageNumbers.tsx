'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PageNumbersProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  language: 'th' | 'en';
}

/** At most seven entries, the same steps as the chat table: 1 2 3 4 5 … 12 */
function pageEntries(page: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, '…', total];
  if (page >= total - 3) return [1, '…', total - 4, total - 3, total - 2, total - 1, total];
  return [1, '…', page - 1, page, page + 1, '…', total];
}

/** Page buttons narrow enough for a side panel. Shows nothing when there is only one page. */
export default function PageNumbers({ page, totalPages, onChange, language }: PageNumbersProps) {
  if (totalPages <= 1) return null;
  const th = language === 'th';
  const arrow =
    'h-8 w-7 sm:w-8 shrink-0 rounded-lg flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer';

  return (
    <nav aria-label={th ? 'เลือกหน้า' : 'Pages'} className="flex items-center justify-center gap-0.5">
      <button type="button" className={arrow} disabled={page === 1} onClick={() => onChange(page - 1)} aria-label={th ? 'หน้าก่อนหน้า' : 'Previous page'}>
        <ChevronLeft size={16} />
      </button>
      {pageEntries(page, totalPages).map((entry, index) =>
        entry === '…' ? (
          <span key={`gap-${index}`} className="w-5 text-center text-xs text-neutral-400 dark:text-neutral-500">…</span>
        ) : (
          <button
            key={entry}
            type="button"
            onClick={() => onChange(entry)}
            aria-label={th ? `หน้า ${entry}` : `Page ${entry}`}
            aria-current={entry === page ? 'page' : undefined}
            className={`h-8 min-w-7 sm:min-w-8 px-1 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer ${
              entry === page
                ? 'bg-brand-600 text-white'
                : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
          >
            {entry}
          </button>
        )
      )}
      <button type="button" className={arrow} disabled={page === totalPages} onClick={() => onChange(page + 1)} aria-label={th ? 'หน้าถัดไป' : 'Next page'}>
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}
