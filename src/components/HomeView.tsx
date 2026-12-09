import React, { useMemo, useState } from 'react';
import {
  DAYS_SHORT,
  SALE_DAY_ORDER,
  formatActualTodayThaiDate,
  formatSaleDayDate,
  formatSaleDayNumMonth,
  formatThaiDayDate,
  formatThaiWeekRange,
  useAppStore,
} from '../store/useAppStore';
import { getWeekdayColor } from '../utils/weekdayColors';

export const HomeView: React.FC = () => {
  const {
    state,
    setScreen,
    setPreorderTab,
    setPreorderReserveMode,
    isDark,
    toggleTheme,
    lockApp,
    user,
    cloudStatus,
    authError,
    isSigningInGoogle,
    clearAuthError,
    toastMessage,
    signInWithGoogle,
    getSaleDayInfo,
    totalWeeklyProductionKg,
    totalRemainingPreorderSignedKg,
    totalSurplusRemainingKg,
    pendingOrdersCount,
    pendingOrdersTotalKg,
    prioritizedPendingOrders,
  } = useAppStore();

  const todayIdx = new Date().getDay();
  const [selectedSummaryDay, setSelectedSummaryDay] = useState<number>(
    todayIdx === 0 || todayIdx === 6 ? 1 : todayIdx
  );
  const todayLabel = formatActualTodayThaiDate();
  const weekRangeLabel = formatThaiWeekRange(state.weekStartDate);
  const topPending = prioritizedPendingOrders[0];

  const daySummary = useMemo(
    () => getSaleDayInfo(selectedSummaryDay),
    [getSaleDayInfo, selectedSummaryDay]
  );

  const deficitDays = useMemo(() => {
    const list: { dayIndex: number; dayShort: string; deficitKg: number }[] = [];
    for (let d = 0; d < 7; d++) {
      const info = getSaleDayInfo(d);
      if (info.hasDeficit || info.totalSignedRemainingKg < 0) {
        const minDeficit = info.rows.reduce(
          (acc, r) => (r.signedRemainingKg < 0 ? acc + r.signedRemainingKg : acc),
          0
        );
        list.push({
          dayIndex: d,
          dayShort: DAYS_SHORT[d],
          deficitKg: minDeficit,
        });
      }
    }
    return list;
  }, [getSaleDayInfo]);

  const handleOpenPendingQueue = () => {
    setPreorderTab('reserve');
    setPreorderReserveMode('queue');
    setScreen('preorder-hub');
  };

  const isWeeklyShortfall = totalRemainingPreorderSignedKg < 0;

  return (
    <div className="min-h-screen bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background flex flex-col">
      {/* Clean White Day / Black Night Header */}
      <header className="sticky top-0 z-30 bg-white dark:bg-[#111318] border-b border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface px-page-margin md:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span className="material-symbols-outlined text-[26px] text-brand-red shrink-0" aria-hidden="true">
            storefront
          </span>
          <div className="min-w-0">
            <h1 className="font-headline text-title-lg leading-tight truncate">
              ระบบขายไก่สด
            </h1>
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              วันนี้ {todayLabel} • ขายล่วงหน้ารอบ {weekRangeLabel}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-xs shrink-0">
          <button
            type="button"
            disabled={isSigningInGoogle}
            onClick={() => {
              if (!user) {
                void signInWithGoogle();
              } else {
                setScreen('settings');
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red disabled:opacity-60 font-label text-label-sm whitespace-nowrap transition-colors"
            title={user ? `ซิงก์แล้ว: ${user.email}` : 'กดเพื่อเชื่อมต่อซิงก์ข้ามเครื่อง'}
          >
            <span className="material-symbols-outlined text-[16px] text-brand-red" aria-hidden="true">
              {isSigningInGoogle
                ? 'hourglass_top'
                : cloudStatus === 'synced'
                  ? 'cloud_done'
                  : 'cloud_upload'}
            </span>
            <span className="sm:hidden">
              {isSigningInGoogle
                ? 'กำลังเชื่อม...'
                : cloudStatus === 'synced'
                  ? 'ซิงก์แล้ว'
                  : 'Google'}
            </span>
            <span className="hidden sm:inline">
              {isSigningInGoogle
                ? 'กำลังเปิด Google...'
                : cloudStatus === 'synced'
                  ? 'ซิงก์ข้ามเครื่องแล้ว'
                  : 'ซิงก์ Google'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setScreen('settings')}
            aria-label="ตั้งค่าระบบ"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[22px]">settings</span>
          </button>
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
          <button
            type="button"
            onClick={lockApp}
            aria-label="ล็อกหน้าจอ"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[22px]">lock</span>
          </button>
        </div>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg max-w-md md:max-w-3xl mx-auto w-full">
        {authError && (
          <section
            role="alert"
            className="rounded-lg bg-light-error-container dark:bg-dark-error-container border border-light-error dark:border-dark-error p-gutter-md flex items-start justify-between gap-gutter-sm"
          >
            <div className="flex items-start gap-2 min-w-0">
              <span className="material-symbols-outlined text-[20px] text-light-error dark:text-dark-error shrink-0">
                error
              </span>
              <div className="flex flex-col gap-2 min-w-0">
                <p className="font-body text-body-md text-light-on-error-container dark:text-dark-on-error-container break-words">
                  {authError}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isSigningInGoogle}
                    onClick={() => void signInWithGoogle()}
                    className="px-3 py-1 rounded-md bg-brand-red text-light-on-primary font-label text-label-sm"
                  >
                    ลองเข้าสู่ระบบใหม่
                  </button>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    className="px-3 py-1 rounded-md bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-label-sm"
                  >
                    ปิดแจ้งเตือน
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {toastMessage && !authError && (
          <div className="rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-label text-label-sm text-center">
            {toastMessage}
          </div>
        )}

        {/* Today's Quick Status */}
        <section className="grid grid-cols-2 gap-gutter-md">
          <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ยอดผลิตสัปดาห์นี้
            </span>
            <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {totalWeeklyProductionKg.toLocaleString()} กก.
            </span>
            <span
              className={`font-label text-label-sm tabular-nums ${
                isWeeklyShortfall || deficitDays.length > 0
                  ? 'text-light-error dark:text-dark-error'
                  : 'text-success dark:text-success-container'
              }`}
            >
              {isWeeklyShortfall
                ? `ขาดผลิต ${totalRemainingPreorderSignedKg.toLocaleString()} กก.`
                : deficitDays.length > 0
                  ? `มี ${deficitDays.length} วันยอดติดลบ`
                  : `เหลือพร้อมขาย ${totalRemainingPreorderSignedKg.toLocaleString()} กก.`}
            </span>
          </article>
          <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ของเหลือรอขายวันนี้
            </span>
            <span className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
              {totalSurplusRemainingKg.toLocaleString()} กก.
            </span>
            <span className="font-label text-label-sm text-warning dark:text-warning-container">
              {state.surplusBids.length > 0
                ? `มี ${state.surplusBids.length} ข้อเสนอใหม่`
                : 'ยังไม่มีข้อเสนอใหม่'}
            </span>
          </article>
        </section>

        {/* Negative Stock Alert Banner (if any day has deficit) */}
        {deficitDays.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setPreorderTab('audit');
              setScreen('preorder-hub');
            }}
            className="text-left rounded-lg bg-light-error-container dark:bg-dark-error-container border border-light-error dark:border-dark-error px-gutter-md py-gutter-sm flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[20px] text-light-error dark:text-dark-error shrink-0">
                warning
              </span>
              <p className="font-label text-label-sm text-light-on-error-container dark:text-dark-on-error-container truncate">
                พบยอดติดลบในวันขาย:{' '}
                {deficitDays
                  .map(
                    (d) =>
                      `${formatSaleDayDate(state.weekStartDate, d.dayIndex)} (${d.deficitKg.toLocaleString()} กก.)`
                  )
                  .join(', ')}
              </p>
            </div>
            <span className="font-label text-label-sm text-light-error dark:text-dark-error whitespace-nowrap shrink-0 underline">
              ตรวจ/แก้
            </span>
          </button>
        )}

        {/* Full-Day Summary Card (อา.–ส.) */}
        <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                สรุปยอดประจำวัน — {formatSaleDayDate(state.weekStartDate, selectedSummaryDay)}
              </h2>
              <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                กะ A เช้า (06:00–15:40) เหลือสะสม {daySummary.currAShiftStock.totalSignedRemainingKg.toLocaleString()} กก. · กะ B ค่ำ (20:00–04:00) เหลือสะสม {daySummary.tonightBShiftStock.totalSignedRemainingKg.toLocaleString()} กก.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreorderTab('reserve');
                setPreorderReserveMode('single');
                setScreen('preorder-hub');
              }}
              className="px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high hover:border-brand-red border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap shrink-0"
            >
              จัดการวันขายนี้ →
            </button>
          </div>

          {/* 7-Day Selector with Real Dates + 7 Thai Weekday Colors */}
          <div className="grid grid-cols-7 gap-1" role="group" aria-label="เลือกวันขายดูสรุปทั้งวัน">
            {SALE_DAY_ORDER.map((idx) => {
              const label = DAYS_SHORT[idx];
              const dateText = formatSaleDayNumMonth(state.weekStartDate, idx);
              const dInfo = getSaleDayInfo(idx);
              const isSelected = selectedSummaryDay === idx;
              const dayColor = getWeekdayColor(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedSummaryDay(idx)}
                  className={`min-h-[54px] px-0.5 py-1 rounded-md border font-label text-label-sm flex flex-col items-center justify-center transition-colors ${
                    isSelected
                      ? dayColor.pickerActiveClass
                      : `${dayColor.pickerIdleClass} ${dInfo.isSaleDayClosed ? 'opacity-55' : ''}`
                  }`}
                >
                  <span className={`leading-tight ${dInfo.isSaleDayClosed ? 'line-through' : ''}`}>
                    {label}
                  </span>
                  <span className="text-[9px] leading-tight opacity-90 whitespace-nowrap">
                    {dateText}
                  </span>
                  <span className="text-[10px] leading-tight font-mono opacity-95 tabular-nums">
                    {dInfo.isSaleDayClosed
                      ? 'หยุด'
                      : dInfo.hasDeficit
                        ? 'ติดลบ'
                        : `${dInfo.totalReservedKg.toLocaleString()}`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Daily KPI Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 tabular-nums">
            <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-2.5">
              <span className="block font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ผลิตวันนี้ (A + B)
              </span>
              <span className="font-mono text-title-md">
                {daySummary.totalSourceKg.toLocaleString()} กก.
              </span>
              <span className="block font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                A {daySummary.currAShiftStock.totalSourceKg.toLocaleString()} · B {daySummary.tonightBShiftStock.totalSourceKg.toLocaleString()}
              </span>
            </div>
            <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-2.5">
              <span className="block font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                หักช่องทาง / ทบเมื่อวาน
              </span>
              <span className="font-mono text-title-md">
                {daySummary.totalDeductedKg.toLocaleString()} กก.
              </span>
              <span className="block font-mono text-[11px] text-light-primary dark:text-dark-primary">
                ทบเมื่อวาน {(daySummary.currAShiftStock.totalPrevCarryoverKg + daySummary.tonightBShiftStock.totalPrevCarryoverKg).toLocaleString()} กก.
              </span>
            </div>
            <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-2.5">
              <span className="block font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ขายลูกค้า ({daySummary.reservationsCount} บิล)
              </span>
              <span className="font-mono text-title-md text-light-primary dark:text-dark-primary">
                {daySummary.totalReservedKg.toLocaleString()} กก.
              </span>
              <span className="block font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {daySummary.totalReservedBaht.toLocaleString()} บ. (ค้าง {daySummary.unpaidReservedBaht.toLocaleString()})
              </span>
            </div>
            <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-2.5">
              <span className="block font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                เหลือสะสม (A / B)
              </span>
              <span
                className={`font-mono text-title-md ${
                  daySummary.hasDeficit || daySummary.totalSignedRemainingKg < 0
                    ? 'text-light-error dark:text-dark-error'
                    : 'text-success dark:text-success-container'
                }`}
              >
                {daySummary.totalSignedRemainingKg.toLocaleString()} กก.
              </span>
              <span className="block font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                A {daySummary.currAShiftStock.totalSignedRemainingKg.toLocaleString()} · B {daySummary.tonightBShiftStock.totalSignedRemainingKg.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Per-Product Breakdown Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 tabular-nums">
            {daySummary.rows.map((row) => {
              const hasAnyDeficit = row.currACumulativeKg < 0 || row.currBCumulativeKg < 0;
              return (
                <div
                  key={row.product}
                  className={`rounded-sm px-2.5 py-1.5 border text-label-sm ${
                    hasAnyDeficit
                      ? 'bg-light-error-container/50 border-light-error text-light-on-error-container'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-label truncate">{row.product}</span>
                    <span
                      className={`font-mono text-[11px] whitespace-nowrap ${
                        hasAnyDeficit
                          ? 'text-light-error dark:text-dark-error font-semibold'
                          : 'text-success dark:text-success-container'
                      }`}
                    >
                      A {row.currACumulativeKg} · B {row.currBCumulativeKg}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] opacity-80">
                    มี {row.netSupplyKg} · จอง {row.reservedKg}
                    {row.pulledFromPrevKg > 0 ? ` · ทบ +${row.pulledFromPrevKg}` : ''}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Pending Queue Quick Alert Strip */}
        {pendingOrdersCount > 0 && (
          <button
            type="button"
            onClick={handleOpenPendingQueue}
            className="text-left rounded-lg bg-light-error-container/65 dark:bg-dark-surface-container-low border-2 border-brand-red px-gutter-md py-gutter-sm flex items-center justify-between gap-2 hover:bg-light-error-container/90 dark:hover:bg-dark-surface-container transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="material-symbols-outlined text-[22px] text-brand-red shrink-0" aria-hidden="true">
                inbox
              </span>
              <div className="min-w-0">
                <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate tabular-nums">
                  ออเดอร์รอลงยอด {pendingOrdersCount} ราย ({pendingOrdersTotalKg.toLocaleString()} กก.)
                </p>
                {topPending && (
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    ควรลงก่อน #1: {topPending.order.customer} ({topPending.totalKg.toLocaleString()} กก.)
                  </p>
                )}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-brand-red text-light-on-primary-container font-label text-label-sm whitespace-nowrap shrink-0">
              เปิดคิว
            </span>
          </button>
        )}

        {/* 2 BIG BUTTONS */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md" aria-label="เมนูหลัก">
          <button
            type="button"
            onClick={() => setScreen('preorder-hub')}
            className="text-left rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl flex items-center gap-gutter-lg hover:border-brand-red active:scale-[0.98] transition-all duration-state-change"
          >
            <div className="w-16 h-16 rounded-lg bg-brand-red text-light-on-primary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                calendar_month
              </span>
            </div>
            <div className="flex-1 flex flex-col gap-gutter-xs min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  ขายล่วงหน้า
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 tabular-nums ${
                    pendingOrdersCount > 0
                      ? 'bg-brand-red text-light-on-primary-container'
                      : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                  }`}
                >
                  {pendingOrdersCount > 0 ? `รอลง ${pendingOrdersCount} ราย` : '5 แท็บ'}
                </span>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ยอดผลิต 14 กะ, AI อ่านตาราง, หักยอด, จองลูกค้า และเอกสาร
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setScreen('daily-surplus')}
            className="text-left rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl flex items-center gap-gutter-lg hover:border-brand-red active:scale-[0.98] transition-all duration-state-change"
          >
            <div className="w-16 h-16 rounded-lg bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                sell
              </span>
            </div>
            <div className="flex-1 flex flex-col gap-gutter-xs min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  ขายของเหลือรายวัน
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm whitespace-nowrap shrink-0">
                  วิเคราะห์คุ้มสุด
                </span>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ลงของเหลือตามอายุสินค้า ข้อเสนอลูกค้า และตัวช่วยตัดสินใจควรขายใคร
              </p>
            </div>
          </button>
        </section>

        {/* Quick Links: Desktop Matrix, Customer Summary & Settings */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
          <button
            type="button"
            onClick={() => setScreen('preorder-desktop')}
            className="min-h-[48px] px-3 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red flex items-center justify-center gap-2 font-label text-label-lg transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px] text-brand-red shrink-0" aria-hidden="true">
              desktop_windows
            </span>
            <span className="truncate">ตารางคอมพ์ 14 กะ</span>
          </button>
          <button
            type="button"
            onClick={() => setScreen('customer-confirm')}
            className="min-h-[48px] px-3 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red flex items-center justify-center gap-2 font-label text-label-lg transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px] text-brand-red shrink-0" aria-hidden="true">
              fact_check
            </span>
            <span className="truncate">สรุปคอนเฟิร์มลูกค้า</span>
          </button>
          <button
            type="button"
            onClick={() => setScreen('settings')}
            className="min-h-[48px] px-3 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red flex items-center justify-center gap-2 font-label text-label-lg transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px] text-brand-red shrink-0" aria-hidden="true">
              tune
            </span>
            <span className="truncate">ตั้งค่าสินค้า/ส่วนลด</span>
          </button>
        </section>

        {/* Shift Schedule Quick Reference */}
        <section className="surface-card rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
          <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-brand-red" aria-hidden="true">
              schedule
            </span>
            <span>ระบบบัญชีสต็อกแบบ Excel (แยก กะ A และ กะ B · ทบสะสมอัตโนมัติ)</span>
          </h3>
          <div className="grid grid-cols-1 gap-gutter-xs font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <p>
              <strong className="text-light-on-surface dark:text-dark-on-surface">
                1. กะ A เช้า (06:00–15:40 น.):
              </strong>{' '}
              นับยอดที่มีวันนี้แยกเฉพาะกะ A และทบยอดเหลือเมื่อวานเป็น{' '}
              <strong className="text-light-on-surface dark:text-dark-on-surface">เหลือสะสม</strong> ให้อัตโนมัติ (ชำระก่อน 16:00 น. วันก่อนรับ)
            </p>
            <p>
              <strong className="text-light-on-surface dark:text-dark-on-surface">
                2. กะ B ค่ำ (20:00–04:00 น.):
              </strong>{' '}
              แยกบัญชีอิสระจาก กะ A ทบยอดสะสมต่อเนื่องรายวัน • หากกะใดขาดสามารถกด{' '}
              <strong className="text-light-on-surface dark:text-dark-on-surface">ดึงข้ามกะ</strong> หรือโยกลูกค้าไปรับอีกกะได้ทันที
            </p>
            <p className="font-label text-label-sm text-light-primary dark:text-dark-primary pt-1">
              รอบสัปดาห์นี้: อาทิตย์ {formatThaiDayDate(state.weekStartDate, 0)} – เสาร์ {formatSaleDayDate(state.weekStartDate, 6)}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};
