/**
 * Customer names for display.
 *
 * Chat platforms often send only a customer id (e.g. "oneboxx-8e3caa01-91fe-…-1796039191164"),
 * and the bot then stores the name "Guest Customer (<id>)". Showing that whole id in the table
 * is unreadable, so such customers show as a short label: "ลูกค้า #8e3caa01".
 * The full id stays available as a tooltip / in the export.
 */

const PLACEHOLDER_NAME = /^guest customer\b/i;

/** A short, stable piece of a customer id: drops word prefixes like "oneboxx-cust-", keeps 8 characters */
export function shortCustomerId(id: string | null | undefined): string {
  const raw = (id || '').trim();
  if (!raw) return '';
  let rest = raw;
  // Strip letters-only segments ("oneboxx-", "cust-") while something is left after them
  for (let m = rest.match(/^[a-z_]+-(?=.)/i); m; m = rest.match(/^[a-z_]+-(?=.)/i)) {
    rest = rest.slice(m[0].length);
  }
  return rest.replace(/[^0-9a-z]/gi, '').slice(0, 8) || raw.slice(0, 8);
}

/** True when the stored name is only the bot's placeholder, not a real name */
export function isPlaceholderCustomerName(name: string | null | undefined): boolean {
  return !name || !name.trim() || PLACEHOLDER_NAME.test(name.trim());
}

export function customerDisplayName(
  name: string | null | undefined,
  customerId: string | null | undefined,
  chatId?: string | null,
  language: 'th' | 'en' = 'th'
): string {
  if (!isPlaceholderCustomerName(name)) return (name as string).trim();
  const short = shortCustomerId(customerId) || (chatId || '').slice(0, 8);
  const label = language === 'en' ? 'Customer' : 'ลูกค้า';
  return short ? `${label} #${short}` : label;
}
