import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { verifyApiAuth, getCompanyContext, isGlobalAdmin, getScopedCompanyIds } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

import { PACKAGE_COLUMNS, packageFieldsFromQuota, resolveCompanyQuota } from '@/lib/companyQuotaStore';

const PAGE_SIZE = 1000;
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000; // Thailand is UTC+7 all year (no daylight saving)

/** Shift a moment so its UTC getters read Thailand wall-clock time */
function toBangkok(d: Date): Date {
  return new Date(d.getTime() + BANGKOK_OFFSET_MS);
}

/** 00:00 on the 1st of a month in Thailand, as a real moment (month may be out of 0–11; it rolls over) */
function bangkokMonthStart(year: number, month: number): Date {
  return new Date(Date.UTC(year, month, 1) - BANGKOK_OFFSET_MS);
}

function quotaAlertLevel(
  percent: number,
  unlimited: boolean
): 'normal' | 'warning_80' | 'critical_90' | 'unlimited' {
  if (unlimited) return 'unlimited';
  if (percent >= 90) return 'critical_90';
  if (percent >= 80) return 'warning_80';
  return 'normal';
}

export async function GET(request: NextRequest) {
  const { session, errorResponse } = await verifyApiAuth(request, [
    'system_admin',
    'super_admin',
    'admin',
  ]);
  if (errorResponse || !session) return errorResponse!;

  const db = supabaseAdmin || supabase;
  const { searchParams } = new URL(request.url);
  const requestedCompanyId = searchParams.get('company_id');
  const requestedMonth = searchParams.get('month'); // format: 'YYYY-MM'

  try {
    const isSysAdmin = isGlobalAdmin(session);
    // SECURITY: non-global admins can never choose "all" or another company here;
    // getCompanyContext already validates ?company_id against their own companies.
    const activeCompanyId = isSysAdmin
      ? requestedCompanyId || getCompanyContext(request, session) || 'all'
      : (getCompanyContext(request, session) as string);
    const scopedCompanyIds = isSysAdmin ? null : getScopedCompanyIds(session);

    // 1. Fetch companies with the package columns the bot enforces
    let companiesQuery = db.from('companies').select(`id, name, domain, ${PACKAGE_COLUMNS}, created_at`).order('name', { ascending: true });
    if (scopedCompanyIds) {
      companiesQuery = companiesQuery.in('id', scopedCompanyIds);
    }
    const { data: companiesData, error: companiesErr } = await companiesQuery;
    if (companiesErr) throw companiesErr;
    const companies = companiesData || [];

    // Target company: always one company, so the usage and the quota shown belong to the same company.
    // (With "all companies" in the header it falls back to the first one; the overview table covers the rest.)
    const targetCompany = companies.find((c: any) => c.id === activeCompanyId) || companies[0] || {
      id: 'default',
      name: 'บริษัทผู้ใช้งาน',
    };

    // Chat count for one company in [from, to). Like the bot, chats refused for a full quota don't count.
    const countChats = async (companyId: string, from: Date, to: Date): Promise<number> => {
      const { count, error } = await db
        .from('chats')
        .select('id', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .neq('status', 'quota_exceeded')
        .gte('created_at', from.toISOString())
        .lt('created_at', to.toISOString());
      if (error) throw error;
      return count ?? 0;
    };

    // 2. Month window in Thailand time: quotas reset on the 1st at 00:00 Bangkok,
    // whatever time zone the server runs in (Vercel runs in UTC)
    const nowBkk = toBangkok(new Date());
    let year = nowBkk.getUTCFullYear();
    let month = nowBkk.getUTCMonth(); // 0-indexed
    if (requestedMonth && /^\d{4}-\d{2}$/.test(requestedMonth)) {
      const [y, m] = requestedMonth.split('-').map(Number);
      if (m >= 1 && m <= 12) {
        year = y;
        month = m - 1;
      }
    }

    const startOfMonth = bangkokMonthStart(year, month);
    const startOfNextMonth = bangkokMonthStart(year, month + 1);
    const totalDaysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const isCurrentMonth = nowBkk.getUTCFullYear() === year && nowBkk.getUTCMonth() === month;
    const isFutureMonth = startOfMonth.getTime() > Date.now();
    const today = nowBkk.getUTCDate();
    const daysElapsed = isCurrentMonth ? today : isFutureMonth ? 0 : totalDaysInMonth;
    const daysRemaining = isCurrentMonth ? totalDaysInMonth - today : isFutureMonth ? totalDaysInMonth : 0;

    // 3. The target company's chats this month, paged (Supabase returns at most 1,000 rows per call)
    const targetChats: { created_at: string }[] = [];
    if (targetCompany.id !== 'default') {
      for (let from = 0; ; from += PAGE_SIZE) {
        const { data: page, error } = await db
          .from('chats')
          .select('created_at')
          .eq('company_id', targetCompany.id)
          .neq('status', 'quota_exceeded')
          .gte('created_at', startOfMonth.toISOString())
          .lt('created_at', startOfNextMonth.toISOString())
          .order('created_at', { ascending: true })
          .range(from, from + PAGE_SIZE - 1);
        if (error) throw error;
        targetChats.push(...(page || []));
        if (!page || page.length < PAGE_SIZE) break;
      }
    }

    // 4. Detailed metrics for the target company
    const usedMessages = targetChats.length;
    const monthlyQuota = resolveCompanyQuota(targetCompany);
    const isUnlimited = monthlyQuota === -1 || monthlyQuota >= 999999999;
    const percentUsed = isUnlimited ? 0 : Number(((usedMessages / monthlyQuota) * 100).toFixed(1));
    const alertLevel = quotaAlertLevel(percentUsed, isUnlimited);

    // Token Estimation (Average ~220 tokens per customer chat without fetching heavy conversation text)
    const tokensEstimated = Math.round(usedMessages * 220);

    // Pace and Forecast
    const dailyAverage = Math.round(usedMessages / Math.max(1, daysElapsed));
    const projectedMonthEnd = Math.round(dailyAverage * totalDaysInMonth);

    // 5. Daily and hourly breakdown, in Thailand time
    const dailyCountsMap = new Map<number, number>();
    const peakHoursMap = new Map<number, number>();
    targetChats.forEach((c) => {
      if (!c.created_at) return;
      const d = toBangkok(new Date(c.created_at));
      dailyCountsMap.set(d.getUTCDate(), (dailyCountsMap.get(d.getUTCDate()) || 0) + 1);
      peakHoursMap.set(d.getUTCHours(), (peakHoursMap.get(d.getUTCHours()) || 0) + 1);
    });

    const dailyBenchmark = isUnlimited ? 0 : Math.round(monthlyQuota / totalDaysInMonth);
    const dailyChart = [];
    for (let day = 1; day <= daysElapsed; day++) {
      dailyChart.push({
        day: `${day}`,
        date: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        count: dailyCountsMap.get(day) || 0,
        benchmark: dailyBenchmark,
      });
    }

    const peakHours = [];
    for (let h = 0; h < 24; h++) {
      peakHours.push({
        hour: `${String(h).padStart(2, '0')}:00`,
        count: peakHoursMap.get(h) || 0,
      });
    }

    // 6. The last 4 months, counted from real chats. Past months use today's quota
    // (quota history is not stored). Months before the company existed are left out.
    const companyCreatedAt = (targetCompany as { created_at?: string }).created_at
      ? new Date((targetCompany as { created_at?: string }).created_at as string).getTime()
      : 0;
    const history = (
      await Promise.all(
        [0, 1, 2, 3].map(async (i) => {
          const from = bangkokMonthStart(year, month - i);
          const to = bangkokMonthStart(year, month - i + 1);
          if (i > 0 && (to.getTime() <= companyCreatedAt || targetCompany.id === 'default')) return null;
          const used = i === 0 ? usedMessages : await countChats(targetCompany.id, from, to);
          const percent = isUnlimited ? 0 : Number(((used / monthlyQuota) * 100).toFixed(1));
          const level = quotaAlertLevel(percent, isUnlimited);
          const monthStartUtc = new Date(Date.UTC(year, month - i, 1));
          return {
            month: `${monthStartUtc.getUTCFullYear()}-${String(monthStartUtc.getUTCMonth() + 1).padStart(2, '0')}`,
            label: monthStartUtc.toLocaleDateString('th-TH', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
            quota: monthlyQuota,
            used,
            percent,
            status: level === 'critical_90' ? 'critical' : level === 'warning_80' ? 'warning' : level,
            is_unlimited: isUnlimited,
          };
        })
      )
    ).filter((h) => h !== null);

    // 7. All Companies Overview (System Admin only)
    const allCompaniesOverview = isSysAdmin
      ? await Promise.all(
          companies.map(async (comp: any) => {
            const cUsed = await countChats(comp.id, startOfMonth, startOfNextMonth);
            const cQuota = resolveCompanyQuota(comp);
            const isCUnlimited = cQuota === -1 || cQuota >= 999999999;
            const cPercent = isCUnlimited ? 0 : Number(((cUsed / cQuota) * 100).toFixed(1));
            return {
              id: comp.id,
              name: comp.name,
              monthly_quota: cQuota,
              used_messages: cUsed,
              percent_used: cPercent,
              status: quotaAlertLevel(cPercent, isCUnlimited),
              is_unlimited: isCUnlimited,
            };
          })
        )
      : [];

    return NextResponse.json({
      success: true,
      targetCompany: {
        id: targetCompany.id,
        name: targetCompany.name,
      },
      monthlyQuota,
      isUnlimited,
      usedMessages,
      percentUsed,
      alertLevel,
      tokensEstimated,
      dailyAverage,
      projectedMonthEnd,
      daysElapsed,
      daysRemaining,
      totalDaysInMonth,
      currentMonthLabel: new Date(Date.UTC(year, month, 1)).toLocaleDateString('th-TH', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }),
      dailyChart,
      peakHours,
      history,
      allCompaniesOverview,
      companies,
      isSystemAdmin: isSysAdmin,
    });
  } catch (err: any) {
    console.error('[API /api/usage-quotas GET] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

// PATCH /api/usage-quotas
// Update monthly quota for a company (System Admin only)
export async function PATCH(request: NextRequest) {
  const { session, errorResponse } = await verifyApiAuth(request, [
    'system_admin',
    'super_admin',
  ]);
  if (errorResponse || !session) return errorResponse!;

  const db = supabaseAdmin || supabase;

  try {
    const body = await request.json();
    const { company_id, monthly_quota } = body;

    const quotaNum = Number(monthly_quota);
    if (!company_id || !Number.isInteger(quotaNum) || (quotaNum < 1000 && quotaNum !== -1)) {
      return NextResponse.json(
        { error: 'กรุณาระบุโควต้าที่ถูกต้องเป็นจำนวนเต็มอย่างน้อย 1,000 หรือเลือก -1 สำหรับไม่จำกัด' },
        { status: 400 }
      );
    }

    const { data: company, error: readErr } = await db
      .from('companies')
      .select(`id, ${PACKAGE_COLUMNS}`)
      .eq('id', company_id)
      .maybeSingle();
    if (readErr) throw readErr;
    if (!company) return NextResponse.json({ error: 'ไม่พบบริษัทนี้' }, { status: 404 });

    const previousQuota = resolveCompanyQuota(company);
    if (previousQuota === quotaNum) {
      // Nothing to change; writing would reset a Telegram group limit that was set by hand
      return NextResponse.json({
        success: true,
        message: 'โควต้าเท่าเดิม ไม่มีการเปลี่ยนแปลง',
        quota: quotaNum,
        is_unlimited: quotaNum === -1,
      });
    }

    const { error: updateErr } = await db
      .from('companies')
      .update(packageFieldsFromQuota(quotaNum))
      .eq('id', company_id);
    if (updateErr) throw updateErr;

    // Audit log
    try {
      await db.from('activity_logs').insert([
        {
          company_id,
          user_id: session.id,
          user_name: session.name || 'Admin',
          action_type: 'UPDATE_COMPANY_QUOTA',
          details: { company_id, previous_quota: previousQuota, new_quota: quotaNum, is_unlimited: quotaNum === -1 },
          created_at: new Date().toISOString(),
        },
      ]);
    } catch {}

    const successMessage = quotaNum === -1
      ? 'ปรับโควต้าของบริษัทเป็น "ไม่จำกัดจำนวนแชต (Custom)" เรียบร้อยแล้ว'
      : `ปรับโควต้าของบริษัทเป็น ${quotaNum.toLocaleString()} แชต/เดือน เรียบร้อยแล้ว`;

    return NextResponse.json({
      success: true,
      message: successMessage,
      quota: quotaNum,
      is_unlimited: quotaNum === -1,
    });
  } catch (err: any) {
    console.error('[API /api/usage-quotas PATCH] Error:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}