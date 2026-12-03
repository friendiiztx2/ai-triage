import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Edit2, Trash2, Eye, EyeOff, Building } from 'lucide-react';
import { getPermissionLabel, normalizePermissions } from '@/lib/permissions';
import UserInlineEditForm from './UserInlineEditForm';

export interface UserTableRowProps {
  user: any;
  userProfile: any;
  companies: any[];
  isPatchActive: boolean;
  isPasswordVisible: boolean;
  language?: 'th' | 'en';
  onTogglePatch: (user: any) => void;
  onDelete: (user: any) => void;
  onTogglePassword: (userId: string) => void;
  onSavePatch: (updatedData: any) => Promise<boolean>;
  onCancelPatch: () => void;
}

export default function UserTableRow({
  user,
  userProfile,
  companies,
  isPatchActive,
  isPasswordVisible,
  language = 'th',
  onTogglePatch,
  onDelete,
  onTogglePassword,
  onSavePatch,
  onCancelPatch,
}: UserTableRowProps) {
  const userPerms = normalizePermissions(user.permissions);

  // Esc closes the edit popup
  useEffect(() => {
    if (!isPatchActive) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancelPatch(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPatchActive, onCancelPatch]);
  // Resolve company label
  const getCompanyLabel = () => {
    if (user.role === 'system_admin') {
      return language === 'th' ? 'ดูแลระบบทั้งหมด' : 'All Companies (Global)';
    }
    if (user.company_name) return user.company_name;
    const found = companies.find((c) => c.id === user.company_id);
    if (found) return found.name;
    return language === 'th' ? 'ไม่ระบุสังกัด' : 'Unassigned';
  };

  // Google-inspired deterministic avatar background color
  const getGoogleAvatarColor = (str: string) => {
    const palette = [
      'bg-brand-600 text-white', // Google Blue
      'bg-[#00796b] text-white', // Google Teal
      'bg-[#188038] text-white', // Google Green
      'bg-[#8e24aa] text-white', // Google Purple
      'bg-[#e65100] text-white', // Google Deep Orange
      'bg-[#0b57d0] text-white', // Google Dark Blue
      'bg-rose-600 text-white', // Google Red
    ];
    let hash = 0;
    const key = str || 'Admin';
    for (let i = 0; i < key.length; i++) {
      hash = key.charCodeAt(i) + ((hash << 5) - hash);
    }
    return palette[Math.abs(hash) % palette.length];
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'system_admin':
        return (
          <span className="inline-flex items-center text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded-lg font-medium bg-brand-50 text-brand-600 border border-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:border-brand-800">
            system_admin
          </span>
        );
      case 'super_admin':
        return (
          <span className="inline-flex items-center text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded-lg font-medium bg-purple-50 text-purple-600 border border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800">
            super_admin
          </span>
        );
      case 'admin':
        return (
          <span className="inline-flex items-center text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded-lg font-medium bg-[#e0f2f1] text-[#00695c] border border-[#b2dfdb] dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800">
            admin
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded-lg font-medium bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700">
            {role || 'agent'}
          </span>
        );
    }
  };

  const initial = (user.name || user.email || 'U').charAt(0).toUpperCase();
  const avatarBg = getGoogleAvatarColor(user.name || user.email || 'U');

  return (
    <React.Fragment>
      <tr className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-[background-color] duration-150 text-xs">
        {/* User Identity */}
        <td className="px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className={`w-7 h-7 rounded-full ${avatarBg} flex items-center justify-center font-mono font-semibold text-xs shrink-0 shadow-2xs`}>
              {initial}
            </div>
            <div className="min-w-0">
              <span className="font-medium text-neutral-900 dark:text-neutral-100 block truncate">
                {user.name}
              </span>
              <span className="text-xs font-mono text-neutral-400 block truncate">
                {user.email}
              </span>
            </div>
          </div>
        </td>

        {/* Company */}
        <td className="px-4 py-3">
          <div className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400">
            <Building size={12} className="text-neutral-400 shrink-0" />
            <span className="truncate max-w-[150px]">{getCompanyLabel()}</span>
          </div>
        </td>

        {/* Role */}
        <td className="px-4 py-3 whitespace-nowrap">
          {getRoleBadge(user.role)}
        </td>

        {/* Permissions */}
        <td className="px-4 py-3">
          <div className="flex flex-wrap items-center gap-1 max-w-[200px]">
            {userPerms.length > 0 ? (
              <>
                {userPerms.slice(0, 2).map((perm: string) => (
                  <span
                    key={perm}
                    className="text-xs font-mono px-1.5 py-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200/60 dark:border-neutral-700/60"
                  >
                    {getPermissionLabel(perm, true)}
                  </span>
                ))}
                {userPerms.length > 2 && (
                  <span className="text-xs font-mono px-1.5 py-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                    +{userPerms.length - 2}
                  </span>
                )}
              </>
            ) : (
              <span className="text-xs text-neutral-400 italic">
                {language === 'th' ? 'ไม่มีสิทธิ์พิเศษ' : 'Default access'}
              </span>
            )}
          </div>
        </td>

        {/* Password */}
        <td className="px-4 py-3 w-[170px] min-w-[170px] whitespace-nowrap">
          <div className="flex items-center gap-2 font-mono text-xs text-neutral-500 dark:text-neutral-400">
            <div className="w-[120px] shrink-0">
              {isPasswordVisible ? (
                user.password_status && user.password_status !== 'none' ? (
                  user.password_status === 'hashed' ? (
                    <span
                      className="inline-flex items-center gap-1 text-xs font-sans font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-lg border border-emerald-200/60 dark:border-emerald-800/50 cursor-help whitespace-nowrap"
                      title={language === 'th' ? 'รหัสผ่านถูกเข้ารหัสทางเดียว (Bcrypt) อย่างปลอดภัย หากต้องการเปลี่ยนรหัสผ่าน ให้กดปุ่มดินสอแก้ไข' : 'Secured with one-way Bcrypt hash. Click edit to change password.'}
                    >
                      <span>🔒 {language === 'th' ? 'เข้ารหัสแล้ว' : 'Encrypted'}</span>
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 text-xs font-sans font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-lg border border-amber-200/60 dark:border-amber-800/50 cursor-help whitespace-nowrap"
                      title={language === 'th' ? 'รหัสผ่านรูปแบบเก่ายังไม่ถูกเข้ารหัส จะเข้ารหัสอัตโนมัติเมื่อผู้ใช้ล็อกอินครั้งถัดไป หรือกดดินสอเพื่อตั้งรหัสใหม่' : 'Legacy password not yet hashed. It will be hashed on next login, or click edit to reset it.'}
                    >
                      <span>⚠️ {language === 'th' ? 'รหัสแบบเก่า' : 'Legacy'}</span>
                    </span>
                  )
                ) : (
                  <span className="text-xs font-sans text-neutral-400 italic">
                    {language === 'th' ? '(ไม่ได้ตั้งรหัส)' : '(No password)'}
                  </span>
                )
              ) : (
                <span className="tracking-widest text-neutral-400 dark:text-neutral-500 select-none font-mono">••••••</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onTogglePassword(user.id)}
              className="p-1 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
              title={isPasswordVisible ? (language === 'th' ? 'ซ่อนรหัสผ่าน' : 'Hide password') : (language === 'th' ? 'แสดงรหัสผ่าน' : 'Show password')}
            >
              {isPasswordVisible ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
          </div>
        </td>

        {/* Actions */}
        <td className="px-4 py-3 text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1 justify-end">
            <button
              type="button"
              onClick={() => onTogglePatch(user)}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isPatchActive
                  ? 'bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-300'
                  : 'text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
              title="แก้ไขข้อมูล"
            >
              <Edit2 size={13} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(user)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-955/20 transition-colors cursor-pointer"
              title="ลบผู้ใช้งาน"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </td>
      </tr>

      {/* Edit form as a popup over the page, so the rows below stay in place */}
      {isPatchActive && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 flex justify-center overflow-y-auto p-4 bg-transparent"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCancelPatch();
          }}
        >
          <div className="w-full max-w-3xl my-auto">
            <UserInlineEditForm
              user={user}
              userProfile={userProfile}
              companies={companies}
              language={language}
              onSave={onSavePatch}
              onCancel={onCancelPatch}
            />
          </div>
        </div>,
        document.body
      )}
    </React.Fragment>
  );
}
