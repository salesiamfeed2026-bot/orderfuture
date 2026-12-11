import React, { useMemo, useState } from 'react';
import {
  formatThaiWeekRange,
  shiftWeekStartDate,
  useAppStore,
} from '../store/useAppStore';
import {
  buildCustomerExcelSummary,
  buildCustomerLineSummaryText,
  formatItemPriceText,
  getItemFixedBaht,
  isItemAnnouncedPrice,
} from '../utils/customerExcelSummary';
import { exportCustomerSummaryPdf, exportProductionSummaryPdf } from '../utils/pdfExport';
import { buildProductionSummaryReportData } from '../utils/productionSummaryBuilder';
import { getWeekdayColor } from '../utils/weekdayColors';
import { ReservationEditModal } from './ReservationEditModal';

interface CustomerDirectoryCard {
  name: string;
  totalKg: number;
  totalFixedBaht: number;
  hasAnnouncedPrice: boolean;
  pendingCount: number;
  pickupCount: number;
  productDigest: string;
}

const SOFT_WEEKDAY_CELL_CLASS: Record<number, string> = {
  0: 'bg-[#FEE2E2] text-[#991B1B] dark:bg-[#7F1D1D]/45 dark:text-[#FCA5A5]',
  1: 'bg-[#FEF9C3] text-[#713F12] dark:bg-[#713F12]/40 dark:text-[#FEF08A]',
  2: 'bg-[#FCE7F3] text-[#831843] dark:bg-[#831843]/40 dark:text-[#FBCFE8]',
  3: 'bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#BBF7D0]',
  4: 'bg-[#FFEDD5] text-[#7C2D12] dark:bg-[#7C2D12]/40 dark:text-[#FED7AA]',
  5: 'bg-[#E0F2FE] text-[#0C4A6E] dark:bg-[#0C4A6E]/40 dark:text-[#BAE6FD]',
  6: 'bg-[#F3E8FF] text-[#581C87] dark:bg-[#581C87]/40 dark:text-[#E9D5FF]',
};

export const CustomerConfirm: React.FC = () => {
  const {
    state,
    setScreen,
    isDark,
    toggleTheme,
    confirmCustomerOrder,
    getSaleDayInfo,
    showToast,
    selectedConfirmCustomer,
    setSelectedConfirmCustomer,
    setWeekStartDate,
    isCurrentWeekSaved,
  } = useAppStore();

  const [viewMode, setViewMode] = useState<'link' | 'line'>('link');
  const [copiedSummaryPreview, setCopiedSummaryPreview] = useState<string | null>(null);
  const [showDetailedRows, setShowDetailedRows] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isDownloadingAllProdPdf, setIsDownloadingAllProdPdf] = useState(false);
  const [editingResId, setEditingResId] = useState<string | null>(null);

  const customerDirectory: CustomerDirectoryCard[] = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        totalKg: number;
        totalFixedBaht: number;
        hasAnnouncedPrice: boolean;
        pendingCount: number;
        pickupCount: number;
        prodMap: Map<string, number>;
      }
    >();

    state.reservations.forEach((r) => {
      if (r.status === 'ยกเลิก') return;
      const name = r.customer.trim();
      if (!name) return;
      const existing = map.get(name) || {
        name,
        totalKg: 0,
        totalFixedBaht: 0,
        hasAnnouncedPrice: false,
        pendingCount: 0,
        pickupCount: 0,
        prodMap: new Map<string, number>(),
      };
      existing.totalKg += r.kg;
      if (isItemAnnouncedPrice(r)) {
        existing.hasAnnouncedPrice = true;
      } else {
        existing.totalFixedBaht += getItemFixedBaht(r);
      }
      if (r.status === 'จอง') existing.pendingCount += 1;
      existing.pickupCount += 1;
      existing.prodMap.set(r.product, (existing.prodMap.get(r.product) || 0) + r.kg);
      map.set(name, existing);
    });

    if (map.size === 0 && state.customerConfirmState.customerName.trim()) {
      const legacyName = state.customerConfirmState.customerName.trim();
      map.set(legacyName, {
        name: legacyName,
        totalKg: 0,
        totalFixedBaht: 0,
        hasAnnouncedPrice: false,
        pendingCount: 0,
        pickupCount: 0,
        prodMap: new Map<string, number>(),
      });
    }

    return Array.from(map.values()).map((c) => ({
      name: c.name,
      totalKg: c.totalKg,
      totalFixedBaht: c.totalFixedBaht,
      hasAnnouncedPrice: c.hasAnnouncedPrice,
      pendingCount: c.pendingCount,
      pickupCount: c.pickupCount,
      productDigest: Array.from(c.prodMap.entries())
        .map(([p, kg]) => `${p} ${kg.toLocaleString()}`)
        .join(' · '),
    }));
  }, [state.reservations, state.customerConfirmState.customerName]);

  const customerList = useMemo(
    () => customerDirectory.map((c) => c.name),
    [customerDirectory]
  );

  const activeCustomer = customerList.includes(selectedConfirmCustomer)
    ? selectedConfirmCustomer
    : customerList[0] || '';

  const activeItems = useMemo(
    () =>
      activeCustomer
        ? state.reservations.filter(
            (r) => r.status !== 'ยกเลิก' && r.customer.trim() === activeCustomer
          )
        : [],
    [state.reservations, activeCustomer]
  );

  const excelSummary = useMemo(
    () => buildCustomerExcelSummary(activeCustomer, activeItems, state.weekStartDate),
    [activeCustomer, activeItems, state.weekStartDate]
  );

  const pendingIds = useMemo(
    () => activeItems.filter((r) => r.status === 'จอง').map((r) => r.id),
    [activeItems]
  );

  const isLegacyCustomer = activeCustomer === state.customerConfirmState.customerName;
  const hasUnreadChange =
    pendingIds.length > 0 || (isLegacyCustomer && state.customerConfirmState.hasUnreadChange);
  const latestChangedNote = activeItems.find((r) => !!r.changedNote)?.changedNote;
  const changeMessage =
    latestChangedNote ||
    (isLegacyCustomer && state.customerConfirmState.changeMessage) ||
    `มี ${pendingIds.length} รายการรอยืนยันยอดจากลูกค้า`;

  const hasShiftBUnpaid = activeItems.some(
    (r) => r.shiftCode === 'A' && !r.shiftLabel?.includes('รอรับค่ำ') && !r.paid
  );
  const allPaid = activeItems.length > 0 && activeItems.every((r) => !!r.paid);
  const weekRangeLabel = formatThaiWeekRange(state.weekStartDate);

  const confirmedLabel =
    isLegacyCustomer && state.customerConfirmState.confirmedAt
      ? state.customerConfirmState.confirmedAt
      : pendingIds.length === 0 && activeItems.length > 0
        ? 'ยืนยันครบแล้ว'
        : 'รอยืนยันจากลูกค้า';

  const summaryMoneyText = excelSummary.hasAnnouncedPrice
    ? excelSummary.hasFixedPrice
      ? `${excelSummary.totalFixedBaht.toLocaleString()} บ. + ตามราคาประกาศ`
      : 'ราคาตามประกาศวันรับสินค้า'
    : `${excelSummary.totalFixedBaht.toLocaleString()} บาท`;

  const handleDownloadPdf = async () => {
    if (!activeCustomer || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      await exportCustomerSummaryPdf({
        excelSummary,
        hasShiftBUnpaid,
        allPaid,
        confirmedLabel,
      });
      showToast(`ดาวน์โหลดไฟล์ PDF ของ ${activeCustomer} เรียบร้อยแล้ว`);
    } catch {
      showToast('ไม่สามารถสร้างไฟล์ PDF ได้ กรุณาลองอีกครั้ง');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleDownloadAllProductionPdf = async () => {
    if (isDownloadingAllProdPdf) return;
    setIsDownloadingAllProdPdf(true);
    try {
      const reportData = buildProductionSummaryReportData(state, getSaleDayInfo);
      await exportProductionSummaryPdf(reportData);
      showToast('ดาวน์โหลดไฟล์สรุปรวมทุกลูกค้า & ฝ่ายผลิต (PDF) เรียบร้อยแล้ว');
    } catch {
      showToast('ไม่สามารถสร้างไฟล์ PDF รวมได้ กรุณาลองอีกครั้ง');
    } finally {
      setIsDownloadingAllProdPdf(false);
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}?confirm=${encodeURIComponent(activeCustomer)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`คัดลอกลิงก์สำหรับ ${activeCustomer} แล้ว`);
    } catch {
      setCopiedSummaryPreview(url);
      showToast('ไม่สามารถเข้าถึงคลิปบอร์ดได้ แสดงลิงก์ด้านล่างแล้ว');
    }
  };

  const handleCopyLineText = async () => {
    if (!activeCustomer) return;
    const text = buildCustomerLineSummaryText({
      summary: excelSummary,
      hasShiftBUnpaid,
      confirmUrl: `${window.location.origin}?confirm=${encodeURIComponent(activeCustomer)}`,
    });

    try {
      await navigator.clipboard.writeText(text);
      showToast(`คัดลอกข้อความส่ง LINE สำหรับ ${activeCustomer} แล้ว`);
    } catch {
      showToast('แสดงข้อความด้านล่างเพื่อคัดลอกแล้ว');
    }
    setCopiedSummaryPreview(text);
  };

  const handleDownloadLineCard = () => {
    if (!activeCustomer) return;
    const tables = excelSummary.shiftTables;
    const rowHeight = 36;
    const headerGroupHeight = 96; // 3-tier Excel header
    const footerRowHeight = 38;
    const tableGap = 24;

    const tablesHeight =
      tables.length === 0
        ? 90
        : tables.length * (headerGroupHeight + 7 * rowHeight + footerRowHeight + tableGap);

    const maxProdCols = Math.max(1, ...tables.map((t) => t.productColumns.length));
    const canvasWidth = Math.max(760, 400 + maxProdCols * 155);
    const canvasHeight = 250 + tablesHeight;

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      // Top red brand strip
      ctx.fillStyle = '#C91E24';
      ctx.fillRect(0, 0, canvasWidth, 8);

      // Masthead
      ctx.fillStyle = '#64748B';
      ctx.font = '600 15px "Noto Sans Thai", sans-serif';
      ctx.fillText(`ตารางรับสินค้า (รอบ ${weekRangeLabel})`, 28, 38);

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 26px "Prompt", sans-serif';
      ctx.fillText(`ลูกค้า: ${activeCustomer}`, 28, 74);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#B91C1C';
      ctx.font = '700 20px "Prompt", sans-serif';
      ctx.fillText(`รวม ${excelSummary.totalKg.toLocaleString()} กก.`, canvasWidth - 28, 52);
      ctx.fillStyle = '#334155';
      ctx.font = '600 15px "Noto Sans Thai", sans-serif';
      ctx.fillText(summaryMoneyText, canvasWidth - 28, 76);
      ctx.textAlign = 'left';

      let y = 98;
      const tableLeft = 28;
      const tableWidth = canvasWidth - 56;
      const colDateW = 108;
      const colShiftProdW = 132;
      const colDayW = 94;
      const fixedLeftW = colDateW + colShiftProdW + colDayW;

      const drawCell = (
        x: number,
        cy: number,
        w: number,
        h: number,
        bg: string,
        fg: string,
        text: string,
        opts?: { align?: 'left' | 'center' | 'right'; font?: string; subText?: string }
      ) => {
        ctx.fillStyle = bg;
        ctx.fillRect(x, cy, w, h);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, cy, w, h);

        ctx.fillStyle = fg;
        ctx.font = opts?.font || '600 14px "Noto Sans Thai", sans-serif';
        const align = opts?.align || 'center';
        ctx.textAlign = align;
        const tx = align === 'center' ? x + w / 2 : align === 'right' ? x + w - 10 : x + 10;
        if (opts?.subText) {
          ctx.fillText(text, tx, cy + h / 2 - 4);
          ctx.font = '500 12px "Noto Sans Thai", sans-serif';
          ctx.fillStyle = '#475569';
          ctx.fillText(opts.subText, tx, cy + h / 2 + 14);
        } else {
          ctx.fillText(text, tx, cy + h / 2 + 5);
        }
        ctx.textAlign = 'left';
      };

      if (tables.length === 0) {
        drawCell(
          tableLeft,
          y,
          tableWidth,
          64,
          '#F8FAFC',
          '#64748B',
          'ยังไม่มีรายการจองสินค้าในสัปดาห์นี้'
        );
        y += 80;
      } else {
        tables.forEach((table) => {
          const prodCols = table.productColumns;
          const prodColW = (tableWidth - fixedLeftW) / Math.max(1, prodCols.length);

          // Left 3 rowspan=3 headers
          drawCell(tableLeft, y, colDateW, headerGroupHeight, '#F8FAFC', '#0F172A', 'วันที่', {
            font: '700 15px "Noto Sans Thai", sans-serif',
          });
          drawCell(
            tableLeft + colDateW,
            y,
            colShiftProdW,
            headerGroupHeight,
            '#F8FAFC',
            '#0F172A',
            table.shiftShortTitle,
            {
              font: '700 15px "Noto Sans Thai", sans-serif',
              subText: `(${table.shiftTimeRange})`,
            }
          );
          drawCell(
            tableLeft + colDateW + colShiftProdW,
            y,
            colDayW,
            headerGroupHeight,
            '#F8FAFC',
            '#0F172A',
            'วัน',
            { font: '700 15px "Noto Sans Thai", sans-serif' }
          );

          // Row 1 right: Shift Banner
          const isShiftA = table.shiftCode === 'A';
          drawCell(
            tableLeft + fixedLeftW,
            y,
            tableWidth - fixedLeftW,
            32,
            isShiftA ? '#FEF08A' : '#E9D5FF',
            isShiftA ? '#713F12' : '#4C1D95',
            isShiftA ? 'กะ A (เช้า 06:00–15:40)' : 'กะ B (ค่ำ 20:00–04:00)',
            { font: '700 14px "Noto Sans Thai", sans-serif' }
          );

          // Row 2 right: Price text row
          prodCols.forEach((col, cIdx) => {
            const cx = tableLeft + fixedLeftW + cIdx * prodColW;
            drawCell(cx, y + 32, prodColW, 32, '#FFFFFF', '#0F172A', col.priceText, {
              font: '700 14px "Noto Sans Thai", sans-serif',
            });
            const custLabel =
              prodCols.length === 1 ? activeCustomer : `${activeCustomer} (${col.product})`;
            drawCell(cx, y + 64, prodColW, 32, '#F8FAFC', '#0F172A', custLabel, {
              font: '700 15px "Noto Sans Thai", sans-serif',
            });
          });

          y += headerGroupHeight;

          // 7 Weekday rows
          const singleProductLabel =
            prodCols.length === 1
              ? prodCols[0].product
              : prodCols.map((c) => c.product).join(', ');
          table.days.forEach((d, rIdx) => {
            const wc = getWeekdayColor(d.dayIndex);
            drawCell(tableLeft, y, colDateW, rowHeight, '#FFFFFF', '#0F172A', d.dateNumeric, {
              font: '500 14px "Prompt", sans-serif',
            });
            drawCell(
              tableLeft + colDateW,
              y,
              colShiftProdW,
              rowHeight,
              '#FFFFFF',
              '#0F172A',
              rIdx === 0 ? singleProductLabel : '',
              { font: '700 15px "Noto Sans Thai", sans-serif' }
            );
            drawCell(
              tableLeft + colDateW + colShiftProdW,
              y,
              colDayW,
              rowHeight,
              wc.pdfBgHex,
              wc.pdfTextHex,
              d.dayFullName,
              { font: '700 14px "Noto Sans Thai", sans-serif' }
            );

            prodCols.forEach((col, cIdx) => {
              const cx = tableLeft + fixedLeftW + cIdx * prodColW;
              const cell = d.cellsByProduct[col.product];
              const text = cell && cell.kg > 0 ? cell.kg.toLocaleString() : '';
              drawCell(cx, y, prodColW, rowHeight, wc.pdfSoftBgHex, wc.pdfSoftTextHex, text, {
                align: 'right',
                font: '700 15px "Prompt", sans-serif',
              });
            });
            y += rowHeight;
          });

          // Total footer row for this shift
          drawCell(
            tableLeft,
            y,
            fixedLeftW,
            footerRowHeight,
            '#F8FAFC',
            '#0F172A',
            `รวม ${table.shiftShortTitle}`,
            { align: 'right', font: '700 14px "Noto Sans Thai", sans-serif' }
          );
          prodCols.forEach((col, cIdx) => {
            const cx = tableLeft + fixedLeftW + cIdx * prodColW;
            drawCell(
              cx,
              y,
              prodColW,
              footerRowHeight,
              '#F8FAFC',
              '#B91C1C',
              `${col.totalKg.toLocaleString()} กก.`,
              { align: 'right', font: '700 16px "Prompt", sans-serif' }
            );
          });

          y += footerRowHeight + tableGap;
        });
      }

      // Payment Notice Footer
      const boxY = y + 4;
      ctx.fillStyle = hasShiftBUnpaid ? '#FEF3C7' : '#DCFCE7';
      ctx.fillRect(tableLeft, boxY, tableWidth, 50);
      ctx.fillStyle = hasShiftBUnpaid ? '#78350F' : '#14532D';
      ctx.font = '600 15px "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        hasShiftBUnpaid
          ? 'รอบรับเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า'
          : allPaid
            ? 'ชำระเงินครบเรียบร้อยแล้ว ขอบคุณที่ใช้บริการ'
            : 'กรุณาตรวจสอบตารางรับสินค้าและกดยืนยันยอด',
        canvasWidth / 2,
        boxY + 30
      );
      ctx.textAlign = 'left';

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `order-${activeCustomer}.png`;
      a.click();
    }
    showToast('บันทึกรูปภาพสำหรับส่ง LINE เรียบร้อยแล้ว');
  };

  const renderExcelShiftTable = (
    table: (typeof excelSummary.shiftTables)[number],
    interactive: boolean,
    lightOnly = false
  ) => {
    const isShiftA = table.shiftCode === 'A';
    const colSpanCount = table.productColumns.length;
    const singleProductName = colSpanCount === 1 ? table.productColumns[0].product : '';
    const multiProductNames = table.productColumns.map((c) => c.product).join(', ');

    const headerBgClass = lightOnly
      ? 'bg-slate-50 text-[#0F172A]'
      : 'bg-slate-50 dark:bg-slate-900 text-light-on-surface dark:text-dark-on-surface';
    const whiteCellClass = lightOnly
      ? 'bg-white text-[#0F172A]'
      : 'bg-white dark:bg-[#111318] text-light-on-surface dark:text-dark-on-surface';
    const subTextClass = lightOnly
      ? 'text-slate-600'
      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant';
    const borderClass = lightOnly
      ? 'border border-slate-400'
      : 'border border-slate-400 dark:border-slate-600';

    return (
      <div
        key={table.shiftCode}
        className={`overflow-x-auto rounded-lg border ${
          lightOnly
            ? 'border-slate-300 bg-white'
            : 'border-light-outline-variant dark:border-dark-outline-variant bg-white dark:bg-[#111318]'
        }`}
      >
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th
                rowSpan={3}
                className={`${borderClass} px-3 py-2 text-center ${headerBgClass} font-title text-xs whitespace-nowrap w-28`}
              >
                วันที่
              </th>
              <th
                rowSpan={3}
                className={`${borderClass} px-3 py-2 text-center ${headerBgClass} font-title text-xs whitespace-nowrap w-32`}
              >
                <span className="block font-bold">{table.shiftShortTitle}</span>
                <span className={`block text-[11px] font-normal ${subTextClass}`}>
                  ({table.shiftTimeRange})
                </span>
              </th>
              <th
                rowSpan={3}
                className={`${borderClass} px-3 py-2 text-center ${headerBgClass} font-title text-xs whitespace-nowrap w-24`}
              >
                วัน
              </th>
              <th
                colSpan={colSpanCount}
                className={`${borderClass} px-3 py-1.5 text-center font-title text-xs font-bold ${
                  isShiftA
                    ? lightOnly
                      ? 'bg-[#FEF08A] text-[#713F12]'
                      : 'bg-[#FEF08A] text-[#713F12] dark:bg-[#854D0E] dark:text-[#FEF9C3]'
                    : lightOnly
                      ? 'bg-[#E9D5FF] text-[#4C1D95]'
                      : 'bg-[#E9D5FF] text-[#4C1D95] dark:bg-[#6B21A8] dark:text-[#F3E8FF]'
                }`}
              >
                {isShiftA ? 'กะ A (เช้า 06:00–15:40)' : 'กะ B (ค่ำ 20:00–04:00)'}
              </th>
            </tr>
            <tr>
              {table.productColumns.map((col) => (
                <th
                  key={`price-${col.product}`}
                  className={`${borderClass} px-3 py-1.5 text-center ${whiteCellClass} font-label text-xs font-bold whitespace-nowrap`}
                >
                  {col.priceText}
                </th>
              ))}
            </tr>
            <tr>
              {table.productColumns.map((col) => (
                <th
                  key={`cust-${col.product}`}
                  className={`${borderClass} px-3 py-1.5 text-center ${headerBgClass} font-title text-sm font-bold whitespace-nowrap`}
                >
                  {colSpanCount === 1
                    ? activeCustomer
                    : `${activeCustomer} (${col.product})`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.days.map((d, rowIdx) => {
              const dayColor = getWeekdayColor(d.dayIndex);
              const softCellClass = lightOnly
                ? ''
                : SOFT_WEEKDAY_CELL_CLASS[d.dayIndex] || SOFT_WEEKDAY_CELL_CLASS[0];

              return (
                <tr key={d.dayIndex}>
                  <td
                    className={`${borderClass} px-3 py-2 text-center font-mono text-xs tabular-nums whitespace-nowrap ${whiteCellClass}`}
                  >
                    {d.dateNumeric}
                  </td>
                  <td
                    className={`${borderClass} px-3 py-2 text-center font-body text-sm font-bold whitespace-nowrap ${whiteCellClass}`}
                  >
                    {rowIdx === 0 ? (singleProductName || multiProductNames) : ''}
                  </td>
                  <td
                    style={
                      lightOnly
                        ? { backgroundColor: dayColor.pdfBgHex, color: dayColor.pdfTextHex }
                        : undefined
                    }
                    className={`${borderClass} px-3 py-2 text-center font-label text-xs font-bold whitespace-nowrap ${
                      lightOnly ? '' : dayColor.tableCellClass
                    }`}
                  >
                    {d.dayFullName}
                  </td>
                  {table.productColumns.map((col) => {
                    const cell = d.cellsByProduct[col.product];
                    const hasVal = !!cell && cell.kg > 0;
                    const firstResId = cell?.reservations[0]?.id;

                    return (
                      <td
                        key={`${d.dayIndex}-${col.product}`}
                        style={
                          lightOnly
                            ? {
                                backgroundColor: dayColor.pdfSoftBgHex,
                                color: dayColor.pdfSoftTextHex,
                              }
                            : undefined
                        }
                        className={`${borderClass} p-0 text-right font-mono text-sm font-bold tabular-nums ${softCellClass}`}
                      >
                        {interactive && hasVal && firstResId ? (
                          <button
                            type="button"
                            onClick={() => setEditingResId(firstResId)}
                            title="แตะเพื่อแก้ไขยอดหรือราคา"
                            className="w-full h-full px-3 py-2 text-right hover:underline focus:outline-none cursor-pointer"
                          >
                            {cell.kg.toLocaleString()}
                          </button>
                        ) : (
                          <span className="block px-3 py-2">
                            {hasVal ? cell.kg.toLocaleString() : ''}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className={`${headerBgClass} font-title tabular-nums`}>
              <td
                colSpan={3}
                className={`${borderClass} px-3 py-2 text-right font-bold text-xs`}
              >
                รวม {table.shiftShortTitle}
              </td>
              {table.productColumns.map((col) => (
                <td
                  key={`total-${col.product}`}
                  className={`${borderClass} px-3 py-2 text-right font-mono text-base font-bold ${
                    lightOnly ? 'text-[#B91C1C]' : 'text-brand-red dark:text-dark-primary'
                  }`}
                >
                  {col.totalKg.toLocaleString()} กก.
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Clean Header */}
      <header className="sticky top-0 z-30 bg-white dark:bg-[#111318] border-b border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface px-page-margin md:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            onClick={() => setScreen('preorder-hub')}
            aria-label="กลับหน้าขายล่วงหน้า"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-title-lg leading-tight truncate">
              สรุปตารางส่งลูกค้า &amp; คอนเฟิร์มยอด
            </h1>
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate tabular-nums">
              รอบ {weekRangeLabel} · {customerDirectory.length} ลูกค้าที่ลงยอดแล้ว
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="สลับโหมดสว่างหรือมืด"
          className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change shrink-0"
        >
          <span className="material-symbols-outlined text-[22px]">
            {isDark ? 'light_mode' : 'dark_mode'}
          </span>
        </button>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-gutter-lg max-w-md md:max-w-5xl mx-auto w-full flex flex-col gap-gutter-md">
        {/* Week Switcher */}
        <section className="rounded-lg bg-white dark:bg-[#111318] border border-light-outline-variant dark:border-dark-outline-variant px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-title text-title-sm">รอบ {weekRangeLabel}</span>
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
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, -1))}
              className="min-h-[34px] px-2.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-brand-red"
            >
              ← สัปดาห์ก่อน
            </button>
            <button
              type="button"
              onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, 1))}
              className="min-h-[34px] px-2.5 rounded-md bg-brand-red text-white font-label text-label-sm"
            >
              สัปดาห์หน้า →
            </button>
          </div>
        </section>

        {/* Customer Selector */}
        <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-title-md">
                เลือกลูกค้า ({customerDirectory.length} ราย)
              </h2>
              <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                แสดงแบบตารางแยกตามกะ สินค้า ราคา และจำนวนรับรายวัน
              </p>
            </div>
            {customerList.length > 0 && (
              <select
                aria-label="เลือกลูกค้า"
                value={activeCustomer}
                onChange={(e) => {
                  setSelectedConfirmCustomer(e.target.value);
                  setCopiedSummaryPreview(null);
                }}
                className="min-h-[38px] px-2.5 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm"
              >
                {customerList.map((name, idx) => (
                  <option key={name} value={name}>
                    {idx + 1}. {name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {customerDirectory.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-0.5">
              {customerDirectory.map((cust, idx) => {
                const isSelected = cust.name === activeCustomer;
                return (
                  <button
                    key={cust.name}
                    type="button"
                    onClick={() => {
                      setSelectedConfirmCustomer(cust.name);
                      setCopiedSummaryPreview(null);
                    }}
                    className={`text-left rounded-lg p-2.5 border transition-colors flex flex-col gap-1 ${
                      isSelected
                        ? 'border-2 border-brand-red bg-brand-red/5 dark:bg-brand-red/15'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:border-brand-red/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-label-lg truncate">
                        {idx + 1}. {cust.name}
                      </span>
                      <span
                        className={`font-label text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          cust.pendingCount > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {cust.pendingCount > 0 ? `รอยืนยัน ${cust.pendingCount}` : 'ยืนยันครบ'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {cust.productDigest || `${cust.pickupCount} รอบรับของ`}
                      </span>
                      <span className="font-semibold text-brand-red dark:text-dark-primary whitespace-nowrap shrink-0">
                        {cust.totalKg.toLocaleString()} กก.
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant py-2">
              ยังไม่มีรายการจองลูกค้าในสัปดาห์นี้ — เมื่อจองในหน้าขายล่วงหน้า รายชื่อจะมาแสดงที่นี่อัตโนมัติ
            </p>
          )}
        </section>

        {/* Export Actions Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!activeCustomer || isDownloadingPdf}
            onClick={() => void handleDownloadPdf()}
            className="min-h-[42px] px-3.5 rounded-md bg-brand-red text-white font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45 hover:bg-light-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {isDownloadingPdf ? 'hourglass_top' : 'picture_as_pdf'}
            </span>
            <span>{isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF'}</span>
          </button>
          <button
            type="button"
            disabled={!activeCustomer}
            onClick={handleCopyLineText}
            className="min-h-[42px] px-3.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              content_copy
            </span>
            <span>คัดลอกข้อความ LINE</span>
          </button>
          <button
            type="button"
            disabled={!activeCustomer}
            onClick={handleCopyLink}
            className="min-h-[42px] px-3.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              share
            </span>
            <span>คัดลอกลิงก์</span>
          </button>
          <button
            type="button"
            disabled={isDownloadingAllProdPdf}
            onClick={() => void handleDownloadAllProductionPdf()}
            className="min-h-[42px] px-3.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-brand-red text-brand-red dark:text-dark-primary hover:bg-brand-red/5 font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45 ml-auto"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {isDownloadingAllProdPdf ? 'hourglass_top' : 'summarize'}
            </span>
            <span>
              {isDownloadingAllProdPdf
                ? 'กำลังสร้าง PDF รวม...'
                : 'สรุปรวมทุกลูกค้า / ส่งผลิต'}
            </span>
          </button>
        </div>

        {copiedSummaryPreview && (
          <pre className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 font-body text-label-sm whitespace-pre-wrap">
            {copiedSummaryPreview}
          </pre>
        )}

        {/* Mode Switch */}
        <div className="grid grid-cols-2 p-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high gap-1">
          <button
            type="button"
            onClick={() => setViewMode('link')}
            className={`min-h-[42px] rounded-sm font-label text-label-lg transition-colors duration-state-change ${
              viewMode === 'link'
                ? 'bg-brand-red text-white shadow-xs font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            ตารางรับสินค้า &amp; ยืนยันยอด
          </button>
          <button
            type="button"
            onClick={() => setViewMode('line')}
            className={`min-h-[42px] rounded-sm font-label text-label-lg transition-colors duration-state-change ${
              viewMode === 'line'
                ? 'bg-brand-red text-white shadow-xs font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            ตัวอย่างรูปส่ง LINE
          </button>
        </div>

        {/* VIEW 1: SIMPLE EXCEL-STYLE SHIFT SCHEDULE */}
        {viewMode === 'link' && (
          <section className="flex flex-col gap-gutter-md">
            {hasUnreadChange && (
              <div className="rounded-lg bg-warning-container text-on-warning-container p-gutter-md flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-[22px] shrink-0 mt-0.5" aria-hidden="true">
                  notification_important
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-lg">รายการรอยืนยันยอดจากลูกค้า</span>
                  <span className="font-body text-body-md">{changeMessage}</span>
                </div>
              </div>
            )}

            <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
              {/* Simple Header Strip */}
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    รอบสัปดาห์ {weekRangeLabel}
                  </span>
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    {activeCustomer || '—'}
                  </h2>
                </div>
                <div className="flex flex-col items-end gap-0.5 tabular-nums">
                  <span
                    className={`font-label text-label-sm font-semibold ${
                      hasUnreadChange
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {hasUnreadChange ? 'รอยืนยันยอด' : 'ยืนยันแล้ว'}
                  </span>
                  <span className="font-mono text-title-md font-bold text-brand-red dark:text-dark-primary">
                    รวม {excelSummary.totalKg.toLocaleString()} กก. · {summaryMoneyText}
                  </span>
                </div>
              </div>

              {/* Excel-style Shift Tables */}
              {excelSummary.shiftTables.length > 0 ? (
                <div className="flex flex-col gap-4">
                  {excelSummary.shiftTables.map((table) => renderExcelShiftTable(table, true))}
                  <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    แตะที่ตัวเลขน้ำหนักในตารางเพื่อแก้ไขจำนวนหรือเปลี่ยนราคาได้ทันที
                  </p>
                </div>
              ) : (
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant py-6 text-center">
                  ยังไม่มีรายการจองสินค้าในสัปดาห์นี้
                </p>
              )}

              {/* Optional Collapsible Bill Details for Quick Edit */}
              {activeItems.length > 0 && (
                <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-2">
                  <button
                    type="button"
                    onClick={() => setShowDetailedRows((prev) => !prev)}
                    className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-brand-red flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showDetailedRows ? 'expand_less' : 'expand_more'}
                    </span>
                    <span>
                      {showDetailedRows
                        ? 'ซ่อนรายการรายบิล'
                        : `ดู / แก้ไขรายบิลทั้งหมด (${activeItems.length} รายการ)`}
                    </span>
                  </button>

                  {showDetailedRows && (
                    <div className="mt-2 flex flex-col gap-1.5">
                      {activeItems.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 font-mono text-xs tabular-nums"
                        >
                          <span className="font-body">
                            กะ {r.shiftCode} · {r.shiftLabel} · <strong>{r.product}</strong>{' '}
                            {r.kg.toLocaleString()} กก. · {formatItemPriceText(r, 'full')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingResId(r.id)}
                            className="px-2.5 py-1 rounded-sm bg-white dark:bg-[#111318] border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-[11px]"
                          >
                            แก้ไข
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(hasShiftBUnpaid || allPaid) && (
                <div
                  className={`rounded-md p-2.5 font-label text-label-sm flex items-center gap-2 ${
                    hasShiftBUnpaid
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-success-container text-on-success-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                    {hasShiftBUnpaid ? 'schedule' : 'payments'}
                  </span>
                  <span>
                    {hasShiftBUnpaid
                      ? 'รอบรับเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า'
                      : 'รับเงินชำระครบทุกรายการแล้ว'}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  สถานะล่าสุด: {confirmedLabel}
                </p>
                <button
                  type="button"
                  disabled={!hasUnreadChange || activeItems.length === 0}
                  onClick={() => confirmCustomerOrder(activeCustomer, pendingIds)}
                  className={`min-h-[46px] px-6 rounded-md bg-brand-red text-white font-label text-label-lg transition-transform duration-state-change ${
                    hasUnreadChange && activeItems.length > 0
                      ? 'hover:bg-light-primary active:scale-[0.98]'
                      : 'opacity-55 cursor-not-allowed'
                  }`}
                >
                  {activeItems.length === 0
                    ? 'ไม่มีรายการรอยืนยัน'
                    : hasUnreadChange
                      ? `กดยืนยันยอดนี้ (${pendingIds.length || activeItems.length} รายการ)`
                      : 'ยืนยันยอดเรียบร้อยแล้ว'}
                </button>
              </div>
            </article>
          </section>
        )}

        {/* VIEW 2: EXCEL-STYLE LINE IMAGE CARD PREVIEW */}
        {viewMode === 'line' && (
          <section className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ตัวอย่างรูปตารางส่งให้ {activeCustomer} ทาง LINE (เหมือนตาราง Excel กะ · ราคา · สินค้า · วันรับ)
            </p>

            {/* Shareable Clean Light Card Preview */}
            <article className="rounded-xl overflow-hidden bg-white border-2 border-brand-red text-[#0F172A] shadow-sm">
              <div className="border-b border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 bg-white">
                <div className="min-w-0">
                  <span className="font-label text-xs text-slate-500 block">
                    ตารางรับสินค้า (รอบ {weekRangeLabel})
                  </span>
                  <h3 className="font-headline text-2xl font-bold text-[#0F172A] truncate">
                    ลูกค้า: {activeCustomer}
                  </h3>
                </div>
                <div className="text-right tabular-nums">
                  <span className="font-display text-xl font-bold text-brand-red block">
                    รวม {excelSummary.totalKg.toLocaleString()} กก.
                  </span>
                  <span className="font-label text-xs font-semibold text-slate-600 block">
                    {summaryMoneyText}
                  </span>
                </div>
              </div>

              <div className="p-4 flex flex-col gap-4 bg-white">
                {excelSummary.shiftTables.length > 0 ? (
                  excelSummary.shiftTables.map((table) => renderExcelShiftTable(table, false, true))
                ) : (
                  <p className="text-center font-body text-slate-500 py-6">
                    ยังไม่มีรายการจองสินค้าในสัปดาห์นี้
                  </p>
                )}

                {hasShiftBUnpaid ? (
                  <div className="rounded-md bg-[#FEF3C7] text-[#78350F] px-3 py-2 font-label text-label-sm text-center font-semibold">
                    รอบรับเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า
                  </div>
                ) : (
                  <div className="rounded-md bg-[#DCFCE7] text-[#14532D] px-3 py-2 font-label text-label-sm text-center font-semibold">
                    {allPaid
                      ? 'ชำระเงินครบเรียบร้อยแล้ว'
                      : 'กรุณาตรวจสอบตารางรับสินค้าและกดยืนยันยอด'}
                  </div>
                )}
              </div>
            </article>

            <button
              type="button"
              disabled={!activeCustomer}
              onClick={handleDownloadLineCard}
              className="min-h-[48px] w-full rounded-md bg-brand-red text-white font-label text-label-lg flex items-center justify-center gap-2 hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change disabled:opacity-45"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                download
              </span>
              <span>บันทึกรูปตารางส่ง LINE</span>
            </button>
          </section>
        )}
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
