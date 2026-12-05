import React from 'react';
import { SHIFTS_14, formatThaiWeekRange, useAppStore } from '../store/useAppStore';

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

  const isShortfall = totalRemainingPreorderSignedKg < 0;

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
              รอบ {formatThaiWeekRange(state.weekStartDate)} • กะ A (06:00-15:40) &amp; กะ B (20:00-04:00)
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
              จองลูกค้าแล้ว
            </span>
            <p className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {totalReservedKg.toLocaleString()} กก.
            </p>
          </article>
          <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {isShortfall ? 'ขาดกำลังผลิต (ต้องเพิ่ม)' : 'คงเหลือพร้อมขาย'}
            </span>
            <p
              className={`font-display text-display-lg-mobile md:text-display-lg tabular-nums ${
                isShortfall
                  ? 'text-light-error dark:text-dark-error'
                  : 'text-success dark:text-success-container'
              }`}
            >
              {totalRemainingPreorderSignedKg.toLocaleString()} กก.
            </p>
          </article>
        </section>

        {/* Full 14-Shift Production Matrix */}
        <section className="surface-card rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-headline-md">
                ตารางกรอกยอดผลิต 14 กะ (อาทิตย์ – เสาร์)
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                แก้ไขตัวเลขในช่องได้ทันที ระบบคำนวณยอดจองกระจายรายกะและคงเหลือให้อัตโนมัติ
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
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-success-container text-on-success-container'
                }`}
              >
                {isShortfall ? 'มียอดสั่งเกินกำลังผลิต' : 'ตรวจบัญชีตรงกัน 100%'}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <th className="py-3 pr-3 whitespace-nowrap">วัน / กะ</th>
                  <th className="py-3 px-2 whitespace-nowrap">สถานะ</th>
                  {state.products.map((prod) => (
                    <th key={prod} className="py-3 px-2 text-right whitespace-nowrap">
                      {prod} (กก.)
                    </th>
                  ))}
                  <th className="py-3 px-3 text-right whitespace-nowrap">รวมผลิต</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">จองแล้ว</th>
                  <th className="py-3 pl-3 text-right whitespace-nowrap">เหลือ/ขาด</th>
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
                  return (
                    <tr
                      key={shift.id}
                      className={`${
                        isClosed
                          ? 'bg-light-error-container/25 opacity-65'
                          : isShiftB
                            ? 'bg-light-surface-container-low dark:bg-dark-surface-container'
                            : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-body text-body-md whitespace-nowrap">
                        <span className={`font-label text-label-lg ${isClosed ? 'line-through' : ''}`}>
                          {shift.label}
                        </span>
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
                        {rowRem.toLocaleString()}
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
                      isShortfall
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
      </main>
    </div>
  );
};
