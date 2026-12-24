import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, KeyRound, PauseCircle, PlayCircle } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import type { Company } from '@/components/companies/CompanyTable';

export type CompanyAction = 'rotate' | 'suspend' | 'activate';

interface CompanyActionModalProps {
  company: Company;
  action: CompanyAction;
  onClose: () => void;
  /** Called once the change is saved, so the list can reload */
  onDone: () => void;
  language?: 'th' | 'en';
}

const TEXT = {
  th: {
    rotate: {
      title: 'เปลี่ยน Client Secret',
      points: [
        'ค่าเดิมจะใช้ไม่ได้ทันที และย้อนกลับไม่ได้',
        'แชทใหม่ของบริษัทนี้จะเข้าไม่ได้ จนกว่าลูกค้าจะใส่ค่าใหม่ใน OneBoxx หรือระบบที่เชื่อมต่อไว้',
        'Client ID ไม่เปลี่ยน',
      ],
      confirm: 'เปลี่ยน Secret',
    },
    suspend: {
      title: 'ระงับบริษัท',
      points: [
        'บอทจะไม่รับแชทใหม่ของบริษัทนี้ และแชทที่ส่งมาระหว่างนี้จะไม่ถูกบันทึก',
        'ผู้ใช้ของบริษัทยังล็อกอินดูข้อมูลเดิมได้ และข้อมูลไม่ถูกลบ',
        'ถ้าเชื่อมผ่าน OneBoxx แม้เปิดกลับแล้ว OneBoxx อาจยังไม่ส่งแชทจนถึงวันตัดรอบโควต้า',
      ],
      confirm: 'ระงับบริษัท',
    },
    activate: {
      title: 'เปิดใช้งานบริษัท',
      points: [
        'บอทจะรับแชทใหม่ของบริษัทนี้ทันที',
        'แชทที่ส่งมาระหว่างถูกระงับจะไม่ถูกดึงย้อนหลัง',
        'ถ้าเชื่อมผ่าน OneBoxx อาจยังไม่ส่งแชทจนถึงวันตัดรอบโควต้า ให้เช็กสถานะในหน้า Sift AI ของ OneBoxx',
      ],
      confirm: 'เปิดใช้งาน',
    },
    cancel: 'ยกเลิก',
    close: 'ปิด',
    saving: 'กำลังบันทึก...',
    failed: 'บันทึกไม่สำเร็จ กรุณาลองใหม่',
    network: 'ติดต่อระบบไม่ได้ กรุณารีเฟรชแล้วตรวจสอบก่อนลองใหม่',
    rotated: 'เปลี่ยนแล้ว ส่งค่าใหม่นี้ให้ลูกค้าผ่านช่องทางส่วนตัว',
    newSecret: 'Client Secret ใหม่',
    copy: 'คัดลอก',
    copied: 'คัดลอกแล้ว',
    notLogged: 'บันทึกประวัติการเปลี่ยนไม่สำเร็จ แต่การเปลี่ยนมีผลแล้ว',
    statusDone: { suspend: 'ระงับบริษัทแล้ว', activate: 'เปิดใช้งานบริษัทแล้ว' },
  },
  en: {
    rotate: {
      title: 'Change Client Secret',
      points: [
        'The current secret stops working at once and cannot be restored.',
        'New chats are refused until the customer enters the new secret in OneBoxx or their own system.',
        'The Client ID stays the same.',
      ],
      confirm: 'Change secret',
    },
    suspend: {
      title: 'Suspend company',
      points: [
        'The bot refuses new chats from this company, and chats sent meanwhile are not saved.',
        'Its users can still log in and see existing data. Nothing is deleted.',
        'With OneBoxx, sending may stay paused until the quota reset date even after you reactivate.',
      ],
      confirm: 'Suspend',
    },
    activate: {
      title: 'Reactivate company',
      points: [
        'The bot accepts new chats from this company at once.',
        'Chats sent while it was suspended are not fetched.',
        'OneBoxx may stay paused until the quota reset date. Check the Sift AI page in OneBoxx.',
      ],
      confirm: 'Reactivate',
    },
    cancel: 'Cancel',
    close: 'Close',
    saving: 'Saving...',
    failed: 'Could not save. Please try again.',
    network: 'Could not reach the server. Refresh and check before trying again.',
    rotated: 'Changed. Send the new secret to the customer over a private channel.',
    newSecret: 'New Client Secret',
    copy: 'Copy',
    copied: 'Copied',
    notLogged: 'The change is active, but it could not be written to the activity log.',
    statusDone: { suspend: 'Company suspended', activate: 'Company reactivated' },
  },
};

const ICONS = { rotate: KeyRound, suspend: PauseCircle, activate: PlayCircle };

export default function CompanyActionModal({ company, action, onClose, onDone, language = 'th' }: CompanyActionModalProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ client_secret?: string; logged: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const t = TEXT[language];
  const Icon = ICONS[action];

  const handleConfirm = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(company.id)}/${action === 'rotate' ? 'rotate-secret' : 'status'}`,
        action === 'rotate'
          ? { method: 'POST' }
          : {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: action === 'suspend' ? 'suspended' : 'active' }),
            }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setError(data?.error || t.failed);
        return;
      }
      setResult(data);
      onDone();
    } catch {
      setError(t.network);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(result?.client_secret || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // While saving, Escape or a click outside must not hide the new secret
  const close = saving ? () => {} : onClose;

  return (
    <Modal isOpen onClose={close} title={t[action].title} icon={<Icon size={16} />} draggable>
      <div className="p-5 space-y-4 text-sm select-text">
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/40 px-3.5 py-2.5">
          <div className="font-bold text-neutral-900 dark:text-neutral-100 break-words">{company.name}</div>
          <div className="text-xs font-mono text-neutral-500 dark:text-neutral-400 break-all mt-0.5">Client ID: {company.client_id || '-'}</div>
        </div>

        {result ? (
          <div className="space-y-3" role="status">
            <p className="font-medium text-emerald-700 dark:text-emerald-400">
              {action === 'rotate' ? t.rotated : t.statusDone[action]}
            </p>
            {action === 'rotate' && (
              <div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400 mb-1">{t.newSecret}</div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-w-0 break-all rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 px-3 py-2 text-xs">
                    {result.client_secret}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors cursor-pointer"
                  >
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    {copied ? t.copied : t.copy}
                  </button>
                </div>
              </div>
            )}
            {!result.logged && <p className="text-xs text-amber-700 dark:text-amber-400">{t.notLogged}</p>}
          </div>
        ) : (
          <ul className="space-y-2 text-neutral-700 dark:text-neutral-300 leading-relaxed">
            {t[action].points.map((point) => (
              <li key={point} className="flex gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-1 text-amber-500" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        )}

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={close}
            disabled={saving}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            {result ? t.close : t.cancel}
          </button>
          {!result && (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={saving}
              className={`px-4 py-2 rounded-lg text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-60 ${
                action === 'activate' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {saving ? t.saving : t[action].confirm}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
