/**
 * Action types that record a company's quota changes in activity_logs.
 * Only trusted server routes (usage-quotas PATCH, companies/register) may write these;
 * /api/audit-logs refuses them so users can't forge the history.
 */
export const QUOTA_ACTION_TYPES = ['UPDATE_COMPANY_QUOTA', 'CREATE_COMPANY_ONBOARDING'] as const;

export function getPackageInfoFromQuota(quota: number): {
  id: 'starter' | 'pro' | 'enterprise' | 'custom';
  name: string;
  badgeText: string;
  priceText: string;
  quota: number;
  isUnlimited: boolean;
} {
  if (quota === -1 || quota >= 999999999) {
    return {
      id: 'custom',
      name: 'Custom',
      badgeText: 'Custom (ไม่จำกัด)',
      priceText: 'ตามตกลง',
      quota: -1,
      isUnlimited: true,
    };
  }
  if (quota === 20000) {
    return {
      id: 'starter',
      name: 'Starter',
      badgeText: 'Starter (20,000)',
      priceText: '฿8,000/ด.',
      quota: 20000,
      isUnlimited: false,
    };
  }
  if (quota === 50000) {
    return {
      id: 'pro',
      name: 'Pro',
      badgeText: 'Pro (50,000)',
      priceText: '฿15,000/ด.',
      quota: 50000,
      isUnlimited: false,
    };
  }
  if (quota === 120000) {
    return {
      id: 'enterprise',
      name: 'Enterprise',
      badgeText: 'Enterprise (120,000)',
      priceText: '฿28,000/ด.',
      quota: 120000,
      isUnlimited: false,
    };
  }
  return {
    id: 'custom',
    name: 'Custom',
    badgeText: `Custom (${quota.toLocaleString()})`,
    priceText: 'ตามตกลง',
    quota,
    isUnlimited: false,
  };
}

/** companies columns that decide the quota. The bot enforces these same columns, so read and write nothing else. */
export const PACKAGE_COLUMNS = 'package_tier, custom_quota';

const TIER_QUOTAS: Record<string, number> = { starter: 20000, pro: 50000, enterprise: 120000, custom: -1 };
const TIER_TELEGRAM_GROUPS: Record<string, number | null> = { starter: 0, pro: 1, enterprise: 3, custom: null };

/** Monthly quota of a company, by the same rules as the bot's checkCompanyQuota (-1 = unlimited) */
export function resolveCompanyQuota(company: {
  package_tier?: string | null;
  custom_quota?: number | null;
}): number {
  if (company.custom_quota !== null && company.custom_quota !== undefined) {
    const custom = Number(company.custom_quota);
    return custom > 0 ? custom : -1;
  }
  return TIER_QUOTAS[(company.package_tier || 'starter').toLowerCase()] ?? TIER_QUOTAS.starter;
}

/** The companies columns to save for a chosen quota. A number that is not a standard package is saved as Custom. */
export function packageFieldsFromQuota(quota: number) {
  const pkg = getPackageInfoFromQuota(quota);
  return {
    package_tier: pkg.id,
    custom_quota: pkg.id === 'custom' && !pkg.isUnlimited ? quota : null,
    telegram_group_limit: TIER_TELEGRAM_GROUPS[pkg.id],
  };
}
