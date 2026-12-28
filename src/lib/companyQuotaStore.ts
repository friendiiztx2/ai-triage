import { PACKAGES, type PackageId } from '@/lib/packages';

/**
 * Action types that record a company's quota changes in activity_logs.
 * Only trusted server routes (usage-quotas PATCH, companies/register) may write these;
 * /api/audit-logs refuses them so users can't forge the history.
 */
export const QUOTA_ACTION_TYPES = ['UPDATE_COMPANY_QUOTA', 'CREATE_COMPANY_ONBOARDING'] as const;

export function getPackageInfoFromQuota(quota: number): {
  id: PackageId;
  name: string;
  badgeText: string;
  quota: number;
  isUnlimited: boolean;
} {
  if (quota === -1 || quota >= 999999999) {
    return { id: 'custom', name: 'Custom', badgeText: 'Custom (ไม่จำกัด)', quota: -1, isUnlimited: true };
  }
  const { id, name } = PACKAGES.find((pkg) => pkg.quota === quota) || { id: 'custom' as const, name: 'Custom' };
  return { id, name, badgeText: `${name} (${quota.toLocaleString()})`, quota, isUnlimited: false };
}

/** companies columns that decide the quota. The bot enforces these same columns, so read and write nothing else. */
export const PACKAGE_COLUMNS = 'package_tier, custom_quota';

/** Monthly quota of a company, by the same rules as the bot's checkCompanyQuota (-1 = unlimited) */
export function resolveCompanyQuota(company: {
  package_tier?: string | null;
  custom_quota?: number | null;
}): number {
  if (company.custom_quota !== null && company.custom_quota !== undefined) {
    const custom = Number(company.custom_quota);
    return custom > 0 ? custom : -1;
  }
  const tier = (company.package_tier || 'starter').toLowerCase();
  return (PACKAGES.find((pkg) => pkg.id === tier) || PACKAGES[0]).quota;
}

/** The companies columns to save for a chosen quota. A number that is not a standard package is saved as Custom. */
export function packageFieldsFromQuota(quota: number) {
  const pkg = getPackageInfoFromQuota(quota);
  return {
    package_tier: pkg.id,
    custom_quota: pkg.id === 'custom' && !pkg.isUnlimited ? quota : null,
    telegram_group_limit: PACKAGES.find((item) => item.id === pkg.id)!.telegramGroups,
  };
}
