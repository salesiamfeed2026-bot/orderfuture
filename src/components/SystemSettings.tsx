import React, { useEffect, useState } from 'react';
import {
  formatThaiDayDate,
  formatThaiWeekRange,
  shiftWeekStartDate,
  useAppStore,
} from '../store/useAppStore';
import { motion } from 'motion/react';
import { CuteIcon } from './CuteIcons';
import { CuteChickenSprite } from './CuteChickenSprite';
import {
  DEFAULT_MAIN_PRODUCT_NAMES,
  DEFAULT_PLANNING_TRUST_RULES,
  readPlanningTrustRules,
  readProductCategories,
  writePlanningTrustRules,
  writeProductCategories,
  type MainCategoryKey,
  type PlanningTrustRules,
  type ProductCategoryConfig,
} from '../utils/planningOpsConfig';

export const SystemSettings: React.FC = () => {
  const {
    state,
    setScreen,
    isDark,
    toggleTheme,
    toastMessage,
    user,
    cloudStatus,
    workspaceId,
    isWorkspaceOwner,
    activeTeamLinkHash,
    teamPasscodeHint,
    teamMembers,
    authError,
    isSigningInGoogle,
    isSyncingTeamLink,
    clearAuthError,
    retryCloudSync,
    signInWithGoogle,
    signOutGoogle,
    setTeamPasscode,
    disableTeamPasscode,
    joinWorkspaceWithPasscode,
    leaveSharedWorkspace,
    removeTeamMember,
    setWeekStartDate,
    savedWeekDates,
    isCurrentWeekSaved,
    archiveAndStartNextWeek,
    addProduct,
    removeProduct,
    addChannel,
    removeChannel,
    updateDiscountRules,
    updatePin,
    resetDemoData,
    showToast,
  } = useAppStore();

  const [newProdName, setNewProdName] = useState('');
  const [newChanName, setNewChanName] = useState('');
  const [pinInput, setPinInput] = useState(state.pin);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [isResettingApp, setIsResettingApp] = useState(false);
  const [teamPasscodeDraft, setTeamPasscodeDraft] = useState('');
  const [joinPasscodeDraft, setJoinPasscodeDraft] = useState('');
  const [joinDeviceLabel, setJoinDeviceLabel] = useState('');
  const [trustRules, setTrustRules] = useState<PlanningTrustRules>(() => readPlanningTrustRules());
  const [categories, setCategories] = useState<ProductCategoryConfig[]>(() => readProductCategories());
  const [newSubDrafts, setNewSubDrafts] = useState<Partial<Record<MainCategoryKey, string>>>({});

  const updateTrustRule = (patch: Partial<PlanningTrustRules>) => {
    setTrustRules((prev) => {
      const next = { ...prev, ...patch };
      writePlanningTrustRules(next);
      return next;
    });
  };

  const updateCategoryYield = (key: MainCategoryKey, val: string) => {
    const num = Math.max(0, Math.min(100, Number(val) || 0));
    setCategories((prev) => {
      const next = prev.map((c) => (c.key === key ? { ...c, yieldPct: num } : c));
      writeProductCategories(next);
      return next;
    });
  };

  const addCategorySubItem = (key: MainCategoryKey) => {
    const clean = (newSubDrafts[key] || '').trim();
    if (!clean) return;
    setCategories((prev) => {
      const next = prev.map((c) => {
        if (c.key !== key || c.subItems.includes(clean)) return c;
        return { ...c, subItems: [...c.subItems, clean] };
      });
      writeProductCategories(next);
      return next;
    });
    setNewSubDrafts((p) => ({ ...p, [key]: '' }));
  };

  const removeCategorySubItem = (key: MainCategoryKey, sub: string) => {
    setCategories((prev) => {
      const next = prev.map((c) =>
        c.key === key ? { ...c, subItems: c.subItems.filter((s) => s !== sub) } : c
      );
      writeProductCategories(next);
      return next;
    });
  };

  useEffect(() => {
    setPinInput(state.pin);
  }, [state.pin]);

  const handleAddProduct = () => {
    if (addProduct(newProdName)) {
      setNewProdName('');
    }
  };

  const handleAddChannel = () => {
    if (addChannel(newChanName)) {
      setNewChanName('');
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-light-on-background dark:text-dark-on-background">
      {/* Candy-Jewel Violet/Fuchsia Header */}
      <header className="sticky top-[52px] lg:top-0 z-20 mx-3 md:mx-6 mt-2 md:mt-3 rounded-3xl glass-panel overflow-hidden border-2 border-violet-300/80 dark:border-violet-500/40 shadow-[0_12px_32px_-8px_rgba(139,92,246,0.34)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500" />
        <div className="px-4 md:px-5 py-3 flex items-center justify-between gap-gutter-sm bg-gradient-to-r from-violet-500/12 via-purple-500/8 to-fuchsia-500/12">
          <div className="flex items-center gap-3 min-w-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setScreen('home')}
              aria-label="กลับหน้าวันนี้"
              className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-md shadow-violet-500/30 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <CuteIcon name="arrow-back" size={18} />
            </motion.button>
            <span className="hidden sm:inline-flex w-10 h-10 rounded-2xl bg-white/85 dark:bg-slate-900/70 border border-violet-200 dark:border-violet-500/30 shadow-sm items-center justify-center shrink-0">
              <CuteChickenSprite variant="settings" size={30} active />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-[19px] md:text-[21px] font-extrabold leading-tight truncate bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 dark:from-violet-200 dark:via-purple-200 dark:to-fuchsia-200 bg-clip-text text-transparent">
                ตั้งค่า
              </h1>
              <p className="font-label text-[12px] font-semibold text-violet-900/80 dark:text-violet-100/80 truncate">
                จัดการสินค้า ช่องทางขาย เกณฑ์เช็กแพลนนิ่ง และ % Yield
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {toastMessage && (
              <span className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-emerald-800 dark:text-emerald-200 font-label text-[12px] font-bold whitespace-nowrap">
                {toastMessage}
              </span>
            )}
            <motion.button
              type="button"
              whileHover={{ scale: 1.1, rotate: 10 }}
              whileTap={{ scale: 0.9 }}
              onClick={toggleTheme}
              aria-label="สลับโหมดสว่างหรือมืด"
              className="w-10 h-10 rounded-2xl cta-amber-gradient text-white shadow-md flex items-center justify-center cursor-pointer"
            >
              <CuteIcon name={isDark ? 'sun' : 'moon'} size={20} />
            </motion.button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-gutter-lg max-w-md md:max-w-3xl mx-auto w-full flex flex-col gap-gutter-lg">
        {/* 0. ฐานข้อมูลออนไลน์ (Firebase Cloud Sync) + รหัสเชื่อมทีมข้ามเครื่อง */}
        <section className="rounded-3xl glass-card-sky p-gutter-md flex flex-col gap-gutter-sm shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-title text-title-md flex items-center gap-2">
                <CuteIcon name={cloudStatus === 'synced' ? 'cloud-done' : 'cloud-upload'} size={24} ambient />
                <span>ซิงก์ฐานข้อมูลออนไลน์ (Firebase)</span>
              </h2>
              <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                {user
                  ? `เชื่อมต่อแล้ว: ${user.email} (${
                      cloudStatus === 'synced'
                        ? 'ข้อมูลตรงกันเรียลไทม์'
                        : cloudStatus === 'error'
                          ? 'เชื่อมต่อไม่สำเร็จ'
                          : 'กำลังเชื่อมต่อฐานข้อมูล...'
                    })`
                  : 'ตอนนี้เก็บเฉพาะในเครื่องนี้ • เข้าสู่ระบบ Google เพื่อซิงก์มือถือ–คอมพ์'}
              </p>
            </div>
            {user ? (
              <button
                type="button"
                onClick={() => void signOutGoogle()}
                className="min-h-[40px] px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap shrink-0"
              >
                ออกจากระบบ Google
              </button>
            ) : (
              <button
                type="button"
                disabled={isSigningInGoogle}
                onClick={() => void signInWithGoogle()}
                className="min-h-[40px] px-4 rounded-md bg-brand-red text-light-on-primary-container font-label text-label-sm whitespace-nowrap shrink-0 hover:bg-light-primary disabled:opacity-60 transition-colors"
              >
                {isSigningInGoogle ? 'กำลังเชื่อมต่อ...' : 'เข้าสู่ระบบ Google'}
              </button>
            )}
          </div>

          {user && (
            <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-title text-label-lg flex items-center gap-1.5">
                    <CuteIcon name="key" size={20} />
                    <span>รหัสเชื่อมข้อมูลทีมข้ามเครื่อง (ใส่รหัสเดียวกันทุกเครื่อง)</span>
                  </h3>
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {!workspaceId
                      ? cloudStatus === 'error'
                        ? 'ยังเชื่อมต่อฐานข้อมูลคลาวด์ไม่สำเร็จ — กด "เชื่อมต่อใหม่อีกครั้ง" เพื่อโหลดสิทธิ์เครื่องหลัก'
                        : 'กำลังโหลดข้อมูลฐานข้อมูลหลักจากคลาวด์สักครู่...'
                      : isWorkspaceOwner
                        ? 'ตั้งรหัสเชื่อมทีม (อย่างน้อย 6 ตัว) แล้วนำรหัสนี้ไปกรอกในมือถือ/คอมพ์เครื่องอื่น ไม่ว่าจะใช้ Gmail ใดก็เห็นข้อมูลชุดเดียวกันทันที'
                        : 'เครื่องนี้เชื่อมต่ออยู่กับฐานข้อมูลร่วมของทีมแล้ว — ข้อมูลทุกหน้าจะซิงก์ตรงกันแบบเรียลไทม์'}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-[11px] whitespace-nowrap">
                  {!workspaceId
                    ? cloudStatus === 'error'
                      ? 'เชื่อมต่อไม่สำเร็จ'
                      : 'กำลังเชื่อมต่อ...'
                    : workspaceId === 'main'
                      ? 'ฐานข้อมูลหลัก (เครื่องหลัก)'
                      : isWorkspaceOwner
                        ? 'เจ้าของฐานข้อมูล (เครื่องหลัก)'
                        : 'สมาชิกทีมที่เชื่อมอยู่'}
                </span>
              </div>

              {!workspaceId && (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {cloudStatus === 'error'
                      ? 'ไม่สามารถเปิดฐานข้อมูลคลาวด์ได้ในรอบนี้'
                      : 'กำลังตรวจสอบสิทธิ์เจ้าของข้อมูล (หากรอนานกดเชื่อมต่อใหม่ได้)'}
                  </span>
                  <button
                    type="button"
                    onClick={retryCloudSync}
                    className="min-h-[36px] px-3 rounded-sm bg-brand-red text-light-on-primary-container font-label text-label-sm"
                  >
                    เชื่อมต่อใหม่อีกครั้ง
                  </button>
                </div>
              )}

              {isWorkspaceOwner && (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-sm">
                      {activeTeamLinkHash
                        ? teamPasscodeHint || 'เปิดใช้รหัสเชื่อมทีมอยู่'
                        : 'ยังไม่ได้ตั้งรหัสเชื่อมทีมสำหรับเครื่องอื่น'}
                    </span>
                    {activeTeamLinkHash && (
                      <button
                        type="button"
                        disabled={isSyncingTeamLink}
                        onClick={() => void disableTeamPasscode()}
                        className="px-2.5 py-1 rounded-sm bg-light-error-container text-light-on-error-container font-label text-[11px] disabled:opacity-60"
                      >
                        ปิดรหัสเชื่อมเดิม
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="password"
                      value={teamPasscodeDraft}
                      onChange={(e) => setTeamPasscodeDraft(e.target.value)}
                      placeholder={
                        activeTeamLinkHash
                          ? 'ตั้งรหัสเชื่อมทีมใหม่ (6–40 ตัว)'
                          : 'ตั้งรหัสเชื่อมทีม (เช่น siam2026)'
                      }
                      className="flex-1 min-w-[180px] min-h-[40px] px-3 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-mono text-body-md"
                    />
                    <button
                      type="button"
                      disabled={isSyncingTeamLink || teamPasscodeDraft.trim().length < 6}
                      onClick={async () => {
                        const ok = await setTeamPasscode(teamPasscodeDraft);
                        if (ok) setTeamPasscodeDraft('');
                      }}
                      className="min-h-[40px] px-4 rounded-sm bg-brand-red text-light-on-primary-container font-label text-label-sm disabled:opacity-50"
                    >
                      {isSyncingTeamLink
                        ? 'กำลังบันทึก...'
                        : activeTeamLinkHash
                          ? 'เปลี่ยนรหัสเชื่อม'
                          : 'บันทึกรหัสเชื่อมทีม'}
                    </button>
                  </div>

                  {teamMembers.length > 0 && (
                    <div className="pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-1.5">
                      <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        เครื่องที่เชื่อมเข้าทีมนี้ ({teamMembers.length})
                      </span>
                      {teamMembers.map((mem) => (
                        <div
                          key={mem.uid}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-label-sm"
                        >
                          <span className="truncate font-body">
                            {mem.displayName} ({mem.role === 'owner' ? 'เจ้าของ' : 'ทีมงาน'})
                          </span>
                          {mem.uid !== user.uid && (
                            <button
                              type="button"
                              onClick={() => void removeTeamMember(mem.uid)}
                              className="font-label text-[11px] text-light-error dark:text-dark-error shrink-0"
                            >
                              ถอดสิทธิ์
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Join another team workspace OR leave current joined workspace */}
              {workspaceId && (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-sm">
                      {isWorkspaceOwner
                        ? 'หรือใส่รหัสเพื่อดึงข้อมูลจากเครื่องอื่นมาแสดงแทน'
                        : 'จัดการการเชื่อมต่อฐานข้อมูลทีม'}
                    </span>
                    {!isWorkspaceOwner && (
                      <button
                        type="button"
                        disabled={isSyncingTeamLink}
                        onClick={() => void leaveSharedWorkspace()}
                        className="px-2.5 py-1 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant font-label text-[11px]"
                      >
                        สลับกลับฐานข้อมูลส่วนตัว
                      </button>
                    )}
                  </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="password"
                    value={joinPasscodeDraft}
                    onChange={(e) => setJoinPasscodeDraft(e.target.value)}
                    placeholder="กรอกรหัสเชื่อมทีมที่ได้รับ"
                    className="min-h-[40px] px-3 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-mono text-body-md"
                  />
                  <input
                    type="text"
                    value={joinDeviceLabel}
                    onChange={(e) => setJoinDeviceLabel(e.target.value)}
                    placeholder="ชื่อเครื่อง (เช่น มือถือคุณนรินทร์)"
                    className="min-h-[40px] px-3 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm"
                  />
                  <button
                    type="button"
                    disabled={isSyncingTeamLink || joinPasscodeDraft.trim().length < 6}
                    onClick={async () => {
                      const ok = await joinWorkspaceWithPasscode(joinPasscodeDraft, joinDeviceLabel);
                      if (ok) {
                        setJoinPasscodeDraft('');
                        setJoinDeviceLabel('');
                      }
                    }}
                    className="min-h-[40px] px-3 rounded-sm bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-sm disabled:opacity-50"
                  >
                    {isSyncingTeamLink ? 'กำลังเชื่อม...' : 'เชื่อมข้อมูลด้วยรหัสนี้'}
                  </button>
                </div>
                </div>
              )}
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container dark:bg-dark-error-container border border-light-error dark:border-dark-error p-3 flex items-start justify-between gap-2"
            >
              <p className="font-body text-label-sm text-light-on-error-container dark:text-dark-on-error-container break-words">
                {authError}
              </p>
              <button
                type="button"
                onClick={clearAuthError}
                className="px-2 py-1 rounded bg-light-surface dark:bg-dark-surface font-label text-label-sm shrink-0"
              >
                รับทราบ
              </button>
            </div>
          )}
        </section>

        {/* 0.5 รอบสัปดาห์ & ประวัติรายสัปดาห์ */}
        <section className="surface-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-title text-title-md">รอบสัปดาห์ขายปัจจุบัน</h2>
                <span aria-hidden="true" className="text-light-outline-variant dark:text-dark-outline-variant">
                  ·
                </span>
                <span
                  className={`font-label text-label-sm font-medium ${
                    isCurrentWeekSaved
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {isCurrentWeekSaved ? 'บันทึกแล้ว' : 'สัปดาห์ใหม่ (ยังว่าง)'}
                </span>
              </div>
              <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                รอบขาย (อา.–ส.): {formatThaiWeekRange(state.weekStartDate)} (เริ่มผลิตคืน {formatThaiDayDate(state.weekStartDate, 0)})
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, -1))}
                className="min-h-[36px] px-2.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm"
              >
                ← สัปดาห์ก่อน
              </button>
              <button
                type="button"
                onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, 1))}
                className="min-h-[36px] px-2.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm"
              >
                สัปดาห์ถัดไป →
              </button>
            </div>
          </div>

          {savedWeekDates.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                สัปดาห์ที่มีข้อมูลในฐานข้อมูล:
              </span>
              {savedWeekDates.map((wk) => {
                const active = wk === state.weekStartDate;
                return (
                  <button
                    key={wk}
                    type="button"
                    onClick={() => setWeekStartDate(wk)}
                    className={`px-2.5 py-1 rounded-sm font-label text-label-sm border transition-colors ${
                      active
                        ? 'bg-brand-red text-white border-brand-red'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red'
                    }`}
                  >
                    {formatThaiWeekRange(wk)}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={archiveAndStartNextWeek}
            className="min-h-[44px] w-full rounded-md bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-lg hover:opacity-90 transition-opacity"
          >
            ปิดรอบสัปดาห์นี้ (เก็บประวัติ) &amp; ขึ้นสัปดาห์ใหม่
          </button>

          {state.archivedWeeks && state.archivedWeeks.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ประวัติสัปดาห์ที่ปิดรอบแล้ว ({state.archivedWeeks.length}) • กดเพื่อย้อนดูข้อมูล
              </span>
              {state.archivedWeeks.slice(0, 8).map((wk) => (
                <button
                  key={wk.id}
                  type="button"
                  onClick={() => setWeekStartDate(wk.weekStartDate)}
                  className="w-full text-left flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container hover:border hover:border-brand-red font-label text-label-sm tabular-nums transition-colors"
                >
                  <span>รอบ {wk.weekRangeLabel}</span>
                  <span>
                    ผลิต {wk.totalProdKg.toLocaleString()} • หัก {wk.totalDeductedKg.toLocaleString()} • จอง {wk.totalReservedKg.toLocaleString()} กก.
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 1. จัดการรายการสินค้า */}
        <section className="surface-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md">รายการสินค้า</h2>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              แท็บ data
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {state.products.map((prod) => (
              <span
                key={prod}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-lg"
              >
                <span>{prod}</span>
                {state.products.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeProduct(prod)}
                    aria-label={`ลบ ${prod}`}
                    className="w-5 h-5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center"
                  >
                    <CuteIcon name="close" size={14} />
                  </button>
                )}
              </span>
            ))}
          </div>
          {DEFAULT_MAIN_PRODUCT_NAMES.some((name) => !state.products.includes(name)) && (
            <button
              type="button"
              onClick={() => {
                let added = 0;
                DEFAULT_MAIN_PRODUCT_NAMES.forEach((name) => {
                  if (!state.products.includes(name) && addProduct(name)) added += 1;
                });
                if (added > 0) showToast(`เพิ่มหมวดสินค้าหลัก ${added} รายการแล้ว (ยอดเดิมไม่หาย)`);
              }}
              className="self-start h-9 px-3 rounded-xl border border-dashed border-sky-400 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/35 text-sky-800 dark:text-sky-200 font-label text-[12px] font-semibold cursor-pointer"
            >
              + เติม 5 หมวดหลัก (อกคู่ · โครงไก่ · น่องติดสะโพก · สันใน · ปีก)
            </button>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              value={newProdName}
              onChange={(e) => setNewProdName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddProduct();
                }
              }}
              placeholder="ชื่อสินค้าใหม่ (เช่น ปีกบน)"
              className="flex-1 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
            />
            <button
              type="button"
              onClick={handleAddProduct}
              className="min-h-[44px] px-4 rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg shrink-0 hover:bg-light-primary transition-colors"
            >
              เพิ่ม
            </button>
          </div>
        </section>

        {/* 2. จัดการช่องหักยอด */}
        <section className="surface-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md">ช่องหักยอด (ลูกค้าพิเศษ)</h2>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              หักก่อนจอง
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {state.channels.map((ch) => (
              <span
                key={ch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-lg"
              >
                <span>{ch}</span>
                {state.channels.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeChannel(ch)}
                    aria-label={`ลบ ${ch}`}
                    className="w-5 h-5 rounded-full hover:bg-black/10 flex items-center justify-center"
                  >
                    <CuteIcon name="close" size={14} />
                  </button>
                )}
              </span>
            ))}
          </div>
          {['ตลาดสด', 'หน้าโรง', 'เบทาโกร', 'เฟรชเก็ต', 'แมคโคร'].some(
            (c) => !state.channels.includes(c)
          ) && (
            <button
              type="button"
              onClick={() => {
                let added = 0;
                ['ตลาดสด', 'หน้าโรง', 'เบทาโกร', 'เฟรชเก็ต', 'แมคโคร'].forEach((c) => {
                  if (!state.channels.includes(c) && addChannel(c)) added += 1;
                });
                if (added > 0) showToast(`เพิ่มช่องทางหลัก ${added} ช่องแล้ว (ยอดเดิมไม่หาย)`);
              }}
              className="self-start h-9 px-3 rounded-xl border border-dashed border-sky-400 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/35 text-sky-800 dark:text-sky-200 font-label text-[12px] font-semibold cursor-pointer"
            >
              + เติม 5 ช่องทางหลัก (ตลาดสด · หน้าโรง · เบทาโกร · เฟรชเก็ต · แมคโคร)
            </button>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              value={newChanName}
              onChange={(e) => setNewChanName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddChannel();
                }
              }}
              placeholder="ชื่อช่องทางใหม่ (เช่น โลตัส)"
              className="flex-1 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
            />
            <button
              type="button"
              onClick={handleAddChannel}
              className="min-h-[44px] px-4 rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg shrink-0 hover:bg-light-primary transition-colors"
            >
              เพิ่ม
            </button>
          </div>
        </section>

        {/* 2.5 เกณฑ์ความเชื่อถือแพลนนิ่ง (สัญญาณไฟ 3 สี) */}
        <section className="surface-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-title-md">เกณฑ์ความเชื่อถือของแพลนนิ่ง</h2>
              <p className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ใช้เทียบระหว่างคิวรถ กะ A/B กับไฟล์แพลนนิ่ง (เกินเกณฑ์เหลืองจะแจ้งเตือนให้เช็กใหม่)
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTrustRules(DEFAULT_PLANNING_TRUST_RULES);
                writePlanningTrustRules(DEFAULT_PLANNING_TRUST_RULES);
                showToast('รีเซ็ตเกณฑ์ความเชื่อถือแพลนนิ่งเป็นค่าแนะนำแล้ว');
              }}
              className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-600 font-label text-[12px] cursor-pointer"
            >
              คืนค่าแนะนำ
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-emerald-700 dark:text-emerald-300">
                ตรงได้: ตัวต่าง (±%)
              </span>
              <input
                type="number"
                step="0.5"
                min={0.1}
                max={20}
                value={trustRules.greenBirdPct}
                onChange={(e) => updateTrustRule({ greenBirdPct: Number(e.target.value) || 0.1 })}
                className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-emerald-700 dark:text-emerald-300">
                ตรงได้: นน.เฉลี่ย (±กก.)
              </span>
              <input
                type="number"
                step="0.01"
                min={0.01}
                max={0.5}
                value={trustRules.greenAvgDiffKg}
                onChange={(e) => updateTrustRule({ greenAvgDiffKg: Number(e.target.value) || 0.01 })}
                className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-amber-700 dark:text-amber-300">
                เฝ้าระวัง: ตัวต่าง (±%)
              </span>
              <input
                type="number"
                step="0.5"
                min={trustRules.greenBirdPct}
                max={30}
                value={trustRules.yellowBirdPct}
                onChange={(e) => updateTrustRule({ yellowBirdPct: Number(e.target.value) || trustRules.greenBirdPct })}
                className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-amber-700 dark:text-amber-300">
                เฝ้าระวัง: นน.เฉลี่ย (±กก.)
              </span>
              <input
                type="number"
                step="0.01"
                min={trustRules.greenAvgDiffKg}
                max={1}
                value={trustRules.yellowAvgDiffKg}
                onChange={(e) => updateTrustRule({ yellowAvgDiffKg: Number(e.target.value) || trustRules.greenAvgDiffKg })}
                className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono tabular-nums"
              />
            </label>
          </div>
        </section>

        {/* 2.6 5 หมวดสินค้าหลัก + รายการย่อย & % Yield ของแพลนนิ่ง */}
        <section className="lg:col-span-2 surface-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
          <div>
            <h2 className="font-title text-title-md">หมวดสินค้าหลัก 5 ตัว · รายการย่อย &amp; % Yield ของแพลนนิ่ง</h2>
            <p className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ใส่ % ตามที่แพลนนิ่งใช้จริง เพื่อคำนวณประมาณการขาด/เกินชิ้นส่วนเวลารถจริงเข้าไม่ตรงแพลน และจัดการรายการย่อยข้างใต้แต่ละหมวด
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {categories.map((cat) => (
              <div
                key={cat.key}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-[15px] font-bold text-slate-900 dark:text-white">
                    {cat.name}
                  </span>
                  <label className="flex items-center gap-1.5 font-label text-[12px] text-slate-600 dark:text-slate-300">
                    <span>Yield</span>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      value={cat.yieldPct}
                      onChange={(e) => updateCategoryYield(cat.key, e.target.value)}
                      className="w-[74px] h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-[13px] text-right tabular-nums"
                    />
                    <span>%</span>
                  </label>
                </div>

                <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                  {cat.subItems.map((sub) => (
                    <span
                      key={sub}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[12px]"
                    >
                      <span>{sub}</span>
                      <button
                        type="button"
                        onClick={() => removeCategorySubItem(cat.key, sub)}
                        aria-label={`ลบ ${sub}`}
                        className="w-4 h-4 rounded-full hover:bg-rose-500 hover:text-white flex items-center justify-center text-[11px] leading-none cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>

                <div className="flex gap-1.5 pt-1">
                  <input
                    type="text"
                    value={newSubDrafts[cat.key] || ''}
                    onChange={(e) => setNewSubDrafts((p) => ({ ...p, [cat.key]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCategorySubItem(cat.key);
                      }
                    }}
                    placeholder={`เพิ่มรายการย่อยใต้${cat.name}...`}
                    className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-[12.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => addCategorySubItem(cat.key)}
                    className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-label text-[12px] font-semibold cursor-pointer shrink-0"
                  >
                    เพิ่ม
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3. ตั้งค่าส่วนลดของเหลือตามอายุและสภาพ */}
        <section className="surface-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md">เกณฑ์ราคาลดของเหลืออัตโนมัติ</h2>
          <div className="grid grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ลดตามอายุ (%/วัน)
              </span>
              <input
                type="number"
                min={0}
                value={state.discountRules.agePerDayPct}
                onChange={(e) => updateDiscountRules({ agePerDayPct: Number(e.target.value) || 0 })}
                className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                สภาพ: ปกติ / สินค้าใหม่ (%)
              </span>
              <input
                type="number"
                min={0}
                value={state.discountRules.conditionNormalPct ?? 0}
                onChange={(e) =>
                  updateDiscountRules({ conditionNormalPct: Number(e.target.value) || 0 })
                }
                className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                สภาพ: ดี (%)
              </span>
              <input
                type="number"
                min={0}
                value={state.discountRules.conditionGoodPct}
                onChange={(e) =>
                  updateDiscountRules({ conditionGoodPct: Number(e.target.value) || 0 })
                }
                className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                สภาพ: พอใช้ (%)
              </span>
              <input
                type="number"
                min={0}
                value={state.discountRules.conditionFairPct}
                onChange={(e) =>
                  updateDiscountRules({ conditionFairPct: Number(e.target.value) || 0 })
                }
                className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                สภาพ: ควรรีบขาย (%)
              </span>
              <input
                type="number"
                min={0}
                value={state.discountRules.conditionUrgentPct}
                onChange={(e) =>
                  updateDiscountRules({ conditionUrgentPct: Number(e.target.value) || 0 })
                }
                className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
              />
            </label>
          </div>
        </section>

        {/* 4. ตั้งค่ารหัส PIN */}
        <section className="surface-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-title text-title-md">เปลี่ยนรหัส PIN เข้าใช้งาน</h2>
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              รหัส 4 หลักสำหรับเจ้าของงาน
            </p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            value={pinInput}
            maxLength={4}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPinInput(cleaned);
              if (cleaned.length === 4) {
                updatePin(cleaned);
              }
            }}
            className="w-24 text-center min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
          />
        </section>

        {/* Danger Zone: Full App Reset (Start from 0) protected by password 'reset' */}
        <section className="rounded-3xl bg-rose-50/95 dark:bg-rose-950/40 border-2 border-rose-400/80 dark:border-rose-600/60 p-5 flex flex-col gap-3 shadow-sm mb-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-[17px] font-extrabold text-rose-800 dark:text-rose-200">
                รีเซ็ตแอปเริ่มใหม่จาก 0
              </h2>
              <p className="font-body text-[13px] text-rose-900/80 dark:text-rose-100/80 mt-0.5">
                ล้างยอดจอง คิวรอลง แผนผลิต 14 กะ &amp; รายวัน ของเหลือ ข้อเสนอลูกค้า คำขออนุมัติราคา และประวัติใบแจ้งหนี้ทั้งหมด เพื่อเริ่มต้นใช้งานใหม่สะอาดเอี่ยม (ต้องใส่รหัสผ่าน <strong>reset</strong>)
              </p>
              <p className="font-label text-[11.5px] text-emerald-800 dark:text-emerald-300 mt-1.5 font-bold">
                ✓ ข้อมูลที่ยังเก็บไว้: บัญชีเข้าสู่ระบบ · รายชื่อสินค้า/ช่องทาง · เลขบัญชี KBANK 038-153-1341 · รหัส PIN
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setResetPasswordInput('');
                setConfirmClearAll(true);
              }}
              className="min-h-[44px] px-5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 text-white font-label text-[13px] font-extrabold shadow-md hover:opacity-95 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap shrink-0"
            >
              รีเซ็ตแอปทั้งหมด (เริ่มจาก 0)
            </button>
          </div>
        </section>

        {confirmClearAll && (
          <div
            className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => {
              if (!isResettingApp) {
                setConfirmClearAll(false);
                setResetPasswordInput('');
              }
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border-2 border-rose-400 shadow-2xl p-6 flex flex-col gap-4"
            >
              <div>
                <h3 className="font-display text-[20px] font-extrabold text-rose-700 dark:text-rose-400">
                  ยืนยันรีเซ็ตแอปเริ่มจาก 0
                </h3>
                <p className="font-body text-[13px] text-slate-600 dark:text-slate-300 mt-1">
                  ข้อมูลการขายทั้งหมดทั้งในเครื่องและบนคลาวด์จะถูกล้างเป็นศูนย์และไม่สามารถกู้คืนได้ กรุณาพิมพ์คำว่า{' '}
                  <strong className="font-mono text-rose-600 dark:text-rose-400">reset</strong>{' '}
                  เพื่อยืนยัน
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                  ใส่รหัสยืนยัน (พิมพ์: reset)
                </span>
                <input
                  type="text"
                  autoFocus
                  disabled={isResettingApp}
                  value={resetPasswordInput}
                  onChange={(e) => setResetPasswordInput(e.target.value)}
                  placeholder="พิมพ์ reset ที่นี่"
                  className="h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border-2 border-rose-300 dark:border-rose-600/60 font-mono text-[15px] font-bold text-slate-900 dark:text-white tracking-wide focus:outline-none focus:border-rose-600"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isResettingApp}
                  onClick={() => {
                    setConfirmClearAll(false);
                    setResetPasswordInput('');
                  }}
                  className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-label text-[13px] font-bold cursor-pointer disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={
                    isResettingApp || resetPasswordInput.trim().toLowerCase() !== 'reset'
                  }
                  onClick={async () => {
                    if (resetPasswordInput.trim().toLowerCase() !== 'reset') return;
                    setIsResettingApp(true);
                    try {
                      await resetDemoData();
                      setConfirmClearAll(false);
                      setResetPasswordInput('');
                      setTimeout(() => {
                        window.location.reload();
                      }, 450);
                    } finally {
                      setIsResettingApp(false);
                    }
                  }}
                  className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-label text-[13px] font-extrabold cursor-pointer shadow-md disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isResettingApp ? 'กำลังล้างข้อมูล...' : 'ยืนยันรีเซ็ตเริ่มจาก 0'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
