/**
 * The packages Sift AI sells: the only place in the Back Office with prices and quotas.
 * Keep in step with PACKAGE_CONFIG in the bot's src/quotaService.js, which enforces the quota.
 */
export type PackageId = 'starter' | 'pro' | 'enterprise' | 'custom';

export interface SiftPackage {
  id: PackageId;
  name: string;
  /** Conversations per month, -1 = unlimited */
  quota: number;
  /** Baht per month, null = agreed with sales */
  priceThb: number | null;
  /** Telegram groups that may ask the bot, null = unlimited */
  telegramGroups: number | null;
  popular?: boolean;
}

export const PACKAGES: SiftPackage[] = [
  { id: 'starter', name: 'Starter', quota: 20000, priceThb: 8000, telegramGroups: 0 },
  { id: 'pro', name: 'Pro', quota: 50000, priceThb: 15000, telegramGroups: 1, popular: true },
  { id: 'enterprise', name: 'Enterprise', quota: 120000, priceThb: 28000, telegramGroups: 3 },
  { id: 'custom', name: 'Custom', quota: -1, priceThb: null, telegramGroups: null },
];

export function packagePriceLabel(pkg: SiftPackage): string {
  return pkg.priceThb === null ? 'ราคาตามตกลง' : `฿${pkg.priceThb.toLocaleString('en-US')} / เดือน`;
}

/** What one unit of quota is. The bot counts rows of `chats`, and starts a new row after the room has been quiet. */
export const QUOTA_UNIT_TEXT = {
  th: '1 โควต้า = 1 รอบสนทนา ไม่ใช่ 1 ข้อความ ลูกค้าคุยต่อเนื่องกี่ข้อความก็นับ 1 ถ้าห้องแชตเงียบไปแล้วมีข้อความใหม่ จะนับเป็นรอบใหม่',
  en: '1 quota = 1 conversation round, not 1 message. A continuous chat counts once however long it is. New messages after the room has gone quiet start a new round.',
};
