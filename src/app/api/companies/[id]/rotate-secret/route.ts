import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { PRIVATE_NO_STORE } from '@/lib/auth';
import { requireSystemAdmin, logCompanyAction } from '@/lib/companyAdmin';

/** POST /api/companies/[id]/rotate-secret: replaces the Client Secret. The old one stops working at once. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, errorResponse } = await requireSystemAdmin(request);
  if (errorResponse) return errorResponse;

  const { id } = await params;
  const { data: company, error } = await (supabaseAdmin || supabase)
    .from('companies')
    .update({ client_secret: `sec_${crypto.randomBytes(16).toString('hex')}` })
    .eq('id', id)
    .select('id, name, client_id, client_secret')
    .maybeSingle();

  if (error) {
    console.error('[rotate-secret] Update failed:', error.message);
    return NextResponse.json({ error: 'เปลี่ยน Client Secret ไม่สำเร็จ ค่าเดิมยังใช้ได้ กรุณาลองใหม่' }, { status: 500 });
  }
  if (!company) return NextResponse.json({ error: 'ไม่พบบริษัทนี้' }, { status: 404 });

  const logged = await logCompanyAction(session, id, 'ROTATE_COMPANY_SECRET', `เปลี่ยน Client Secret ของบริษัท ${company.name}`);
  return NextResponse.json({ ...company, logged }, { headers: PRIVATE_NO_STORE });
}
