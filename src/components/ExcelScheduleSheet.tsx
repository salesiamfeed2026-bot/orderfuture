import React, { useMemo, useState } from 'react';
import {
  DAYS_FULL,
  DAYS_SHORT,
  SALE_DAY_ORDER,
  formatExcelNumericDate,
  formatSaleDayDate,
  formatThaiDayNumMonth,
  normalizeProductBaseName,
  useAppStore,
} from '../store/useAppStore';
import type { ReservationItem, ShiftCode } from '../types';
import { isItemAnnouncedPrice } from '../utils/customerExcelSummary';
import { getWeekdayColor } from '../utils/weekdayColors';
import { SignedNumberInput } from './SignedNumberInput';

interface ExcelScheduleSheetProps {
  selectedProduct: string;
  onSelectProduct: (product: string) => void;
  selectedDayIndex?: number;
  selectedShiftCode?: ShiftCode;
  onSelectSlot?: (dayIndex: number, shiftCode: ShiftCode, product: string) => void;
  onClickReservation?: (reservation: ReservationItem) => void;
  editableProduction?: boolean;
  allowAllProductsStack?: boolean;
}

interface CustomerColumnMeta {
  customerName: string;
  priceHeaderText: string;
  isSpecialPrice: boolean;
  weeklyTotalKg: number;
}

export const ExcelScheduleSheet: React.FC<ExcelScheduleSheetProps> = ({
  selectedProduct,
  onSelectProduct,
  selectedDayIndex,
  selectedShiftCode,
  onSelectSlot,
  onClickReservation,
  editableProduction = true,
  allowAllProductsStack = false,
}) => {
  const {
    state,
    getSaleDayInfo,
    getOppositePullableKg,
    pullStockFromOppositeShift,
    updateShiftCell,
    toggleShiftClosed,
    showToast,
  } = useAppStore();

  const [mobileShiftView, setMobileShiftView] = useState<'both' | 'A' | 'B'>('both');
  const [desktopLayout, setDesktopLayout] = useState<'stacked' | 'side' | 'A' | 'B'>('stacked');
  const [showAllProducts, setShowAllProducts] = useState(false);

  const activeProduct = state.products.includes(selectedProduct)
    ? selectedProduct
    : state.products[0] || 'อก';

  // Detect products that have any cumulative deficit across A or B
  const productStatusMap = useMemo(() => {
    const map: Record<string, { hasDeficit: boolean; finalCumA: number; finalCumB: number }> = {};
    state.products.forEach((prod) => {
      const baseProd = normalizeProductBaseName(prod);
      let hasDeficit = false;
      let finalCumA = 0;
      let finalCumB = 0;
      SALE_DAY_ORDER.forEach((dIdx) => {
        const info = getSaleDayInfo(dIdx);
        const rowA = info.currAShiftStock.rows.find(
          (r) => normalizeProductBaseName(r.product) === baseProd
        );
        const rowB = info.tonightBShiftStock.rows.find(
          (r) => normalizeProductBaseName(r.product) === baseProd
        );
        if ((rowA?.signedRemainingKg ?? 0) < 0 || (rowB?.signedRemainingKg ?? 0) < 0) {
          hasDeficit = true;
        }
        if (dIdx === 6) {
          finalCumA = rowA?.signedRemainingKg ?? 0;
          finalCumB = rowB?.signedRemainingKg ?? 0;
        }
      });
      map[prod] = { hasDeficit, finalCumA, finalCumB };
    });
    return map;
  }, [state.products, getSaleDayInfo]);

  const productsToRender =
    showAllProducts && allowAllProductsStack ? state.products : [activeProduct];

  const renderShiftTable = (prod: string, shiftCode: ShiftCode) => {
    const baseProd = normalizeProductBaseName(prod);
    const isShiftA = shiftCode === 'A';
    const oppositeCode: ShiftCode = isShiftA ? 'B' : 'A';
    const announcedPrice =
      state.announcedPrices[prod] ?? state.announcedPrices[baseProd] ?? 60;
    const shiftHeaderTitle = isShiftA
      ? 'กะ A เช้า (06:00–15:40 · รับทบจากคืนก่อน)'
      : 'กะ B ค่ำ (20:00–04:00 · รับทบจากกะเช้า)';

    let weekRawProd = 0;
    let weekNetSupply = 0;
    let weekReserved = 0;
    let weekDailySurplus = 0;
    let endCumulative = 0;

    // Collect customer columns ordered by first day appearance
    const customerOrder: string[] = [];
    const customerBookingsByDay: Record<number, Record<string, ReservationItem[]>> = {};
    const customerPricesMap: Record<string, Set<number>> = {};
    const customerHasAnnouncedMap: Record<string, boolean> = {};
    const customerWeeklyTotal: Record<string, number> = {};

    const rowsData = SALE_DAY_ORDER.map((dIdx) => {
      const info = getSaleDayInfo(dIdx);
      const shiftId = `${dIdx}-${shiftCode}`;
      const isClosed = isShiftA ? info.isCurrAClosed : info.isCurrBClosed;
      const stockSummary = isShiftA ? info.currAShiftStock : info.tonightBShiftStock;
      const row = stockSummary.rows.find(
        (r) => normalizeProductBaseName(r.product) === baseProd
      );

      const rawProdKg =
        state.shiftProduction[shiftId]?.[prod] ??
        state.shiftProduction[shiftId]?.[baseProd] ??
        0;
      const deductedKg = row?.deductedShareKg ?? 0;
      const netSupplyKg = row?.netSupplyKg ?? 0;
      const prevCarryoverKg = row?.prevCarryoverKg ?? 0;
      const dailyNetKg = row?.dailyNetKg ?? 0;
      const pulledFromPrevKg = row?.pulledFromPrevKg ?? 0;
      const cumulativeKg = row?.signedRemainingKg ?? 0;
      const reservedKg = row?.reservedKg ?? 0;
      const provenanceNote = row?.provenanceNote;
      const pulledSources = row?.pulledSources || [];

      if (!isClosed) {
        weekRawProd += rawProdKg;
        weekNetSupply += netSupplyKg;
        weekDailySurplus += dailyNetKg;
      }
      weekReserved += reservedKg;
      if (dIdx === 6) {
        endCumulative = cumulativeKg;
      }

      const dayBookings = state.reservations.filter((r) => {
        if (r.status === 'ยกเลิก') return false;
        if (normalizeProductBaseName(r.product) !== baseProd) return false;
        if (r.shiftId) return r.shiftId === shiftId;
        return dIdx === 1 && (r.shiftCode === 'B' ? 'B' : 'A') === shiftCode;
      });

      customerBookingsByDay[dIdx] = {};
      dayBookings.forEach((b) => {
        const cName = b.customer.trim() || 'ลูกค้า';
        if (!customerOrder.includes(cName)) customerOrder.push(cName);
        if (!customerBookingsByDay[dIdx][cName]) customerBookingsByDay[dIdx][cName] = [];
        customerBookingsByDay[dIdx][cName].push(b);
        if (!customerPricesMap[cName]) customerPricesMap[cName] = new Set<number>();
        if (isItemAnnouncedPrice(b)) {
          customerHasAnnouncedMap[cName] = true;
        } else {
          customerPricesMap[cName].add(b.price);
        }
        customerWeeklyTotal[cName] = (customerWeeklyTotal[cName] || 0) + b.kg;
      });

      const shortageKg = cumulativeKg < 0 ? Math.abs(cumulativeKg) : 0;
      const pullableFromOppositeKg =
        shortageKg > 0 && !isClosed ? getOppositePullableKg(dIdx, shiftCode, prod) : 0;

      return {
        dIdx,
        shiftId,
        isClosed,
        rawProdKg,
        deductedKg,
        netSupplyKg,
        prevCarryoverKg,
        dailyNetKg,
        pulledFromPrevKg,
        cumulativeKg,
        reservedKg,
        provenanceNote,
        pulledSources,
        dayBookings,
        shortageKg,
        pullableFromOppositeKg,
      };
    });

    const customerCols: CustomerColumnMeta[] = customerOrder.map((cName) => {
      const prices = Array.from(customerPricesMap[cName] || []);
      const hasAnnounced = !!customerHasAnnouncedMap[cName];
      const singlePrice = prices.length === 1 ? prices[0] : null;
      const isSpecialPrice =
        singlePrice !== null ? singlePrice !== announcedPrice : prices.length > 1;
      const priceHeaderText =
        hasAnnounced && prices.length === 0
          ? 'ตามราคาประกาศ'
          : hasAnnounced && prices.length > 0
            ? `ตามประกาศ / ${prices.join(', ')} บ.`
            : singlePrice !== null
              ? singlePrice === announcedPrice
                ? `ตามราคาประกาศ ${singlePrice}`
                : `ราคาพิเศษ ${singlePrice}`
              : prices.length > 1
                ? `หลายราคา ${Math.min(...prices)}–${Math.max(...prices)}`
                : 'ตามราคาประกาศ';
      return {
        customerName: cName,
        priceHeaderText,
        isSpecialPrice,
        weeklyTotalKg: customerWeeklyTotal[cName] || 0,
      };
    });

    const customerBannerClass = isShiftA
      ? 'bg-[#FEF08A] text-[#713F12] dark:bg-[#854D0E] dark:text-[#FEF9C3]'
      : 'bg-[#E9D5FF] text-[#581C87] dark:bg-[#6B21A8] dark:text-[#F3E8FF]';

    return (
      <div className="min-w-0 flex flex-col border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden bg-light-surface dark:bg-dark-surface-container-low">
        {/* Sheet Section Header — Clean unboxed metadata */}
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
              {prod} · {shiftHeaderTitle}
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[12px] tabular-nums">
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
              จองรวม {weekReserved.toLocaleString()} กก.
            </span>
            <span aria-hidden="true" className="text-light-outline-variant dark:text-dark-outline-variant">
              ·
            </span>
            <span
              className={`font-semibold whitespace-nowrap ${
                endCumulative < 0
                  ? 'text-light-error dark:text-dark-error'
                  : 'text-success dark:text-success-container'
              }`}
            >
              {endCumulative < 0
                ? `สะสมปลายสัปดาห์ ขาด ${Math.abs(endCumulative).toLocaleString()} กก.`
                : `สะสมปลายสัปดาห์ +${endCumulative.toLocaleString()} กก.`}
            </span>
          </div>
        </div>

        {/* DESKTOP EXCEL MATRIX VIEW (lg+): Crisp spreadsheet proportions */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              {/* Row 1: Top Group Banner matching Excel */}
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <th
                  rowSpan={3}
                  className="py-1.5 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant whitespace-nowrap text-center"
                >
                  วันที่
                </th>
                <th
                  rowSpan={3}
                  className="py-1.5 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant whitespace-nowrap text-center"
                >
                  วัน
                </th>
                <th
                  rowSpan={3}
                  className="py-1.5 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant whitespace-nowrap text-right"
                >
                  ยอดที่มี (กก.)
                </th>
                <th
                  rowSpan={3}
                  className="py-1.5 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant whitespace-nowrap text-right"
                >
                  ยอดคงเหลือสะสม
                </th>
                <th
                  colSpan={Math.max(1, customerCols.length)}
                  className={`py-1 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-center font-semibold ${customerBannerClass}`}
                >
                  ลูกค้าที่เข้ารับรอบนี้ ({customerCols.length} ราย)
                </th>
                <th
                  rowSpan={3}
                  className="py-1.5 px-2 whitespace-nowrap text-right"
                >
                  เหลือท้ายกะ
                </th>
              </tr>

              {/* Row 2: Price Notice Row per Customer Column */}
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-[10px] font-label">
                {customerCols.length === 0 ? (
                  <th className="py-1 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ตามราคาประกาศ
                  </th>
                ) : (
                  customerCols.map((col) => (
                    <th
                      key={`${col.customerName}-price`}
                      className={`py-1 px-1.5 border-r border-light-outline-variant dark:border-dark-outline-variant text-center whitespace-nowrap ${
                        col.isSpecialPrice
                          ? 'text-brand-red dark:text-dark-primary font-semibold'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {col.priceHeaderText}
                    </th>
                  ))
                )}
              </tr>

              {/* Row 3: Customer Name Header Row */}
              <tr className="border-b-2 border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-light-on-surface dark:text-dark-on-surface">
                {customerCols.length === 0 ? (
                  <th className="py-1.5 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-center text-light-on-surface-variant dark:text-dark-on-surface-variant font-normal">
                    ยังไม่มีจอง
                  </th>
                ) : (
                  customerCols.map((col) => (
                    <th
                      key={col.customerName}
                      className="py-1.5 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-center whitespace-nowrap font-semibold"
                    >
                      {col.customerName}
                    </th>
                  ))
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-light-outline-variant/80 dark:divide-dark-outline-variant/80 font-mono text-[12px] tabular-nums">
              {rowsData.map((row) => {
                const isSelectedRow =
                  selectedDayIndex === row.dIdx && selectedShiftCode === shiftCode;
                const dayColor = getWeekdayColor(row.dIdx);
                const fullDayName = DAYS_FULL[row.dIdx];
                const excelDateStr = formatExcelNumericDate(state.weekStartDate, row.dIdx);
                const canPullKg = Math.min(row.shortageKg, row.pullableFromOppositeKg);

                return (
                  <tr
                    key={row.shiftId}
                    className={`transition-colors ${
                      row.isClosed
                        ? 'bg-light-surface-container/60 dark:bg-dark-surface-container/60 opacity-80'
                        : isSelectedRow
                          ? 'bg-brand-red/5 dark:bg-brand-red/10'
                          : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container/40'
                    }`}
                  >
                    {/* Col 1: Excel Date + Quick Book Action */}
                    <td className="py-1.5 px-2.5 border-r border-light-outline-variant dark:border-dark-outline-variant whitespace-nowrap text-center align-middle">
                      <div className="flex items-center justify-center gap-1.5">
                        <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {excelDateStr}
                        </span>
                        {onSelectSlot && !row.isClosed && (
                          <button
                            type="button"
                            onClick={() => onSelectSlot(row.dIdx, shiftCode, prod)}
                            className={`px-1.5 py-0.5 rounded-sm font-label text-[10px] border whitespace-nowrap transition-colors ${
                              isSelectedRow
                                ? 'bg-brand-red text-white border-brand-red'
                                : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red'
                            }`}
                          >
                            + จอง
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Col 2: 7-Day Thai Colored Weekday Cell */}
                    <td
                      className={`py-1.5 px-2.5 border-r border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-semibold whitespace-nowrap text-center align-middle ${dayColor.tableCellClass}`}
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <span className={row.isClosed ? 'line-through opacity-85' : ''}>
                          {fullDayName}
                        </span>
                        {editableProduction && (
                          <button
                            type="button"
                            onClick={() => toggleShiftClosed(row.shiftId)}
                            title={row.isClosed ? 'เปิดขายกะนี้' : 'ตั้งหยุด/ปิดกะนี้'}
                            className="text-[10px] underline opacity-75 hover:opacity-100 font-normal"
                          >
                            {row.isClosed ? 'เปิด' : 'หยุด'}
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Col 3: Direct Editable Production / Available Net */}
                    <td className="py-1.5 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-right whitespace-nowrap align-middle">
                      {editableProduction ? (
                        <div className="flex flex-col items-end">
                          <SignedNumberInput
                            excelCell
                            disabled={row.isClosed}
                            ariaLabel={`${row.shiftId}-${prod}`}
                            value={row.rawProdKg}
                            onCommit={(val) => {
                              updateShiftCell(row.shiftId, prod, val);
                              showToast('บันทึกยอดผลิตแล้ว');
                            }}
                          />
                          {!row.isClosed && row.deductedKg > 0 && (
                            <span className="text-[10px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant pr-2">
                              หัก {row.deductedKg.toLocaleString()} → สุทธิ{' '}
                              {row.netSupplyKg.toLocaleString()}
                            </span>
                          )}
                        </div>
                      ) : row.isClosed ? (
                        <span className="opacity-60">—</span>
                      ) : (
                        <span>
                          {row.netSupplyKg === 0 ? '—' : row.netSupplyKg.toLocaleString()}
                        </span>
                      )}
                    </td>

                    {/* Col 4: ยอดคงเหลือสะสม + Stock Origin / Provenance Note */}
                    <td className="py-1.5 px-3 border-r border-light-outline-variant dark:border-dark-outline-variant text-right align-middle">
                      <div className="flex flex-col items-end">
                        <span
                          className={`font-semibold whitespace-nowrap ${
                            row.cumulativeKg < 0
                              ? 'text-light-error dark:text-dark-error'
                              : row.cumulativeKg === 0
                                ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                : 'text-success dark:text-success-container'
                          }`}
                        >
                          {row.cumulativeKg < 0
                            ? `ขาด ${Math.abs(row.cumulativeKg).toLocaleString()}`
                            : row.cumulativeKg.toLocaleString()}
                        </span>
                        {!row.isClosed && row.provenanceNote && (
                          <span
                            className="text-[10px] font-body text-light-tertiary dark:text-dark-tertiary leading-tight max-w-[180px] text-right"
                            title={row.provenanceNote}
                          >
                            {row.provenanceNote}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Cols 5..N: Customer Booking Columns */}
                    {customerCols.length === 0 ? (
                      <td className="py-1.5 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-center font-body text-[11px] text-light-on-surface-variant/70 dark:text-dark-on-surface-variant/70 align-middle">
                        {row.isClosed ? 'งดรับ' : '—'}
                      </td>
                    ) : (
                      customerCols.map((col) => {
                        const bookings = customerBookingsByDay[row.dIdx]?.[col.customerName] || [];
                        const sumKg = bookings.reduce((s, b) => s + b.kg, 0);
                        const primaryBooking = bookings[0];
                        return (
                          <td
                            key={`${row.shiftId}-${col.customerName}`}
                            className="py-1.5 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-right whitespace-nowrap align-middle"
                          >
                            {sumKg > 0 && primaryBooking ? (
                              <button
                                type="button"
                                onClick={() => onClickReservation?.(primaryBooking)}
                                title={`คลิกแก้ยอดของ ${col.customerName} (${sumKg.toLocaleString()} กก.)`}
                                className={`w-full text-right font-semibold hover:underline cursor-pointer ${
                                  primaryBooking.status === 'คอนเฟิร์ม'
                                    ? 'text-success dark:text-success-container'
                                    : 'text-light-on-surface dark:text-dark-on-surface'
                                }`}
                              >
                                {sumKg.toLocaleString()}
                              </button>
                            ) : (
                              <span className="text-light-on-surface-variant/40 dark:text-dark-on-surface-variant/40">
                                —
                              </span>
                            )}
                          </td>
                        );
                      })
                    )}

                    {/* Final Col: เหลือท้ายกะ (Standalone End-of-Shift Net + Pull Action) */}
                    <td className="py-1.5 px-3 text-right whitespace-nowrap align-middle">
                      <div className="flex items-center justify-end gap-2">
                        {!row.isClosed && row.shortageKg > 0 && canPullKg > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              pullStockFromOppositeShift(row.dIdx, shiftCode, prod, canPullKg)
                            }
                            className="px-2 py-0.5 rounded-sm border border-brand-red/50 text-brand-red dark:text-dark-primary hover:bg-brand-red hover:text-white font-label text-[10px] whitespace-nowrap transition-colors"
                          >
                            +ดึง กะ {oppositeCode} ({canPullKg.toLocaleString()})
                          </button>
                        )}
                        {row.isClosed ? (
                          <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            —
                          </span>
                        ) : (
                          <span
                            className={`font-semibold ${
                              row.dailyNetKg < 0
                                ? 'text-light-error dark:text-dark-error'
                                : row.dailyNetKg > 0
                                  ? 'text-light-on-surface dark:text-dark-on-surface'
                                  : 'text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/60'
                            }`}
                          >
                            {row.dailyNetKg === 0
                              ? '—'
                              : row.dailyNetKg > 0
                                ? row.dailyNetKg.toLocaleString()
                                : `-${Math.abs(row.dailyNetKg).toLocaleString()}`}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            <tfoot>
              <tr className="border-t-2 border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high font-mono text-[12px] font-semibold tabular-nums">
                <td className="py-2 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-center text-[11px] font-label">
                  รวมสัปดาห์
                </td>
                <td className="py-2 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-center font-label text-[11px]">
                  7 วัน
                </td>
                <td className="py-2 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-right">
                  {weekNetSupply.toLocaleString()}
                  {weekRawProd !== weekNetSupply && (
                    <span className="block text-[9px] font-body font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      ผลิต {weekRawProd.toLocaleString()}
                    </span>
                  )}
                </td>
                <td
                  className={`py-2 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-right ${
                    endCumulative < 0
                      ? 'text-light-error dark:text-dark-error'
                      : 'text-success dark:text-success-container'
                  }`}
                >
                  {endCumulative < 0
                    ? `ขาด ${Math.abs(endCumulative).toLocaleString()}`
                    : endCumulative.toLocaleString()}
                </td>
                {customerCols.length === 0 ? (
                  <td className="py-2 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-center font-body text-[11px]">
                    0
                  </td>
                ) : (
                  customerCols.map((col) => (
                    <td
                      key={`${col.customerName}-sum`}
                      className="py-2 px-2 border-r border-light-outline-variant dark:border-dark-outline-variant text-right"
                    >
                      {col.weeklyTotalKg.toLocaleString()}
                    </td>
                  ))
                )}
                <td className="py-2 px-2 text-right">
                  {weekDailySurplus < 0
                    ? `-${Math.abs(weekDailySurplus).toLocaleString()}`
                    : weekDailySurplus.toLocaleString()}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* MOBILE COMPACT VIEW (< lg): Compact short customer chips + dual remaining + direct editable prod */}
        <div className="block lg:hidden overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <th className="py-2 pl-2.5 pr-1.5 whitespace-nowrap">วัน</th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">ยอดที่มี (กก.)</th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">สะสม / ท้ายกะ</th>
                <th className="py-2 pl-1.5 pr-2.5 whitespace-nowrap">ลูกค้าที่เข้ารับ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/80 dark:divide-dark-outline-variant/80 font-mono text-[12px] tabular-nums">
              {rowsData.map((row) => {
                const isSelectedRow =
                  selectedDayIndex === row.dIdx && selectedShiftCode === shiftCode;
                const dayColor = getWeekdayColor(row.dIdx);
                const dayLabel = DAYS_SHORT[row.dIdx];
                const dateNum = formatThaiDayNumMonth(state.weekStartDate, row.dIdx);
                const canPullKg = Math.min(row.shortageKg, row.pullableFromOppositeKg);

                return (
                  <tr
                    key={`${row.shiftId}-mob`}
                    className={row.isClosed ? 'opacity-75' : isSelectedRow ? 'bg-brand-red/5' : ''}
                  >
                    {/* Colored Day Cell */}
                    <td
                      className={`py-2 pl-2 pr-1.5 font-label whitespace-nowrap align-top ${dayColor.tableCellClass}`}
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className={`text-[12px] font-semibold ${row.isClosed ? 'line-through' : ''}`}>
                          {dayLabel} {dateNum}
                        </span>
                        {editableProduction && (
                          <button
                            type="button"
                            onClick={() => toggleShiftClosed(row.shiftId)}
                            className="w-fit text-[10px] underline opacity-85"
                          >
                            {row.isClosed ? 'เปิดกะ' : 'ตั้งหยุด'}
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Direct Production Input */}
                    <td className="py-2 px-1.5 text-right whitespace-nowrap align-top">
                      {editableProduction ? (
                        <div className="flex flex-col items-end gap-0.5">
                          <SignedNumberInput
                            compact
                            disabled={row.isClosed}
                            ariaLabel={`${row.shiftId}-${prod}-mob`}
                            value={row.rawProdKg}
                            onCommit={(val) => {
                              updateShiftCell(row.shiftId, prod, val);
                              showToast('บันทึกยอดผลิตแล้ว');
                            }}
                          />
                          {!row.isClosed && row.deductedKg > 0 && (
                            <span className="text-[10px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              หัก {row.deductedKg.toLocaleString()} → สุทธิ{' '}
                              {row.netSupplyKg.toLocaleString()}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span>{row.isClosed ? '—' : row.netSupplyKg.toLocaleString()}</span>
                      )}
                    </td>

                    {/* Dual Remaining: Cumulative + End-of-Shift Net + Provenance Note */}
                    <td className="py-2 px-1.5 text-right align-top">
                      <div className="flex flex-col items-end gap-0.5">
                        <span
                          className={`font-semibold whitespace-nowrap ${
                            row.cumulativeKg < 0
                              ? 'text-light-error dark:text-dark-error'
                              : row.cumulativeKg === 0
                                ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                : 'text-success dark:text-success-container'
                          }`}
                        >
                          สะสม:{' '}
                          {row.cumulativeKg < 0
                            ? `ขาด ${Math.abs(row.cumulativeKg).toLocaleString()}`
                            : row.cumulativeKg.toLocaleString()}
                        </span>
                        {!row.isClosed && (
                          <span className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                            ท้ายกะ:{' '}
                            {row.dailyNetKg === 0
                              ? '0'
                              : row.dailyNetKg > 0
                                ? `+${row.dailyNetKg.toLocaleString()}`
                                : `-${Math.abs(row.dailyNetKg).toLocaleString()}`}
                          </span>
                        )}
                        {!row.isClosed && row.provenanceNote && (
                          <span className="text-[10px] font-body text-light-tertiary dark:text-dark-tertiary leading-tight text-right max-w-[140px]">
                            {row.provenanceNote}
                          </span>
                        )}
                        {!row.isClosed && row.shortageKg > 0 && canPullKg > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              pullStockFromOppositeShift(row.dIdx, shiftCode, prod, canPullKg)
                            }
                            className="mt-0.5 px-2 py-0.5 rounded-sm bg-brand-red text-white font-label text-[10px] whitespace-nowrap"
                          >
                            +ดึง กะ {oppositeCode} ({canPullKg.toLocaleString()})
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Compact Customer List */}
                    <td className="py-2 pl-1.5 pr-2.5 font-body align-top">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
                          {row.dayBookings.length === 0 ? (
                            <span className="text-[11px] text-light-on-surface-variant/70 dark:text-dark-on-surface-variant/70">
                              {row.isClosed ? 'งดรับ' : 'ว่าง'}
                            </span>
                          ) : (
                            row.dayBookings.map((booking, bIdx) => (
                              <React.Fragment key={booking.id}>
                                {bIdx > 0 && (
                                  <span
                                    aria-hidden="true"
                                    className="text-light-on-surface-variant/60 text-[11px]"
                                  >
                                    ·
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onClickReservation?.(booking)}
                                  className={`text-left text-[12px] hover:underline whitespace-nowrap ${
                                    booking.status === 'คอนเฟิร์ม'
                                      ? 'text-success dark:text-success-container font-medium'
                                      : 'text-light-on-surface dark:text-dark-on-surface'
                                  }`}
                                >
                                  {booking.customer}{' '}
                                  <span className="font-mono tabular-nums font-semibold">
                                    {booking.kg.toLocaleString()}
                                  </span>
                                </button>
                              </React.Fragment>
                            ))
                          )}
                        </div>
                        {onSelectSlot && !row.isClosed && (
                          <button
                            type="button"
                            onClick={() => onSelectSlot(row.dIdx, shiftCode, prod)}
                            className="px-2 py-0.5 rounded-sm font-label text-[10px] border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red whitespace-nowrap shrink-0"
                          >
                            + จอง
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high font-mono text-[12px] font-semibold tabular-nums">
                <td className="py-2 pl-2.5 pr-1.5 font-label">รวม</td>
                <td className="py-2 px-1.5 text-right">{weekNetSupply.toLocaleString()}</td>
                <td
                  className={`py-2 px-1.5 text-right ${
                    endCumulative < 0
                      ? 'text-light-error dark:text-dark-error'
                      : 'text-success dark:text-success-container'
                  }`}
                >
                  {endCumulative < 0
                    ? `ขาด ${Math.abs(endCumulative).toLocaleString()}`
                    : endCumulative.toLocaleString()}
                </td>
                <td className="py-2 pl-1.5 pr-2.5 font-body text-right">
                  จอง {weekReserved.toLocaleString()} กก.
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="ตารางจัดการสต็อกรายสัปดาห์แบบ Excel"
      className="flex flex-col gap-3"
    >
      {/* Toolbar: Clean Segmented Product Tabs + Layout Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant overflow-x-auto max-w-full"
          role="tablist"
          aria-label="เลือกสินค้าดูตารางแบบ Excel"
        >
          {state.products.map((prod) => {
            const st = productStatusMap[prod];
            const isActive = !showAllProducts && activeProduct === prod;
            return (
              <button
                key={prod}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setShowAllProducts(false);
                  onSelectProduct(prod);
                }}
                className={`px-3.5 py-1.5 min-h-[38px] rounded-md font-label text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-white dark:bg-[#1B1F27] text-light-on-surface dark:text-dark-on-surface border border-brand-red/60 font-semibold shadow-xs'
                    : st?.hasDeficit
                      ? 'text-light-error dark:text-dark-error hover:bg-white/60 dark:hover:bg-white/5 font-medium'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <span>{prod}</span>
                {st?.hasDeficit && (
                  <span className="ml-1 text-[11px] text-light-error dark:text-dark-error">
                    (ขาด)
                  </span>
                )}
              </button>
            );
          })}
          {allowAllProductsStack && (
            <button
              type="button"
              onClick={() => setShowAllProducts((v) => !v)}
              className={`px-3.5 py-1.5 min-h-[38px] rounded-md font-label text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                showAllProducts
                  ? 'bg-white dark:bg-[#1B1F27] text-light-on-surface dark:text-dark-on-surface border border-brand-red/60 font-semibold shadow-xs'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              ทุกสินค้า ({state.products.length})
            </button>
          )}
        </div>

        {/* Desktop Layout Toggle: Stacked Full-Width (default, zero clipping) vs Side-by-Side */}
        <div className="hidden lg:inline-flex items-center gap-1 p-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant">
          {(
            [
              { id: 'stacked', label: 'เรียงบน–ล่าง (เต็มจอ)' },
              { id: 'side', label: 'เทียบคู่ A | B' },
              { id: 'A', label: 'เฉพาะ กะ A' },
              { id: 'B', label: 'เฉพาะ กะ B' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDesktopLayout(opt.id)}
              className={`px-3 py-1.5 min-h-[36px] rounded-md font-label text-label-sm whitespace-nowrap transition-colors ${
                desktopLayout === opt.id
                  ? 'bg-white dark:bg-[#1B1F27] text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-semibold shadow-xs'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Mobile/Compact Shift Filter */}
        <div className="flex lg:hidden items-center gap-1 p-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant">
          {(
            [
              { id: 'both', label: 'A + B' },
              { id: 'A', label: 'กะ A เช้า' },
              { id: 'B', label: 'กะ B ค่ำ' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMobileShiftView(opt.id)}
              className={`px-2.5 py-1 min-h-[34px] rounded-md font-label text-[11px] whitespace-nowrap transition-colors ${
                mobileShiftView === opt.id
                  ? 'bg-white dark:bg-[#1B1F27] text-light-on-surface dark:text-dark-on-surface font-semibold shadow-xs'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Excel Grid per Product */}
      <div className="flex flex-col gap-4">
        {productsToRender.map((prod) => (
          <div
            key={prod}
            className={`grid gap-4 items-start ${
              desktopLayout === 'side' ? 'grid-cols-1 2xl:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {/* Desktop controlled visibility (lg+) and mobile controlled visibility (<lg) */}
            <div
              className={`${
                desktopLayout === 'B' ? 'lg:hidden' : 'lg:block'
              } ${mobileShiftView === 'B' ? 'hidden' : 'block'} min-w-0`}
            >
              {renderShiftTable(prod, 'A')}
            </div>
            <div
              className={`${
                desktopLayout === 'A' ? 'lg:hidden' : 'lg:block'
              } ${mobileShiftView === 'A' ? 'hidden' : 'block'} min-w-0`}
            >
              {renderShiftTable(prod, 'B')}
            </div>
          </div>
        ))}
      </div>

      {/* Quiet Formula Legend */}
      <p className="font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
        กดแก้เลขในช่อง &quot;ยอดที่มี (กก.)&quot; ได้ตรงๆ · กดยอดลูกค้าเพื่อแก้ไขหรือย้ายรอบ · &quot;ยอดคงเหลือสะสม&quot; ทบต่อเนื่องตามเวลาจริง (กะ A เช้า → กะ B ค่ำ → กะ A วันถัดไปอัตโนมัติ)
      </p>
      {selectedDayIndex !== undefined && (
        <span className="sr-only">
          กำลังเลือกวัน {formatSaleDayDate(state.weekStartDate, selectedDayIndex)}
        </span>
      )}
    </section>
  );
};
