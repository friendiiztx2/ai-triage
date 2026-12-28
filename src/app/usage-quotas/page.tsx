'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  MessageSquare,
  Cpu,
  Calendar,
  CalendarClock,
  Building2,
  Search,
  Download,
  Sliders,
  RefreshCw,
  BarChart3,
  Clock,
  ShieldAlert,
  Sparkles,
  Infinity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Cell,
} from 'recharts';
import EditQuotaModal from '@/components/quotas/EditQuotaModal';
import MonthPicker from '@/components/ui/MonthPicker';
import { useLanguage } from '@/components/LanguageContext';
import { QUOTA_UNIT_TEXT } from '@/lib/packages';

interface CompanyOverviewItem {
  id: string;
  name: string;
  monthly_quota: number;
  used_messages: number;
  percent_used: number;
  status: 'normal' | 'warning_80' | 'critical_90' | 'unlimited';
  is_unlimited?: boolean;
}

export default function UsageQuotasPage() {
  const { language, t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [targetEditCompany, setTargetEditCompany] = useState<{
    id: string;
    name: string;
    monthly_quota?: number;
  } | null>(null);

  // Search filter for system admin table
  const [companySearch, setCompanySearch] = useState('');
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Fetch Usage Quotas Data
  const fetchData = async () => {
    setLoading(true);
    try {
      let url = `/api/usage-quotas?month=${selectedMonth}`;
      if (selectedCompanyId) {
        url += `&company_id=${selectedCompanyId}`;
      }
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (!selectedCompanyId && json.targetCompany?.id) {
          setSelectedCompanyId(json.targetCompany.id);
        }
      }
    } catch (err) {
      console.error('Error fetching usage quotas:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompanyId, selectedMonth]);

  // Handle Export Historical CSV
  const handleExportCSV = () => {
    if (!data?.history || data.history.length === 0) return;

    const headers = ['รอบเดือน,โควต้าที่จัดสรร (แชต),แชตที่ใช้จริง,ร้อยละการใช้งาน (%),สถานะ'];
    const rows = data.history.map((h: any) => {
      const quotaLabel = h.is_unlimited || h.quota === -1 ? 'ไม่จำกัด (Custom)' : h.quota.toLocaleString();
      const percentLabel = h.is_unlimited || h.quota === -1 ? 'ไม่จำกัด' : `${h.percent}%`;
      const statusLabel =
        h.status === 'unlimited'
          ? 'ไม่จำกัด (Custom)'
          : h.status === 'critical'
          ? 'วิกฤต (เกิน 90%)'
          : h.status === 'warning'
          ? 'เฝ้าระวัง (เกิน 80%)'
          : 'ปกติ';

      return `"${h.label}","${quotaLabel}","${h.used.toLocaleString()}","${percentLabel}","${statusLabel}"`;
    });

    const csvContent = '\uFEFF' + [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `usage_quota_${data?.targetCompany?.name || 'company'}_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered Overview Companies for System Admin
  const filteredCompanies = useMemo(() => {
    if (!data?.allCompaniesOverview) return [];
    if (!companySearch.trim()) return data.allCompaniesOverview;
    const term = companySearch.toLowerCase();
    return data.allCompaniesOverview.filter((c: CompanyOverviewItem) =>
      c.name.toLowerCase().includes(term)
    );
  }, [data?.allCompaniesOverview, companySearch]);

  const targetComp = data?.targetCompany;
  const monthlyQuota = data?.monthlyQuota ?? 50000;
  const isUnlimited = Boolean(data?.isUnlimited || monthlyQuota === -1 || monthlyQuota >= 999999999);
  const percentUsed = data?.percentUsed || 0;
  const alertLevel = data?.alertLevel || (isUnlimited ? 'unlimited' : 'normal');
  const usedMessages = data?.usedMessages || 0;
  const remainingMessages = isUnlimited ? null : Math.max(0, monthlyQuota - usedMessages);

  // Status Color Logic
  const getProgressColor = (percent: number, unlimited = false) => {
    if (unlimited) return 'from-purple-500 via-indigo-500 to-brand-500';
    if (percent >= 90) return 'from-rose-500 to-red-600';
    if (percent >= 80) return 'from-amber-500 to-orange-500';
    return 'from-emerald-500 to-teal-500';
  };

  const getBadgeStyle = (status: string) => {
    if (status === 'unlimited') {
      return 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border-purple-200/80 dark:border-purple-800/60';
    }
    if (status === 'critical_90' || status === 'critical') {
      return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200/80 dark:border-rose-900/60';
    }
    if (status === 'warning_80' || status === 'warning') {
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60';
    }
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-900/60';
  };

  const getStatusLabel = (status: string) => {
    if (status === 'unlimited') return t('quotaStatusUnlimited');
    if (status === 'critical_90' || status === 'critical') return t('quotaStatusCritical');
    if (status === 'warning_80' || status === 'warning') return t('quotaStatusWarning');
    return t('quotaStatusNormal');
  };

  const getStatusThreshold = (status: string) => {
    if (status === 'unlimited') return language === 'th' ? '(พิเศษ)' : '(Custom)';
    if (status === 'critical_90' || status === 'critical') return '(≥90%)';
    if (status === 'warning_80' || status === 'warning') return '(≥80%)';
    return '(<80%)';
  };

  const getBadgeLabel = (status: string) => {
    return `${getStatusLabel(status)} ${getStatusThreshold(status)}`;
  };

  return (
    <div className="min-h-screen bg-neutral-50/60 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 p-4 md:p-6 lg:p-8 space-y-6">
      {/* 1. Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400">
              <Activity size={22} />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold tracking-tight">
                {t('quotaTitle')}
              </h1>
              <p className="text-xs md:text-sm text-neutral-500 dark:text-neutral-400">
                {t('quotaSub')}
              </p>
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Custom Month Picker */}
          <MonthPicker
            value={selectedMonth}
            onChange={(m) => setSelectedMonth(m)}
            language={language}
          />

          {/* Company Switcher (if System Admin) */}
          {data?.isSystemAdmin && data?.companies?.length > 1 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs shadow-xs">
              <Building2 size={14} className="text-neutral-400" />
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                className="bg-transparent border-none text-xs focus:outline-hidden text-neutral-700 dark:text-neutral-300 font-medium cursor-pointer max-w-[180px] truncate"
              >
                {data.companies.map((c: any) => (
                  <option key={c.id} value={c.id} className="dark:bg-neutral-900">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Refresh Button */}
          <button
            onClick={fetchData}
            disabled={loading}
            className="p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition shadow-xs cursor-pointer"
            title={t('quotaRefresh')}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin text-brand-500' : ''} />
          </button>

          {/* System Admin Edit Current Company Quota */}
          {data?.isSystemAdmin && targetComp && (
            <button
              onClick={() => {
                setTargetEditCompany({
                  id: targetComp.id,
                  name: targetComp.name,
                  monthly_quota: monthlyQuota,
                });
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-brand-600 hover:bg-brand-700 text-white shadow-xs transition cursor-pointer"
            >
              <Sliders size={13} />
              <span>{t('quotaEditBtn')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Automated Alert Banners (Unlimited / 80% / 90% Thresholds) */}
      {isUnlimited ? (
        <div className="p-4 rounded-xl bg-gradient-to-r from-purple-500/10 via-indigo-500/10 to-brand-500/10 border border-purple-500/30 text-purple-900 dark:text-purple-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-600 text-white shrink-0">
              <Sparkles size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-wide text-purple-800 dark:text-purple-300 uppercase">
                  {t('quotaUnlimitedPlan')}
                </span>
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-600 text-white">
                  {t('quotaUnlimitedBadge')}
                </span>
              </div>
              <p className="text-xs text-purple-800/80 dark:text-purple-300/80 mt-0.5">
                {language === 'th' ? (
                  <>
                    บริษัท <strong>{targetComp?.name}</strong> ใช้งานแพ็กเกจแบบไม่จำกัดจำนวนแชต (ใช้งานแล้ว{' '}
                    <strong>{usedMessages.toLocaleString()}</strong> แชตในรอบบิลนี้)
                    ระบบจะไม่จำกัดโควต้าและไม่มีการระงับการใช้งาน
                  </>
                ) : (
                  <>
                    Company <strong>{targetComp?.name}</strong> is on an unlimited plan ({' '}
                    <strong>{usedMessages.toLocaleString()}</strong> messages used this billing cycle).
                    The system will not restrict quota or throttle usage.
                  </>
                )}
              </p>
            </div>
          </div>
          {data?.isSystemAdmin && (
            <button
              onClick={() => {
                setTargetEditCompany({
                  id: targetComp?.id,
                  name: targetComp?.name,
                  monthly_quota: monthlyQuota,
                });
                setModalOpen(true);
              }}
              className="shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white shadow-xs transition cursor-pointer"
            >
              {language === 'th' ? 'ปรับแต่งแพ็กเกจ' : 'Edit Plan'}
            </button>
          )}
        </div>
      ) : alertLevel === 'critical_90' ? (
        <div className="p-4 rounded-xl bg-rose-500/10 border-2 border-rose-500/40 text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md animate-pulse">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-rose-500 text-white shrink-0">
              <ShieldAlert size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-wide text-rose-700 dark:text-rose-300 uppercase">
                  {t('quotaCriticalTitle')}
                </span>
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-500 text-white">
                  {percentUsed}% {language === 'th' ? 'แล้ว' : 'Used'}
                </span>
              </div>
              <p className="text-xs text-rose-700/90 dark:text-rose-300/90 mt-0.5">
                {language === 'th' ? (
                  <>
                    บริษัท <strong>{targetComp?.name}</strong> ใช้งานไปแล้ว{' '}
                    <strong>{usedMessages.toLocaleString()}</strong> จาก{' '}
                    <strong>{monthlyQuota.toLocaleString()}</strong> แชต (เหลืออีกเพียง{' '}
                    {remainingMessages?.toLocaleString()} แชต) AI จะหยุดวิเคราะห์แชตใหม่หากเกิน 100%
                  </>
                ) : (
                  <>
                    Company <strong>{targetComp?.name}</strong> has used{' '}
                    <strong>{usedMessages.toLocaleString()}</strong> of{' '}
                    <strong>{monthlyQuota.toLocaleString()}</strong> messages (only{' '}
                    {remainingMessages?.toLocaleString()} remaining). Messages risk being paused if 100% is reached.
                  </>
                )}
              </p>
            </div>
          </div>
          {data?.isSystemAdmin && (
            <button
              onClick={() => {
                setTargetEditCompany({
                  id: targetComp?.id,
                  name: targetComp?.name,
                  monthly_quota: monthlyQuota,
                });
                setModalOpen(true);
              }}
              className="shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition cursor-pointer"
            >
              {language === 'th' ? 'เพิ่มโควต้าทันที' : 'Upgrade Quota'}
            </button>
          )}
        </div>
      ) : alertLevel === 'warning_80' ? (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500 text-white shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-amber-800 dark:text-amber-300 uppercase">
                  {t('quotaWarningTitle')}
                </span>
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500 text-white">
                  {percentUsed}%
                </span>
              </div>
              <p className="text-xs text-amber-700/90 dark:text-amber-300/90 mt-0.5">
                {language === 'th' ? (
                  <>
                    บริษัท <strong>{targetComp?.name}</strong> ใช้งานถึง 80% ของโควต้าประจำเดือนแล้ว (เหลืออีก{' '}
                    {remainingMessages?.toLocaleString()} แชต ในอีก {data?.daysRemaining || 0} วัน)
                    กรุณาวางแผนขยายแพ็กเกจล่วงหน้า
                  </>
                ) : (
                  <>
                    Company <strong>{targetComp?.name}</strong> has reached 80% of monthly quota ({remainingMessages?.toLocaleString()} messages left for {data?.daysRemaining || 0} days). Please plan quota expansion in advance.
                  </>
                )}
              </p>
            </div>
          </div>
          {data?.isSystemAdmin && (
            <button
              onClick={() => {
                setTargetEditCompany({
                  id: targetComp?.id,
                  name: targetComp?.name,
                  monthly_quota: monthlyQuota,
                });
                setModalOpen(true);
              }}
              className="shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition cursor-pointer"
            >
              ปรับแต่งโควต้า
            </button>
          )}
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {language === 'th' ? (
                <>
                  สถานะการใช้งานของ <strong>{targetComp?.name}</strong> อยู่ในเกณฑ์ปกติ (ใช้ไป {percentUsed}%)
                  พร้อมใช้งานได้อีก <strong>{remainingMessages?.toLocaleString()}</strong> แชตในรอบเดือนนี้
                </>
              ) : (
                <>
                  Usage status for <strong>{targetComp?.name}</strong> is normal ({percentUsed}% used).{' '}
                  <strong>{remainingMessages?.toLocaleString()}</strong> messages remain available this cycle.
                </>
              )}
            </span>
          </div>
          <span className="hidden sm:inline-block font-mono text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
            {data?.currentMonthLabel}
          </span>
        </div>
      )}

      {/* 3. Hero Monthly Quota Progress Card */}
      <div className="p-6 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Quota Progress */}
          <div className="flex-1 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  {t('quotaMonthlyTitle')} ({data?.currentMonthLabel || selectedMonth})
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl md:text-3xl font-extrabold font-mono text-neutral-900 dark:text-white">
                    {usedMessages.toLocaleString()}
                  </span>
                  <span className="text-sm md:text-base font-semibold text-neutral-400 font-mono">
                    / {isUnlimited ? t('quotaUnlimitedBadge') : `${monthlyQuota.toLocaleString()} ${t('quotaMessagesUnit')}`}
                  </span>
                </div>
              </div>

              {/* Status & Percent Badge */}
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-2.5">
                  {!isUnlimited && (
                    <span className="text-xl md:text-2xl font-bold font-mono tracking-tight text-neutral-900 dark:text-white tabular-nums">
                      {percentUsed}%
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium font-sans border shadow-2xs ${getBadgeStyle(
                      alertLevel
                    )}`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        alertLevel === 'critical_90' || alertLevel === 'critical'
                          ? 'bg-rose-500 animate-pulse'
                          : alertLevel === 'warning_80' || alertLevel === 'warning'
                          ? 'bg-amber-500 animate-pulse'
                          : alertLevel === 'unlimited'
                          ? 'bg-purple-500'
                          : 'bg-emerald-500'
                      }`}
                    />
                    <span className="font-semibold">{getStatusLabel(alertLevel)}</span>
                    <span className="text-xs opacity-75 font-mono tracking-tight">
                      {getStatusThreshold(alertLevel)}
                    </span>
                  </span>
                </div>
                <p className="text-xs text-neutral-400 font-sans">
                  {isUnlimited
                    ? t('quotaUnlimitedPlan')
                    : language === 'th'
                    ? `คงเหลือ ${remainingMessages?.toLocaleString()} แชต`
                    : `${remainingMessages?.toLocaleString()} messages remaining`}
                </p>
              </div>
            </div>

            {/* Visual Progress Bar */}
            <div className="w-full h-3.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden p-0.5 border border-neutral-200/50 dark:border-neutral-700/50">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${getProgressColor(
                  percentUsed,
                  isUnlimited
                )} transition-all duration-700 ease-out`}
                style={{ width: isUnlimited ? '100%' : `${Math.min(100, Math.max(2, percentUsed))}%` }}
              />
            </div>

            {/* Threshold Markers Note */}
            <div className="flex justify-between items-center text-xs text-neutral-400 font-mono pt-0.5">
              {isUnlimited ? (
                <>
                  <span className="text-purple-500 font-medium">{t('quotaUnlimitedPackageNote')}</span>
                  <span className="text-neutral-400 font-sans">{t('quotaUnlimitedNoCutoff')}</span>
                </>
              ) : (
                <>
                  <span>0%</span>
                  <span className="text-amber-500 font-medium">▲ {language === 'th' ? 'เตือน' : 'Warning'} 80% ({Math.round(monthlyQuota * 0.8).toLocaleString()})</span>
                  <span className="text-rose-500 font-medium">▲ {language === 'th' ? 'วิกฤต' : 'Critical'} 90% ({Math.round(monthlyQuota * 0.9).toLocaleString()})</span>
                  <span>100% ({monthlyQuota.toLocaleString()})</span>
                </>
              )}
            </div>
          </div>

          {/* Right: Cycle Days Box */}
          <div className="lg:w-72 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/60 dark:border-neutral-800 flex flex-col justify-center space-y-1.5 shrink-0">
            <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400 text-xs">
              <Clock size={14} />
              <span>{t('quotaCyclePeriod')}</span>
            </div>
            <div className="text-lg font-bold text-neutral-800 dark:text-neutral-200">
              {t('quotaRemainingDays', { n: data?.daysRemaining || 0 })}
            </div>
            <p className="text-xs text-neutral-400">
              {t('quotaElapsedDays', {
                elapsed: data?.daysElapsed || 0,
                total: data?.totalDaysInMonth || 30,
              })}
            </p>
          </div>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
        {language === 'th' ? QUOTA_UNIT_TEXT.th : QUOTA_UNIT_TEXT.en}
      </p>

      {/* 4. 4 Key KPI Cards */}
      <div className="grid grid-cols-4 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-4">
        {/* Card 1: Used Messages */}
        <div className="p-2 sm:p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs sm:space-y-1.5 flex flex-col sm:block min-w-0">
          <div className="flex justify-between text-neutral-400 flex-1 items-start sm:items-center mb-1.5 sm:mb-0">
            <span className="text-xs font-medium leading-snug">{t('quotaCardUsed')}</span>
            <div className="hidden sm:block p-1.5 rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-400">
              <MessageSquare size={16} />
            </div>
          </div>
          <div className="text-base sm:text-2xl font-bold font-mono truncate text-neutral-900 dark:text-white">
            {usedMessages.toLocaleString()}
          </div>
          <p className="hidden sm:block text-xs text-neutral-400">
            {isUnlimited
              ? t('quotaUnlimitedPlan')
              : language === 'th'
              ? `คิดเป็น ${percentUsed}% ของโควต้าเดือนนี้`
              : `${percentUsed}% of monthly quota`}
          </p>
        </div>

        {/* Card 2: Estimated Tokens */}
        <div className="p-2 sm:p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs sm:space-y-1.5 flex flex-col sm:block min-w-0">
          <div className="flex justify-between text-neutral-400 flex-1 items-start sm:items-center mb-1.5 sm:mb-0">
            <span className="text-xs font-medium leading-snug">{t('quotaCardTokens')}</span>
            <div className="hidden sm:block p-1.5 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <Cpu size={16} />
            </div>
          </div>
          <div className="text-base sm:text-2xl font-bold font-mono truncate text-purple-600 dark:text-purple-400">
            ~{(Number(data?.tokensEstimated || 0) / 1000000).toFixed(2)}M
          </div>
          <p className="hidden sm:block text-xs text-neutral-400 font-mono">
            {Number(data?.tokensEstimated || 0).toLocaleString()} {t('quotaTokensUnit')}
          </p>
        </div>

        {/* Card 3: Daily Average */}
        <div className="p-2 sm:p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs sm:space-y-1.5 flex flex-col sm:block min-w-0">
          <div className="flex justify-between text-neutral-400 flex-1 items-start sm:items-center mb-1.5 sm:mb-0">
            <span className="text-xs font-medium leading-snug">{t('quotaCardDailyAvg')}</span>
            <div className="hidden sm:block p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <TrendingUp size={16} />
            </div>
          </div>
          <div className="text-base sm:text-2xl font-bold font-mono truncate text-neutral-900 dark:text-white">
            {Number(data?.dailyAverage || 0).toLocaleString()}
          </div>
          <p className="hidden sm:block text-xs text-neutral-400">
            {isUnlimited
              ? (language === 'th' ? 'ไม่จำกัดโควต้าต่อวัน' : 'No daily limit')
              : (language === 'th'
                  ? `เกณฑ์แนะนำ: ~${Math.round(monthlyQuota / (data?.totalDaysInMonth || 30)).toLocaleString()} แชต/วัน`
                  : `Target: ~${Math.round(monthlyQuota / (data?.totalDaysInMonth || 30)).toLocaleString()} chats/day`)}
          </p>
        </div>

        {/* Card 4: Month-end Forecast */}
        <div className="p-2 sm:p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs sm:space-y-1.5 flex flex-col sm:block min-w-0">
          <div className="flex justify-between text-neutral-400 flex-1 items-start sm:items-center mb-1.5 sm:mb-0">
            <span className="text-xs font-medium leading-snug">{t('quotaCardForecast')}</span>
            <div className="hidden sm:block p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <CalendarClock size={16} />
            </div>
          </div>
          <div className="text-base sm:text-2xl font-bold font-mono truncate text-neutral-900 dark:text-white">
            {Number(data?.projectedMonthEnd || 0).toLocaleString()}
          </div>
          <p
            className={`hidden sm:block text-xs font-medium ${
              isUnlimited
                ? 'text-purple-600 dark:text-purple-400'
                : Number(data?.projectedMonthEnd || 0) > monthlyQuota
                ? 'text-rose-500'
                : 'text-emerald-500'
            }`}
          >
            {isUnlimited
              ? t('quotaUnlimitedForecast')
              : Number(data?.projectedMonthEnd || 0) > monthlyQuota
              ? t('quotaRiskForecast', {
                  p: Math.round((Number(data?.projectedMonthEnd || 0) / monthlyQuota) * 100),
                })
              : t('quotaSafeForecast')}
          </p>
        </div>
      </div>

      {/* 5. Charts Section (Daily Usage & Peak Hours) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Daily Usage Chart (2 Cols) */}
        <div className="lg:col-span-2 p-5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 size={18} className="text-brand-500" />
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                {t('quotaDailyTrend')}
              </h3>
            </div>
            <div className="flex items-center gap-3 text-xs text-neutral-400">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-brand-500 inline-block" />
                {language === 'th' ? 'แชตที่ใช้' : 'Messages Used'}
              </span>
              {!isUnlimited && (
                <span className="flex items-center gap-1">
                  <span className="w-3 border-b-2 border-dashed border-rose-400 inline-block" />
                  {t('quotaDailyTarget')}
                </span>
              )}
            </div>
          </div>

          <div className="h-48 sm:h-64 w-full">
            {isMounted && data?.dailyChart?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.dailyChart} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.15} />
                  <XAxis
                    dataKey="day"
                    stroke="#888888"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(23, 23, 23, 0.9)',
                      borderColor: '#404040',
                      borderRadius: '8px',
                      color: '#ffffff',
                      fontSize: '12px',
                    }}
                    formatter={(val: any) => [`${val.toLocaleString()} ${t('quotaMessagesUnit')}`, t('quotaUsageVolume')]}
                    labelFormatter={(label: any) => t('quotaDayLabel', { d: label })}
                  />
                  {!isUnlimited && data.dailyChart[0]?.benchmark > 0 && (
                    <ReferenceLine
                      y={data.dailyChart[0].benchmark}
                      stroke="#f43f5e"
                      strokeDasharray="4 4"
                      label={{
                        value: t('quotaBenchmarkLabel'),
                        fill: '#f43f5e',
                        fontSize: 12,
                        position: 'insideTopRight',
                      }}
                    />
                  )}
                  <Bar dataKey="count" fill="var(--color-brand-500)" radius={[4, 4, 0, 0]} maxBarSize={32}>
                    {data.dailyChart.map((entry: any, index: number) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          isUnlimited
                            ? '#6366f1'
                            : entry.count > (entry.benchmark || 0) * 1.5
                            ? '#f43f5e'
                            : entry.count > (entry.benchmark || 0)
                            ? '#f59e0b'
                            : 'var(--color-brand-500)'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-neutral-400">
                {t('quotaNoDailyData')}
              </div>
            )}
          </div>
        </div>

        {/* Peak Hours Chart (1 Col) */}
        <div className="p-5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock size={18} className="text-purple-500" />
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                {t('quotaPeakHours')}
              </h3>
            </div>
            <span className="text-xs text-neutral-400">00:00 - 23:00</span>
          </div>

          <div className="h-48 sm:h-64 w-full">
            {isMounted && data?.peakHours?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.peakHours} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.15} />
                  <XAxis
                    dataKey="hour"
                    stroke="#888888"
                    fontSize={12}
                    interval={3}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(23, 23, 23, 0.9)',
                      borderColor: '#404040',
                      borderRadius: '8px',
                      color: '#ffffff',
                      fontSize: '12px',
                    }}
                    formatter={(val: any) => [`${val.toLocaleString()} ${t('quotaMessagesUnit')}`, t('quotaChatVolume')]}
                    labelFormatter={(label: any) => t('quotaHourLabel', { h: label })}
                  />
                  <Bar dataKey="count" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-neutral-400">
                {t('quotaNoHourlyData')}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 6. Historical Monthly Usage Table */}
      <div className="p-5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
              {t('quotaHistoryTitle')}
            </h3>
            <p className="text-xs text-neutral-400">
              {language === 'th'
                ? `เปรียบเทียบโควต้าและการใช้งานจริงในรอบ 4 เดือนล่าสุดของ ${targetComp?.name}`
                : `Quota vs. actual usage comparison over the last 4 billing cycles for ${targetComp?.name}`}
            </p>
          </div>
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs font-medium transition cursor-pointer self-start sm:self-auto"
          >
            <Download size={13} />
            <span>{t('quotaExportCsv')}</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-400 uppercase text-xs font-semibold">
                <th className="pb-3 pl-3">{t('quotaColMonth')}</th>
                <th className="pb-3 px-4">{t('quotaColAllocated')}</th>
                <th className="pb-3 px-4">{t('quotaColActual')}</th>
                <th className="pb-3 px-4 min-w-[180px]">{t('quotaColRatio')}</th>
                <th className="pb-3 pr-3 text-right">{t('quotaColStatus')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/60 font-mono">
              {data?.history?.map((item: any, idx: number) => {
                const itemUnlimited = item.is_unlimited || item.quota === -1;
                return (
                  <tr key={idx} className="hover:bg-neutral-50/50 dark:hover:bg-neutral-800/30 transition">
                    <td className="py-3.5 pl-3 font-sans font-medium text-neutral-900 dark:text-neutral-100">
                      {item.label}
                    </td>
                    <td className="py-3.5 px-4 text-neutral-600 dark:text-neutral-300">
                      {itemUnlimited ? t('quotaUnlimitedBadge') : item.quota.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-neutral-900 dark:text-neutral-100">
                      {item.used.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4">
                      {itemUnlimited ? (
                        <span className="text-xs text-purple-600 dark:text-purple-400 font-semibold font-sans">
                          ไม่จำกัด
                        </span>
                      ) : (
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${getProgressColor(
                                item.percent
                              )}`}
                              style={{ width: `${Math.min(100, item.percent)}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 w-10 text-right tabular-nums">
                            {item.percent}%
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 pr-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-sans font-medium border shadow-2xs ${getBadgeStyle(
                          item.status
                        )}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            item.status === 'critical_90' || item.status === 'critical'
                              ? 'bg-rose-500 animate-pulse'
                              : item.status === 'warning_80' || item.status === 'warning'
                              ? 'bg-amber-500 animate-pulse'
                              : item.status === 'unlimited'
                              ? 'bg-purple-500'
                              : 'bg-emerald-500'
                          }`}
                        />
                        <span className="font-semibold">{getStatusLabel(item.status)}</span>
                        <span className="text-xs opacity-75 font-mono">
                          {getStatusThreshold(item.status)}
                        </span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 7. System Admin: Multi-Company Quotas Overview Table */}
      {data?.isSystemAdmin && (
        <div className="p-5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800/80 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Building2 size={18} className="text-brand-500" />
                <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                  {t('quotaAllCompaniesTitle')}
                </h3>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                {t('quotaAllCompaniesSub')}
              </p>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-2.5 text-neutral-400" />
              <input
                type="text"
                placeholder={t('quotaSearchCompany')}
                value={companySearch}
                onChange={(e) => setCompanySearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-400 uppercase text-xs font-semibold">
                  <th className="pb-3 pl-3">{t('quotaColCompany')}</th>
                  <th className="pb-3 px-4">{t('quotaColPackage')}</th>
                  <th className="pb-3 px-4">{t('quotaColUsed')}</th>
                  <th className="pb-3 px-4 min-w-[170px]">{t('quotaColRatioShort')}</th>
                  <th className="pb-3 px-4">{t('quotaColStatus')}</th>
                  <th className="pb-3 pr-3 text-right">{t('quotaColActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/60 font-mono">
                {filteredCompanies.map((comp: CompanyOverviewItem) => {
                  const compUnlimited = comp.is_unlimited || comp.monthly_quota === -1;
                  return (
                    <tr
                      key={comp.id}
                      className={`hover:bg-neutral-50/50 dark:hover:bg-neutral-800/30 transition ${
                        selectedCompanyId === comp.id ? 'bg-brand-50/40 dark:bg-brand-950/20' : ''
                      }`}
                    >
                      <td className="py-3.5 pl-3 font-sans font-medium text-neutral-900 dark:text-neutral-100">
                        <div className="flex items-center gap-2">
                          <span>{comp.name}</span>
                          {selectedCompanyId === comp.id && (
                            <span className="text-xs px-1.5 py-0.5 rounded-lg bg-brand-100 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 font-sans font-medium">
                              {t('quotaActiveBadge')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-neutral-600 dark:text-neutral-300">
                        {compUnlimited ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-purple-600 dark:text-purple-400 font-sans">
                            <Infinity size={13} />
                            <span>{t('quotaUnlimitedBadge')}</span>
                          </span>
                        ) : (
                          `${comp.monthly_quota.toLocaleString()} ${t('quotaMessagesUnit')}`
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-neutral-900 dark:text-neutral-100">
                        {comp.used_messages.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4">
                        {compUnlimited ? (
                          <span className="text-xs text-purple-600 dark:text-purple-400 font-sans font-semibold">
                            ไม่จำกัด
                          </span>
                        ) : (
                          <div className="flex items-center gap-2.5">
                            <div className="flex-1 h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full bg-gradient-to-r ${getProgressColor(
                                  comp.percent_used
                                )}`}
                                style={{ width: `${Math.min(100, comp.percent_used)}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 w-10 text-right tabular-nums">
                              {comp.percent_used}%
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-sans font-medium border shadow-2xs ${getBadgeStyle(
                            comp.status
                          )}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              (comp.status as string) === 'critical_90' || (comp.status as string) === 'critical'
                                ? 'bg-rose-500 animate-pulse'
                                : (comp.status as string) === 'warning_80' || (comp.status as string) === 'warning'
                                ? 'bg-amber-500 animate-pulse'
                                : comp.status === 'unlimited'
                                ? 'bg-purple-500'
                                : 'bg-emerald-500'
                            }`}
                          />
                          <span className="font-semibold">{getStatusLabel(comp.status)}</span>
                          <span className="text-xs opacity-75 font-mono">
                            {getStatusThreshold(comp.status)}
                          </span>
                        </span>
                      </td>
                      <td className="py-3.5 pr-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setSelectedCompanyId(comp.id)}
                            className="px-2.5 py-1 rounded-lg text-xs font-sans font-medium text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/50 transition cursor-pointer"
                          >
                            {t('quotaViewChart')}
                          </button>
                          <button
                            onClick={() => {
                              setTargetEditCompany({
                                id: comp.id,
                                name: comp.name,
                                monthly_quota: comp.monthly_quota,
                              });
                              setModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
                            title={t('quotaEditBtn')}
                          >
                            <Sliders size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Quota Modal */}
      <EditQuotaModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={() => {
          fetchData();
        }}
        company={targetEditCompany}
      />
    </div>
  );
}