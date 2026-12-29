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
import {
  CUSTOMER_PRIORITY_META,
  LINE_CONFIRM_STEP_META,
  getCustomerPriority,
  getLineConfirmStep,
  readCustomerPriorityMap,
  readLineChecklistMap,
  setCustomerPriority,
  setLineConfirmStep,
  type CustomerPriority,
  type LineConfirmStep,
} from '../utils/customerOpsStore';
import { motion } from 'motion/react';
import { ReservationEditModal } from './ReservationEditModal';
import { CuteIcon } from './CuteIcons';
import { CuteChickenSprite } from './CuteChickenSprite';
import { WorkflowStepFooter } from './WorkflowStepNav';
import { PAYMENT_CARD_IMAGE_URL, readCompanyPaymentInfo } from '../utils/invoiceStore';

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
  const [priorityMap, setPriorityMap] = useState<Record<string, CustomerPriority>>(() =>
    readCustomerPriorityMap()
  );
  const [checklistMap, setChecklistMap] = useState<Record<string, LineConfirmStep>>(() =>
    readLineChecklistMap()
  );
  const [checklistFilter, setChecklistFilter] = useState<'all' | LineConfirmStep>('all');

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

  const checklistStats = useMemo(() => {
    let pending = 0;
    let sent = 0;
    let confirmed = 0;
    customerDirectory.forEach((c) => {
      const step = getLineConfirmStep(state.weekStartDate, c.name, checklistMap);
      if (step === 'confirmed') confirmed += 1;
      else if (step === 'sent') sent += 1;
      else pending += 1;
    });
    const total = customerDirectory.length;
    const doneCount = sent + confirmed;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    return { pending, sent, confirmed, total, doneCount, pct };
  }, [customerDirectory, state.weekStartDate, checklistMap]);

  const filteredDirectory = useMemo(() => {
    if (checklistFilter === 'all') return customerDirectory;
    return customerDirectory.filter(
      (c) => getLineConfirmStep(state.weekStartDate, c.name, checklistMap) === checklistFilter
    );
  }, [customerDirectory, checklistFilter, state.weekStartDate, checklistMap]);

  const activeCustomer = customerList.includes(selectedConfirmCustomer)
    ? selectedConfirmCustomer
    : customerList[0] || '';

  const activePriority = activeCustomer
    ? getCustomerPriority(activeCustomer, priorityMap)
    : 'normal';
  const activeLineStep = activeCustomer
    ? getLineConfirmStep(state.weekStartDate, activeCustomer, checklistMap)
    : 'pending';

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
      showToast(`คัดลอกข้อความส่ง LINE สำหรับ ${activeCustomer} แล้ว (ติ๊กส่งแล้วให้อัตโนมัติ)`);
    } catch {
      showToast('แสดงข้อความด้านล่างเพื่อคัดลอกแล้ว');
    }
    if (activeLineStep === 'pending') {
      setChecklistMap(setLineConfirmStep(state.weekStartDate, activeCustomer, 'sent'));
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
    if (activeLineStep === 'pending') {
      setChecklistMap(setLineConfirmStep(state.weekStartDate, activeCustomer, 'sent'));
    }
    showToast('บันทึกรูปตารางส่ง LINE เรียบร้อยแล้ว (ติ๊กส่งแล้วให้อัตโนมัติ)');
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
    <div className="min-h-screen flex flex-col text-light-on-background dark:text-dark-on-background">
      {/* Candy-Jewel Sky/Cyan Header (Excel/LINE export cards below stay crisp white) */}
      <header className="sticky top-[52px] lg:top-0 z-20 mx-3 md:mx-6 mt-2 md:mt-3 rounded-3xl glass-panel overflow-hidden border-2 border-sky-300/80 dark:border-sky-500/40 shadow-[0_12px_32px_-8px_rgba(14,165,233,0.34)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-sky-400 via-cyan-500 to-blue-500" />
        <div className="px-4 md:px-5 py-3 flex items-center justify-between gap-2 bg-gradient-to-r from-sky-500/12 via-cyan-400/8 to-blue-500/12">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setScreen('preorder-hub')}
              aria-label="กลับหน้าวางยอดและรับจอง"
              className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/30 flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 active:scale-95 transition-transform"
            >
              <CuteIcon name="arrow-back" size={18} />
            </button>
            <span className="hidden sm:inline-flex w-10 h-10 rounded-2xl bg-white/85 dark:bg-slate-900/70 border border-sky-200 dark:border-sky-500/30 shadow-sm items-center justify-center shrink-0">
              <CuteChickenSprite variant="confirm" size={30} active />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-[19px] md:text-[21px] font-extrabold leading-tight truncate bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 dark:from-sky-200 dark:via-cyan-200 dark:to-blue-200 bg-clip-text text-transparent">
                3. สรุปลูกค้า (LINE)
              </h1>
              <p className="font-label text-[12px] font-semibold text-sky-900/80 dark:text-sky-100/80 truncate">
                ขั้นที่ 3 จาก 4 · ส่งสรุปยอดและราคาให้ลูกค้ายืนยันทาง LINE
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-3 py-1.5 rounded-xl cta-sky-gradient text-white shadow-sm font-label text-[12px] font-bold whitespace-nowrap">
              สัปดาห์ {excelSummary.weekCode || weekRangeLabel}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-4 max-w-md md:max-w-lg mx-auto w-full flex flex-col gap-3.5">
        {/* Compact Week Navigation */}
        <div className="flex items-center justify-between gap-2 text-xs font-label">
          <button
            type="button"
            onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, -1))}
            className="h-8 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
          >
            ← สัปดาห์ก่อน
          </button>
          <span className="text-slate-500 dark:text-slate-400 font-medium truncate">
            รอบ {weekRangeLabel} {!isCurrentWeekSaved ? '· ยังไม่มีข้อมูล' : ''}
          </span>
          <button
            type="button"
            onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, 1))}
            className="h-8 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
          >
            สัปดาห์หน้า →
          </button>
        </div>

        {/* LINE Confirmation Checklist Progress Card */}
        {customerDirectory.length > 0 && (
          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-[14.5px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  เช็กลิสต์ส่ง LINE ยืนยันยอด
                </h2>
                <p className="font-label text-[12px] text-slate-500 dark:text-slate-400 tabular-nums">
                  ส่งแล้ว/ตอบรับ {checklistStats.doneCount}/{checklistStats.total} ราย ({checklistStats.pct}%) · เหลือรอส่ง {checklistStats.pending} ราย
                </p>
              </div>
              {checklistStats.pending === 0 && (
                <span className="font-label text-[12px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  ส่งครบแล้ว
                </span>
              )}
            </div>

            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${checklistStats.pct}%` }}
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `ทั้งหมด (${checklistStats.total})` },
                  { id: 'pending', label: `รอส่ง (${checklistStats.pending})` },
                  { id: 'sent', label: `ส่งแล้ว (${checklistStats.sent})` },
                  { id: 'confirmed', label: `ตอบรับแล้ว (${checklistStats.confirmed})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setChecklistFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md font-label text-[12px] font-medium border cursor-pointer transition-colors ${
                    checklistFilter === f.id
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Customer & Shift Selector Card */}
        <section className="rounded-3xl glass-card-rose p-4 flex flex-col gap-3 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-xs font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
              <CuteIcon name="store" size={18} />
              <span>เลือกลูกค้า</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/60 dark:bg-white/10 font-label text-xs font-bold text-rose-700 dark:text-rose-200 tabular-nums">
              {filteredDirectory.length}/{customerDirectory.length} ราย
            </span>
          </div>

          {filteredDirectory.length > 0 ? (
            <select
              aria-label="เลือกลูกค้า"
              value={activeCustomer}
              onChange={(e) => {
                setSelectedConfirmCustomer(e.target.value);
                setSelectedShiftTab('auto');
                setCopiedSummaryPreview(null);
              }}
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-white/85 dark:bg-dark-surface-container/90 border border-white/80 dark:border-white/20 font-title text-base font-bold shadow-xs"
            >
              {filteredDirectory.map((cust) => {
                const st = getLineConfirmStep(state.weekStartDate, cust.name, checklistMap);
                const pr = getCustomerPriority(cust.name, priorityMap);
                const stIcon = st === 'confirmed' ? '✅' : st === 'sent' ? '📤' : '⏳';
                const prTag = pr === 'vip' ? ' [ห้ามตัด]' : pr === 'flexible' ? ' [เลื่อนได้]' : '';
                return (
                  <option key={cust.name} value={cust.name}>
                    {stIcon} {cust.name}{prTag} ({cust.totalKg.toLocaleString()} กก.)
                  </option>
                );
              })}
            </select>
          ) : (
            <div className="rounded-2xl bg-white/60 dark:bg-dark-surface-container/60 px-3.5 py-3 text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {customerDirectory.length === 0
                ? 'ยังไม่มีรายการจองลูกค้าในสัปดาห์นี้'
                : 'ไม่มีลูกค้าในหมวดสถานะนี้'}
            </div>
          )}

          {/* Active Customer Status + Priority Tag Quick Controls */}
          {activeCustomer && (
            <div className="flex flex-col gap-2 rounded-2xl bg-white/65 dark:bg-slate-900/45 p-2.5 border border-white/80 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-label text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  สถานะส่ง LINE:
                </span>
                <div className="flex flex-wrap gap-1">
                  {(['pending', 'sent', 'confirmed'] as LineConfirmStep[]).map((stepKey) => {
                    const meta = LINE_CONFIRM_STEP_META[stepKey];
                    const isAct = activeLineStep === stepKey;
                    return (
                      <button
                        key={stepKey}
                        type="button"
                        onClick={() => {
                          setChecklistMap(setLineConfirmStep(state.weekStartDate, activeCustomer, stepKey));
                          if (stepKey === 'confirmed') {
                            showToast(`ยืนยัน ${activeCustomer} ตอบรับยอดแล้ว!`);
                          }
                        }}
                        className={`px-2 py-0.5 rounded-lg border font-label text-[11px] font-bold transition-all ${
                          isAct ? meta.activeBtnClass : meta.badgeClass
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-200/70 dark:border-white/10">
                <span className="font-label text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  ป้ายกลุ่มเวลาไก่ขาด:
                </span>
                <div className="flex flex-wrap gap-1">
                  {(['vip', 'normal', 'flexible'] as CustomerPriority[]).map((pKey) => {
                    const meta = CUSTOMER_PRIORITY_META[pKey];
                    const isAct = activePriority === pKey;
                    return (
                      <button
                        key={pKey}
                        type="button"
                        onClick={() => {
                          setPriorityMap(setCustomerPriority(activeCustomer, pKey));
                          showToast(`ตั้งป้าย "${meta.shortLabel}" ให้ ${activeCustomer} แล้ว`);
                        }}
                        className={`px-2 py-0.5 rounded-lg border font-label text-[11px] font-bold transition-all ${
                          isAct ? meta.activeBtnClass : meta.badgeClass
                        }`}
                      >
                        {meta.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Clean Shift Switcher (กะ B / กะ A) */}
          <div
            className={`grid ${hasShiftB && hasShiftA ? 'grid-cols-3' : 'grid-cols-2'} p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1`}
          >
            <button
              type="button"
              onClick={() => setSelectedShiftTab('B')}
              className={`min-h-[38px] px-2 rounded-md font-label text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                resolvedShiftTab === 'B'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/70'
              }`}
            >
              กะ B (20:00–04:00)
            </button>
            <button
              type="button"
              onClick={() => setSelectedShiftTab('A')}
              className={`min-h-[38px] px-2 rounded-md font-label text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                resolvedShiftTab === 'A'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/70'
              }`}
            >
              กะ A (06:00–15:40)
            </button>
            {hasShiftB && hasShiftA && (
              <button
                type="button"
                onClick={() => setSelectedShiftTab('all')}
                className={`min-h-[38px] px-2 rounded-md font-label text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  resolvedShiftTab === 'all'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/70'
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
          <div className="rounded-lg bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2">
            <span>
              {activeCustomer
                ? `${activeCustomer} ไม่มีรายการจองใน กะ ${resolvedShiftTab === 'A' ? 'A (เช้า)' : 'B (ค่ำ)'}`
                : 'ยังไม่มีรายการจองลูกค้าในสัปดาห์นี้'}
            </span>
          </div>
        )}

        {/* Primary 2-Button LINE Action Bar */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!activeCustomer}
            onClick={handleCopyLineText}
            className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-label text-[13px] font-semibold flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
          >
            <CuteIcon name="copy" size={18} />
            <span>คัดลอกส่ง LINE</span>
          </button>
          <button
            type="button"
            disabled={!activeCustomer || visibleShiftTables.length === 0}
            onClick={handleDownloadLineCard}
            className="min-h-[44px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-label text-[13px] font-semibold flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
          >
            <CuteIcon name="image" size={18} />
            <span>บันทึกรูปส่ง LINE</span>
          </button>
        </div>

        {/* Compact Bank Account Strip for Quick Transfer Sharing */}
        {(() => {
          const pay = readCompanyPaymentInfo();
          return (
            <div className="rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300/80 dark:border-emerald-700/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="min-w-0">
                <div className="font-bold text-emerald-900 dark:text-emerald-200 truncate">
                  {pay.bankName} · <span className="font-mono text-[13px]">{pay.accountNumber}</span>
                </div>
                <div className="text-slate-600 dark:text-slate-300 text-[11.5px] truncate">
                  {pay.accountName}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(`${pay.bankName}\nเลขบัญชี: ${pay.accountNumber}\nชื่อบัญชี: ${pay.accountName}\n*${pay.defaultNote}`)
                      .then(() => showToast('คัดลอกเลขบัญชีโอนเงินแล้ว'))
                      .catch(() => showToast('คัดลอกเลขบัญชีไม่สำเร็จ'));
                  }}
                  className="h-8 px-2.5 rounded-lg bg-emerald-600 text-white font-label text-[11.5px] font-bold cursor-pointer"
                >
                  คัดลอกเลขบัญชี
                </button>
                <a
                  href={PAYMENT_CARD_IMAGE_URL}
                  download="ช่องทางชำระเงิน-สยามฟีดแอนด์ฟู้ด-0381531341.jpg"
                  className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-600 text-emerald-800 dark:text-emerald-200 font-label text-[11.5px] font-bold flex items-center"
                >
                  รูปเลขบัญชี
                </a>
              </div>
            </div>
          );
        })()}

        {/* Secondary Actions (PDF, Confirm Link, Confirm Status, All Production PDF) */}
        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            disabled={!activeCustomer || isDownloadingPdf}
            onClick={() => void handleDownloadPdf()}
            className="px-3 py-2 rounded-2xl glass-card-rose font-label text-xs font-bold flex items-center gap-1.5 disabled:opacity-45"
          >
            <CuteIcon name={isDownloadingPdf ? 'hourglass' : 'pdf'} size={18} />
            <span>{isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF'}</span>
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            disabled={!activeCustomer}
            onClick={handleCopyLink}
            className="px-3 py-2 rounded-2xl glass-card-violet font-label text-xs font-bold flex items-center gap-1.5 disabled:opacity-45"
          >
            <CuteIcon name="link" size={18} />
            <span>คัดลอกลิงก์</span>
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            disabled={!hasUnreadChange || activeItems.length === 0}
            onClick={() => confirmCustomerOrder(activeCustomer, pendingIds)}
            className={`px-3 py-2 rounded-lg font-label text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              hasUnreadChange && activeItems.length > 0
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
            }`}
          >
            <CuteIcon name="check" size={18} />
            <span>
              {activeItems.length > 0 && !hasUnreadChange
                ? confirmedLabel
                : `กดยืนยันยอด (${pendingIds.length})`}
            </span>
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            disabled={!activeCustomer}
            onClick={() => {
              if (activeCustomer) setSelectedConfirmCustomer(activeCustomer);
              setScreen('invoice');
            }}
            className="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-label text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-45 cursor-pointer"
          >
            <CuteIcon name="doc" size={18} />
            <span>ออกใบแจ้งหนี้</span>
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            disabled={isDownloadingAllProdPdf}
            onClick={() => void handleDownloadAllProductionPdf()}
            className="px-3 py-2 rounded-2xl glass-card-amber text-amber-900 dark:text-amber-100 font-label text-xs font-bold flex items-center gap-1.5 ml-auto disabled:opacity-45"
          >
            <CuteIcon name={isDownloadingAllProdPdf ? 'hourglass' : 'doc'} size={18} />
            <span>{isDownloadingAllProdPdf ? 'กำลังสร้าง...' : 'สรุปรวมส่งผลิต (PDF)'}</span>
          </motion.button>
        </div>

        {copiedSummaryPreview && (
          <pre className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 font-body text-xs whitespace-pre-wrap">
            {copiedSummaryPreview}
          </pre>
        )}

        {/* Collapsible Individual Reservation Edit List */}
        {activeItems.length > 0 && (
          <div className="pt-1">
            <motion.button
              type="button"
              onClick={() => setShowDetailedRows((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <CuteIcon name={showDetailedRows ? 'chevron-up' : 'chevron-down'} size={18} />
              <span>
                {showDetailedRows
                  ? 'ซ่อนรายการรายบิล'
                  : `ดู / แก้ไขรายบิลทั้งหมด (${activeItems.length} รายการ)`}
              </span>
            </motion.button>

            {showDetailedRows && (
              <div className="mt-2.5 flex flex-col gap-2">
                {activeItems.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 font-mono text-xs tabular-nums"
                  >
                    <span className="font-body">
                      กะ {r.shiftCode} · {r.shiftLabel} · <strong>{r.product}</strong>{' '}
                      {r.kg.toLocaleString()} กก. · {formatItemPriceText(r, 'full')}
                    </span>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => setEditingResId(r.id)}
                      className="px-2.5 py-1 rounded-xl glass-card-sky font-label text-[11px] font-bold flex items-center gap-1"
                    >
                      <CuteIcon name="edit" size={14} />
                      <span>แก้ไข</span>
                    </motion.button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <WorkflowStepFooter
          currentStepLabel="ขั้นที่ 3 จาก 4 · สรุปลูกค้า (LINE)"
          hint={`ส่งแล้ว ${checklistStats.doneCount}/${checklistStats.total} ราย`}
          prevLabel="กลับไป 2. วางยอด & รับจอง"
          onPrev={() => setScreen('preorder-hub')}
          nextLabel="ไปขั้นต่อไป: 4. ขายของเหลือ"
          onNext={() => setScreen('daily-surplus')}
        />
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
