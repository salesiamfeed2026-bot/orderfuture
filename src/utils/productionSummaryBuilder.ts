import {
  DAYS_SHORT,
  SALE_DAY_ORDER,
  SHIFTS_14,
  type SaleDayInfo,
  formatThaiDayNumMonth,
  formatThaiWeekRange,
  normalizeProductBaseName,
} from '../store/useAppStore';
import type { AppState, ShiftCode } from '../types';
import type {
  ProductionSummaryCustomerSection,
  ProductionSummaryProductOverview,
  ProductionSummaryProductTable,
  ProductionSummaryReportData,
  ProductionSummaryShiftDayRow,
} from './pdfExport';

export function buildProductionSummaryReportData(
  state: AppState,
  getSaleDayInfo: (dayIndex: number) => SaleDayInfo
): ProductionSummaryReportData {
  const weekRangeLabel = formatThaiWeekRange(state.weekStartDate);
  const activeReservations = state.reservations.filter((r) => r.status !== 'ยกเลิก');

  let totalNetSupplyKg = 0;
  let totalDeductedKg = 0;
  let totalBookedKg = 0;
  let weekEndCumulativeKg = 0;

  const productShiftOverview: ProductionSummaryProductOverview[] = [];
  const productExcelTables: ProductionSummaryProductTable[] = [];

  const activeProductsList = state.products.filter((prod) => {
    const baseProd = normalizeProductBaseName(prod);
    const hasProdOrDed = SALE_DAY_ORDER.some((dIdx) => {
      const info = getSaleDayInfo(dIdx);
      const rA = info.currAShiftStock.rows.find(
        (r) => normalizeProductBaseName(r.product) === baseProd
      );
      const rB = info.tonightBShiftStock.rows.find(
        (r) => normalizeProductBaseName(r.product) === baseProd
      );
      return (
        (rA?.sourceKg ?? 0) !== 0 ||
        (rB?.sourceKg ?? 0) !== 0 ||
        (rA?.deductedShareKg ?? 0) !== 0 ||
        (rB?.deductedShareKg ?? 0) !== 0 ||
        (rA?.reservedKg ?? 0) !== 0 ||
        (rB?.reservedKg ?? 0) !== 0
      );
    });
    return hasProdOrDed;
  });

  const productsToInclude =
    activeProductsList.length > 0 ? activeProductsList : state.products;

  productsToInclude.forEach((prod) => {
    const baseProd = normalizeProductBaseName(prod);

    const buildShiftRows = (shiftCode: ShiftCode): {
      rows: ProductionSummaryShiftDayRow[];
      weekNetSupply: number;
      weekReserved: number;
      weekDeducted: number;
      endCumulative: number;
    } => {
      let weekNetSupply = 0;
      let weekReserved = 0;
      let weekDeducted = 0;
      let endCumulative = 0;

      const rows: ProductionSummaryShiftDayRow[] = SALE_DAY_ORDER.map((dIdx) => {
        const info = getSaleDayInfo(dIdx);
        const shiftId = `${dIdx}-${shiftCode}`;
        const isClosed = shiftCode === 'A' ? info.isCurrAClosed : info.isCurrBClosed;
        const stock = shiftCode === 'A' ? info.currAShiftStock : info.tonightBShiftStock;
        const row = stock.rows.find(
          (r) => normalizeProductBaseName(r.product) === baseProd
        );

        const netSupplyKg = isClosed ? 0 : row?.netSupplyKg ?? 0;
        const deductedKg = isClosed ? 0 : row?.deductedShareKg ?? 0;
        const cumulativeKg = row?.signedRemainingKg ?? 0;
        const dailyNetKg = isClosed ? 0 : row?.dailyNetKg ?? 0;
        const reservedKg = row?.reservedKg ?? 0;
        const provenanceNote = row?.provenanceNote;

        if (!isClosed) {
          weekNetSupply += netSupplyKg;
          weekDeducted += deductedKg;
        }
        weekReserved += reservedKg;
        if (dIdx === 6) {
          endCumulative = cumulativeKg;
        }

        const bookings = activeReservations
          .filter((r) => {
            if (normalizeProductBaseName(r.product) !== baseProd) return false;
            if (r.shiftId) return r.shiftId === shiftId;
            return dIdx === 1 && (r.shiftCode === 'B' ? 'B' : 'A') === shiftCode;
          })
          .map((r) => ({
            customer: r.customer,
            kg: r.kg,
          }));

        return {
          dayIndex: dIdx,
          dayLabel: `${DAYS_SHORT[dIdx]} ${formatThaiDayNumMonth(state.weekStartDate, dIdx)}`,
          isClosed,
          netSupplyKg,
          deductedKg,
          cumulativeKg,
          dailyNetKg,
          provenanceNote,
          reservedKg,
          bookings,
        };
      });

      return { rows, weekNetSupply, weekReserved, weekDeducted, endCumulative };
    };

    const shiftAData = buildShiftRows('A');
    const shiftBData = buildShiftRows('B');

    totalNetSupplyKg += shiftAData.weekNetSupply + shiftBData.weekNetSupply;
    totalDeductedKg += shiftAData.weekDeducted + shiftBData.weekDeducted;
    totalBookedKg += shiftAData.weekReserved + shiftBData.weekReserved;
    weekEndCumulativeKg += shiftAData.endCumulative + shiftBData.endCumulative;

    productShiftOverview.push({
      product: prod,
      shiftANetSupplyKg: shiftAData.weekNetSupply,
      shiftAReservedKg: shiftAData.weekReserved,
      shiftAEndCumulativeKg: shiftAData.endCumulative,
      shiftBNetSupplyKg: shiftBData.weekNetSupply,
      shiftBReservedKg: shiftBData.weekReserved,
      shiftBEndCumulativeKg: shiftBData.endCumulative,
      totalReservedKg: shiftAData.weekReserved + shiftBData.weekReserved,
    });

    productExcelTables.push({
      product: prod,
      shiftARows: shiftAData.rows,
      shiftAWeekNetSupply: shiftAData.weekNetSupply,
      shiftAWeekReserved: shiftAData.weekReserved,
      shiftAEndCumulative: shiftAData.endCumulative,
      shiftBRows: shiftBData.rows,
      shiftBWeekNetSupply: shiftBData.weekNetSupply,
      shiftBWeekReserved: shiftBData.weekReserved,
      shiftBEndCumulative: shiftBData.endCumulative,
    });
  });

  // Group all active reservations by customer chronologically
  const dayOrderArr = SALE_DAY_ORDER as readonly number[];
  const customerMap = new Map<
    string,
    {
      customerName: string;
      totalKg: number;
      prodTotals: Map<string, number>;
      pickups: {
        sortDay: number;
        sortShift: number;
        dayLabel: string;
        shiftTag: string;
        product: string;
        kg: number;
        status: string;
      }[];
    }
  >();

  activeReservations.forEach((r) => {
    const cName = r.customer.trim() || 'ลูกค้า';
    const shiftDef = SHIFTS_14.find((s) => s.id === r.shiftId);
    const dIdx = shiftDef?.dayIndex ?? 1;
    const sCode: ShiftCode = shiftDef?.shift || (r.shiftCode === 'B' ? 'B' : 'A');
    const dayNum = formatThaiDayNumMonth(state.weekStartDate, dIdx);

    const entry = customerMap.get(cName) || {
      customerName: cName,
      totalKg: 0,
      prodTotals: new Map<string, number>(),
      pickups: [],
    };
    entry.totalKg += r.kg;
    entry.prodTotals.set(r.product, (entry.prodTotals.get(r.product) || 0) + r.kg);
    entry.pickups.push({
      sortDay: dayOrderArr.indexOf(dIdx),
      sortShift: sCode === 'A' ? 0 : 1,
      dayLabel: `${DAYS_SHORT[dIdx]} ${dayNum}`,
      shiftTag: sCode === 'A' ? 'กะ A (06:00–15:40)' : 'กะ B (20:00–04:00)',
      product: r.product,
      kg: r.kg,
      status: r.status,
    });
    customerMap.set(cName, entry);
  });

  const customerSections: ProductionSummaryCustomerSection[] = Array.from(customerMap.values())
    .sort((a, b) => b.totalKg - a.totalKg)
    .map((c) => {
      c.pickups.sort((x, y) => {
        if (x.sortDay !== y.sortDay) return x.sortDay - y.sortDay;
        if (x.sortShift !== y.sortShift) return x.sortShift - y.sortShift;
        return x.product.localeCompare(y.product, 'th');
      });
      return {
        customerName: c.customerName,
        totalKg: c.totalKg,
        billsCount: c.pickups.length,
        productDigest: Array.from(c.prodTotals.entries())
          .map(([p, kg]) => `${p} ${kg.toLocaleString()} กก.`)
          .join(' • '),
        pickups: c.pickups.map((p) => ({
          dayLabel: p.dayLabel,
          shiftTag: p.shiftTag,
          product: p.product,
          kg: p.kg,
          status: p.status,
        })),
      };
    });

  return {
    weekRangeLabel,
    totalNetSupplyKg,
    totalDeductedKg,
    totalBookedKg,
    weekEndCumulativeKg,
    activeCustomersCount: customerSections.length,
    activeBillsCount: activeReservations.length,
    productShiftOverview,
    productExcelTables,
    customerSections,
  };
}

export function buildProductionSummaryLineText(data: ProductionSummaryReportData): string {
  const prodLines = data.productShiftOverview.map((p) => {
    const endA =
      p.shiftAEndCumulativeKg < 0
        ? `ขาด ${Math.abs(p.shiftAEndCumulativeKg).toLocaleString()}`
        : `เหลือ ${p.shiftAEndCumulativeKg.toLocaleString()}`;
    const endB =
      p.shiftBEndCumulativeKg < 0
        ? `ขาด ${Math.abs(p.shiftBEndCumulativeKg).toLocaleString()}`
        : `เหลือ ${p.shiftBEndCumulativeKg.toLocaleString()}`;
    return `• ${p.product}: กะ A มี ${p.shiftANetSupplyKg.toLocaleString()} จอง ${p.shiftAReservedKg.toLocaleString()} (${endA}) | กะ B มี ${p.shiftBNetSupplyKg.toLocaleString()} จอง ${p.shiftBReservedKg.toLocaleString()} (${endB})`;
  });

  const customerLines =
    data.customerSections.length > 0
      ? data.customerSections.map((c, idx) => {
          const schedule = c.pickups
            .map((p) => `${p.dayLabel} ${p.shiftTag.split(' ')[0]}${p.shiftTag.split(' ')[1]} ${p.product} ${p.kg.toLocaleString()}`)
            .join(', ');
          return `${idx + 1}. ${c.customerName} (${c.totalKg.toLocaleString()} กก.) — ${c.productDigest}\n   รับ: ${schedule}`;
        })
      : ['• ยังไม่มีรายการลูกค้าจองในสัปดาห์นี้'];

  return [
    `🏭 สรุปรวมส่งฝ่ายผลิต & ลูกค้าทั้งหมด (รอบ ${data.weekRangeLabel})`,
    `ยอดขายสุทธิ (หลังหักช่องทาง): ${data.totalNetSupplyKg.toLocaleString()} กก. | จองรวม: ${data.totalBookedKg.toLocaleString()} กก. (${data.activeCustomersCount} ราย / ${data.activeBillsCount} รายการ)`,
    '',
    '📦 สรุปแยกสินค้า & กะ A / กะ B:',
    ...prodLines,
    '',
    '👥 สรุปจัดสรรรายลูกค้าทั้งหมด:',
    ...customerLines,
  ].join('\n');
}
