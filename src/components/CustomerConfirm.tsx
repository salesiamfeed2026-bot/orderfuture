import React, { useMemo, useState } from 'react';
import {
  DAYS_FULL,
  SALE_DAY_ORDER,
  SHIFTS_14,
  formatCustomerPickupLabel,
  formatSaleDayDate,
  formatThaiWeekRange,
  getCustomerPickupWindow,
  normalizeProductBaseName,
  shiftWeekStartDate,
  useAppStore,
} from '../store/useAppStore';
import { exportCustomerSummaryPdf, exportProductionSummaryPdf } from '../utils/pdfExport';
import { buildProductionSummaryReportData } from '../utils/productionSummaryBuilder';
import { getWeekdayColor } from '../utils/weekdayColors';
import { ReservationEditModal } from './ReservationEditModal';

interface WeeklyProductRow {
  product: string;
  totalKg: number;
  totalBaht: number;
  prices: number[];
  pickupCount: number;
  allConfirmed: boolean;
  allPaid: boolean;
}

interface DailyPickupRow {
  id: string;
  saleDayIndex: number;
  pickupDateLabel: string;
  pickupWindowLabel: string;
  pickupFullLabel: string;
  product: string;
  kg: number;
  price: number;
  total: number;
  paid: boolean;
  status: string;
  isBatch: boolean;
  teamOriginNote?: string;
  customerOriginNote?: string;
  changedNote?: string;
}

interface CustomerDirectoryCard {
  name: string;
  totalKg: number;
  totalBaht: number;
  pendingCount: number;
  pickupCount: number;
  productDigest: string;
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
  const [viewMode, setViewMode] = useState<'link' | 'line'>('link');
  const [copiedSummaryPreview, setCopiedSummaryPreview] = useState<string | null>(null);
  const [includeOriginForCustomer, setIncludeOriginForCustomer] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isDownloadingAllProdPdf, setIsDownloadingAllProdPdf] = useState(false);
  const [editingResId, setEditingResId] = useState<string | null>(null);

  const customerDirectory: CustomerDirectoryCard[] = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        totalKg: number;
        totalBaht: number;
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
        totalBaht: 0,
        pendingCount: 0,
        pickupCount: 0,
        prodMap: new Map<string, number>(),
      };
      existing.totalKg += r.kg;
      existing.totalBaht += Math.round(r.kg * r.price);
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
        totalBaht: 0,
        pendingCount: 0,
        pickupCount: 0,
        prodMap: new Map<string, number>(),
      });
    }

    return Array.from(map.values()).map((c) => ({
      name: c.name,
      totalKg: c.totalKg,
      totalBaht: c.totalBaht,
      pendingCount: c.pendingCount,
      pickupCount: c.pickupCount,
      productDigest: Array.from(c.prodMap.entries())
        .map(([p, kg]) => `${p} ${kg.toLocaleString()}`)
        .join(' • '),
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

  // 1. Weekly totals compiled by product (displayed as top summary cards)
  const weeklyProductSummary: WeeklyProductRow[] = useMemo(() => {
    if (activeItems.length === 0) return [];
    const map = new Map<
      string,
      {
        product: string;
        totalKg: number;
        totalBaht: number;
        priceSet: Set<number>;
        pickupCount: number;
        allConfirmed: boolean;
        allPaid: boolean;
      }
    >();

    activeItems.forEach((r) => {
      const base = normalizeProductBaseName(r.product);
      const baht = Math.round(r.kg * r.price);
      const existing = map.get(base);
      if (existing) {
        existing.totalKg += r.kg;
        existing.totalBaht += baht;
        existing.priceSet.add(r.price);
        existing.pickupCount += 1;
        existing.allConfirmed = existing.allConfirmed && r.status === 'คอนเฟิร์ม';
        existing.allPaid = existing.allPaid && !!r.paid;
      } else {
        map.set(base, {
          product: r.product,
          totalKg: r.kg,
          totalBaht: baht,
          priceSet: new Set([r.price]),
          pickupCount: 1,
          allConfirmed: r.status === 'คอนเฟิร์ม',
          allPaid: !!r.paid,
        });
      }
    });

    return Array.from(map.values()).map((v) => ({
      product: v.product,
      totalKg: v.totalKg,
      totalBaht: v.totalBaht,
      prices: Array.from(v.priceSet),
      pickupCount: v.pickupCount,
      allConfirmed: v.allConfirmed,
      allPaid: v.allPaid,
    }));
  }, [activeItems]);

  // 2. Chronological day-by-day & pickup-window schedule with provenance notes
  const dailyPickupSchedule: DailyPickupRow[] = useMemo(() => {
    if (activeItems.length === 0) return [];
    const mapped = activeItems.map((r) => {
      const shiftDef = SHIFTS_14.find((s) => s.id === r.shiftId);
      const saleDayIndex = shiftDef?.saleDayIndex ?? 1;
      const pickupDateLabel = formatSaleDayDate(state.weekStartDate, saleDayIndex);
      const win = getCustomerPickupWindow(r.shiftCode, r.shiftLabel);
      const pickupWindowLabel = `${win.periodLabel} (${win.timeRange})`;
      const pickupFullLabel = formatCustomerPickupLabel(
        r.shiftId,
        r.shiftCode,
        r.shiftLabel,
        state.weekStartDate
      );
      const isEveningWait = !!r.shiftLabel?.includes('รอรับค่ำ');

      const dayInfo = getSaleDayInfo(saleDayIndex);
      const shiftStock = r.shiftCode === 'B' ? dayInfo.tonightBShiftStock : dayInfo.currAShiftStock;
      const stockRow = shiftStock.rows.find(
        (sr) => normalizeProductBaseName(sr.product) === normalizeProductBaseName(r.product)
      );
      const teamOriginNote = stockRow?.provenanceNote;
      const uniqueDates = Array.from(
        new Set((stockRow?.pulledSources || []).map((s) => s.fromDateLabel))
      );
      const customerOriginNote =
        uniqueDates.length > 0
          ? `ส่วนหนึ่งมาจากรอบผลิต ${uniqueDates.join(', ')}`
          : undefined;

      return {
        id: r.id,
        saleDayIndex,
        shiftOrder: isEveningWait ? 2 : r.shiftCode === 'A' ? 0 : 1,
        pickupDateLabel,
        pickupWindowLabel,
        pickupFullLabel,
        product: r.product,
        kg: r.kg,
        price: r.price,
        total: Math.round(r.kg * r.price),
        paid: !!r.paid,
        status: r.status,
        isBatch: !!r.batchId,
        teamOriginNote,
        customerOriginNote,
        changedNote: r.changedNote,
      };
    });

    const dayOrderArr = SALE_DAY_ORDER as readonly number[];
    mapped.sort((a, b) => {
      const dayOrderA = dayOrderArr.indexOf(a.saleDayIndex);
      const dayOrderB = dayOrderArr.indexOf(b.saleDayIndex);
      if (dayOrderA !== dayOrderB) return dayOrderA - dayOrderB;
      if (a.shiftOrder !== b.shiftOrder) return a.shiftOrder - b.shiftOrder;
      return a.product.localeCompare(b.product, 'th');
    });

    return mapped.map(({ shiftOrder: _shiftOrder, ...row }) => row);
  }, [activeItems, state.weekStartDate, getSaleDayInfo]);

  const totalKg = useMemo(() => activeItems.reduce((s, r) => s + r.kg, 0), [activeItems]);
  const grandTotal = useMemo(
    () => Math.round(activeItems.reduce((s, r) => s + r.kg * r.price, 0)),
    [activeItems]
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

  const distinctPickupSlotsCount = useMemo(
    () => new Set(dailyPickupSchedule.map((r) => `${r.saleDayIndex}-${r.pickupWindowLabel}`)).size,
    [dailyPickupSchedule]
  );

  const shiftsSummary = useMemo(() => {
    if (dailyPickupSchedule.length === 0) return 'ยังไม่มีรายการจอง';
    const uniqueLabels = Array.from(new Set(dailyPickupSchedule.map((r) => r.pickupFullLabel)));
    if (uniqueLabels.length <= 2) return uniqueLabels.join(' • ');
    return `${uniqueLabels.length} รอบรับของ (${dailyPickupSchedule[0].pickupDateLabel} – ${dailyPickupSchedule[dailyPickupSchedule.length - 1].pickupDateLabel})`;
  }, [dailyPickupSchedule]);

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
        customerName: activeCustomer,
        weekRangeLabel,
        weeklyProducts: weeklyProductSummary,
        dailyRows: dailyPickupSchedule.map((r) => ({
          saleDayIndex: r.saleDayIndex,
          pickupDateLabel: r.pickupDateLabel,
          pickupWindowLabel: r.pickupWindowLabel,
          product: r.product,
          kg: r.kg,
          price: r.price,
          total: r.total,
          status: r.status,
          paid: r.paid,
          originNote: includeOriginForCustomer ? r.customerOriginNote : undefined,
        })),
        totalKg,
        grandTotal,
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
    const productLines =
      weeklyProductSummary.length > 0
        ? weeklyProductSummary.map(
            (p) =>
              `• ${p.product}: รวม ${p.totalKg.toLocaleString()} กก. (${p.totalBaht.toLocaleString()} บ.)`
          )
        : ['• ยังไม่มีรายการจองคงค้าง'];

    const scheduleLines =
      dailyPickupSchedule.length > 0
        ? dailyPickupSchedule.map((r) => {
            const originSuffix =
              includeOriginForCustomer && r.customerOriginNote
                ? ` (${r.customerOriginNote})`
                : '';
            return `• ${r.pickupFullLabel} — ${r.product} ${r.kg.toLocaleString()} กก. x ${r.price} บ. = ${r.total.toLocaleString()} บ.${originSuffix}`;
          })
        : ['• ยังไม่มีกำหนดการรับสินค้า'];

    const text = [
      `📋 สรุปยอดสั่งซื้อไก่สด (รอบ ${weekRangeLabel})`,
      `ลูกค้า: ${activeCustomer}`,
      '',
      '📦 สรุปยอดรวมทั้งสัปดาห์ (ตามสินค้า):',
      ...productLines,
      '',
      `🗓️ ตารางวันและเวลารับของ (${dailyPickupSchedule.length} รายการ):`,
      ...scheduleLines,
      '',
      `💰 รวมทั้งหมด: ${totalKg.toLocaleString()} กก. | ยอดชำระ ${grandTotal.toLocaleString()} บ.`,
      ...(hasShiftBUnpaid
        ? ['⚠️ รอบรับเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า']
        : []),
      `🔗 กดยืนยันยอดนี้: ${window.location.origin}?confirm=${encodeURIComponent(activeCustomer)}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      showToast(`คัดลอกข้อความส่ง LINE สำหรับ ${activeCustomer} แล้ว`);
    } catch {
      showToast('แสดงข้อความด้านล่างเพื่อคัดลอกแล้ว');
    }
    setCopiedSummaryPreview(text);
  };

  const handleDownloadLineCard = () => {
    const visibleProducts = weeklyProductSummary.slice(0, 6);
    const visibleSchedule = dailyPickupSchedule.slice(0, 14);
    const hasMoreSchedule = dailyPickupSchedule.length > 14;
    const productSectionHeight = Math.max(1, visibleProducts.length) * 34 + 46;
    const scheduleSectionHeight =
      Math.max(1, visibleSchedule.length) * 40 + (hasMoreSchedule ? 30 : 0) + 46;

    const canvas = document.createElement('canvas');
    canvas.width = 780;
    canvas.height = 360 + productSectionHeight + scheduleSectionHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Clean white/brand accent header bar
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(0, 0, canvas.width, 114);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 20px "Noto Sans Thai", sans-serif';
      ctx.fillText('สรุปยอดสั่งซื้อไก่สดทั้งสัปดาห์', 36, 44);
      ctx.font = '700 30px "Prompt", sans-serif';
      ctx.fillText(activeCustomer, 36, 88);
      ctx.font = '500 20px "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`รอบ ${weekRangeLabel}`, 744, 68);
      ctx.textAlign = 'left';

      // Pickup summary row
      ctx.fillStyle = '#475569';
      ctx.font = '400 20px "Noto Sans Thai", sans-serif';
      ctx.fillText('กำหนดรับสินค้า', 36, 158);
      ctx.fillStyle = '#0F172A';
      ctx.font = '600 19px "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(shiftsSummary.slice(0, 42), 744, 158);
      ctx.textAlign = 'left';

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(36, 182);
      ctx.lineTo(744, 182);
      ctx.stroke();

      // Section 1: Weekly totals by product
      let y = 218;
      ctx.fillStyle = '#DC2626';
      ctx.font = '700 20px "Noto Sans Thai", sans-serif';
      ctx.fillText('1. สรุปรวมทั้งสัปดาห์ (แยกตามสินค้า)', 36, y);
      y += 34;

      if (visibleProducts.length === 0) {
        ctx.fillStyle = '#475569';
        ctx.font = '400 19px "Noto Sans Thai", sans-serif';
        ctx.fillText('ยังไม่มีรายการสั่งจอง', 36, y);
        y += 34;
      } else {
        visibleProducts.forEach((p) => {
          ctx.fillStyle = '#0F172A';
          ctx.font = '600 19px "Noto Sans Thai", sans-serif';
          ctx.fillText(`• ${p.product}`, 44, y);
          ctx.textAlign = 'right';
          ctx.font = '600 19px "Prompt", sans-serif';
          ctx.fillText(
            `${p.totalKg.toLocaleString()} กก.  |  ${p.totalBaht.toLocaleString()} บ.`,
            744,
            y
          );
          ctx.textAlign = 'left';
          y += 34;
        });
      }

      y += 10;
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(744, y);
      ctx.stroke();
      y += 34;

      // Section 2: Daily pickup schedule
      ctx.fillStyle = '#DC2626';
      ctx.font = '700 20px "Noto Sans Thai", sans-serif';
      ctx.fillText('2. รายละเอียดวันและเวลารับสินค้า', 36, y);
      y += 34;

      if (visibleSchedule.length === 0) {
        ctx.fillStyle = '#475569';
        ctx.font = '400 19px "Noto Sans Thai", sans-serif';
        ctx.fillText('ยังไม่มีกำหนดการรับสินค้า', 36, y);
        y += 40;
      } else {
        visibleSchedule.forEach((row, idx) => {
          const dayCol = getWeekdayColor(row.saleDayIndex);
          ctx.fillStyle = dayCol.pdfBgHex;
          ctx.fillRect(36, y - 16, 12, 22);
          ctx.fillStyle = '#0F172A';
          ctx.font = '400 18px "Noto Sans Thai", sans-serif';
          ctx.fillText(
            `${idx + 1}. ${row.pickupFullLabel} • ${row.product} ${row.kg.toLocaleString()} กก.`,
            56,
            y
          );
          ctx.textAlign = 'right';
          ctx.font = '600 18px "Prompt", sans-serif';
          ctx.fillText(`${row.total.toLocaleString()} บ.`, 744, y);
          ctx.textAlign = 'left';
          y += 40;
        });
        if (hasMoreSchedule) {
          ctx.fillStyle = '#475569';
          ctx.font = '400 17px "Noto Sans Thai", sans-serif';
          ctx.fillText(`...และอีก ${dailyPickupSchedule.length - 14} รายการ (ดูทั้งหมดในลิงก์)`, 40, y - 6);
          y += 30;
        }
      }

      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(744, y);
      ctx.stroke();

      // Grand Total
      const totalY = y + 48;
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 23px "Noto Sans Thai", sans-serif';
      ctx.fillText(`รวมสุทธิ (${totalKg.toLocaleString()} กก.)`, 36, totalY);
      ctx.fillStyle = '#DC2626';
      ctx.font = '700 32px "Prompt", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${grandTotal.toLocaleString()} บ.`, 744, totalY + 2);
      ctx.textAlign = 'left';

      // Bottom Notice Box
      const boxY = totalY + 30;
      ctx.fillStyle = hasShiftBUnpaid ? '#FEF3C7' : '#DCFCE7';
      ctx.fillRect(36, boxY, 708, 60);
      ctx.fillStyle = hasShiftBUnpaid ? '#78350F' : '#14532D';
      ctx.font = '600 19px "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        hasShiftBUnpaid
          ? 'รอบรับเช้า (06:00–15:40) โปรดชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า'
          : allPaid
            ? 'ชำระเงินครบเรียบร้อยแล้ว ขอบคุณที่ใช้บริการ'
            : 'กรุณาตรวจสอบยอดทั้งสัปดาห์และกดยืนยันทางลิงก์',
        390,
        boxY + 37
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

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Clean White Day / Black Night Header */}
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
              สรุปลูกค้า &amp; คอนเฟิร์มยอด
            </h1>
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              รอบ {weekRangeLabel} • {customerDirectory.length} ลูกค้าที่ลงยอดแล้ว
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
        {/* Week Switcher Bar */}
        <section className="rounded-lg bg-white dark:bg-[#111318] border border-light-outline-variant dark:border-dark-outline-variant px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-title text-title-sm">
              รอบ {weekRangeLabel}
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

        {/* Customer Directory Overview */}
        <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-title-md">
                รายชื่อลูกค้าที่ลงยอดแล้ว ({customerDirectory.length} ราย)
              </h2>
              <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                เลือกลูกค้าเพื่อดูการ์ดรวมสินค้าด้านบนและตารางรับรายวันติดสีประจำวันด้านล่าง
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-0.5">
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
                        className={`px-2 py-0.5 rounded-full font-label text-[10px] whitespace-nowrap shrink-0 ${
                          cust.pendingCount > 0
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-success-container text-on-success-container'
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

        {/* Quick Export & Share Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!activeCustomer || isDownloadingPdf}
              onClick={() => void handleDownloadPdf()}
              className="min-h-[42px] px-3.5 rounded-md bg-brand-red text-white font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45 hover:bg-light-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isDownloadingPdf ? 'hourglass_top' : 'picture_as_pdf'}
              </span>
              <span>{isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลดไฟล์ PDF'}</span>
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
              <span>คัดลอกส่ง LINE</span>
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
              className="min-h-[42px] px-3.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-brand-red text-brand-red dark:text-dark-primary hover:bg-brand-red/5 font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isDownloadingAllProdPdf ? 'hourglass_top' : 'summarize'}
              </span>
              <span>
                {isDownloadingAllProdPdf
                  ? 'กำลังสร้าง PDF รวม...'
                  : 'สรุปรวมทุกลูกค้า / ส่งผลิต (PDF)'}
              </span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer">
            <input
              type="checkbox"
              checked={includeOriginForCustomer}
              onChange={(e) => setIncludeOriginForCustomer(e.target.checked)}
              className="w-4 h-4 accent-brand-red"
            />
            <span>แนบโน้ตสินค้าผลิตรอบก่อนใน LINE / PDF ลูกค้า</span>
          </label>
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
            การ์ดสรุป &amp; ตารางรายวัน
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
            ตัวอย่างรูปการ์ดส่ง LINE
          </button>
        </div>

        {/* VIEW 1: PRODUCT SUMMARY CARDS ON TOP + COLOR-CODED DAILY PICKUP TABLE */}
        {viewMode === 'link' && (
          <section className="flex flex-col gap-gutter-md">
            {hasUnreadChange && (
              <div className="rounded-lg bg-warning-container text-on-warning-container p-gutter-md flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-[22px] shrink-0 mt-0.5" aria-hidden="true">
                  notification_important
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-lg">
                    รายการรอการยืนยันยอดจากลูกค้า
                  </span>
                  <span className="font-body text-body-md">{changeMessage}</span>
                </div>
              </div>
            )}

            {/* Customer Overview Banner + Section 1: Product Summary Cards Grid */}
            <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    รอบสัปดาห์ {weekRangeLabel}
                  </span>
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    {activeCustomer || '—'}
                  </h2>
                  <p className="font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    รับสินค้า {distinctPickupSlotsCount} รอบ • {shiftsSummary}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span
                    className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${
                      hasUnreadChange
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-success-container text-on-success-container'
                    }`}
                  >
                    {hasUnreadChange ? 'รอยืนยันยอด' : 'ยืนยันแล้ว'}
                  </span>
                  <span className="font-mono text-title-md font-bold text-brand-red dark:text-dark-primary tabular-nums">
                    รวม {totalKg.toLocaleString()} กก. · {grandTotal.toLocaleString()} บ.
                  </span>
                </div>
              </div>

              {/* Section 1: Product Cards Grid */}
              <div className="flex flex-col gap-2">
                <h3 className="font-title text-title-md">
                  1. สรุปยอดรวมแยกตามสินค้า ({weeklyProductSummary.length} รายการสินค้า)
                </h3>
                {weeklyProductSummary.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {weeklyProductSummary.map((p) => (
                      <div
                        key={p.product}
                        className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col justify-between gap-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                            {p.product}
                          </span>
                          <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {p.pickupCount} รอบ
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                          <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {p.prices.length === 1
                              ? `${p.prices[0]} บ./กก.`
                              : `${Math.min(...p.prices)}–${Math.max(...p.prices)} บ./กก.`}
                          </span>
                          <div className="text-right">
                            <span className="block font-bold text-title-md">
                              {p.totalKg.toLocaleString()} กก.
                            </span>
                            <span className="block text-[12px] font-semibold text-brand-red dark:text-dark-primary">
                              {p.totalBaht.toLocaleString()} บาท
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant py-2">
                    ยังไม่มีรายการสั่งซื้อในสัปดาห์นี้
                  </p>
                )}
              </div>

              {/* Section 2: 7-Day Colored Chronological Daily Pickup Table */}
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-title text-title-md">
                    2. ตารางรับสินค้ารายวัน ({dailyPickupSchedule.length} รายการ)
                  </h3>
                  <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    เรียง อาทิตย์ → เสาร์ · แสดงสีประจำวันและโน้ตที่มาสินค้า
                  </span>
                </div>

                <div className="overflow-x-auto border border-light-outline-variant dark:border-dark-outline-variant rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <th className="py-2 px-2.5 whitespace-nowrap">วันประจำสี</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">วันที่ / เวลารับ</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">สินค้า</th>
                        <th className="py-2 px-2 text-right whitespace-nowrap">กก.</th>
                        <th className="py-2 px-2 text-right whitespace-nowrap">ราคา</th>
                        <th className="py-2 px-2 text-right whitespace-nowrap">รวม (บ.)</th>
                        <th className="py-2 px-2.5 whitespace-nowrap">หมายเหตุที่มาสินค้า</th>
                        <th className="py-2 px-2.5 text-right whitespace-nowrap">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono text-[12px] tabular-nums divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                      {dailyPickupSchedule.length > 0 ? (
                        dailyPickupSchedule.map((row) => {
                          const dayColor = getWeekdayColor(row.saleDayIndex);
                          return (
                            <tr
                              key={row.id}
                              className="hover:bg-light-surface-container-low/70 dark:hover:bg-dark-surface-container/40"
                            >
                              <td
                                className={`py-2 px-2.5 font-label text-[12px] font-semibold whitespace-nowrap text-center ${dayColor.tableCellClass}`}
                              >
                                {DAYS_FULL[row.saleDayIndex]}
                              </td>
                              <td className="py-2 px-2.5 font-body whitespace-nowrap">
                                <span className="block font-medium text-[12px]">
                                  {row.pickupDateLabel}
                                </span>
                                <span className="block text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  {row.pickupWindowLabel}
                                </span>
                              </td>
                              <td className="py-2 px-2.5 font-body whitespace-nowrap">
                                <span className="font-semibold">{row.product}</span>
                                <span
                                  className={`block text-[10px] font-label ${
                                    row.status === 'คอนเฟิร์ม'
                                      ? 'text-success dark:text-success-container'
                                      : 'text-warning dark:text-warning-container'
                                  }`}
                                >
                                  {row.status} • {row.paid ? 'ชำระแล้ว' : 'รอชำระ'}
                                </span>
                              </td>
                              <td className="py-2 px-2 text-right font-semibold">
                                {row.kg.toLocaleString()}
                              </td>
                              <td className="py-2 px-2 text-right">{row.price}</td>
                              <td className="py-2 px-2 text-right font-semibold">
                                {row.total.toLocaleString()}
                              </td>
                              <td className="py-2 px-2.5 font-body text-[11px] min-w-[150px]">
                                {row.teamOriginNote ? (
                                  <span className="block text-light-tertiary dark:text-dark-tertiary leading-snug">
                                    {row.teamOriginNote}
                                  </span>
                                ) : row.changedNote ? (
                                  <span className="block text-warning dark:text-warning-container leading-snug">
                                    {row.changedNote}
                                  </span>
                                ) : (
                                  <span className="text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/60">
                                    ผลิตรอบปกติ
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setEditingResId(row.id)}
                                  className="px-2.5 py-1 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-[11px] whitespace-nowrap"
                                >
                                  แก้ไข
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td
                            colSpan={8}
                            className="py-6 text-center font-body text-light-on-surface-variant dark:text-dark-on-surface-variant"
                          >
                            ยังไม่มีรายการจองคงค้างสำหรับลูกค้ารายนี้
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container font-headline text-title-md tabular-nums">
                        <td colSpan={3} className="py-3 px-2.5">
                          ยอดรวมสุทธิทั้งสัปดาห์
                        </td>
                        <td className="py-3 px-2 text-right">{totalKg.toLocaleString()}</td>
                        <td className="py-3 px-2" />
                        <td className="py-3 px-2 text-right text-brand-red dark:text-dark-primary">
                          {grandTotal.toLocaleString()}
                        </td>
                        <td colSpan={2} className="py-3 px-2.5" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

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

        {/* VIEW 2: LINE SUMMARY IMAGE CARD PREVIEW */}
        {viewMode === 'line' && (
          <section className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ตัวอย่างการ์ดรูปภาพสำหรับส่งให้ {activeCustomer} ทาง LINE (รวมทั้งสัปดาห์ + แยกรายวัน/เวลารับของ)
            </p>

            {/* Clean Shareable Graphic Card */}
            <article className="rounded-xl overflow-hidden bg-white border-2 border-brand-red text-[#0F172A] shadow-sm">
              <div className="bg-brand-red text-white px-gutter-lg py-gutter-md flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-label text-label-sm block opacity-90">
                    สรุปยอดสั่งซื้อไก่สดทั้งสัปดาห์
                  </span>
                  <h3 className="font-headline text-headline-md truncate">{activeCustomer}</h3>
                </div>
                <span className="font-mono text-label-sm px-2.5 py-1 rounded-md bg-white/15 text-white tabular-nums whitespace-nowrap shrink-0">
                  รอบ {weekRangeLabel}
                </span>
              </div>
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex justify-between items-center gap-2 text-body-md">
                  <span className="text-[#475569] shrink-0">กำหนดรับสินค้า</span>
                  <span className="font-label text-label-lg text-right truncate">
                    {shiftsSummary}
                  </span>
                </div>

                {/* Weekly product summary */}
                <div className="rounded-md bg-[#F8FAFC] border border-[#E2E8F0] p-3 flex flex-col gap-1.5">
                  <span className="font-label text-label-sm text-brand-red font-semibold">
                    1. สรุปยอดรวมทั้งสัปดาห์ (ตามสินค้า)
                  </span>
                  {weeklyProductSummary.length > 0 ? (
                    weeklyProductSummary.map((p) => (
                      <div
                        key={p.product}
                        className="flex justify-between gap-2 font-mono text-mono-md tabular-nums"
                      >
                        <span className="font-body font-medium">• {p.product}</span>
                        <span>
                          {p.totalKg.toLocaleString()} กก. ({p.totalBaht.toLocaleString()} บ.)
                        </span>
                      </div>
                    ))
                  ) : (
                    <span className="font-body text-[#475569]">ยังไม่มีรายการสั่งจอง</span>
                  )}
                </div>

                {/* Daily pickup rows */}
                <div className="border-y border-[#CBD5E1] py-gutter-sm flex flex-col gap-2 font-mono text-mono-md tabular-nums">
                  <span className="font-label text-label-sm text-brand-red font-semibold">
                    2. รายละเอียดวันและเวลารับของ
                  </span>
                  {dailyPickupSchedule.length > 0 ? (
                    dailyPickupSchedule.map((row, idx) => {
                      const dayCol = getWeekdayColor(row.saleDayIndex);
                      return (
                        <div key={row.id} className="flex justify-between items-center gap-2">
                          <span className="font-body flex items-center gap-1.5 min-w-0 truncate">
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: dayCol.pdfBgHex }}
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {idx + 1}. {row.pickupFullLabel} • {row.product}{' '}
                              {row.kg.toLocaleString()} กก. x {row.price} บ.
                            </span>
                          </span>
                          <span className="shrink-0">{row.total.toLocaleString()} บ.</span>
                        </div>
                      );
                    })
                  ) : (
                    <span className="font-body text-[#475569]">ยังไม่มีกำหนดการรับสินค้า</span>
                  )}
                </div>

                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-title text-title-md">
                    ยอดชำระรวม ({totalKg.toLocaleString()} กก.)
                  </span>
                  <span className="font-display text-headline-lg text-brand-red tabular-nums">
                    {grandTotal.toLocaleString()} บ.
                  </span>
                </div>
                {hasShiftBUnpaid ? (
                  <div className="rounded-md bg-[#FEF3C7] text-[#78350F] px-3 py-2 font-label text-label-sm text-center">
                    รอบรับเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า
                  </div>
                ) : (
                  <div className="rounded-md bg-[#DCFCE7] text-[#14532D] px-3 py-2 font-label text-label-sm text-center">
                    {allPaid
                      ? 'ชำระเงินครบเรียบร้อยแล้ว'
                      : 'กรุณาตรวจสอบยอดและกดยืนยันทางลิงก์'}
                  </div>
                )}
              </div>
            </article>

            <button
              type="button"
              onClick={handleDownloadLineCard}
              className="min-h-[48px] w-full rounded-md bg-brand-red text-white font-label text-label-lg flex items-center justify-center gap-2 hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                download
              </span>
              <span>บันทึกรูปภาพส่ง LINE</span>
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
