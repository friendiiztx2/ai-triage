import React from 'react';
import Link from 'next/link';
import { Cpu, ArrowUpRight, Check, AlertCircle } from 'lucide-react';
import { useLanguage } from '@/components/LanguageContext';
import { withQuery } from '@/lib/chatLinks';
import type { AiMetrics } from '@/lib/dashboardMetrics';

interface AiPerformanceAuditCardProps {
  aiMetrics: AiMetrics;
  /** time-range query fragment from the dashboard (see chatsTimeframeQuery) */
  timeQuery?: string;
  language?: 'th' | 'en';
}

export default function AiPerformanceAuditCard({
  aiMetrics,
  timeQuery = '',
  language = 'th',
}: AiPerformanceAuditCardProps) {
  const { t } = useLanguage();

  const hasRate = aiMetrics.accuracyRate !== '';
  const rateNum = hasRate ? parseFloat(aiMetrics.accuracyRate) : 0;
  const isHealthy = rateNum >= 85;

  return (
    <div className="rounded-xl border border-neutral-200/80 dark:border-neutral-800/80 bg-white/70 dark:bg-neutral-900/70 backdrop-blur-md p-5 shadow-xs flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-200/60 dark:border-neutral-800/60">
          <div className="flex items-center gap-2">
            <Cpu size={14} className="text-neutral-500 dark:text-neutral-400" />
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 tracking-tight">
              {t('aiAccuracyTitle')}
            </h2>
          </div>
          <span className="text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700/60">
            {language === 'th' ? 'โหมดตรวจสอบ' : 'Audit Mode'}
          </span>
        </div>

        {/* Big Precision Metric */}
        <div className="my-5 p-4 rounded-lg bg-neutral-50/80 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800/60">
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-xs font-mono uppercase tracking-wider text-neutral-500">
              {t('accuracyRate')}
            </span>
            {hasRate && (
              <span className={`text-xs font-mono px-2 py-0.5 rounded-lg font-medium ${
                isHealthy
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
              }`}>
                {isHealthy ? (language === 'th' ? 'แม่นยำสูง' : 'Optimal') : (language === 'th' ? 'ควรตรวจสอบ' : 'Needs Review')}
              </span>
            )}
          </div>

          <div className="text-3xl font-semibold font-mono tracking-tight text-neutral-900 dark:text-neutral-100 tabular-nums">
            {hasRate ? `${aiMetrics.accuracyRate}%` : '—'}
          </div>
          {!hasRate && (
            <p className="mt-1 text-xs text-neutral-500">
              {language === 'th'
                ? 'ยังไม่มีเคสที่เจ้าหน้าที่ตรวจทาน กดยืนยันหรือแก้ผล AI ในหน้าแชตเพื่อเริ่มวัดผล'
                : 'No reviewed cases yet. Confirm or correct the AI on the chats page to start measuring.'}
            </p>
          )}

          {/* Micro Progress Bar */}
          <div className="w-full bg-neutral-200/60 dark:bg-neutral-700/60 h-1.5 rounded-full overflow-hidden mt-3">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isHealthy ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, rateNum))}%` }}
            />
          </div>
        </div>

        {/* Detailed Breakdown Rows */}
        <div className="space-y-1 divide-y divide-neutral-100 dark:divide-neutral-800/60 text-xs">
          <div className="flex items-center justify-between py-2 text-neutral-600 dark:text-neutral-400">
            <span className="text-neutral-500">{t('auditedCases')}</span>
            <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">
              {aiMetrics.totalAudited} {language === 'th' ? 'เคส' : 'cases'}
            </span>
          </div>

          <Link
            href={withQuery('/chats?status=completed&audit=confirmed', timeQuery)}
            className="group flex items-center justify-between py-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5 text-neutral-500">
              <Check size={12} className="text-emerald-500" />
              <span>{t('confirmedByAi')}</span>
            </span>
            <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
              {aiMetrics.confirmedCount}
            </span>
          </Link>

          <Link
            href={withQuery('/chats?status=completed&audit=corrected', timeQuery)}
            className="group flex items-center justify-between py-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5 text-neutral-500">
              <AlertCircle size={12} className="text-amber-500" />
              <span>{t('overrideByAdmin')}</span>
            </span>
            <span className="font-mono font-medium text-amber-600 dark:text-amber-400 tabular-nums">
              {aiMetrics.correctedCount}
            </span>
          </Link>

          <Link
            href={withQuery('/chats?audit=unverified', timeQuery)}
            className="group flex items-center justify-between py-2 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors cursor-pointer"
          >
            <span className="text-neutral-500">
              {language === 'th' ? 'รอตรวจทาน (ไม่นับในอัตรา)' : 'Awaiting review (not in the rate)'}
            </span>
            <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100 tabular-nums flex items-center gap-1">
              {aiMetrics.pendingReviewCount}
              <ArrowUpRight size={11} className="text-neutral-300 dark:text-neutral-700 group-hover:text-neutral-500 transition-colors" />
            </span>
          </Link>
        </div>
      </div>

      <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800/60 mt-4 text-xs font-mono text-neutral-400 dark:text-neutral-500 text-center">
        {language === 'th' ? 'คำนวณจากประวัติการยืนยันเคสจริง' : 'Calculated against human verification'}
      </div>
    </div>
  );
}
