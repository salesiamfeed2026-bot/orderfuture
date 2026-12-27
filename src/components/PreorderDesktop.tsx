import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CuteIcon } from './CuteIcons';
import {
  DAYS_FULL,
  SALE_DAY_ORDER,
  SHIFTS_14,
  formatSaleDayDate,
  formatShiftProdDate,
  formatThaiDayDate,
  formatThaiWeekRange,
  getCustomerPickupWindow,
  shiftWeekStartDate,
  useAppStore,
} from '../store/useAppStore';
import { ExcelScheduleSheet } from './ExcelScheduleSheet';
import { ReservationEditModal } from './ReservationEditModal';
import { SignedNumberInput } from './SignedNumberInput';
import { exportProductionSummaryPdf } from '../utils/pdfExport';
import {
  buildProductionSummaryLineText,
  buildProductionSummaryReportData,
} from '../utils/productionSummaryBuilder';
import {
  formatFullThaiDate,
  getLocalTodayIso,
  getSundayIsoOf,
} from '../utils/dateHelpers';
import { getWeekdayColor } from '../utils/weekdayColors';

export const PreorderDesktop: React.FC = () => {
  const {
    state,
    setScreen,
    setPreorderTab,
    setPreorderReserveMode,
    isDark,
    toggleTheme,
    toastMessage,
    cloudStatus,
    updateShiftCell,
    toggleShiftClosed,
    getSaleDayInfo,
    setWeekStartDate,
    savedWeekDates,
    isCurrentWeekSaved,
    showToast,
    totalWeeklyProductionKg,
    totalChannelsDeductedKg,
    totalReservedKg,
    totalRemainingPreorderSignedKg,
  } = useAppStore();

  const [viewMode, setViewMode] = useState<'excel' | 'matrix14'>('excel');
  const [excelProduct, setExcelProduct] = useState<string>(state.products[0] || 'อก');
  const [editingResId, setEditingResId] = useState<string | null>(null);
  const [isDownloadingProdPdf, setIsDownloadingProdPdf] = useState(false);

  const closedCount = SHIFTS_14.filter((sh) => !!state.closedShifts?.[sh.id]).length;

  // Column totals per product across active (open) shifts
  const productTotals = state.products.reduce<Record<string, number>>((acc, prod) => {
    acc[prod] = SHIFTS_14.reduce((s, sh) => {
      if (state.closedShifts?.[sh.id]) return s;
      return s + (state.shiftProduction[sh.id]?.[prod] || 0);
    }, 0);
    return acc;
  }, {});

  // Reserved kg per shiftId
  const reservedByShift = SHIFTS_14.reduce<Record<string, number>>((acc, sh) => {
    acc[sh.id] = state.reservations
      .filter((r) => r.status !== 'ยกเลิก' && r.shiftId === sh.id)
      .reduce((s, r) => s + r.kg, 0);
    return acc;
  }, {});

  const saleDaysSummary = useMemo(
    () => SALE_DAY_ORDER.map((dayIdx) => getSaleDayInfo(dayIdx)),
    [getSaleDayInfo]
  );

  // Collect exact cumulative deficit alerts across กะ A and กะ B
  const negativeAlerts = useMemo(() => {
    const items: string[] = [];
    saleDaysSummary.forEach((dInfo) => {
      const dateStr = formatSaleDayDate(state.weekStartDate, dInfo.dayIndex);
      if (!dInfo.isCurrAClosed) {
        dInfo.currAShiftStock.rows.forEach((r) => {
          if (r.signedRemainingKg < 0) {
            items.push(
              `กะ A เช้า ${dateStr} 06:00–15:40 (${r.product}): ขาดสะสม ${Math.abs(r.signedRemainingKg).toLocaleString()} กก.`
            );
          }
        });
      }
      if (!dInfo.isCurrBClosed) {
        dInfo.tonightBShiftStock.rows.forEach((r) => {
          if (r.signedRemainingKg < 0) {
            items.push(
              `กะ B ค่ำ ${dateStr} 20:00–04:00 (${r.product}): ขาดสะสม ${Math.abs(r.signedRemainingKg).toLocaleString()} กก.`
            );
          }
        });
      }
    });
    return items;
  }, [state.weekStartDate, saleDaysSummary]);

  const weeklyBookedBaht = useMemo(
    () => saleDaysSummary.reduce((s, d) => s + d.totalReservedBaht, 0),
    [saleDaysSummary]
  );

  const isShortfall = totalRemainingPreorderSignedKg < 0 || negativeAlerts.length > 0;

  const productionSummaryData = useMemo(
    () => buildProductionSummaryReportData(state, getSaleDayInfo),
    [state, getSaleDayInfo]
  );

  const handleDownloadProdPdf = async () => {
    if (isDownloadingProdPdf) return;
    setIsDownloadingProdPdf(true);
    try {
      await exportProductionSummaryPdf(productionSummaryData);
      showToast('ดาวน์โหลดไฟล์สรุปรวมส่งฝ่ายผลิต (PDF) เรียบร้อยแล้ว');
    } catch {
      showToast('ไม่สามารถสร้างไฟล์ PDF ได้ กรุณาลองอีกครั้ง');
    } finally {
      setIsDownloadingProdPdf(false);
    }
  };

  const handleCopyProdLine = async () => {
    const text = buildProductionSummaryLineText(productionSummaryData);
    try {
      await navigator.clipboard.writeText(text);
      showToast('คัดลอกสรุปรวมส่งฝ่ายผลิต (LINE) แล้ว');
    } catch {
      showToast('ไม่สามารถคัดลอกอัตโนมัติได้ ลองดาวน์โหลด PDF หรือคัดลอกจากหน้าเอกสาร');
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-light-on-background dark:text-dark-on-background">
      {/* Candy-Jewel Indigo/Violet Header */}
      <header className="sticky top-[52px] lg:top-0 z-20 mx-3 md:mx-6 mt-2 md:mt-3 rounded-3xl glass-panel overflow-hidden border-2 border-indigo-300/80 dark:border-indigo-500/40 shadow-[0_12px_32px_-8px_rgba(99,102,241,0.34)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
        <div className="px-4 md:px-6 py-3 flex items-center justify-between gap-gutter-md bg-gradient-to-r from-indigo-500/12 via-violet-500/8 to-fuchsia-500/12">
          <div className="flex items-center gap-3 min-w-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.08, x: -2 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => setScreen('home')}
              aria-label="กลับหน้าแรก"
              className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/30 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <CuteIcon name="arrow-back" size={20} />
            </motion.button>
            <div className="w-10 h-10 rounded-2xl bg-white/85 dark:bg-slate-900/70 border border-indigo-200 dark:border-indigo-500/30 shadow-sm items-center justify-center shrink-0 hidden sm:flex">
              <CuteIcon name="table" size={24} ambient />
            </div>
            <div className="min-w-0">
              <h1 className="font-headline text-headline-md font-extrabold leading-tight truncate bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 dark:from-indigo-200 dark:via-violet-200 dark:to-fuchsia-200 bg-clip-text text-transparent">
                ตารางขายล่วงหน้า 14 กะ (มุมมองคอมพิวเตอร์)
              </h1>
              <p className="font-label text-label-sm font-semibold text-indigo-900/80 dark:text-indigo-100/80 truncate">
                รอบ {formatThaiWeekRange(state.weekStartDate)} · แยก กะ A เช้า (06:00–15:40) และ กะ B ค่ำ (20:00–04:00) · ทบยอดเหลือสะสมอัตโนมัติทุกวัน
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(toastMessage || cloudStatus === 'synced') && (
              <span className="px-3 py-1.5 rounded-2xl cta-emerald-gradient text-white shadow-sm font-label text-label-sm font-bold whitespace-nowrap">
                {toastMessage || (cloudStatus === 'synced' ? 'ซิงก์คลาวด์แล้ว' : 'บันทึกในเครื่อง')}
              </span>
            )}
            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setScreen('preorder-hub')}
              className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl cta-sky-gradient text-white shadow-sm font-label text-label-sm font-bold whitespace-nowrap cursor-pointer"
            >
              <CuteIcon name="phone" size={18} />
              <span>มุมมองมือถือ</span>
            </motion.button>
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

      <main className="flex-1 px-gutter-md md:px-gutter-xl py-gutter-xl max-w-[1620px] mx-auto w-full flex flex-col gap-gutter-xl">
        {/* Quick Week Switcher */}
        <section className="rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-title text-title-md">
                  ขายล่วงหน้ารอบ {formatThaiWeekRange(state.weekStartDate)}
                </span>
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
                ตาราง 7 วัน (อา.–ส.) เรียงตามเวลา กะ A (06:00–15:40) → กะ B (20:00–04:00) · สต็อกเหลือทบต่อเนื่องข้ามกะอัตโนมัติ
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, -1))}
                className="min-h-[38px] px-3 rounded-xl bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-brand-red"
              >
                ← สัปดาห์ก่อน
              </button>
              <label
                className="min-h-[38px] px-2.5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red flex items-center gap-1.5 cursor-pointer"
                title="เลือกวันที่จะดูตาราง"
              >
                <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300 hidden sm:inline">
                  เลือกวัน:
                </span>
                <input
                  type="date"
                  value={state.weekStartDate}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setWeekStartDate(getSundayIsoOf(e.target.value));
                    showToast(`เปิดสัปดาห์ของวัน ${formatFullThaiDate(e.target.value)} แล้ว`);
                  }}
                  aria-label="เลือกวันที่จะดูตาราง"
                  className="bg-transparent font-mono text-[12.5px] font-semibold outline-none cursor-pointer"
                />
              </label>
              {state.weekStartDate !== getSundayIsoOf(getLocalTodayIso()) && (
                <button
                  type="button"
                  onClick={() => {
                    const wk = getSundayIsoOf(getLocalTodayIso());
                    setWeekStartDate(wk);
                    showToast(`กลับมาสัปดาห์นี้แล้ว`);
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-label text-label-sm font-bold"
                >
                  สัปดาห์นี้
                </button>
              )}
              <button
                type="button"
                onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, 1))}
                className="min-h-[38px] px-3 rounded-xl bg-brand-red text-light-on-primary-container font-label text-label-sm"
              >
                สัปดาห์หน้า →
              </button>
            </div>
          </div>
          {savedWeekDates.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                สลับดูรอบที่บันทึกไว้:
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
                        : 'bg-light-surface-container dark:bg-dark-surface-container-high border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red'
                    }`}
                  >
                    {formatThaiWeekRange(wk)}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Top Summary Metrics */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
          <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ยอดผลิตทั้งสัปดาห์ (14 กะ)
            </span>
            <p className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {totalWeeklyProductionKg.toLocaleString()} กก.
            </p>
          </article>
          <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              หักช่องทางทั้งสัปดาห์ (7 วัน)
            </span>
            <p className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {totalChannelsDeductedKg.toLocaleString()} กก.
            </p>
          </article>
          <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              จองลูกค้าแล้ว ({weeklyBookedBaht.toLocaleString()} บ.)
            </span>
            <p className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {totalReservedKg.toLocaleString()} กก.
            </p>
          </article>
          <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {totalRemainingPreorderSignedKg < 0 ? 'ขาดกำลังผลิต (ต้องเพิ่ม)' : 'คงเหลือพร้อมขาย'}
            </span>
            <p
              className={`font-display text-display-lg-mobile md:text-display-lg tabular-nums ${
                totalRemainingPreorderSignedKg < 0
                  ? 'text-light-error dark:text-dark-error'
                  : 'text-success dark:text-success-container'
              }`}
            >
              {totalRemainingPreorderSignedKg.toLocaleString()} กก.
            </p>
          </article>
        </section>

        {/* Negative Stock Alert Panel */}
        {negativeAlerts.length > 0 && (
          <section
            role="alert"
            className="rounded-3xl glass-card-rose border-2 border-rose-400/70 p-gutter-md flex flex-col gap-2 shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CuteIcon name="warning" size={24} ambient />
                <h2 className="font-title text-title-md text-rose-900 dark:text-rose-100">
                  แจ้งเตือนจุดที่ยอดติดลบ ({negativeAlerts.length} จุด) — กรุณาเพิ่มยอดผลิตหรือย้ายกะ
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setScreen('preorder-hub')}
                className="px-3 py-1 rounded-full bg-brand-red text-light-on-primary font-label text-label-sm whitespace-nowrap"
              >
                ไปตรวจ/ย้ายยอด →
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {negativeAlerts.map((msg) => (
                <span
                  key={msg}
                  className="px-2.5 py-1 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-error dark:text-dark-error font-mono text-label-sm tabular-nums"
                >
                  {msg}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* View Mode Switcher: Excel Side-by-Side vs Compact 14-Shift Matrix */}
        <section className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high gap-1">
            <button
              type="button"
              onClick={() => setViewMode('excel')}
              className={`min-h-[38px] px-3.5 rounded-md font-label text-label-sm transition-colors ${
                viewMode === 'excel'
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-brand-red dark:text-dark-primary shadow-xs font-semibold'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              ตารางแบบ Excel (กะ A คู่ กะ B)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrix14')}
              className={`min-h-[38px] px-3.5 rounded-md font-label text-label-sm transition-colors ${
                viewMode === 'matrix14'
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-brand-red dark:text-dark-primary shadow-xs font-semibold'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              กรอกยอดรวม 14 กะ (ทุกสินค้า)
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isDownloadingProdPdf}
              onClick={() => void handleDownloadProdPdf()}
              className="min-h-[40px] px-3.5 rounded-2xl cta-animated-gradient text-white font-label text-label-sm font-bold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45 shadow-sm"
            >
              <CuteIcon name={isDownloadingProdPdf ? 'hourglass' : 'pdf'} size={18} />
              <span>{isDownloadingProdPdf ? 'กำลังสร้าง PDF...' : 'สรุปรวมส่งผลิต (PDF)'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyProdLine()}
              className="min-h-[40px] px-3.5 rounded-2xl glass-card-sky font-label text-label-sm font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <CuteIcon name="copy" size={18} />
              <span>คัดลอกส่งผลิต (LINE)</span>
            </button>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {isShortfall ? 'พบจุดที่ยอดสะสมติดลบ/เกินกำลังผลิต' : 'ตรวจบัญชีตรงกัน'}
            </span>
          </div>
        </section>

        {viewMode === 'excel' ? (
          <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md md:p-gutter-lg">
            <ExcelScheduleSheet
              editableProduction
              allowAllProductsStack
              selectedProduct={excelProduct}
              onSelectProduct={setExcelProduct}
              onClickReservation={(res) => setEditingResId(res.id)}
              onSelectSlot={() => {
                setPreorderTab('reserve');
                setPreorderReserveMode('single');
                setScreen('preorder-hub');
              }}
            />
          </section>
        ) : (
        /* Full 14-Shift Production Matrix */
        <section className="surface-card rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-headline-md">
                ตารางกรอกยอดผลิต 14 กะ (เรียง อาทิตย์ → เสาร์ · กะ A เช้า → กะ B ค่ำ)
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                แต่ละวันมีรอบรับของ กะ A เช้า (06:00–15:40) และ กะ B ค่ำ (20:00–04:00) · สินค้าเหลือจากทุกกะทบขายต่อเนื่องกะถัดไปอัตโนมัติ
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {closedCount > 0 && (
                <span className="px-3 py-1 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm whitespace-nowrap">
                  หยุด/ปิด {closedCount} กะ
                </span>
              )}
              <span
                className={`px-3 py-1 rounded-full font-label text-label-sm whitespace-nowrap ${
                  isShortfall
                    ? 'bg-light-error-container text-light-on-error-container'
                    : 'bg-success-container text-on-success-container'
                }`}
              >
                {isShortfall ? 'มียอดติดลบ/เกินกำลังผลิต' : 'ตรวจบัญชีตรงกัน 100%'}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <th className="py-3 pr-3 whitespace-nowrap">รอบผลิต (ฝ่ายผลิต) / เวลารับของ (ลูกค้า)</th>
                  <th className="py-3 px-2 whitespace-nowrap">สถานะ</th>
                  {state.products.map((prod) => (
                    <th key={prod} className="py-3 px-2 text-right whitespace-nowrap">
                      {prod} (กก.)
                    </th>
                  ))}
                  <th className="py-3 px-3 text-right whitespace-nowrap">รวมผลิต</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">จองแล้ว</th>
                  <th className="py-3 pl-3 text-right whitespace-nowrap">เหลือหลังจอง</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant font-mono text-mono-md tabular-nums">
                {SHIFTS_14.map((shift) => {
                  const isClosed = !!state.closedShifts?.[shift.id];
                  const rowMap = state.shiftProduction[shift.id] || {};
                  const rowSum = isClosed
                    ? 0
                    : state.products.reduce((s, p) => s + (rowMap[p] || 0), 0);
                  const rowReserved = reservedByShift[shift.id] || 0;
                  const rowRem = rowSum - rowReserved;
                  const isShiftB = shift.shift === 'B';
                  const prodDate = formatShiftProdDate(
                    state.weekStartDate,
                    shift.id,
                    shift.shift,
                    shift.shortLabel
                  );
                  const saleDate = formatSaleDayDate(state.weekStartDate, shift.saleDayIndex);
                  const pickup = getCustomerPickupWindow(shift.shift);
                  const isDayStart = shift.shift === 'A';
                  return (
                    <tr
                      key={shift.id}
                      className={`${
                        isDayStart ? 'border-t-2 border-light-outline-variant dark:border-dark-outline-variant' : ''
                      } ${
                        isClosed
                          ? 'bg-light-error-container/25 opacity-65'
                          : rowRem < 0
                            ? 'bg-light-error-container/35'
                            : isShiftB
                              ? 'bg-light-surface-container-low dark:bg-dark-surface-container'
                              : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-body text-body-md whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 rounded-sm font-label text-[11px] font-semibold ${getWeekdayColor(shift.dayIndex).tableCellClass}`}
                            >
                              {shift.dayShort}
                            </span>
                            <span className={`font-label text-label-lg ${isClosed ? 'line-through' : ''}`}>
                              กะ {shift.shift} • ผลิต{isShiftB ? 'คืน' : 'เช้า'} {prodDate} ({shift.timeRange})
                            </span>
                          </div>
                          <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                            ลูกค้า{pickup.periodLabel} {saleDate} ({pickup.timeRange})
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleShiftClosed(shift.id)}
                          className={`min-h-[32px] px-2.5 py-1 rounded-full font-label text-label-sm whitespace-nowrap transition-colors duration-state-change ${
                            isClosed
                              ? 'bg-light-error-container text-light-on-error-container'
                              : 'bg-success-container text-on-success-container'
                          }`}
                        >
                          {isClosed ? 'หยุด/ปิด' : 'เปิดขาย'}
                        </button>
                      </td>
                      {state.products.map((prod) => (
                        <td key={prod} className="py-2 px-2 text-right">
                          <SignedNumberInput
                            compact
                            ariaLabel={`${shift.id}-${prod}`}
                            disabled={isClosed}
                            value={rowMap[prod] ?? 0}
                            onCommit={(val) => {
                              updateShiftCell(shift.id, prod, val);
                            }}
                          />
                        </td>
                      ))}
                      <td className="py-2.5 px-3 text-right font-semibold">
                        {rowSum.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right text-light-tertiary dark:text-dark-tertiary">
                        {rowReserved.toLocaleString()}
                      </td>
                      <td
                        className={`py-2.5 pl-3 text-right font-semibold ${
                          rowRem < 0
                            ? 'text-light-error dark:text-dark-error'
                            : 'text-success dark:text-success-container'
                        }`}
                      >
                        {rowRem < 0 ? `${rowRem.toLocaleString()} (ขาด)` : rowRem.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-light-outline-variant dark:border-dark-outline-variant font-headline text-title-md tabular-nums bg-light-surface-container-low dark:bg-dark-surface-container-high">
                  <td className="py-3 pr-3" colSpan={2}>
                    รวมทั้งสัปดาห์ ({14 - closedCount} กะที่เปิดขาย)
                  </td>
                  {state.products.map((prod) => (
                    <td key={prod} className="py-3 px-2 text-right">
                      {productTotals[prod].toLocaleString()}
                    </td>
                  ))}
                  <td className="py-3 px-3 text-right text-brand-red dark:text-dark-primary">
                    {totalWeeklyProductionKg.toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right text-light-tertiary dark:text-dark-tertiary">
                    {totalReservedKg.toLocaleString()}
                  </td>
                  <td
                    className={`py-3 pl-3 text-right ${
                      totalWeeklyProductionKg - totalReservedKg < 0
                        ? 'text-light-error dark:text-dark-error'
                        : 'text-success dark:text-success-container'
                    }`}
                  >
                    {(totalWeeklyProductionKg - totalReservedKg).toLocaleString()} กก.
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
        )}

        {/* Full-Day Sales Summary Across All 7 Sale Days */}
        <section className="surface-card rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md">
              สรุปยอดรายวัน (7 วัน · แยกเหลือสะสม กะ A และ กะ B)
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              แสดงยอดผลิต หักช่องทาง ลูกค้าจอง มูลค่าเงิน และยอดคงเหลือสะสมแยก กะ A (06:00–15:40) / กะ B (20:00–04:00)
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <th className="py-2.5 pr-3 whitespace-nowrap">วัน</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">ผลิต (A+B)</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">หักช่องทาง</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">ลูกค้าจอง</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">ยอดขาย (บาท)</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">กะ A สะสม</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">กะ B สะสม</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant font-mono text-mono-md tabular-nums">
                {saleDaysSummary.map((dInfo) => {
                  const hasShort = dInfo.hasDeficit || dInfo.totalSignedRemainingKg < 0;
                  const cumA = dInfo.currAShiftStock.totalSignedRemainingKg;
                  const cumB = dInfo.tonightBShiftStock.totalSignedRemainingKg;
                  return (
                    <tr
                      key={dInfo.dayIndex}
                      className={
                        dInfo.isSaleDayClosed
                          ? 'opacity-55 bg-light-error-container/20'
                          : hasShort
                            ? 'bg-light-error-container/30'
                            : ''
                      }
                    >
                      <td className="py-2.5 pr-3 font-body">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-sm font-label text-[11px] font-semibold shrink-0 ${getWeekdayColor(dInfo.dayIndex).tableCellClass}`}
                          >
                            {DAYS_FULL[dInfo.dayIndex]}
                          </span>
                          <span className="font-label text-label-lg">
                            {formatSaleDayDate(state.weekStartDate, dInfo.dayIndex)}
                          </span>
                          {dInfo.isSaleDayClosed && (
                            <span className="text-light-error dark:text-dark-error text-[11px]">
                              · ปิดวันหยุด
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                          กะ A จอง {dInfo.currAShiftStock.totalReservedKg.toLocaleString()} กก. · กะ B จอง {dInfo.tonightBShiftStock.totalReservedKg.toLocaleString()} กก. · ค้างรับ {dInfo.unpaidReservedBaht.toLocaleString()} บ.
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right">{dInfo.totalSourceKg.toLocaleString()}</td>
                      <td className="py-2.5 px-2 text-right">{dInfo.totalDeductedKg.toLocaleString()}</td>
                      <td className="py-2.5 px-2 text-right">
                        {dInfo.totalReservedKg.toLocaleString()} กก. ({dInfo.reservationsCount})
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold">
                        {dInfo.totalReservedBaht.toLocaleString()} บ.
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-semibold ${
                          cumA < 0
                            ? 'text-light-error dark:text-dark-error'
                            : 'text-success dark:text-success-container'
                        }`}
                      >
                        {cumA < 0 ? `ขาด ${Math.abs(cumA).toLocaleString()}` : cumA.toLocaleString()}
                      </td>
                      <td
                        className={`py-2.5 pl-3 text-right font-semibold ${
                          cumB < 0
                            ? 'text-light-error dark:text-dark-error'
                            : 'text-success dark:text-success-container'
                        }`}
                      >
                        {cumB < 0 ? `ขาด ${Math.abs(cumB).toLocaleString()}` : cumB.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
      <ReservationEditModal
        reservation={
          editingResId ? state.reservations.find((r) => r.id === editingResId) || null : null
        }
        onClose={() => setEditingResId(null)}
      />
    </div>
  );
};
