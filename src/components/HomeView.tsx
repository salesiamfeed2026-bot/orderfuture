import React from 'react';
import { formatThaiDayDate, formatThaiWeekRange, useAppStore } from '../store/useAppStore';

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
    totalWeeklyProductionKg,
    totalSurplusRemainingKg,
    pendingOrdersCount,
    pendingOrdersTotalKg,
    prioritizedPendingOrders,
  } = useAppStore();

  const todayIdx = new Date().getDay();
  const todayLabel = formatThaiDayDate(state.weekStartDate, todayIdx);
  const weekRangeLabel = formatThaiWeekRange(state.weekStartDate);
  const topPending = prioritizedPendingOrders[0];

  const handleOpenPendingQueue = () => {
    setPreorderTab('reserve');
    setPreorderReserveMode('queue');
    setScreen('preorder-hub');
  };

  return (
    <div className="min-h-screen bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background flex flex-col">
      {/* Red App Header */}
      <header className="holo-header sticky top-0 z-30 bg-brand-red text-light-on-primary-container px-page-margin md:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span className="material-symbols-outlined text-[26px] shrink-0" aria-hidden="true">
            storefront
          </span>
          <div className="min-w-0">
            <h1 className="font-headline text-title-lg leading-tight text-light-on-primary truncate">
              ระบบขายไก่สด
            </h1>
            <p className="font-label text-label-sm text-light-on-primary/90 truncate">
              {todayLabel} • รอบ {weekRangeLabel}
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
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-60 text-light-on-primary font-label text-label-sm whitespace-nowrap transition-colors"
            title={user ? `ซิงก์แล้ว: ${user.email}` : 'กดเพื่อเชื่อมต่อซิงก์ข้ามเครื่อง'}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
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
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-light-primary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[22px]">settings</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="สลับโหมดสว่างหรือมืด"
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-light-primary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[22px]">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
          <button
            type="button"
            onClick={lockApp}
            aria-label="ล็อกหน้าจอ"
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-light-primary transition-colors duration-state-change"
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
              ยอดล่วงหน้าสัปดาห์นี้
            </span>
            <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {totalWeeklyProductionKg.toLocaleString()} กก.
            </span>
            <span className="font-label text-label-sm text-success dark:text-success-container">
              ตรวจยอดตรง 100%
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
                ยอดผลิต 14 กะ, หักยอด, คิวรอลงยอด/จองลูกค้า, ตรวจย้าย และเอกสาร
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

        {/* Quick Links: Desktop Matrix & Settings */}
        <section className="grid grid-cols-2 gap-gutter-sm">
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
            <span>รอบรับของประจำวัน</span>
          </h3>
          <div className="grid grid-cols-1 gap-gutter-xs font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <p>
              <strong className="text-light-on-surface dark:text-dark-on-surface">กะ A:</strong> 06:00 – 15:40 (โหลดศูนย์กระจายและลูกค้าพิเศษก่อน)
            </p>
            <p>
              <strong className="text-light-on-surface dark:text-dark-on-surface">กะ B:</strong> 20:00 – 04:00 (ต้องชำระเงินก่อน 16:00 น.)
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};
