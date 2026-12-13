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
  type CustomerShiftExcelTable,
} from '../utils/customerExcelSummary';
import { exportCustomerSummaryPdf, exportProductionSummaryPdf } from '../utils/pdfExport';
import { buildProductionSummaryReportData } from '../utils/productionSummaryBuilder';
import { getWeekdayColor } from '../utils/weekdayColors';
import { ReservationEditModal } from './ReservationEditModal';

interface CustomerDirectoryEntry {
  name: string;
  totalKg: number;
  totalFixedBaht: number;
  hasAnnouncedPrice: boolean;
  pendingCount: number;
  pickupCount: number;
}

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

  const [selectedShiftTab, setSelectedShiftTab] = useState<'auto' | 'B' | 'A' | 'all'>('auto');
  const [copiedSummaryPreview, setCopiedSummaryPreview] = useState<string | null>(null);
  const [showDetailedRows, setShowDetailedRows] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isDownloadingAllProdPdf, setIsDownloadingAllProdPdf] = useState(false);
  const [editingResId, setEditingResId] = useState<string | null>(null);

  const customerDirectory: CustomerDirectoryEntry[] = useMemo(() => {
    const map = new Map<string, CustomerDirectoryEntry>();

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
      };
      existing.totalKg += r.kg;
      if (isItemAnnouncedPrice(r)) {
        existing.hasAnnouncedPrice = true;
      } else {
        existing.totalFixedBaht += getItemFixedBaht(r);
      }
      if (r.status === 'จอง') existing.pendingCount += 1;
      existing.pickupCount += 1;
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
      });
    }

    return Array.from(map.values());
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

  const hasShiftB = excelSummary.shiftTables.some((t) => t.shiftCode === 'B');
  const hasShiftA = excelSummary.shiftTables.some((t) => t.shiftCode === 'A');

  const resolvedShiftTab: 'B' | 'A' | 'all' = useMemo(() => {
    if (selectedShiftTab === 'B' || selectedShiftTab === 'A' || selectedShiftTab === 'all') {
      return selectedShiftTab;
    }
    if (hasShiftB && hasShiftA) return 'all';
    if (hasShiftB) return 'B';
    if (hasShiftA) return 'A';
    return 'B';
  }, [selectedShiftTab, hasShiftB, hasShiftA]);

  const visibleShiftTables: CustomerShiftExcelTable[] = useMemo(() => {
    if (resolvedShiftTab === 'all') {
      // Order B first or natural order
      return [...excelSummary.shiftTables].sort((a, b) =>
        a.shiftCode === b.shiftCode ? 0 : a.shiftCode === 'B' ? -1 : 1
      );
    }
    return excelSummary.shiftTables.filter((t) => t.shiftCode === resolvedShiftTab);
  }, [excelSummary.shiftTables, resolvedShiftTab]);

  const pendingIds = useMemo(
    () => activeItems.filter((r) => r.status === 'จอง').map((r) => r.id),
    [activeItems]
  );

  const isLegacyCustomer = activeCustomer === state.customerConfirmState.customerName;
  const hasUnreadChange =
    pendingIds.length > 0 || (isLegacyCustomer && state.customerConfirmState.hasUnreadChange);

  const hasShiftAUnpaid = activeItems.some(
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

  const handleDownloadPdf = async () => {
    if (!activeCustomer || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      await exportCustomerSummaryPdf({
        excelSummary,
        hasShiftBUnpaid: hasShiftAUnpaid,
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
      hasShiftBUnpaid: hasShiftAUnpaid,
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
    const tablesToDraw =
      visibleShiftTables.length > 0 ? visibleShiftTables : excelSummary.shiftTables;
    if (tablesToDraw.length === 0) {
      showToast('ยังไม่มีรายการในกะที่เลือกสำหรับบันทึกรูป');
      return;
    }

    const scale = 2;
    const pad = 20;
    const maxCols = Math.max(1, ...tablesToDraw.map((t) => t.productColumns.length));
    const cardW = Math.max(460, 290 + maxCols * 165);
    const colDateW = 112;
    const colDayW = 104;
    const bannerH = 84;
    const headRowH = 40;
    const dayRowH = 42;
    const totalRowH = 46;
    const footerNoteH = 44;
    const cardGap = 24;

    const singleCardH =
      bannerH + headRowH * 2 + dayRowH * 7 + totalRowH + footerNoteH;
    const canvasW = cardW + pad * 2;
    const canvasH =
      pad * 2 +
      tablesToDraw.length * singleCardH +
      (tablesToDraw.length - 1) * cardGap;

    const canvas = document.createElement('canvas');
    canvas.width = canvasW * scale;
    canvas.height = canvasH * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(scale, scale);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, canvasW, canvasH);

    const drawRectText = (
      x: number,
      y: number,
      w: number,
      h: number,
      bg: string,
      fg: string,
      text: string,
      opts?: { align?: 'left' | 'center' | 'right'; font?: string; border?: string }
    ) => {
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = opts?.border || '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, h);

      if (text) {
        ctx.fillStyle = fg;
        ctx.font = opts?.font || '600 14px "Noto Sans Thai", sans-serif';
        const align = opts?.align || 'center';
        ctx.textAlign = align;
        const tx = align === 'center' ? x + w / 2 : align === 'right' ? x + w - 12 : x + 12;
        ctx.fillText(text, tx, y + h / 2 + 5);
        ctx.textAlign = 'left';
      }
    };

    let cardY = pad;
    tablesToDraw.forEach((table) => {
      const x0 = pad;
      const isShiftB = table.shiftCode === 'B';
      const prodCols = table.productColumns;
      const prodAreaW = cardW - colDateW - colDayW;
      const colProdW = prodAreaW / Math.max(1, prodCols.length);

      // Card container background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x0, cardY, cardW, singleCardH);

      // Banner header
      const grad = ctx.createLinearGradient(x0, cardY, x0 + cardW, cardY);
      if (isShiftB) {
        grad.addColorStop(0, '#5B21B6');
        grad.addColorStop(1, '#7C3AED');
      } else {
        grad.addColorStop(0, '#B45309');
        grad.addColorStop(1, '#D97706');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x0, cardY, cardW, bannerH);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 13px "Noto Sans Thai", sans-serif';
      ctx.fillText(
        `กะที่จะเข้ารับ: ${table.shiftShortTitle} (${table.shiftTimeRange} น.)`,
        x0 + 16,
        cardY + 29
      );

      ctx.font = '700 24px "Prompt", sans-serif';
      ctx.fillText(`ลูกค้า: ${activeCustomer}`, x0 + 16, cardY + 63);

      // Week pill top right
      const weekText = excelSummary.weekCode || weekRangeLabel;
      ctx.font = '700 13px "Prompt", sans-serif';
      const pillW = Math.max(66, ctx.measureText(weekText).width + 24);
      const pillX = x0 + cardW - pillW - 14;
      const pillY = cardY + 18;
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(weekText, pillX + pillW / 2, pillY + 18);
      ctx.textAlign = 'left';

      let y = cardY + bannerH;

      // Header Row 1: วันที่ | สินค้ากะ B/A | ราคา
      drawRectText(x0, y, colDateW, headRowH, '#FFF3F2', '#0F172A', 'วันที่', {
        align: 'left',
        font: '700 13px "Noto Sans Thai", sans-serif',
      });
      drawRectText(
        x0 + colDateW,
        y,
        colDayW,
        headRowH,
        '#FFF3F2',
        '#0F172A',
        table.shiftShortTitle,
        { font: '700 13px "Noto Sans Thai", sans-serif' }
      );
      prodCols.forEach((col, i) => {
        drawRectText(
          x0 + colDateW + colDayW + i * colProdW,
          y,
          colProdW,
          headRowH,
          '#FFF3F2',
          '#0F172A',
          col.priceText,
          { font: '700 13px "Noto Sans Thai", sans-serif' }
        );
      });
      y += headRowH;

      // Header Row 2: (blank) | วัน | สินค้า (ลูกค้า)
      drawRectText(x0, y, colDateW, headRowH, '#FFFFFF', '#0F172A', '');
      drawRectText(x0 + colDateW, y, colDayW, headRowH, '#FFFFFF', '#0F172A', 'วัน', {
        font: '700 13px "Noto Sans Thai", sans-serif',
      });
      prodCols.forEach((col, i) => {
        drawRectText(
          x0 + colDateW + colDayW + i * colProdW,
          y,
          colProdW,
          headRowH,
          '#FFFFFF',
          '#0F172A',
          `${col.product} (${activeCustomer})`,
          { font: '700 15px "Noto Sans Thai", sans-serif' }
        );
      });
      y += headRowH;

      // 7 Weekday Rows
      table.days.forEach((d) => {
        const wc = getWeekdayColor(d.dayIndex);
        drawRectText(x0, y, colDateW, dayRowH, '#FFFFFF', '#0F172A', d.dateNumeric, {
          align: 'left',
          font: '500 13px "Prompt", sans-serif',
        });
        drawRectText(x0 + colDateW, y, colDayW, dayRowH, wc.pdfBgHex, wc.pdfTextHex, d.dayFullName, {
          font: '700 13px "Noto Sans Thai", sans-serif',
        });
        prodCols.forEach((col, i) => {
          const cell = d.cellsByProduct[col.product];
          const valText = cell && cell.kg > 0 ? cell.kg.toLocaleString() : '';
          drawRectText(
            x0 + colDateW + colDayW + i * colProdW,
            y,
            colProdW,
            dayRowH,
            wc.pdfBgHex,
            wc.pdfTextHex,
            valText,
            { font: '700 16px "Prompt", sans-serif' }
          );
        });
        y += dayRowH;
      });

      // Total Row
      drawRectText(x0, y, colDateW, totalRowH, '#FFF3F2', '#0F172A', 'รวม (กก.)', {
        align: 'left',
        font: '700 14px "Noto Sans Thai", sans-serif',
      });
      drawRectText(x0 + colDateW, y, colDayW, totalRowH, '#FFF3F2', '#0F172A', '');
      prodCols.forEach((col, i) => {
        const label =
          col.hasFixedPrice && !col.hasAnnouncedPrice
            ? `${col.totalKg.toLocaleString()} (${col.totalFixedBaht.toLocaleString()} บ.)`
            : col.totalKg.toLocaleString();
        drawRectText(
          x0 + colDateW + colDayW + i * colProdW,
          y,
          colProdW,
          totalRowH,
          '#FFF3F2',
          '#0F172A',
          label,
          { font: '700 16px "Prompt", sans-serif' }
        );
      });
      y += totalRowH;

      // Footer notice
      const isShiftAPaidOrMsg =
        table.shiftCode === 'A'
          ? allPaid
            ? 'ชำระเงินครบแล้ว'
            : 'กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า'
          : allPaid
            ? 'ชำระเงินครบแล้ว'
            : table.hasAnnouncedPrice && !table.hasFixedPrice
              ? 'คิดราคาตามประกาศวันรับสินค้า'
              : 'กรุณาตรวจสอบยอดและยืนยัน';

      drawRectText(
        x0,
        y,
        cardW,
        footerNoteH,
        '#FFFFFF',
        '#475569',
        `กะ ${table.shiftCode} รับของ ${table.shiftTimeRange} น. • ${isShiftAPaidOrMsg}`,
        { font: '500 12px "Noto Sans Thai", sans-serif' }
      );

      // Outer border
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0, cardY, cardW, singleCardH);

      cardY += singleCardH + cardGap;
    });

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `order-${activeCustomer}${resolvedShiftTab !== 'all' ? `-${resolvedShiftTab}` : ''}.png`;
    a.click();
    showToast('บันทึกรูปตารางส่ง LINE เรียบร้อยแล้ว');
  };

  const renderExcelShiftCard = (table: CustomerShiftExcelTable) => {
    const isShiftB = table.shiftCode === 'B';
    const footerNoticeText =
      table.shiftCode === 'A'
        ? allPaid
          ? 'ชำระเงินครบแล้ว'
          : 'กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า'
        : allPaid
          ? 'ชำระเงินครบแล้ว'
          : table.hasAnnouncedPrice && !table.hasFixedPrice
            ? 'คิดราคาตามประกาศวันรับสินค้า'
            : 'กรุณาตรวจสอบยอดและยืนยัน';

    return (
      <article
        key={table.shiftCode}
        className="rounded-2xl overflow-hidden bg-white text-[#0F172A] border border-slate-300 shadow-sm"
      >
        {/* Colored Shift Banner */}
        <div
          className={`px-4 py-3.5 text-white flex items-start justify-between gap-2 ${
            isShiftB
              ? 'bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#7C3AED]'
              : 'bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#F59E0B]'
          }`}
        >
          <div className="min-w-0">
            <span className="block font-label text-xs text-white/90">
              กะที่จะเข้ารับ: {table.shiftShortTitle} ({table.shiftTimeRange} น.)
            </span>
            <h2 className="font-headline text-2xl font-bold leading-snug truncate mt-0.5">
              ลูกค้า: {activeCustomer}
            </h2>
          </div>
          <div className="shrink-0 flex flex-col items-end">
            {excelSummary.weekCode && (
              <span className="px-3 py-0.5 rounded-full bg-white/20 text-white font-mono text-xs font-bold">
                {excelSummary.weekCode}
              </span>
            )}
            <span className="font-label text-[10px] text-white/85 mt-1">
              {weekRangeLabel}
            </span>
          </div>
        </div>

        {/* Clean 3-Column Excel Grid */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[#FFF3F2] text-[#0F172A]">
                <th className="border-b border-r border-slate-200 px-3 py-2.5 text-left font-title text-xs font-bold whitespace-nowrap w-28">
                  วันที่
                </th>
                <th className="border-b border-r border-slate-200 px-2.5 py-2.5 text-center font-title text-xs font-bold whitespace-nowrap w-24">
                  {table.shiftShortTitle}
                </th>
                {table.productColumns.map((col) => (
                  <th
                    key={`price-${col.product}`}
                    className="border-b border-r last:border-r-0 border-slate-200 px-3 py-2.5 text-center font-label text-xs font-bold whitespace-nowrap"
                  >
                    {col.priceText}
                  </th>
                ))}
              </tr>
              <tr className="bg-white text-[#0F172A]">
                <th className="border-b border-r border-slate-200 px-3 py-2" />
                <th className="border-b border-r border-slate-200 px-2.5 py-2 text-center font-title text-xs font-bold">
                  วัน
                </th>
                {table.productColumns.map((col) => (
                  <th
                    key={`cust-${col.product}`}
                    className="border-b border-r last:border-r-0 border-slate-200 px-3 py-2 text-center font-title text-sm font-bold whitespace-nowrap"
                  >
                    {col.product} ({activeCustomer})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.days.map((d) => {
                const dayColor = getWeekdayColor(d.dayIndex);
                return (
                  <tr key={d.dayIndex}>
                    <td className="border-b border-r border-slate-200 px-3 py-2.5 text-left font-mono text-xs tabular-nums bg-white text-[#0F172A] whitespace-nowrap">
                      {d.dateNumeric}
                    </td>
                    <td
                      style={{
                        backgroundColor: dayColor.pdfBgHex,
                        color: dayColor.pdfTextHex,
                      }}
                      className="border-b border-r border-slate-200 px-2.5 py-2.5 text-center font-label text-xs font-bold whitespace-nowrap"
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
                          style={{
                            backgroundColor: dayColor.pdfBgHex,
                            color: dayColor.pdfTextHex,
                          }}
                          className="border-b border-r last:border-r-0 border-slate-200 p-0 text-center font-mono text-base font-bold tabular-nums"
                        >
                          {hasVal && firstResId ? (
                            <button
                              type="button"
                              onClick={() => setEditingResId(firstResId)}
                              title="แตะเพื่อแก้ไขยอดหรือราคา"
                              className="w-full h-full px-3 py-2.5 text-center hover:underline cursor-pointer"
                            >
                              {cell.kg.toLocaleString()}
                            </button>
                          ) : (
                            <span className="block px-3 py-2.5">&nbsp;</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-[#FFF3F2] text-[#0F172A]">
                <td className="border-b border-r border-slate-200 px-3 py-2.5 text-left font-title text-sm font-bold whitespace-nowrap">
                  รวม (กก.)
                </td>
                <td className="border-b border-r border-slate-200 px-2.5 py-2.5" />
                {table.productColumns.map((col) => (
                  <td
                    key={`total-${col.product}`}
                    className="border-b border-r last:border-r-0 border-slate-200 px-3 py-2.5 text-center font-mono text-base font-extrabold tabular-nums"
                  >
                    <span>{col.totalKg.toLocaleString()}</span>
                    {col.hasFixedPrice && !col.hasAnnouncedPrice && (
                      <span className="block text-[11px] font-semibold text-brand-red">
                        ({col.totalFixedBaht.toLocaleString()} บ.)
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Card Footer Notice */}
        <div className="bg-white px-4 py-2.5 text-center font-label text-xs text-slate-600">
          {table.shiftShortTitle.replace('สินค้า', '')} รับของ {table.shiftTimeRange} น. •{' '}
          {footerNoticeText}
        </div>
      </article>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF7F5] dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Compact Header */}
      <header className="sticky top-0 z-30 bg-white dark:bg-[#111318] border-b border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface px-page-margin md:px-gutter-xl py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setScreen('preorder-hub')}
            aria-label="กลับหน้าขายล่วงหน้า"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[21px]">arrow_back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-title-lg leading-tight truncate">
              ใบสรุปลูกค้า (แบบตารางง่าย)
            </h1>
            <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              แคปภาพหรือคัดลอกส่ง LINE ให้ลูกค้าดูได้ทันที
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="px-2.5 py-1 rounded-full bg-[#1F1211] text-white dark:bg-white dark:text-[#111318] font-label text-xs font-bold whitespace-nowrap">
            สัปดาห์ {excelSummary.weekCode || weekRangeLabel}
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="สลับโหมดสว่างหรือมืด"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-4 max-w-md md:max-w-lg mx-auto w-full flex flex-col gap-3.5">
        {/* Compact Week Navigation */}
        <div className="flex items-center justify-between gap-2 text-xs font-label">
          <button
            type="button"
            onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, -1))}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111318] border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red"
          >
            ← สัปดาห์ก่อน
          </button>
          <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium truncate">
            รอบ {weekRangeLabel} {!isCurrentWeekSaved ? '· ยังไม่มีข้อมูล' : ''}
          </span>
          <button
            type="button"
            onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, 1))}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111318] border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red"
          >
            สัปดาห์หน้า →
          </button>
        </div>

        {/* Customer & Shift Selector Card */}
        <section className="rounded-2xl bg-white dark:bg-[#111318] border border-rose-200/80 dark:border-dark-outline-variant p-3.5 flex flex-col gap-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              เลือกลูกค้า
            </span>
            <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {customerDirectory.length} รายในสัปดาห์นี้
            </span>
          </div>

          {customerList.length > 0 ? (
            <select
              aria-label="เลือกลูกค้า"
              value={activeCustomer}
              onChange={(e) => {
                setSelectedConfirmCustomer(e.target.value);
                setSelectedShiftTab('auto');
                setCopiedSummaryPreview(null);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-dark-surface-container border border-rose-200 dark:border-dark-outline-variant font-title text-base font-bold"
            >
              {customerDirectory.map((cust) => (
                <option key={cust.name} value={cust.name}>
                  {cust.name} ({cust.totalKg.toLocaleString()} กก.)
                </option>
              ))}
            </select>
          ) : (
            <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2.5 text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ยังไม่มีรายการจองลูกค้าในสัปดาห์นี้
            </div>
          )}

          {/* Shift Switcher (กะ B / กะ A) */}
          <div
            className={`grid ${hasShiftB && hasShiftA ? 'grid-cols-3' : 'grid-cols-2'} p-1 rounded-xl bg-[#FDF2F2] dark:bg-dark-surface-container gap-1`}
          >
            <button
              type="button"
              onClick={() => setSelectedShiftTab('B')}
              className={`min-h-[40px] px-2 rounded-lg font-label text-xs font-bold transition-colors whitespace-nowrap ${
                resolvedShiftTab === 'B'
                  ? 'bg-[#1F1211] text-white dark:bg-white dark:text-[#111318] shadow-xs'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              กะ B (20:00–04:00)
            </button>
            <button
              type="button"
              onClick={() => setSelectedShiftTab('A')}
              className={`min-h-[40px] px-2 rounded-lg font-label text-xs font-bold transition-colors whitespace-nowrap ${
                resolvedShiftTab === 'A'
                  ? 'bg-[#1F1211] text-white dark:bg-white dark:text-[#111318] shadow-xs'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              กะ A (06:00–15:40)
            </button>
            {hasShiftB && hasShiftA && (
              <button
                type="button"
                onClick={() => setSelectedShiftTab('all')}
                className={`min-h-[40px] px-2 rounded-lg font-label text-xs font-bold transition-colors whitespace-nowrap ${
                  resolvedShiftTab === 'all'
                    ? 'bg-[#1F1211] text-white dark:bg-white dark:text-[#111318] shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                ทั้ง 2 กะ
              </button>
            )}
          </div>
        </section>

        {/* Shareable Excel-Style Shift Card(s) */}
        {activeCustomer && visibleShiftTables.length > 0 ? (
          <div className="flex flex-col gap-3.5">
            {visibleShiftTables.map((table) => renderExcelShiftCard(table))}
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-[#111318] border border-light-outline-variant dark:border-dark-outline-variant p-6 text-center text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {activeCustomer
              ? `${activeCustomer} ไม่มีรายการจองใน กะ ${resolvedShiftTab === 'A' ? 'A (เช้า)' : 'B (ค่ำ)'}`
              : 'ยังไม่มีรายการจองลูกค้าในสัปดาห์นี้'}
          </div>
        )}

        {/* Primary 2-Button LINE Action Bar */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!activeCustomer}
            onClick={handleCopyLineText}
            className="min-h-[46px] px-3 rounded-xl bg-white dark:bg-[#111318] border border-rose-200 dark:border-dark-outline-variant hover:border-brand-red font-label text-sm font-bold text-[#0F172A] dark:text-dark-on-surface flex items-center justify-center gap-1.5 disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[18px] text-brand-red" aria-hidden="true">
              content_copy
            </span>
            <span>คัดลอกส่ง LINE</span>
          </button>
          <button
            type="button"
            disabled={!activeCustomer || visibleShiftTables.length === 0}
            onClick={handleDownloadLineCard}
            className="min-h-[46px] px-3 rounded-xl bg-brand-red text-white font-label text-sm font-bold hover:bg-light-primary active:scale-[0.98] transition-transform flex items-center justify-center gap-1.5 disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              image
            </span>
            <span>บันทึกรูปส่ง LINE</span>
          </button>
        </div>

        {/* Secondary Actions (PDF, Confirm Link, Confirm Status, All Production PDF) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!activeCustomer || isDownloadingPdf}
            onClick={() => void handleDownloadPdf()}
            className="px-3 py-2 rounded-lg bg-white dark:bg-[#111318] border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-xs flex items-center gap-1 disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>{isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF'}</span>
          </button>
          <button
            type="button"
            disabled={!activeCustomer}
            onClick={handleCopyLink}
            className="px-3 py-2 rounded-lg bg-white dark:bg-[#111318] border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-xs flex items-center gap-1 disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              link
            </span>
            <span>คัดลอกลิงก์</span>
          </button>
          <button
            type="button"
            disabled={!hasUnreadChange || activeItems.length === 0}
            onClick={() => confirmCustomerOrder(activeCustomer, pendingIds)}
            className={`px-3 py-2 rounded-lg font-label text-xs font-semibold flex items-center gap-1 ${
              hasUnreadChange && activeItems.length > 0
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-65 cursor-not-allowed'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              check_circle
            </span>
            <span>
              {activeItems.length > 0 && !hasUnreadChange
                ? confirmedLabel
                : `กดยืนยันยอด (${pendingIds.length})`}
            </span>
          </button>
          <button
            type="button"
            disabled={isDownloadingAllProdPdf}
            onClick={() => void handleDownloadAllProductionPdf()}
            className="px-3 py-2 rounded-lg bg-white dark:bg-[#111318] border border-brand-red/50 text-brand-red dark:text-dark-primary font-label text-xs flex items-center gap-1 ml-auto disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              summarize
            </span>
            <span>{isDownloadingAllProdPdf ? 'กำลังสร้าง...' : 'สรุปรวมส่งผลิต (PDF)'}</span>
          </button>
        </div>

        {copiedSummaryPreview && (
          <pre className="rounded-xl bg-white dark:bg-[#111318] border border-light-outline-variant dark:border-dark-outline-variant p-3 font-body text-xs whitespace-pre-wrap">
            {copiedSummaryPreview}
          </pre>
        )}

        {/* Collapsible Individual Reservation Edit List */}
        {activeItems.length > 0 && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowDetailedRows((prev) => !prev)}
              className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-brand-red flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[17px]">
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
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white dark:bg-[#111318] border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-mono text-xs tabular-nums"
                  >
                    <span className="font-body">
                      กะ {r.shiftCode} · {r.shiftLabel} · <strong>{r.product}</strong>{' '}
                      {r.kg.toLocaleString()} กก. · {formatItemPriceText(r, 'full')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingResId(r.id)}
                      className="px-2.5 py-1 rounded-sm bg-light-surface-container dark:bg-dark-surface-container hover:border-brand-red border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px]"
                    >
                      แก้ไข
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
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
