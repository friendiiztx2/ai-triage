import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { verifyApiAuth, type UserSession } from '@/lib/auth';

/**
 * Action types written by the company admin routes. /api/audit-logs refuses them,
 * so nobody can forge a record of a secret change, a suspension or a deletion of customer data.
 */
export const COMPANY_ADMIN_ACTION_TYPES = ['ROTATE_COMPANY_SECRET', 'SUSPEND_COMPANY', 'ACTIVATE_COMPANY', 'ERASE_CUSTOMER'] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** verifyApiAuth lets super_admin through every role list, so check system_admin here. */
export async function requireSystemAdmin(
  request: NextRequest,
  forbiddenMessage = 'เฉพาะ System Admin เท่านั้นที่จัดการบริษัทได้'
): Promise<{ session: UserSession; errorResponse: null } | { session: null; errorResponse: NextResponse }> {
  const { session, errorResponse } = await verifyApiAuth(request);
  if (errorResponse || !session) return { session: null, errorResponse: errorResponse! };
  if (session.role !== 'system_admin') {
    return {
      session: null,
      errorResponse: NextResponse.json({ error: forbiddenMessage }, { status: 403 }),
    };
  }
  return { session, errorResponse: null };
}

/** Records the action. Returns false when it could not be saved. Never pass a secret in `info`. */
export async function logCompanyAction(
  session: UserSession,
  companyId: string | null,
  action: (typeof COMPANY_ADMIN_ACTION_TYPES)[number],
  info: string
): Promise<boolean> {
  const { error } = await (supabaseAdmin || supabase).from('activity_logs').insert([
    {
      company_id: companyId,
      user_id: UUID.test(session.id) ? session.id : null,
      user_name: session.name || session.email || 'System Admin',
      action_type: action,
      details: { info },
      created_at: new Date().toISOString(),
    },
  ]);
  if (error) console.warn(`[${action}] activity log failed:`, error.message);
  return !error;
}
