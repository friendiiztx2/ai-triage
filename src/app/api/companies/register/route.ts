import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { verifyApiAuth } from '@/lib/auth';
import { hashPassword } from '@/lib/password';
import {
  setCompanyQuotaInMemory,
  getPackageInfoFromQuota,
} from '@/lib/companyQuotaStore';
import crypto from 'crypto';

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await verifyApiAuth(request, ['system_admin', 'super_admin']);
  if (errorResponse || !session) return errorResponse!;

  const db = supabaseAdmin || supabase;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const body = await request.json();
    const {
      name,
      domain,
      monthly_quota,
      package_name,
      admin_user,
      telegram_group,
    } = body;

    if (!name || !domain) {
      clearTimeout(timeoutId);
      return NextResponse.json({ error: 'กรุณาระบุชื่อบริษัทและโดเมนให้ครบถ้วน' }, { status: 400 });
    }

    const cleanName = name.trim();
    const cleanDomain = domain
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-_]/g, '');

    if (!cleanDomain) {
      clearTimeout(timeoutId);
      return NextResponse.json({ error: 'รูปแบบโดเมนไม่ถูกต้อง กรุณาใช้ตัวอักษรภาษาอังกฤษหรือตัวเลข' }, { status: 400 });
    }

    const warnings: string[] = [];

    // Check if admin email already exists BEFORE creating company (if admin_user is requested)
    if (admin_user && admin_user.email && admin_user.password) {
      const cleanEmail = admin_user.email.trim().toLowerCase();
      const { data: existingUser } = await db
        .from('users')
        .select('id')
        .eq('email', cleanEmail)
        .maybeSingle();

      if (existingUser) {
        clearTimeout(timeoutId);
        return NextResponse.json(
          { error: `ชื่อผู้ใช้/อีเมล "${cleanEmail}" มีอยู่ในระบบแล้ว กรุณาใช้ชื่ออื่น` },
          { status: 400 }
        );
      }
    }

    // 1. Generate Security Credentials & Company Record
    const newCompanyId = crypto.randomUUID();
    const generatedClientId = `cid_${cleanDomain.replace(/[^a-z0-9]/g, '')}_${crypto.randomBytes(4).toString('hex')}`;
    const generatedClientSecret = `sec_${crypto.randomBytes(16).toString('hex')}`;

    const resolvedQuota =
      monthly_quota !== undefined && !isNaN(Number(monthly_quota))
        ? Number(monthly_quota)
        : 50000;
    const pkgInfo = getPackageInfoFromQuota(resolvedQuota);
    const resolvedPackageName = package_name || pkgInfo.name;

    const newCompany = {
      id: newCompanyId,
      name: cleanName,
      domain: cleanDomain,
      client_id: generatedClientId,
      client_secret: generatedClientSecret,
      created_at: new Date().toISOString(),
    };

    const { data: companyData, error: companyErr } = await db
      .from('companies')
      .insert([newCompany])
      .select('id, name, domain, client_id, client_secret, created_at')
      .abortSignal(controller.signal);

    // If the company could not be saved, stop here. Never hand out credentials
    // (client_id / client_secret / admin login) for a company that doesn't exist in the database.
    if (companyErr) {
      clearTimeout(timeoutId);
      const errText = String(companyErr.message || '');
      if (errText.includes('exceed_egress_quota') || errText.includes('restricted')) {
        return NextResponse.json(
          { error: 'ฐานข้อมูล Supabase ติดโควต้าชั่วคราว ยังบันทึกบริษัทไม่ได้ กรุณาลองใหม่ภายหลัง' },
          { status: 503 }
        );
      }
      throw companyErr;
    }

    // Cache the quota for this server instance (the source of truth is the activity_logs entry below)
    setCompanyQuotaInMemory(newCompanyId, resolvedQuota);
    // The bot enforces the quota and Telegram group limit from package_tier / custom_quota /
    // telegram_group_limit, so save the chosen package there too (without it every new company is Starter).
    const tierGroupLimits: Record<string, number | null> = { starter: 0, pro: 1, enterprise: 3, custom: null };
    const isStandardTier = ['starter', 'pro', 'enterprise'].includes(pkgInfo.id) && resolvedQuota === pkgInfo.quota;
    const { error: packageErr } = await db
      .from('companies')
      .update({
        package_tier: isStandardTier ? pkgInfo.id : 'custom',
        custom_quota: isStandardTier || pkgInfo.isUnlimited ? null : resolvedQuota,
        telegram_group_limit: isStandardTier ? tierGroupLimits[pkgInfo.id] : null,
        package_status: 'active',
      })
      .eq('id', newCompanyId);
    if (packageErr) {
      warnings.push('บันทึกแพ็กเกจให้บอตไม่สำเร็จ บอตจะนับเป็น Starter จนกว่าจะแก้');
      console.warn('Package save warning:', packageErr.message);
    }

    // 2. Categories: copy the full set (with embeddings) from the template company, the oldest one,
    // the same source the bot clones from. Triage is tuned on this set; three generic categories
    // without embeddings classify poorly. Fall back to the generic three if the template can't be read.
    let copiedTemplate = false;
    const { data: templateCompany } = await db
      .from('companies')
      .select('id')
      .neq('id', newCompanyId)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (templateCompany) {
      const { data: templates } = await db
        .from('categories')
        .select('id, name, name_en, description, embedding')
        .eq('company_id', templateCompany.id);
      if (templates && templates.length > 0) {
        const rows = templates.map((cat) => {
          const rawId = cat.id.includes(':') ? cat.id.split(':').slice(1).join(':') : cat.id;
          return {
            id: `${newCompanyId}:${rawId}`,
            company_id: newCompanyId,
            name: cat.name,
            name_en: cat.name_en,
            description: cat.description,
            embedding: cat.embedding,
          };
        });
        const { error: copyErr } = await db.from('categories').upsert(rows);
        if (copyErr) console.warn('Template category copy warning:', copyErr.message);
        else copiedTemplate = true;
      }
    }

    const defaultCategories = [
      {
        id: `${cleanDomain}_general_inquiry`,
        company_id: newCompanyId,
        name: 'สอบถามข้อมูลทั่วไป',
        description: 'ลูกค้าสอบถามรายละเอียดสินค้า บริการ หรือโปรโมชั่นทั่วไป',
      },
      {
        id: `${cleanDomain}_technical_issue`,
        company_id: newCompanyId,
        name: 'แจ้งปัญหาการใช้งาน / ระบบขัดข้อง',
        description: 'ลูกค้าแจ้งปัญหาระบบล่ม เข้าใช้งานไม่ได้ หรือพบข้อผิดพลาดทางเทคนิค',
      },
      {
        id: `${cleanDomain}_billing_payment`,
        company_id: newCompanyId,
        name: 'การชำระเงิน / ธุรกรรมทางการเงิน',
        description: 'ปัญหาการโอนเงิน ยอดเงินไม่เข้า ขอใบเสร็จ หรือตรวจสอบสถานะการชำระเงิน',
      },
    ];

    if (!copiedTemplate) {
      warnings.push('คัดลอกหมวดปัญหาชุดหลักไม่สำเร็จ ใช้หมวดพื้นฐาน 3 หมวดแทน');
      const { error: seedErr } = await db.from('categories').insert(defaultCategories);
      if (seedErr) console.warn('Initial category seed warning:', seedErr.message);
    }

    let createdAdminInfo: { name: string; email: string; password: string; role: string } | null = null;
    let boundTelegramInfo: { group_name: string; chat_id: string } | null = null;

    // 3. Provision Initial Company Admin User (if requested)
    if (admin_user && admin_user.email && admin_user.password) {
      try {
        const cleanEmail = admin_user.email.trim().toLowerCase();
        const cleanAdminName = (admin_user.name || `Admin (${cleanName})`).trim();
        const plainPassword = admin_user.password.trim();
        const adminRole = admin_user.role === 'staff' ? 'staff' : 'admin';

        const hashedPassword = await hashPassword(plainPassword);
        const newUserRecord = {
          id: crypto.randomUUID(),
          email: cleanEmail,
          name: cleanAdminName,
          role: adminRole,
          company_id: newCompanyId,
          password: hashedPassword,
          permissions: ['view_dashboard', 'view_chats', 'manage_categories', 'manage_users', 'export_csv'],
          created_at: new Date().toISOString(),
        };

        const { error: userErr } = await db.from('users').insert([newUserRecord]);
        createdAdminInfo = {
          name: cleanAdminName,
          email: cleanEmail,
          password: plainPassword,
          role: adminRole,
        };
        if (userErr && !String(userErr.message || '').includes('exceed_egress_quota')) {
          warnings.push(`ไม่สามารถสร้างบัญชีแอดมินได้: ${userErr.message}`);
        }
      } catch (uErr: any) {
        warnings.push(`เกิดข้อผิดพลาดในการสร้างแอดมิน: ${uErr.message}`);
      }
    }

    // 4. Bind Initial Telegram Group (if requested)
    if (telegram_group && telegram_group.chat_id && String(telegram_group.chat_id).trim()) {
      try {
        const cleanChatId = String(telegram_group.chat_id).trim();
        const cleanGroupName = (
          telegram_group.group_name || `${cleanName} - AI Alert Group`
        ).trim();

        boundTelegramInfo = { group_name: cleanGroupName, chat_id: cleanChatId };

        const { data: existingGroup } = await db
          .from('telegram_groups')
          .select('*')
          .eq('chat_id', cleanChatId)
          .maybeSingle();

        if (existingGroup) {
          const { error: tgUpdateErr } = await db
            .from('telegram_groups')
            .update({
              company_id: newCompanyId,
              is_active: true,
              group_name: cleanGroupName,
            })
            .eq('chat_id', cleanChatId);

          if (tgUpdateErr && !String(tgUpdateErr.message || '').includes('exceed_egress_quota')) {
            warnings.push(`ไม่สามารถผูกกลุ่ม Telegram ได้: ${tgUpdateErr.message}`);
          }
        } else {
          const { error: tgInsertErr } = await db.from('telegram_groups').insert([
            {
              chat_id: cleanChatId,
              group_name: cleanGroupName,
              company_id: newCompanyId,
              is_active: true,
              created_at: new Date().toISOString(),
            },
          ]);

          if (tgInsertErr && !String(tgInsertErr.message || '').includes('exceed_egress_quota')) {
            warnings.push(`ไม่สามารถสร้างกลุ่ม Telegram ได้: ${tgInsertErr.message}`);
          }
        }
      } catch (tgErr: any) {
        warnings.push(`เกิดข้อผิดพลาดในการผูกกลุ่ม Telegram: ${tgErr.message}`);
      }
    }

    // 5. Persist onboarding & quota in activity_logs so quota persists across serverless restarts
    try {
      await db.from('activity_logs').insert([
        {
          company_id: newCompanyId,
          user_id: session.id,
          user_name: session.name || 'System Admin',
          action_type: 'CREATE_COMPANY_ONBOARDING',
          details: {
            company_id: newCompanyId,
            company_name: cleanName,
            domain: cleanDomain,
            package_name: resolvedPackageName,
            new_quota: resolvedQuota,
            monthly_quota: resolvedQuota,
            is_unlimited: resolvedQuota === -1,
            admin_created: Boolean(createdAdminInfo),
            admin_email: createdAdminInfo?.email || null,
            telegram_bound: Boolean(boundTelegramInfo),
            telegram_chat_id: boundTelegramInfo?.chat_id || null,
          },
          created_at: new Date().toISOString(),
        },
      ]);
    } catch {}

    clearTimeout(timeoutId);

    const baseCompany = companyData?.[0] || newCompany;
    return NextResponse.json({
      ...baseCompany,
      monthly_quota: resolvedQuota,
      package_name: resolvedPackageName,
      package_badge: pkgInfo.badgeText,
      is_unlimited: pkgInfo.isUnlimited,
      admin_created: Boolean(createdAdminInfo),
      admin_user: createdAdminInfo,
      telegram_bound: Boolean(boundTelegramInfo),
      telegram_group: boundTelegramInfo,
      warnings,
    });
  } catch (err: any) {
    clearTimeout(timeoutId);
    const errMsg = err.name === 'AbortError' ? 'Supabase connection timed out (30s)' : err.message;
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }
}
