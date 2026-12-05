import React, { useMemo } from 'react';
import {
  DAYS_FULL,
  SALE_DAY_ORDER,
  SHIFTS_14,
  formatCustomerPickupLabel,
  formatSaleDayDate,
  formatShiftProdDate,
  formatThaiDayDate,
  formatThaiWeekRange,
  getCustomerPickupWindow,
  shiftWeekStartDate,
  useAppStore,
} from '../store/useAppStore';

export const PreorderDesktop: React.FC = () => {
  const {
    state,
    setScreen,
    isDark,
    toggleTheme,
    toastMessage,
    showToast,
    cloudStatus,
    updateShiftCell,
    toggleShiftClosed,
    getSaleDayInfo,
    setWeekStartDate,
    totalWeeklyProductionKg,
    totalChannelsDeductedKg,
    totalReservedKg,
    totalRemainingPreorderSignedKg,
  } = useAppStore();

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

  // Collect exact negative stock alerts across shifts and sale days
  const negativeAlerts = useMemo(() => {
    const items: string[] = [];
    SHIFTS_14.forEach((sh) => {
      if (state.closedShifts?.[sh.id]) return;
      const rowMap = state.shiftProduction[sh.id] || {};
      const rowSum = state.products.reduce((s, p) => s + (rowMap[p] || 0), 0);
      const rowReserved = reservedByShift[sh.id] || 0;
      const rem = rowSum - rowReserved;
      if (rem < 0) {
        const prodDate = formatShiftProdDate(state.weekStartDate, sh.id, sh.shift, sh.shortLabel);
        const pickupLabel = formatCustomerPickupLabel(sh.id, sh.shift, sh.shortLabel, state.weekStartDate);
        items.push(`กะ ${sh.shift} ${prodDate} (${pickupLabel}): ${rem.toLocaleString()} กก.`);
      }
    });
    saleDaysSummary.forEach((dInfo) => {
      if (dInfo.isSaleDayClosed) return;
      dInfo.rows.forEach((r) => {
        if (r.signedRemainingKg < 0) {
          items.push(
            `วันขาย ${formatSaleDayDate(state.weekStartDate, dInfo.dayIndex)} (${r.product}): ${r.signedRemainingKg.toLocaleString()} กก.`
          );
        }
      });
    });
    return items;
  }, [state.closedShifts, state.shiftProduction, state.products, state.weekStartDate, reservedByShift, saleDaysSummary]);

  const weeklyBookedBaht = useMemo(
    () => saleDaysSummary.reduce((s, d) => s + d.totalReservedBaht, 0),
    [saleDaysSummary]
  );

  const isShortfall = totalRemainingPreorderSignedKg < 0 || negativeAlerts.length > 0;

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Red Desktop Header */}
      <header className="holo-header sticky top-0 z-30 bg-brand-red text-light-on-primary px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md min-w-0">
          <button
            type="button"
            onClick={() => setScreen('home')}
            aria-label="กลับหน้าแรก"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-primary transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-headline-md leading-tight text-light-on-primary truncate">
              ตารางขายล่วงหน้า 14 กะ (มุมมองคอมพิวเตอร์)
            </h1>
            <p className="font-label text-label-sm text-light-on-primary/90 truncate">
              รอบ {formatThaiWeekRange(state.weekStartDate)} • ผลิต กะ B (20:00–04:00) → ลูกค้ารับเช้า (06:00–15:40) • ผลิต กะ A (06:00–15:40) → ลูกค้ารับคืน (20:00–04:00)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-sm shrink-0">
          <span className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap">
            {toastMessage || (cloudStatus === 'synced' ? 'ซิงก์คลาวด์แล้ว' : 'บันทึกในเครื่อง')}
          </span>
          <button
            type="button"
            onClick={() => setScreen('preorder-hub')}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-light-on-primary font-label text-label-sm whitespace-nowrap transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">smartphone</span>
            <span>มุมมองมือถือ</span>
          </button>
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

      <main className="flex-1 px-gutter-md md:px-gutter-xl py-gutter-xl max-w-6xl mx-auto w-full flex flex-col gap-gutter-xl">
        {/* Quick Week Switcher */}
        <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-title text-title-md">
              ขายล่วงหน้ารอบ {formatThaiWeekRange(state.weekStartDate)}
            </span>
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              เริ่มผลิตคืน {formatThaiDayDate(state.weekStartDate, 0)} (กะ B) → ผลิตสุดท้ายเช้า {formatSaleDayDate(state.weekStartDate, 6)} (กะ A)
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, -1))}
              className="min-h-[38px] px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-brand-red"
            >
              ← สัปดาห์ก่อน
            </button>
            <button
              type="button"
              onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, 1))}
              className="min-h-[38px] px-3 rounded-md bg-brand-red text-light-on-primary-container font-label text-label-sm"
            >
              สัปดาห์หน้า →
            </button>
          </div>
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
            className="rounded-xl bg-light-error-container dark:bg-dark-error-container border-2 border-light-error dark:border-dark-error p-gutter-md flex flex-col gap-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[22px] text-light-error dark:text-dark-error">
                  warning
                </span>
                <h2 className="font-title text-title-md text-light-on-error-container dark:text-dark-on-error-container">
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

        {/* Full 14-Shift Production Matrix */}
        <section className="surface-card rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-headline-md">
                ตารางกรอกยอดผลิต 14 กะ (เรียง กะ B คืนก่อนหน้า → กะ A เช้าวันขาย)
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                แต่ละวันขายเริ่มจาก กะ B ของคืนก่อนหน้า + กะ A เช้าวันนั้น (เช่น อาทิตย์ กะ B + จันทร์ กะ A = ขายวันจันทร์)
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
                  return (
                    <tr
                      key={shift.id}
                      className={`${
                        isShiftB ? 'border-t-2 border-light-outline-variant dark:border-dark-outline-variant' : ''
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
                          <span className={`font-label text-label-lg ${isClosed ? 'line-through' : ''}`}>
                            กะ {shift.shift} • ผลิต{isShiftB ? 'คืน' : 'เช้า'} {prodDate} ({shift.timeRange})
                          </span>
                          <span className="inline-flex w-fit px-2 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-[11px] whitespace-nowrap">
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
                          <input
                            type="number"
                            min={0}
                            disabled={isClosed}
                            value={rowMap[prod] ?? 0}
                            onChange={(e) => {
                              updateShiftCell(shift.id, prod, Number(e.target.value));
                              showToast('บันทึกแล้ว');
                            }}
                            className="w-24 text-right rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high py-1.5 px-2 disabled:opacity-50 disabled:cursor-not-allowed"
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

        {/* Full-Day Sales Summary Across All 7 Sale Days */}
        <section className="surface-card rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md">
              สรุปยอดขายแยก 7 วัน (รวม กะ B คืนก่อน + กะ A เช้าวันขาย − หักช่องทาง − จองลูกค้า)
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              แสดงยอดขายรวมทั้งวันทั้งน้ำหนัก (กก.) และมูลค่าเงิน (บาท) พร้อมสถานะคงเหลือหรือติดลบรายวัน
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <th className="py-2.5 pr-3 whitespace-nowrap">วันขาย (กะที่รวม)</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">ผลิต (B+A)</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">หักช่องทาง</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">ลูกค้าจอง</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">ยอดขาย (บาท)</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">จ่ายแล้ว / ค้าง</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">เหลือสุทธิ / ขาด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant font-mono text-mono-md tabular-nums">
                {saleDaysSummary.map((dInfo) => {
                  const hasShort = dInfo.hasDeficit || dInfo.totalSignedRemainingKg < 0;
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
                        <div className="font-label text-label-lg">
                          วันขาย {DAYS_FULL[dInfo.dayIndex]} ({formatSaleDayDate(state.weekStartDate, dInfo.dayIndex)})
                          {dInfo.isSaleDayClosed && (
                            <span className="ml-2 px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container text-[11px]">
                              ปิดวันหยุด
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          กะ B คืน
                          {formatShiftProdDate(
                            state.weekStartDate,
                            dInfo.prevBShift.id,
                            'B',
                            dInfo.prevBShift.shortLabel
                          )}{' '}
                          (รับเช้า 06:00–15:40) + กะ A เช้า
                          {formatShiftProdDate(
                            state.weekStartDate,
                            dInfo.currAShift.id,
                            'A',
                            dInfo.currAShift.shortLabel
                          )}{' '}
                          (รับคืน 20:00–04:00)
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right">{dInfo.totalSourceKg.toLocaleString()}</td>
                      <td className="py-2.5 px-2 text-right">{dInfo.totalDeductedKg.toLocaleString()}</td>
                      <td className="py-2.5 px-2 text-right">
                        {dInfo.totalReservedKg.toLocaleString()} กก. ({dInfo.reservationsCount} บิล)
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold">
                        {dInfo.totalReservedBaht.toLocaleString()} บ.
                      </td>
                      <td className="py-2.5 px-2 text-right text-label-sm">
                        <span className="text-success dark:text-success-container">
                          {dInfo.paidReservedBaht.toLocaleString()}
                        </span>
                        {' / '}
                        <span className={dInfo.unpaidReservedBaht > 0 ? 'text-warning dark:text-warning-container' : ''}>
                          {dInfo.unpaidReservedBaht.toLocaleString()}
                        </span>
                      </td>
                      <td
                        className={`py-2.5 pl-3 text-right font-semibold ${
                          hasShort
                            ? 'text-light-error dark:text-dark-error'
                            : 'text-success dark:text-success-container'
                        }`}
                      >
                        {dInfo.totalSignedRemainingKg < 0
                          ? `${dInfo.totalSignedRemainingKg.toLocaleString()} กก. (ขาด)`
                          : `${dInfo.totalSignedRemainingKg.toLocaleString()} กก.`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
};
