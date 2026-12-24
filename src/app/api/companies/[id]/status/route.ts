import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { PRIVATE_NO_STORE } from '@/lib/auth';
import { requireSystemAdmin, logCompanyAction } from '@/lib/companyAdmin';

/**
 * PATCH /api/companies/[id]/status with { status: 'active' | 'suspended' }.
 * The bot reads package_status on every request and refuses new chats of a suspended company with 429.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, errorResponse } = await requireSystemAdmin(request);
  if (errorResponse) return errorResponse;

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const status = body?.status;
  if (status !== 'active' && status !== 'suspended') {
    return NextResponse.json({ error: 'สถานะต้องเป็น active หรือ suspended' }, { status: 400 });
  }

  const { data: company, error } = await (supabaseAdmin || supabase)
    .from('companies')
    .update({ package_status: status })
    .eq('id', id)
    .select('id, name, package_status')
    .maybeSingle();

  if (error) {
    console.error('[company status] Update failed:', error.message);
    return NextResponse.json({ error: 'เปลี่ยนสถานะบริษัทไม่สำเร็จ กรุณาลองใหม่' }, { status: 500 });
  }
  if (!company) return NextResponse.json({ error: 'ไม่พบบริษัทนี้' }, { status: 404 });

  const logged = await logCompanyAction(
    session,
    id,
    status === 'suspended' ? 'SUSPEND_COMPANY' : 'ACTIVATE_COMPANY',
    `${status === 'suspended' ? 'ระงับ' : 'เปิดใช้งาน'}บริษัท ${company.name}`
  );
  return NextResponse.json({ ...company, logged }, { headers: PRIVATE_NO_STORE });
}
