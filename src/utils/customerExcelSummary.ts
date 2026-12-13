import {
  DAYS_FULL,
  SALE_DAY_ORDER,
  SHIFTS_14,
  formatExcelNumericDate,
  formatSaleDayNumMonth,
  formatThaiWeekRange,
  normalizeProductBaseName,
} from '../store/useAppStore';
import type { ReservationItem, ShiftCode } from '../types';

export interface PriceItemLike {
  price: number;
  useAnnouncedPrice?: boolean;
}

export function isItemAnnouncedPrice(item: PriceItemLike): boolean {
  return !!item.useAnnouncedPrice || (Number(item.price) || 0) <= 0;
}

export function formatItemPriceText(
  item: PriceItemLike,
  variant: 'full' | 'short' | 'excel' = 'full'
): string {
  if (isItemAnnouncedPrice(item)) {
    if (variant === 'excel') return 'ตามราคาประกาศ';
    return variant === 'short' ? 'ราคาตามประกาศ' : 'ราคาตามประกาศ';
  }
  const cleanPrice = Math.round(Number(item.price) || 0);
  if (variant === 'excel') return `${cleanPrice} บ./กก.`;
  return variant === 'short' ? `${cleanPrice} บ.` : `${cleanPrice} บ./กก.`;
}

export function getItemFixedBaht(item: PriceItemLike & { kg: number }): number {
  if (isItemAnnouncedPrice(item)) return 0;
  return Math.round((Number(item.kg) || 0) * (Number(item.price) || 0));
}

export interface CustomerExcelProductColumn {
  product: string;
  priceText: string;
  hasAnnouncedPrice: boolean;
  hasFixedPrice: boolean;
  totalKg: number;
  totalFixedBaht: number;
}

export interface CustomerExcelCellData {
  kg: number;
  reservations: ReservationItem[];
  allConfirmed: boolean;
  allPaid: boolean;
  hasChangedNote: boolean;
}

export interface CustomerExcelDayRow {
  dayIndex: number;
  dateNumeric: string;
  dateShortTh: string;
  dayFullName: string;
  cellsByProduct: Record<string, CustomerExcelCellData>;
}

export interface CustomerShiftExcelTable {
  shiftCode: ShiftCode;
  shiftTitle: string;
  shiftShortTitle: string;
  shiftTimeRange: string;
  productColumns: CustomerExcelProductColumn[];
  days: CustomerExcelDayRow[];
  totalKg: number;
  totalFixedBaht: number;
  hasAnnouncedPrice: boolean;
  hasFixedPrice: boolean;
}

export function getIsoWeekCode(weekStartDate: string): string {
  const parts = weekStartDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const ref = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + 3));
  const dayNum = ref.getUTCDay() || 7;
  ref.setUTCDate(ref.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(ref.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((ref.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `wk${weekNo}`;
}

export interface CustomerExcelSummaryData {
  customerName: string;
  weekCode: string;
  weekRangeLabel: string;
  shiftTables: CustomerShiftExcelTable[];
  totalKg: number;
  totalFixedBaht: number;
  hasAnnouncedPrice: boolean;
  hasFixedPrice: boolean;
}

export function buildCustomerExcelSummary(
  customerName: string,
  items: ReservationItem[],
  weekStartDate: string
): CustomerExcelSummaryData {
  const activeItems = items.filter((r) => r.status !== 'ยกเลิก');
  const shiftTables: CustomerShiftExcelTable[] = [];

  (['A', 'B'] as ShiftCode[]).forEach((shiftCode) => {
    const shiftItems = activeItems.filter((r) => {
      const def = SHIFTS_14.find((s) => s.id === r.shiftId);
      const code: ShiftCode = def?.shift || (r.shiftCode === 'B' ? 'B' : 'A');
      return code === shiftCode;
    });
    if (shiftItems.length === 0) return;

    // Collect distinct products preserving natural order
    const productOrder: string[] = [];
    const productMeta: Record<
      string,
      {
        announcedCount: number;
        fixedPrices: Set<number>;
        totalKg: number;
        totalFixedBaht: number;
      }
    > = {};

    shiftItems.forEach((r) => {
      const prod = r.product.trim() || 'อก';
      if (!productOrder.includes(prod)) {
        productOrder.push(prod);
        productMeta[prod] = {
          announcedCount: 0,
          fixedPrices: new Set<number>(),
          totalKg: 0,
          totalFixedBaht: 0,
        };
      }
      const meta = productMeta[prod];
      meta.totalKg += r.kg;
      if (isItemAnnouncedPrice(r)) {
        meta.announcedCount += 1;
      } else {
        const cleanPrice = Math.round(r.price);
        meta.fixedPrices.add(cleanPrice);
        meta.totalFixedBaht += Math.round(r.kg * cleanPrice);
      }
    });

    const productColumns: CustomerExcelProductColumn[] = productOrder.map((prod) => {
      const meta = productMeta[prod];
      const hasAnnouncedPrice = meta.announcedCount > 0;
      const fixedList = Array.from(meta.fixedPrices).sort((a, b) => a - b);
      const hasFixedPrice = fixedList.length > 0;

      let priceText = 'ราคาตามประกาศ';
      if (hasAnnouncedPrice && hasFixedPrice) {
        const fixedLabel =
          fixedList.length === 1
            ? `${fixedList[0]} บ.`
            : `${fixedList[0]}–${fixedList[fixedList.length - 1]} บ.`;
        priceText = `ตามประกาศ / ${fixedLabel}`;
      } else if (hasFixedPrice) {
        priceText =
          fixedList.length === 1
            ? `${fixedList[0]} บ./กก.`
            : `${fixedList[0]}–${fixedList[fixedList.length - 1]} บ./กก.`;
      }

      return {
        product: prod,
        priceText,
        hasAnnouncedPrice,
        hasFixedPrice,
        totalKg: meta.totalKg,
        totalFixedBaht: meta.totalFixedBaht,
      };
    });

    const days: CustomerExcelDayRow[] = SALE_DAY_ORDER.map((dayIndex) => {
      const cellsByProduct: Record<string, CustomerExcelCellData> = {};
      productOrder.forEach((prod) => {
        const baseProd = normalizeProductBaseName(prod);
        const matching = shiftItems.filter((r) => {
          const def = SHIFTS_14.find((s) => s.id === r.shiftId);
          const itemDay = def?.saleDayIndex ?? 1;
          return (
            itemDay === dayIndex &&
            (r.product.trim() === prod || normalizeProductBaseName(r.product) === baseProd)
          );
        });
        if (matching.length > 0) {
          cellsByProduct[prod] = {
            kg: matching.reduce((s, r) => s + r.kg, 0),
            reservations: matching,
            allConfirmed: matching.every((r) => r.status === 'คอนเฟิร์ม'),
            allPaid: matching.every((r) => !!r.paid),
            hasChangedNote: matching.some((r) => !!r.changedNote),
          };
        }
      });

      return {
        dayIndex,
        dateNumeric: formatExcelNumericDate(weekStartDate, dayIndex),
        dateShortTh: formatSaleDayNumMonth(weekStartDate, dayIndex),
        dayFullName: DAYS_FULL[dayIndex],
        cellsByProduct,
      };
    });

    const totalKg = shiftItems.reduce((s, r) => s + r.kg, 0);
    const totalFixedBaht = shiftItems.reduce((s, r) => s + getItemFixedBaht(r), 0);
    const hasAnnouncedPrice = shiftItems.some((r) => isItemAnnouncedPrice(r));
    const hasFixedPrice = shiftItems.some((r) => !isItemAnnouncedPrice(r));

    shiftTables.push({
      shiftCode,
      shiftTitle: shiftCode === 'A' ? 'สินค้ากะ A (เช้า 06:00–15:40)' : 'สินค้ากะ B (ค่ำ 20:00–04:00)',
      shiftShortTitle: shiftCode === 'A' ? 'สินค้ากะ A' : 'สินค้ากะ B',
      shiftTimeRange: shiftCode === 'A' ? '06:00–15:40' : '20:00–04:00',
      productColumns,
      days,
      totalKg,
      totalFixedBaht,
      hasAnnouncedPrice,
      hasFixedPrice,
    });
  });

  const totalKg = activeItems.reduce((s, r) => s + r.kg, 0);
  const totalFixedBaht = activeItems.reduce((s, r) => s + getItemFixedBaht(r), 0);
  const hasAnnouncedPrice = activeItems.some((r) => isItemAnnouncedPrice(r));
  const hasFixedPrice = activeItems.some((r) => !isItemAnnouncedPrice(r));

  return {
    customerName,
    weekCode: getIsoWeekCode(weekStartDate),
    weekRangeLabel: formatThaiWeekRange(weekStartDate),
    shiftTables,
    totalKg,
    totalFixedBaht,
    hasAnnouncedPrice,
    hasFixedPrice,
  };
}

export function buildCustomerLineSummaryText(params: {
  summary: CustomerExcelSummaryData;
  hasShiftBUnpaid: boolean;
  confirmUrl: string;
}): string {
  const { summary, hasShiftBUnpaid, confirmUrl } = params;
  if (summary.shiftTables.length === 0) {
    return [
      `📋 ตารางรับสินค้า (รอบ ${summary.weekRangeLabel})`,
      `ลูกค้า: ${summary.customerName}`,
      '• ยังไม่มีรายการจองในสัปดาห์นี้',
    ].join('\n');
  }

  const sections = summary.shiftTables.map((table) => {
    const header = `📦 ${table.shiftTitle}`;
    const prodBlocks = table.productColumns.map((col) => {
      const dayLines = table.days
        .map((d) => {
          const cell = d.cellsByProduct[col.product];
          if (!cell || cell.kg <= 0) return null;
          return `  • ${d.dayFullName} (${d.dateNumeric}): ${cell.kg.toLocaleString()} กก.`;
        })
        .filter((x): x is string => Boolean(x));

      const priceLine = `  ราคา: ${col.hasAnnouncedPrice && !col.hasFixedPrice ? 'ราคาตามประกาศ' : col.priceText}`;
      const subTotal = `  รวม ${col.product}: ${col.totalKg.toLocaleString()} กก.${
        col.hasFixedPrice && !col.hasAnnouncedPrice
          ? ` (${col.totalFixedBaht.toLocaleString()} บ.)`
          : ''
      }`;
      return [
        `• สินค้า: ${col.product}`,
        priceLine,
        ...dayLines,
        subTotal,
      ].join('\n');
    });

    return [header, ...prodBlocks].join('\n');
  });

  const totalLine = summary.hasAnnouncedPrice
    ? summary.hasFixedPrice
      ? `📊 รวมทั้งหมด: ${summary.totalKg.toLocaleString()} กก. (ยอดราคาพิเศษ ${summary.totalFixedBaht.toLocaleString()} บ. + ส่วนราคาตามประกาศ)`
      : `📊 รวมทั้งหมด: ${summary.totalKg.toLocaleString()} กก. (คิดราคาตามประกาศวันรับสินค้า)`
    : `📊 รวมทั้งหมด: ${summary.totalKg.toLocaleString()} กก. | ยอดเงิน ${summary.totalFixedBaht.toLocaleString()} บ.`;

  return [
    `📋 สรุปตารางรับสินค้า (รอบ ${summary.weekRangeLabel})`,
    `ลูกค้า: ${summary.customerName}`,
    '',
    ...sections,
    '',
    totalLine,
    ...(hasShiftBUnpaid
      ? ['⚠️ รอบเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า']
      : []),
    `🔗 กดยืนยันยอดนี้: ${confirmUrl}`,
  ].join('\n');
}
