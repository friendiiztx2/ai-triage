import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { PRIVATE_NO_STORE } from '@/lib/auth';
import { requireSystemAdmin, logCompanyAction } from '@/lib/companyAdmin';
import { clearChatsCache } from '@/lib/serverCache';
import { erasureReference, eraseCustomer, findCustomer, previewErasure } from '@/lib/customerErasure';

const FORBIDDEN = 'เฉพาะ System Admin เท่านั้นที่ลบข้อมูลลูกค้าได้';
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: PRIVATE_NO_STORE });

/** GET /api/customers/[id]/erase: what would be deleted, per company. Deletes nothing. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { errorResponse } = await requireSystemAdmin(request, FORBIDDEN);
  if (errorResponse) return errorResponse;
  try {
    const found = await findCustomer((await params).id);
    if (!found) return fail('ไม่พบข้อมูลของลูกค้ารายนี้', 404);

    const ids = found.companyIds.filter(Boolean) as string[];
    const { data: companies, error } = ids.length
      ? await (supabaseAdmin || supabase).from('companies').select('id, name').in('id', ids)
      : { data: [], error: null };
    if (error) throw error;
    const names = new Map((companies || []).map((company: any) => [company.id, company.name]));

    const targets = [];
    for (const companyId of found.companyIds) {
      targets.push({
        company_id: companyId,
        company_name: companyId ? names.get(companyId) || companyId : null,
        ...(await previewErasure(found.customer, companyId)),
      });
    }
    return NextResponse.json({ reference: erasureReference(found.customer.id), targets }, { headers: PRIVATE_NO_STORE });
  } catch (err: any) {
    console.error('[erase customer] Preview failed:', err?.message);
    return fail('ตรวจรายการที่จะลบไม่สำเร็จ กรุณาลองใหม่', 500);
  }
}

/**
 * POST /api/customers/[id]/erase with { company_id, expected_chats, confirm: true }.
 * Permanent. expected_chats is the number shown in the preview: if it changed, nothing is deleted.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, errorResponse } = await requireSystemAdmin(request, FORBIDDEN);
  if (errorResponse) return errorResponse;

  const body = await request.json().catch(() => null);
  const companyId = body?.company_id ?? null;
  if (body?.confirm !== true || !Number.isInteger(body?.expected_chats) || (companyId !== null && typeof companyId !== 'string')) {
    return fail('ข้อมูลยืนยันการลบไม่ครบ', 400);
  }
  try {
    const found = await findCustomer((await params).id);
    if (!found || !found.companyIds.includes(companyId)) return fail('ไม่พบข้อมูลของลูกค้ารายนี้ในบริษัทนี้', 404);

    const result = await eraseCustomer(found.customer, companyId, body.expected_chats);
    clearChatsCache();
    if (!result) return fail('จำนวนแชทเปลี่ยนไปจากที่แสดง ยังไม่ได้ลบอะไร กรุณาตรวจรายการอีกครั้ง', 409);

    const reference = erasureReference(found.customer.id);
    const summary = Object.entries(result.counts).map(([table, n]) => `${table} ${n}`).join(', ') || '-';
    const logged = await logCompanyAction(session, companyId, 'ERASE_CUSTOMER', `ลบข้อมูลลูกค้าตามคำขอ อ้างอิง ${reference} (${summary})`);
    return NextResponse.json({ counts: result.counts, reference, logged }, { headers: PRIVATE_NO_STORE });
  } catch (err: any) {
    clearChatsCache();
    console.error('[erase customer] Delete failed:', err?.message);
    return fail('ลบไม่ครบ อาจลบไปแล้วบางส่วน กรุณากดลบอีกครั้งเพื่อลบส่วนที่เหลือ', 500);
  }
}
