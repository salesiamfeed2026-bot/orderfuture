import React, { useState } from 'react';
import { formatThaiWeekRange, shiftWeekStartDate, useAppStore } from '../store/useAppStore';

export const SystemSettings: React.FC = () => {
  const {
    state,
    setScreen,
    isDark,
    toggleTheme,
    toastMessage,
    user,
    cloudStatus,
    authError,
    isSigningInGoogle,
    clearAuthError,
    signInWithGoogle,
    signOutGoogle,
    setWeekStartDate,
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
      {/* Red Header */}
      <header className="holo-header sticky top-0 z-30 bg-brand-red text-light-on-primary px-page-margin md:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            onClick={() => setScreen('home')}
            aria-label="กลับหน้าแรก"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-primary transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-title-lg leading-tight text-light-on-primary truncate">
              ตั้งค่าสินค้า &amp; ส่วนลด
            </h1>
            <p className="font-label text-label-sm text-light-on-primary/90 truncate">
              เพิ่ม/แก้ไขได้ทันทีโดยไม่ต้องแก้โค้ด
            </p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-xs shrink-0">
          <span className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap">
            {toastMessage || 'บันทึกแล้ว'}
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="สลับโหมดสว่างหรือมืด"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-primary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[22px]">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-gutter-lg max-w-md md:max-w-3xl mx-auto w-full flex flex-col gap-gutter-lg">
        {/* 0. ฐานข้อมูลออนไลน์ (Firebase Cloud Sync) */}
        <section className="surface-card rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-title text-title-md flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-brand-red" aria-hidden="true">
                  cloud_sync
                </span>
                <span>ซิงก์ฐานข้อมูลออนไลน์ (Firebase)</span>
              </h2>
              <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {user
                  ? `เชื่อมต่อแล้ว: ${user.email} (${cloudStatus === 'synced' ? 'ข้อมูลตรงกันเรียลไทม์' : 'กำลังซิงก์'})`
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
              <h2 className="font-title text-title-md">รอบสัปดาห์ขายปัจจุบัน</h2>
              <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                อาทิตย์–เสาร์: {formatThaiWeekRange(state.weekStartDate)}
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
                ประวัติสัปดาห์ที่ปิดรอบแล้ว ({state.archivedWeeks.length})
              </span>
              {state.archivedWeeks.slice(0, 5).map((wk) => (
                <div
                  key={wk.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container font-label text-label-sm tabular-nums"
                >
                  <span>รอบ {wk.weekRangeLabel}</span>
                  <span>
                    ผลิต {wk.totalProdKg.toLocaleString()} • หัก {wk.totalDeductedKg.toLocaleString()} • จอง {wk.totalReservedKg.toLocaleString()} กก.
                  </span>
                </div>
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
