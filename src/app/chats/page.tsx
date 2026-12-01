'use client';

import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { usePersistentFilter } from '@/hooks/usePersistentFilter';
import { useSearchParams } from 'next/navigation';
import { useLanguage } from '@/components/LanguageContext';
import SoundSettingsModal from '@/components/sound/SoundSettingsModal';
import { isSoundEnabled, playAlertTone } from '@/lib/audio';
import {
  filterChats,
  chatHasImage,
  isImageWithTextChat,
  isImageOnlyChat,
  getChatAuditState,
  isFailedChat,
} from '@/lib/chatFilters';
import { submitApproveAI, submitChatFeedback } from '@/lib/chatFeedback';
import { exportChatsToCSV, exportChatsToGoogleSheets } from '@/lib/chatExport';
import { DEFAULT_SYSTEM_TAGS } from '@/lib/tags';
import { useFloatingWindows } from '@/hooks/useFloatingWindows';
import { useChatsData } from '@/hooks/useChatsData';

import ChatHeader from '@/components/chats/ChatHeader';
import FloatingWindowsContainer from '@/components/chats/FloatingWindowsContainer';
import TagRenameModal from '@/components/chats/TagRenameModal';
import TagManagerModal from '@/components/chats/TagManagerModal';
import ImageHoverZoom from '@/components/ui/ImageHoverZoom';
import ChatQuickTabs from '@/components/chats/ChatQuickTabs';
import ChatFilterBar from '@/components/chats/ChatFilterBar';
import ChatTable from '@/components/chats/ChatTable';

function ChatsPageContent() {
  const autoOpenedRef = useRef<string | null>(null);
  const { language } = useLanguage();
  const searchParams = useSearchParams();

  // Sound & Desktop Notification
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [chatsGoogleSheetsNotice, setChatsGoogleSheetsNotice] = useState<{ open: boolean; count: number } | null>(null);
  const [showSoundModal, setShowSoundModal] = useState(false);
  const [desktopNotifyEnabled, setDesktopNotifyEnabled] = useState(false);

  // Hover Zoom
  const [tableHoveredImg, setTableHoveredImg] = useState<string | null>(null);

  // System Tags
  const [allAvailableTags, setAllAvailableTags] = useState(DEFAULT_SYSTEM_TAGS);
  const [showTagManagerModal, setShowTagManagerModal] = useState(false);
  const [showTagRenameModal, setShowTagRenameModal] = useState(false);
  const [tagToRename] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  // Date filters are remembered per browser (see usePersistentFilter)
  const {
    value: dateFilter,
    setValue: setDateFilter,
    setTemporary: setDateFilterTemp,
    hasSavedRef: dateFilterSavedRef,
  } = usePersistentFilter('chats.date', 'today');
  const [auditFilter, setAuditFilter] = useState('all');
  const { value: startDate, setValue: setStartDate, setTemporary: setStartDateTemp } = usePersistentFilter('chats.startDate', '');
  const { value: endDate, setValue: setEndDate, setTemporary: setEndDateTemp } = usePersistentFilter('chats.endDate', '');

  // Sync filters from URL query parameters (Deep-linking from Dashboard / Reports)
  useEffect(() => {
    if (!searchParams) return;
    const statusParam = searchParams.get('status');
    const priorityParam = searchParams.get('priority');
    const timeframeParam = searchParams.get('timeframe') || searchParams.get('date');
    const qParam = searchParams.get('q') || searchParams.get('search');
    const catParam = searchParams.get('category');
    const tagParam = searchParams.get('tag');
    const auditParam = searchParams.get('audit');
    const openParam = searchParams.get('open') || searchParams.get('open_chat') || searchParams.get('chat_id');

    if (statusParam) setStatusFilter(statusParam);
    if (priorityParam) setPriorityFilter(priorityParam);
    if (timeframeParam) setDateFilterTemp(timeframeParam);
    // Custom range from a dashboard link: carry the exact dates too
    const startParam = searchParams.get('start');
    const endParam = searchParams.get('end');
    if (startParam) setStartDateTemp(startParam);
    if (endParam) setEndDateTemp(endParam);
    if (qParam) setSearchQuery(qParam);
    if (catParam) setCategoryFilter(catParam);
    if (tagParam) setTagFilter(tagParam);
    if (auditParam === 'unverified' || auditParam === 'confirmed' || auditParam === 'corrected') {
      setAuditFilter(auditParam);
    }

    if (openParam) {
      if (!timeframeParam) setDateFilterTemp('all');
      if (!qParam) setSearchQuery(openParam);
    }
  }, [searchParams]);

  // Init local notification preferences
  useEffect(() => {
    setSoundEnabled(isSoundEnabled());
    if (typeof window !== 'undefined') {
      const savedPopup = localStorage.getItem('desktop_popup_enabled');
      if (savedPopup !== null) {
        setDesktopNotifyEnabled(savedPopup === 'true');
      } else {
        const hasPermission = 'Notification' in window && Notification.permission === 'granted';
        setDesktopNotifyEnabled(hasPermission);
      }
    }
  }, []);

  // Custom Hooks
  const {
    chats,
    setChats,
    categories,
    loading,
    userProfile,
    activeCompanyId,
    fetchInitialData,
  } = useChatsData({ soundEnabled, desktopNotifyEnabled });

  const {
    activeWindows,
    maxZIndex,
    openChatWindow,
    closeWindow,
    focusWindow,
    updateWindowPosition,
    updateWindowTags,
  } = useFloatingWindows();

  // Auto-open floating chat window when 'open', 'open_chat', or 'chat_id' is present in URL
  useEffect(() => {
    if (!searchParams) return;
    const openId = searchParams.get('open') || searchParams.get('open_chat') || searchParams.get('chat_id');
    if (!openId) return;
    if (activeWindows.some((w) => w.id === openId)) return;
    if (autoOpenedRef.current === openId) return;

    const found = chats.find(
      (c) =>
        c.id === openId ||
        c.id?.toLowerCase() === openId.toLowerCase() ||
        c.id?.toLowerCase().includes(openId.toLowerCase())
    );

    if (found) {
      openChatWindow(found);
      autoOpenedRef.current = openId;
      return;
    }

    // Direct eager fetch immediately without waiting for bulk chats list
    let isCancelled = false;
    fetch(`/api/chats?id=${encodeURIComponent(openId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isCancelled) return;
        if (Array.isArray(data) && data.length > 0) {
          const directChat = data[0];
          setChats((prev) => (prev.some((c) => c.id === directChat.id) ? prev : [directChat, ...prev]));
          openChatWindow(directChat);
          autoOpenedRef.current = openId;
        }
      })
      .catch((e) => console.warn('Could not auto-open deep-linked chat:', e));

    return () => {
      isCancelled = true;
    };
  }, [searchParams, chats, activeWindows, openChatWindow, setChats]);

  // Event listener for in-app urgent desktop toast clicks
  useEffect(() => {
    const handleOpenChatEvent = (e: any) => {
      const chatId = e.detail?.chatId;
      if (!chatId) return;
      const found = chats.find((c) => c.id === chatId);
      if (found) {
        openChatWindow(found);
      } else {
        fetch(`/api/chats?id=${encodeURIComponent(chatId)}`)
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (Array.isArray(data) && data.length > 0) {
              const directChat = data[0];
              setChats((prev) => (prev.some((c) => c.id === directChat.id) ? prev : [directChat, ...prev]));
              openChatWindow(directChat);
            }
          })
          .catch((err) => console.warn('Failed to load chat from event:', err));
      }
    };
    window.addEventListener('open-chat-modal' as any, handleOpenChatEvent);
    return () => window.removeEventListener('open-chat-modal' as any, handleOpenChatEvent);
  }, [chats, openChatWindow, setChats]);

  // 1. Filter by Active Company first (exempting explicitly deep-linked chat so it's always visible)
  const currentOpenId = searchParams?.get('open') || searchParams?.get('open_chat') || searchParams?.get('chat_id');
  const companyFilteredChats = useMemo(() => {
    return chats.filter(
      (c) =>
        !activeCompanyId ||
        activeCompanyId === 'all' ||
        activeCompanyId === 'null' ||
        activeCompanyId === 'undefined' ||
        c.company_id === activeCompanyId ||
        (currentOpenId && (c.id === currentOpenId || c.id?.toLowerCase() === currentOpenId.toLowerCase()))
    );
  }, [chats, activeCompanyId, currentOpenId]);

  // Auto-switch initial timeframe from 'today' to '30days' once if there are chats in the DB but 0 today
  const didAutoFallbackDateRef = useRef(false);
  useEffect(() => {
    if (didAutoFallbackDateRef.current || dateFilterSavedRef.current || loading || companyFilteredChats.length === 0) return;
    didAutoFallbackDateRef.current = true;
    const hasTodayChats = filterChats(companyFilteredChats, { dateFilter: 'today' }).length > 0;
    if (!hasTodayChats && dateFilter === 'today') {
      setDateFilterTemp('30days');
    }
  }, [loading, companyFilteredChats, dateFilter]);

  // 2. Filter by Active Timeframe (for badge counts & filter dropdowns)
  const timeframeFilteredChats = useMemo(() => {
    return filterChats(companyFilteredChats, {
      dateFilter,
      startDate,
      endDate,
    });
  }, [companyFilteredChats, dateFilter, startDate, endDate]);

  // 3. Fully Filtered Chats (applied to the main table)
  const filteredChats = useMemo(() => {
    const primary = filterChats(companyFilteredChats, {
      searchQuery,
      statusFilter,
      priorityFilter,
      categoryFilter,
      tagFilter,
      dateFilter,
      startDate,
      endDate,
      auditFilter,
    });
    if (primary.length === 0 && searchQuery && searchQuery.trim().length > 0 && dateFilter !== 'all') {
      return filterChats(companyFilteredChats, {
        searchQuery,
        statusFilter,
        priorityFilter,
        categoryFilter,
        tagFilter,
        dateFilter: 'all',
        auditFilter,
      });
    }
    return primary;
  }, [companyFilteredChats, searchQuery, statusFilter, priorityFilter, categoryFilter, tagFilter, dateFilter, startDate, endDate, auditFilter]);

  // Badge & Dropdown Counts (calculated from the currently selected timeframe)
  const totalCount = timeframeFilteredChats.length;
  const pendingCount = timeframeFilteredChats.filter((c) => (c.status || 'pending') === 'pending').length;
  const completedCount = timeframeFilteredChats.filter((c) => c.status === 'completed').length;
  const urgentCount = timeframeFilteredChats.filter((c) => {
    const pri = c.priority?.toLowerCase() || 'low';
    const urg = (c.urgency || '').toLowerCase();
    let issueMatch = false;
    if (c.chat_issues && c.chat_issues.length > 0) {
      issueMatch = c.chat_issues.some((issue: any) => issue.priority?.toLowerCase() === 'urgent');
    }
    return pri === 'urgent' || pri === 'critical' || urg === 'urgent' || issueMatch;
  }).length;
  const highCount = timeframeFilteredChats.filter((c) => {
    const pri = c.priority?.toLowerCase() || 'low';
    let issueMatch = false;
    if (c.chat_issues && c.chat_issues.length > 0) {
      issueMatch = c.chat_issues.some((issue: any) => issue.priority?.toLowerCase() === 'high');
    }
    return pri === 'high' || issueMatch;
  }).length;
  const mediumCount = timeframeFilteredChats.filter((c) => {
    const pri = c.priority?.toLowerCase() || 'low';
    let issueMatch = false;
    if (c.chat_issues && c.chat_issues.length > 0) {
      issueMatch = c.chat_issues.some((issue: any) => issue.priority?.toLowerCase() === 'medium');
    }
    return pri === 'medium' || issueMatch;
  }).length;
  const lowCount = timeframeFilteredChats.filter((c) => {
    const pri = c.priority?.toLowerCase() || 'low';
    let issueMatch = false;
    if (c.chat_issues && c.chat_issues.length > 0) {
      issueMatch = c.chat_issues.some((issue: any) => issue.priority?.toLowerCase() === 'low');
    }
    return pri === 'low' || issueMatch;
  }).length;
  const pendingAuditCount = timeframeFilteredChats.filter((c) => getChatAuditState(c) === 'unverified').length;
  const failedCount = timeframeFilteredChats.filter(isFailedChat).length;
  const failedInView = statusFilter === 'failed' ? filteredChats.filter(isFailedChat) : [];

  // Retry: set the chats back to pending; the bot sees the change in realtime and analyses them again
  const [retrying, setRetrying] = useState(false);
  const [retryNotice, setRetryNotice] = useState<string | null>(null);
  const handleRetryFailed = async (ids: string[]) => {
    if (ids.length === 0 || retrying) return;
    setRetrying(true);
    setRetryNotice(null);
    try {
      const res = await fetch('/api/chats', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, status: 'pending' }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data)) throw new Error('update failed');
      const done = new Set(data.map((c: { id: string }) => c.id));
      setChats((prev) => prev.map((c) => (done.has(c.id) ? { ...c, status: 'pending' } : c)));
      setRetryNotice(
        language === 'th'
          ? `ส่ง ${done.size} แชตกลับไปให้ AI วิเคราะห์ใหม่แล้ว ผลจะขึ้นในไม่กี่นาที`
          : `Sent ${done.size} chats back for analysis; results appear in a few minutes`
      );
    } catch {
      setRetryNotice(language === 'th' ? 'ส่งวิเคราะห์ใหม่ไม่สำเร็จ กรุณาลองอีกครั้ง' : 'Could not resend the chats; please try again');
    } finally {
      setRetrying(false);
    }
  };
  const imageCount = timeframeFilteredChats.filter(chatHasImage).length;
  const imageWithTextCount = timeframeFilteredChats.filter(isImageWithTextChat).length;
  const imageOnlyCount = timeframeFilteredChats.filter(isImageOnlyChat).length;

  // Quick 1-click AI Approve directly from the table row
  const handleQuickApprove = async (chat: any) => {
    const newVerified = {
      is_correct: true,
      liked_by: userProfile?.name || 'Admin',
      created_at: new Date().toISOString(),
    };
    setChats((prev) =>
      prev.map((c) =>
        c.id === chat.id ? { ...c, status: 'completed', ai_feedback: [newVerified] } : c
      )
    );
    try {
      await submitApproveAI({
        chat,
        userProfile,
        chatIssues: Array.isArray(chat.chat_issues) ? chat.chat_issues : [],
      });
    } catch (e) {
      console.warn('Quick approve failed:', e);
    }
  };

  // Quick inline Category Change directly from the table row
  const handleQuickCategoryChange = async (chat: any, newCatId: string) => {
    const newVerified = {
      is_correct: false,
      liked_by: userProfile?.name || 'Admin',
      created_at: new Date().toISOString(),
    };
    setChats((prev) =>
      prev.map((c) =>
        c.id === chat.id
          ? { ...c, category_id: newCatId, status: 'completed', ai_feedback: [newVerified] }
          : c
      )
    );
    try {
      const issuesList = Array.isArray(chat.chat_issues) ? chat.chat_issues : [];
      const editIssuesMap: Record<string, { category_id: string; priority: string }> = {};
      if (issuesList.length > 0) {
        issuesList.forEach((iss: any, idx: number) => {
          editIssuesMap[iss.id] = {
            category_id: idx === 0 ? newCatId : iss.category_id || newCatId,
            priority: iss.priority || chat.priority || 'low',
          };
        });
      }
      await submitChatFeedback({
        chat,
        userProfile,
        customerInfo: { name: chat.customer_name },
        chatIssues: issuesList,
        editIssues: editIssuesMap,
        editCategory: newCatId,
        editPriority: chat.priority || 'low',
      });
    } catch (e) {
      console.warn('Quick category change failed:', e);
    }
  };

  // Update Tags
  const handleUpdateTags = async (chatId: string, newTags: string[]) => {
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, tags: newTags } : c)));
    updateWindowTags(chatId, newTags);

    try {
      await fetch('/api/chats', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: chatId, tags: newTags }),
      });
    } catch (e) {
      console.warn('Failed to update tags:', e);
    }
  };

  // Tag manager renames
  const handleSaveRenameSystemTag = (index: number, newTagName: string) => {
    let formattedNew = newTagName.trim();
    if (!formattedNew.startsWith('#')) formattedNew = '#' + formattedNew;

    const oldTagObj = allAvailableTags[index];
    const oldTagName = oldTagObj.name;

    const updated = [...allAvailableTags];
    updated[index] = { ...oldTagObj, name: formattedNew };
    setAllAvailableTags(updated);

    setChats((prev) =>
      prev.map((chat) => {
        if (!chat.tags || !chat.tags.includes(oldTagName)) return chat;
        return { ...chat, tags: chat.tags.map((t: string) => (t === oldTagName ? formattedNew : t)) };
      })
    );
  };

  // Clear filters
  const handleClearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setPriorityFilter('all');
    setCategoryFilter('all');
    setTagFilter('all');
    setDateFilter('today');
    setAuditFilter('all');
    setStartDate('');
    setEndDate('');
  };

  return (
    <div className="space-y-4">
      {/* Sticky Top Header & Control Panel */}
      <div className="sticky top-0 z-30 -mt-6 md:-mt-8 lg:-mt-10 pt-6 md:pt-8 lg:pt-10 pb-3.5 bg-[#f8fafc]/95 dark:bg-neutral-950/95 backdrop-blur-md space-y-3.5 transition-all border-b border-neutral-200/60 dark:border-neutral-800/60 shadow-2xs">
        {/* Top Header */}
      <ChatHeader
        soundEnabled={soundEnabled}
        onToggleSound={() => {
          const next = !soundEnabled;
          setSoundEnabled(next);
          localStorage.setItem('chats_sound_enabled', String(next));
          if (next) {
            playAlertTone(undefined, undefined, true);
          }
        }}
        desktopNotifyEnabled={desktopNotifyEnabled}
        onToggleDesktopNotify={async () => {
          const next = !desktopNotifyEnabled;
          if (next && typeof window !== 'undefined' && 'Notification' in window) {
            let perm = Notification.permission;
            if (perm === 'default') {
              perm = await Notification.requestPermission();
            }
            if (perm === 'granted') {
              setDesktopNotifyEnabled(true);
              localStorage.setItem('desktop_popup_enabled', 'true');
              window.dispatchEvent(new Event('desktop-popup-setting-changed'));
              try {
                new Notification(
                  language === 'th' ? '🔔 เปิดการแจ้งเตือนหน้าจอเรียบร้อยแล้ว' : '🔔 Desktop Alerts Enabled',
                  {
                    body: language === 'th' ? 'ระบบจะแจ้งเตือนเมื่อมีเคสด่วนวิกฤตเข้ามาใหม่' : 'You will be alerted when new urgent cases arrive',
                    icon: '/favicon.ico',
                  }
                );
              } catch (e) {}
              return;
            } else if (perm === 'denied') {
              alert(
                language === 'th'
                  ? 'เบราว์เซอร์ของคุณปิดกั้นการแจ้งเตือน กรุณาอนุญาตในการตั้งค่าของเบราว์เซอร์ (Site Settings -> Notifications -> Allow)'
                  : 'Notification permission is blocked. Please enable it in browser site settings.'
              );
              setDesktopNotifyEnabled(false);
              localStorage.setItem('desktop_popup_enabled', 'false');
              window.dispatchEvent(new Event('desktop-popup-setting-changed'));
              return;
            }
          }
          setDesktopNotifyEnabled(next);
          localStorage.setItem('desktop_popup_enabled', String(next));
          window.dispatchEvent(new Event('desktop-popup-setting-changed'));
        }}
        onOpenTagManager={() => setShowTagManagerModal(true)}
        onExportCSV={() => exportChatsToCSV(filteredChats, dateFilter, language)}
        onExportGoogleSheets={async () => {
          const ok = await exportChatsToGoogleSheets(filteredChats, dateFilter, language);
          if (ok) {
            setChatsGoogleSheetsNotice({ open: true, count: filteredChats.length });
            setTimeout(() => setChatsGoogleSheetsNotice(null), 8000);
          }
        }}
        language={language}
      />

      {/* Google Sheets Success Toast Banner */}
      {chatsGoogleSheetsNotice && chatsGoogleSheetsNotice.open && (
        <div className="rounded-xl border border-emerald-200/90 dark:border-emerald-900/80 bg-emerald-50/90 dark:bg-emerald-950/40 p-3 shadow-sm flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-300 shrink-0">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
                <path d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2Z" fill="var(--color-emerald-600)"/>
                <path d="M14 2V8H20L14 2Z" fill="#87CEAC"/>
                <path d="M8 12H16M8 15H16M8 9H11M12 9V18" stroke="white" strokeWidth="1.2" strokeLinecap="round"/>
              </svg>
            </div>
            <p className="text-xs text-neutral-700 dark:text-neutral-200 truncate">
              {language === 'th' ? (
                <>
                  เปิดหน้า <strong>Google Sheets</strong> เรียบร้อยแล้ว! คัดลอกข้อมูล <strong>{chatsGoogleSheetsNotice.count} แชต</strong> ลงคลิปบอร์ดแล้ว เพียงกด <kbd className="px-1 py-0.5 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-xs font-mono font-semibold">Ctrl + V</kbd> ในเซลล์ A1 เพื่อวางข้อมูลทันที ✨
                </>
              ) : (
                <>
                  Opened <strong>Google Sheets</strong> and copied <strong>{chatsGoogleSheetsNotice.count} chats</strong> to clipboard! Press <kbd className="px-1 py-0.5 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-xs font-mono font-semibold">Ctrl + V</kbd> to paste.
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setChatsGoogleSheetsNotice(null)}
            className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 p-1 rounded-lg cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* 1. Unified Triage Control Panel (Quick Queue Tabs + Search & Filters) */}
      <div className="relative z-30 rounded-xl border border-neutral-200/80 dark:border-neutral-800/80 bg-white/70 dark:bg-neutral-900/70 shadow-xs backdrop-blur-md divide-y divide-neutral-100 dark:divide-neutral-800/60">
        <ChatQuickTabs
          totalCount={totalCount}
          urgentCount={urgentCount}
          highCount={highCount}
          pendingAuditCount={pendingAuditCount}
          failedCount={failedCount}
          imageCount={imageCount}
          imageWithTextCount={imageWithTextCount}
          imageOnlyCount={imageOnlyCount}
          statusFilter={statusFilter}
          priorityFilter={priorityFilter}
          auditFilter={auditFilter}
          tagFilter={tagFilter}
          dateFilter={dateFilter}
          onDateFilterChange={setDateFilter}
          startDate={startDate}
          onStartDateChange={setStartDate}
          endDate={endDate}
          onEndDateChange={setEndDate}
          onSelectTab={(tab) => {
            if (tab === 'all') {
              setStatusFilter('all');
              setPriorityFilter('all');
              setAuditFilter('all');
              setTagFilter('all');
            } else if (tab === 'urgent') {
              if (priorityFilter === 'urgent') {
                setPriorityFilter('all');
              } else {
                setPriorityFilter('urgent');
                setStatusFilter('all');
                setAuditFilter('all');
                setTagFilter('all');
              }
            } else if (tab === 'high') {
              if (priorityFilter === 'high') {
                setPriorityFilter('all');
              } else {
                setPriorityFilter('high');
                setStatusFilter('all');
                setAuditFilter('all');
                setTagFilter('all');
              }
            } else if (tab === 'unverified') {
              if (auditFilter === 'unverified') {
                setAuditFilter('all');
              } else {
                setAuditFilter('unverified');
                setPriorityFilter('all');
                setStatusFilter('all');
                setTagFilter('all');
              }
            } else if (tab === 'failed') {
              if (statusFilter === 'failed') {
                setStatusFilter('all');
              } else {
                setStatusFilter('failed');
                setPriorityFilter('all');
                setAuditFilter('all');
                setTagFilter('all');
              }
            } else if (tab === 'has-image' || tab === 'image') {
              if (
                tagFilter === '#รูปภาพ' ||
                tagFilter === '#รูปภาพทั้งหมด' ||
                tagFilter === 'has-image' ||
                tagFilter === 'image'
              ) {
                setTagFilter('all');
              } else {
                setTagFilter('#รูปภาพทั้งหมด');
                setStatusFilter('all');
                setPriorityFilter('all');
                setAuditFilter('all');
              }
            } else if (tab === 'image-with-text') {
              if (
                tagFilter === '#รูปภาพแนบ' ||
                tagFilter === '#รูปภาพพร้อมข้อความ' ||
                tagFilter === 'image-with-text'
              ) {
                setTagFilter('all');
              } else {
                setTagFilter('#รูปภาพแนบ');
                setStatusFilter('all');
                setPriorityFilter('all');
                setAuditFilter('all');
              }
            } else if (tab === 'image-only') {
              if (tagFilter === '#รูปภาพล้วน' || tagFilter === 'image-only') {
                setTagFilter('all');
              } else {
                setTagFilter('#รูปภาพล้วน');
                setStatusFilter('all');
                setPriorityFilter('all');
                setAuditFilter('all');
              }
            }
          }}
          language={language}
          className="bg-transparent border-0 rounded-none shadow-none"
        />

        <ChatFilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusFilter={statusFilter}
          onStatusChange={setStatusFilter}
          priorityFilter={priorityFilter}
          onPriorityChange={setPriorityFilter}
          categoryFilter={categoryFilter}
          onCategoryChange={setCategoryFilter}
          tagFilter={tagFilter}
          onTagChange={setTagFilter}
          auditFilter={auditFilter}
          onAuditChange={setAuditFilter}
          dateFilter={dateFilter}
          categories={categories}
          allAvailableTags={allAvailableTags}
          pendingCount={pendingCount}
          completedCount={completedCount}
          urgentCount={urgentCount}
          highCount={highCount}
          mediumCount={mediumCount}
          lowCount={lowCount}
          filteredCount={filteredChats.length}
          totalCount={totalCount}
          onClearFilters={handleClearFilters}
          language={language}
          className="bg-transparent border-0 rounded-none shadow-none"
        />
        </div>
      </div>

      {/* 1b. Failed queue: explain and offer a retry */}
      {statusFilter === 'failed' && (
        <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm">
          <div className="min-w-0 text-rose-900 dark:text-rose-100">
            <p className="font-semibold">
              {language === 'th'
                ? `แชตที่ AI วิเคราะห์ไม่สำเร็จ ${failedInView.length} แชต`
                : `${failedInView.length} chats the AI could not analyse`}
            </p>
            <p className="text-xs text-rose-800/80 dark:text-rose-200/80">
              {retryNotice ??
                (language === 'th'
                  ? 'ระบบไม่วิเคราะห์ซ้ำให้เอง กดวิเคราะห์ใหม่เมื่อแก้สาเหตุแล้ว (แชตที่ขึ้นว่าโควตาเต็ม จะวิเคราะห์ได้เมื่ออัปเกรดแพ็กเกจหรือขึ้นรอบเดือนใหม่)'
                  : 'The system does not retry these by itself. Retry once the cause is fixed (quota-full chats need an upgrade or the next billing month).')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleRetryFailed(failedInView.map((c) => c.id))}
            disabled={retrying || failedInView.length === 0}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {retrying
              ? language === 'th' ? 'กำลังส่ง…' : 'Sending…'
              : language === 'th' ? `วิเคราะห์ใหม่ทั้งหมด (${failedInView.length})` : `Retry all (${failedInView.length})`}
          </button>
        </div>
      )}

      {/* 2. High-Efficiency 5-Column Chat Triage Table */}
      <ChatTable
        chats={filteredChats}
        loading={loading}
        categories={categories}
        activeWindows={activeWindows}
        onSelectChat={openChatWindow}
        onHoverImg={setTableHoveredImg}
        onQuickApprove={handleQuickApprove}
        onQuickCategoryChange={handleQuickCategoryChange}
        dateFilter={dateFilter}
        onDateChange={setDateFilter}
        language={language}
      />

      {/* 3. Floating Windows */}
      <FloatingWindowsContainer
        activeWindows={activeWindows}
        categories={categories}
        userProfile={userProfile}
        allChats={filteredChats}
        maxZIndex={maxZIndex}
        onOpenChat={openChatWindow}
        onCloseWindow={closeWindow}
        onFocusWindow={focusWindow}
        onSaved={fetchInitialData}
        onPositionChange={updateWindowPosition}
        onUpdateTags={handleUpdateTags}
        language={language}
      />

      {/* 4. Tag Management Modals */}
      <TagRenameModal
        isOpen={showTagRenameModal}
        onClose={() => setShowTagRenameModal(false)}
        tagToRename={tagToRename}
        onConfirmRename={() => {}}
      />

      <TagManagerModal
        isOpen={showTagManagerModal}
        onClose={() => setShowTagManagerModal(false)}
        allAvailableTags={allAvailableTags}
        onSaveRenameTag={handleSaveRenameSystemTag}
      />

      <SoundSettingsModal
        isOpen={showSoundModal}
        onClose={() => setShowSoundModal(false)}
      />

      <ImageHoverZoom imageUrl={tableHoveredImg} />
    </div>
  );
}

export default function ChatsPage() {
  return (
    <Suspense fallback={null}>
      <ChatsPageContent />
    </Suspense>
  );
}
