import React, { useEffect, useState } from 'react';
import {
  formatThaiDayDate,
  formatThaiWeekRange,
  shiftWeekStartDate,
  useAppStore,
} from '../store/useAppStore';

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
  } = useAppStore();

  const [newProdName, setNewProdName] = useState('');
  const [newChanName, setNewChanName] = useState('');
  const [pinInput, setPinInput] = useState(state.pin);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [teamPasscodeDraft, setTeamPasscodeDraft] = useState('');
  const [joinPasscodeDraft, setJoinPasscodeDraft] = useState('');
  const [joinDeviceLabel, setJoinDeviceLabel] = useState('');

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
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Clean White Day / Black Night Header */}
      <header className="sticky top-0 z-30 bg-white dark:bg-[#111318] border-b border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface px-page-margin md:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            onClick={() => setScreen('home')}
            aria-label="กลับหน้าแรก"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-title-lg leading-tight truncate">
              ตั้งค่าสินค้า &amp; ส่วนลด
            </h1>
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              เพิ่ม/แก้ไขได้ทันทีโดยไม่ต้องแก้โค้ด
            </p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-xs shrink-0">
          {toastMessage && (
            <span className="px-2.5 py-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container font-label text-label-sm whitespace-nowrap">
              {toastMessage}
            </span>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="สลับโหมดสว่างหรือมืด"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[22px]">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-gutter-lg max-w-md md:max-w-3xl mx-auto w-full flex flex-col gap-gutter-lg">
        {/* 0. ฐานข้อมูลออนไลน์ (Firebase Cloud Sync) + รหัสเชื่อมทีมข้ามเครื่อง */}
        <section className="surface-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-title text-title-md flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-brand-red" aria-hidden="true">
                  cloud_sync
                </span>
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
                    <span className="material-symbols-outlined text-[18px] text-brand-red" aria-hidden="true">
                      vpn_key
                    </span>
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
                    <span className="material-symbols-outlined text-[14px]">close</span>
                  </button>
                )}
              </span>
            ))}
          </div>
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
                    <span className="material-symbols-outlined text-[14px]">close</span>
                  </button>
                )}
              </span>
            ))}
          </div>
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

        {/* Clear All Data & Start Fresh */}
        <div className="flex flex-wrap items-center justify-end gap-2 pb-6">
          {!confirmClearAll ? (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="min-h-[44px] px-4 rounded-md border border-light-error/60 text-light-error dark:text-dark-error hover:bg-light-error-container/40 font-label text-label-sm transition-colors"
            >
              ล้างข้อมูลทั้งหมด (เริ่มใหม่ว่างเปล่า)
            </button>
          ) : (
            <>
              <span className="font-label text-label-sm text-light-error dark:text-dark-error">
                ยืนยันล้างยอดจอง คิวรอลง และของเหลือทั้งหมด?
              </span>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="min-h-[40px] px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  setConfirmClearAll(false);
                }}
                className="min-h-[40px] px-4 rounded-md bg-light-error text-light-on-primary font-label text-label-sm"
              >
                ยืนยันล้างข้อมูล
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
