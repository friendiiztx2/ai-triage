import React, { useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Plus,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Check,
  Globe,
  ShieldAlert,
  PackageCheck,
  Infinity as InfinityIcon,
  Calendar,
  PauseCircle,
  PlayCircle,
  RotateCcwKey,
} from 'lucide-react';
import type { CompanyAction } from '@/components/companies/CompanyActionModal';

export interface Company {
  id: string;
  name: string;
  domain: string;
  client_id: string;
  client_secret: string;
  created_at: string;
  monthly_quota?: number;
  package_name?: string;
  package_badge?: string;
  is_unlimited?: boolean;
  /** 'active' | 'suspended' | 'cancelled'; the bot refuses new chats unless active */
  package_status?: string | null;
}

interface CompanyTableProps {
  companies: Company[];
  loading: boolean;
  onRefresh?: () => void;
  showSecrets?: Record<string, boolean>;
  toggleSecret?: (id: string) => void;
  copyToClipboard?: (text: string) => void;
  onAddNew?: () => void;
  /** Shows the manage column when set */
  onAction?: (company: Company, action: CompanyAction) => void;
  language?: 'th' | 'en';
}

export default function CompanyTable({
  companies,
  loading,
  showSecrets: externalShowSecrets,
  toggleSecret: externalToggleSecret,
  copyToClipboard: externalCopy,
  onAddNew,
  onAction,
  language = 'th',
}: CompanyTableProps) {
  const [internalShowSecrets, setInternalShowSecrets] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const showSecrets = externalShowSecrets || internalShowSecrets;

  const handleToggleSecret = (id: string) => {
    if (externalToggleSecret) {
      externalToggleSecret(id);
    } else {
      setInternalShowSecrets((prev) => ({ ...prev, [id]: !prev[id] }));
    }
  };

  const handleCopy = (text: string, keyId: string) => {
    if (externalCopy) {
      externalCopy(text);
    } else {
      navigator.clipboard.writeText(text);
    }
    setCopiedKey(keyId);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/80 dark:border-neutral-800 p-16 text-center shadow-sm">
        <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
        <p className="text-neutral-400 text-xs font-medium">
          {language === 'th' ? 'กำลังดึงข้อมูลรายชื่อบริษัท...' : 'Fetching registered companies...'}
        </p>
      </div>
    );
  }

  if (companies.length === 0) {
    return (
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/80 dark:border-neutral-800 p-16 text-center shadow-sm space-y-3">
        <Building2 size={40} className="mx-auto text-neutral-300 dark:text-neutral-700" />
        <div className="max-w-xs mx-auto space-y-1">
          <h3 className="font-bold text-neutral-700 dark:text-neutral-200 text-sm">
            {language === 'th' ? 'ยังไม่มีข้อมูลบริษัทในระบบ' : 'No Companies Registered'}
          </h3>
          <p className="text-neutral-400 text-xs leading-relaxed">
            {language === 'th'
              ? 'เริ่มสร้างบริษัทองค์กรใหม่เพื่อแยกสิทธิ์การเข้าถึงข้อมูลและการเชื่อมต่อ API'
              : 'Start provisioning your first company tenant to isolate data and API credentials.'}
          </p>
        </div>
        {onAddNew && (
          <button
            onClick={onAddNew}
            className="mt-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 dark:text-indigo-400 px-4 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={15} />
            {language === 'th' ? 'เริ่มสร้างบริษัทแรก' : 'Register First Company'}
          </button>
        )}
      </div>
    );
  }

  const getBadgeStyle = (pkgName?: string) => {
    switch ((pkgName || 'Pro').toLowerCase()) {
      case 'starter':
        return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
      case 'enterprise':
        return 'bg-violet-500/15 text-violet-700 border-violet-500/30 dark:text-violet-300';
      case 'custom':
        return 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300';
      default:
        return 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300';
    }
  };

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/80 dark:border-neutral-800 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-800/40 text-xs font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">
              <th className="py-3.5 px-5 whitespace-nowrap">
                {language === 'th' ? 'ชื่อบริษัท / แบรนด์' : 'Company Name'}
              </th>
              <th className="py-3.5 px-5 whitespace-nowrap">
                {language === 'th' ? 'โดเมน / วันที่จัดตั้ง' : 'Domain & Created Date'}
              </th>
              <th className="py-3.5 px-5 whitespace-nowrap">
                {language === 'th' ? 'แพ็กเกจ / โควต้าแชต' : 'Package & Quota'}
              </th>
              <th className="py-3.5 px-5 whitespace-nowrap">Client ID</th>
              <th className="py-3.5 px-5 whitespace-nowrap">
                {language === 'th' ? 'รหัสลับ' : 'Client Secret'}
              </th>
              {onAction && (
                <th className="py-3.5 px-4 whitespace-nowrap md:sticky md:right-0 md:border-l border-neutral-200/80 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800">{language === 'th' ? 'จัดการ' : 'Manage'}</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200/60 dark:divide-neutral-800/60 text-xs">
            {companies.map((c) => {
              const quotaNum = c.monthly_quota ?? 50000;
              const isUnlimited = c.is_unlimited || quotaNum === -1 || quotaNum >= 999999999;
              const pkgName = c.package_name || 'Pro';
              const isStopped = c.package_status === 'suspended' || c.package_status === 'cancelled';
              const toggleLabel = isStopped
                ? language === 'th' ? 'เปิดใช้งานบริษัท' : 'Reactivate'
                : language === 'th' ? 'ระงับบริษัท' : 'Suspend';

              return (
                <tr
                  key={c.id}
                  className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/30 transition-colors"
                >
                  <td className="py-3.5 px-5 font-bold text-neutral-800 dark:text-neutral-100">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500/10 to-violet-500/10 dark:from-indigo-500/20 dark:to-violet-500/20 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-xs uppercase shrink-0">
                        {(c.name || 'CO').slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          {c.name}
                          {isStopped && (
                            <span className="px-2 py-0.5 rounded-full text-xs font-bold border bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/60">
                              {c.package_status === 'cancelled'
                                ? language === 'th' ? 'ยกเลิกสัญญา' : 'Cancelled'
                                : language === 'th' ? 'ระงับอยู่' : 'Suspended'}
                            </span>
                          )}
                        </span>
                        {/* Full UUID wraps over 5 lines on phones; keep it on one line and show it all on hover */}
                        <span className="block text-xs font-mono text-neutral-400 font-normal truncate max-w-[150px] 2xl:max-w-none" title={c.id}>
                          ID: {c.id}
                        </span>
                      </div>
                    </div>
                  </td>

                  <td className="py-3.5 px-5">
                    <div className="flex flex-col items-start gap-1">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                        <Globe size={11} className="text-indigo-500 shrink-0" />
                        <span className="truncate max-w-[150px]">{c.domain}</span>
                      </span>
                      {c.created_at && (
                        <span className="text-xs text-neutral-400 dark:text-neutral-500 font-medium flex items-center gap-1 pl-1 tabular-nums whitespace-nowrap">
                          <Calendar size={10} className="text-neutral-400 shrink-0" />
                          <span>
                            {language === 'th' ? 'จัดตั้ง ' : 'Created '}
                            {new Date(c.created_at).toLocaleDateString(
                              language === 'th' ? 'th-TH' : 'en-US',
                              {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              }
                            )}
                          </span>
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${getBadgeStyle(
                          pkgName
                        )}`}
                      >
                        <PackageCheck size={12} />
                        <span>{pkgName}</span>
                      </span>
                      <Link
                        href={`/usage-quotas?company_id=${c.id}`}
                        className="text-xs text-neutral-500 dark:text-neutral-400 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold flex items-center gap-1 hover:underline"
                      >
                        {isUnlimited ? (
                          <>
                            <InfinityIcon size={11} />
                            <span>ไม่จำกัดจำนวนแชต</span>
                          </>
                        ) : (
                          <span>{quotaNum.toLocaleString()} แชต/เดือน</span>
                        )}
                      </Link>
                    </div>
                  </td>

                  <td className="py-3.5 px-5 font-mono text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                    {c.client_id ? (
                      <div className="flex items-center gap-2">
                        <span className="bg-neutral-100 dark:bg-neutral-800 px-2 py-1 rounded-lg text-xs border border-neutral-200 dark:border-neutral-700">
                          {c.client_id}
                        </span>
                        <button
                          onClick={() => handleCopy(c.client_id, `cid-${c.id}`)}
                          className="text-neutral-400 hover:text-indigo-600 dark:hover:text-indigo-400 p-1 rounded-lg transition cursor-pointer"
                          title={language === 'th' ? 'คัดลอก Client ID' : 'Copy Client ID'}
                        >
                          {copiedKey === `cid-${c.id}` ? (
                            <Check size={13} className="text-emerald-500" />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                      </div>
                    ) : (
                      <span className="text-neutral-400 italic">-</span>
                    )}
                  </td>

                  <td className="py-3.5 px-5 font-mono">
                    {c.client_secret ? (
                      <div className="flex items-center gap-1.5">
                        <div className="bg-amber-50/50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 px-2 py-1 rounded-lg text-[10.5px] border border-amber-200/60 dark:border-amber-800/50 flex items-start gap-1.5 w-[180px] shrink-0">
                          <KeyRound size={12} className="text-amber-500 shrink-0 mt-0.5" />
                          <span className={showSecrets[c.id] ? 'break-all leading-tight text-xs' : 'tracking-widest'}>
                            {showSecrets[c.id] ? c.client_secret : '••••••••••••••••'}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={() => handleToggleSecret(c.id)}
                            className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 p-1 rounded-lg transition cursor-pointer"
                            title={
                              showSecrets[c.id]
                                ? language === 'th'
                                  ? 'ซ่อนรหัสลับ'
                                  : 'Hide Secret'
                                : language === 'th'
                                ? 'แสดงรหัสลับ'
                                : 'Show Secret'
                            }
                          >
                            {showSecrets[c.id] ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                          <button
                            onClick={() => handleCopy(c.client_secret, `sec-${c.id}`)}
                            className="text-neutral-400 hover:text-indigo-600 dark:hover:text-indigo-400 p-1 rounded-lg transition cursor-pointer"
                            title={language === 'th' ? 'คัดลอก Client Secret' : 'Copy Client Secret'}
                          >
                            {copiedKey === `sec-${c.id}` ? (
                              <Check size={13} className="text-emerald-500" />
                            ) : (
                              <Copy size={13} />
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span className="text-neutral-400 italic flex items-center gap-1 text-xs">
                        <ShieldAlert size={12} /> Legacy
                      </span>
                    )}
                  </td>

                  {/* Pinned on wide screens: the table scrolls sideways and the buttons must stay visible */}
                  {onAction && (
                    <td className="py-3.5 px-4 md:sticky md:right-0 md:border-l border-neutral-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                      {/* Icons only: each one opens a dialog that names the action and the company before anything changes */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onAction(c, 'rotate')}
                          aria-label={`${language === 'th' ? 'เปลี่ยน Secret' : 'Change secret'}: ${c.name}`}
                          title={language === 'th' ? 'เปลี่ยน Secret' : 'Change secret'}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                        >
                          <RotateCcwKey size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onAction(c, isStopped ? 'activate' : 'suspend')}
                          aria-label={`${toggleLabel}: ${c.name}`}
                          title={toggleLabel}
                          className={`h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            isStopped
                              ? 'border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                              : 'border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                          }`}
                        >
                          {isStopped ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
