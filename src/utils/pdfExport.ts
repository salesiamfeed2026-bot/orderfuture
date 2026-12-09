import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import { getWeekdayColor } from './weekdayColors';

function sanitizeFileName(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_')
    .slice(0, 80);
}

/**
 * Capture a light-mode HTML element cleanly (even when the app is in Dark Mode)
 * and save as a crisp multi-page A4 PDF file.
 */
export async function exportElementToPdf(
  element: HTMLElement,
  fileName: string,
  options?: { orientation?: 'portrait' | 'landscape' }
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed if fonts promise rejects
    }
  }

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    onclone: (clonedDoc, clonedEl) => {
      clonedDoc.documentElement.classList.remove('dark');
      clonedDoc.documentElement.style.colorScheme = 'light';
      clonedDoc.body.style.background = '#ffffff';
      clonedDoc.body.style.backgroundColor = '#ffffff';
      clonedDoc.body.style.color = '#111827';
      clonedEl.style.background = '#ffffff';
      clonedEl.style.backgroundColor = '#ffffff';
      clonedEl.style.color = '#111827';
      clonedEl.style.boxShadow = 'none';
    },
  });

  const pdf = new jsPDF({
    orientation: options?.orientation || 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();
  const marginMm = 8;
  const contentWidthMm = pageWidthMm - marginMm * 2;
  const contentHeightMm = pageHeightMm - marginMm * 2;

  const imgWidthPx = canvas.width;
  const imgHeightPx = canvas.height;
  const pxPerMm = imgWidthPx / contentWidthMm;
  const pageHeightPx = Math.floor(contentHeightMm * pxPerMm);

  if (imgHeightPx <= pageHeightPx) {
    const renderedHeightMm = imgHeightPx / pxPerMm;
    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    pdf.addImage(imgData, 'JPEG', marginMm, marginMm, contentWidthMm, renderedHeightMm);
  } else {
    let offsetPx = 0;
    let pageIndex = 0;
    while (offsetPx < imgHeightPx) {
      const sliceHeightPx = Math.min(pageHeightPx, imgHeightPx - offsetPx);
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = imgWidthPx;
      pageCanvas.height = sliceHeightPx;
      const ctx = pageCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        ctx.drawImage(
          canvas,
          0,
          offsetPx,
          imgWidthPx,
          sliceHeightPx,
          0,
          0,
          imgWidthPx,
          sliceHeightPx
        );
      }
      if (pageIndex > 0) pdf.addPage();
      const sliceHeightMm = sliceHeightPx / pxPerMm;
      const sliceData = pageCanvas.toDataURL('image/jpeg', 0.95);
      pdf.addImage(sliceData, 'JPEG', marginMm, marginMm, contentWidthMm, sliceHeightMm);
      offsetPx += sliceHeightPx;
      pageIndex += 1;
    }
  }

  const finalName = sanitizeFileName(fileName).endsWith('.pdf')
    ? sanitizeFileName(fileName)
    : `${sanitizeFileName(fileName)}.pdf`;
  pdf.save(finalName);
}

export interface CustomerSummaryPdfProductRow {
  product: string;
  totalKg: number;
  totalBaht: number;
  prices: number[];
}

export interface CustomerSummaryPdfDailyRow {
  saleDayIndex?: number;
  pickupDateLabel: string;
  pickupWindowLabel: string;
  product: string;
  kg: number;
  price: number;
  total: number;
  status: string;
  paid: boolean;
  originNote?: string;
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Build a crisp light-theme A4 summary sheet for a customer and download as a real .pdf file.
 */
export async function exportCustomerSummaryPdf(params: {
  customerName: string;
  weekRangeLabel: string;
  weeklyProducts: CustomerSummaryPdfProductRow[];
  dailyRows: CustomerSummaryPdfDailyRow[];
  totalKg: number;
  grandTotal: number;
  hasShiftBUnpaid: boolean;
  allPaid: boolean;
  confirmedLabel: string;
}): Promise<void> {
  const {
    customerName,
    weekRangeLabel,
    weeklyProducts,
    dailyRows,
    totalKg,
    grandTotal,
    hasShiftBUnpaid,
    allPaid,
    confirmedLabel,
  } = params;

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.background = '#ffffff';
  container.style.color = '#111827';
  container.style.fontFamily = '"Noto Sans Thai", "Prompt", sans-serif';
  container.style.padding = '24px';
  container.style.boxSizing = 'border-box';
  container.style.zIndex = '-1';

  const productRowsHtml =
    weeklyProducts.length > 0
      ? weeklyProducts
          .map((p) => {
            const priceLabel =
              p.prices.length === 1
                ? `${p.prices[0]} บ./กก.`
                : `${Math.min(...p.prices)}–${Math.max(...p.prices)} บ./กก.`;
            return `
              <tr>
                <td style="border:1px solid #d1d5db;padding:7px 10px;font-weight:600;">${escapeHtml(p.product)}</td>
                <td style="border:1px solid #d1d5db;padding:7px 10px;text-align:center;">${escapeHtml(priceLabel)}</td>
                <td style="border:1px solid #d1d5db;padding:7px 10px;text-align:right;font-weight:600;">${p.totalKg.toLocaleString()} กก.</td>
                <td style="border:1px solid #d1d5db;padding:7px 10px;text-align:right;font-weight:700;color:#b91c1c;">${p.totalBaht.toLocaleString()} บ.</td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="4" style="border:1px solid #d1d5db;padding:10px;text-align:center;color:#6b7280;">ยังไม่มีรายการจอง</td></tr>`;

  const dailyRowsHtml =
    dailyRows.length > 0
      ? dailyRows
          .map((r, idx) => {
            const wc = typeof r.saleDayIndex === 'number' ? getWeekdayColor(r.saleDayIndex) : null;
            const dateStyle = wc
              ? `border:1px solid #d1d5db;padding:6px 8px;font-weight:700;background:${wc.pdfBgHex};color:${wc.pdfTextHex};`
              : `border:1px solid #d1d5db;padding:6px 8px;font-weight:600;`;
            const originHtml = r.originNote
              ? `<div style="font-size:10px;color:#047857;margin-top:2px;font-weight:500;">${escapeHtml(r.originNote)}</div>`
              : '';
            return `
              <tr style="background:${idx % 2 === 1 ? '#f9fafb' : '#ffffff'};">
                <td style="border:1px solid #d1d5db;padding:6px 8px;">${idx + 1}</td>
                <td style="${dateStyle}">${escapeHtml(r.pickupDateLabel)}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(r.pickupWindowLabel)}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;font-weight:600;">${escapeHtml(r.product)}${originHtml}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${r.kg.toLocaleString()}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${r.price}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;font-weight:600;">${r.total.toLocaleString()}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:center;font-size:11px;">${escapeHtml(r.status)} • ${r.paid ? 'ชำระแล้ว' : 'รอชำระ'}</td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="8" style="border:1px solid #d1d5db;padding:10px;text-align:center;color:#6b7280;">ยังไม่มีกำหนดการรับสินค้า</td></tr>`;

  const noticeHtml = hasShiftBUnpaid
    ? `<div style="margin-top:14px;background:#fef3c7;border:1px solid #f59e0b;color:#78350f;padding:10px 14px;border-radius:6px;font-size:12.5px;font-weight:600;text-align:center;">
         ⚠️ รอบรับเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า
       </div>`
    : `<div style="margin-top:14px;background:#dcfce7;border:1px solid #22c55e;color:#14532d;padding:10px 14px;border-radius:6px;font-size:12.5px;font-weight:600;text-align:center;">
         ${allPaid ? '✓ รับชำระเงินครบเรียบร้อยแล้ว ขอบคุณที่ใช้บริการ' : 'กรุณาตรวจสอบรายการรับสินค้าและแจ้งยืนยันยอด'}
       </div>`;

  container.innerHTML = `
    <div style="border:1px solid #e5e7eb;padding:20px;background:#ffffff;color:#111827;">
      <div style="display:flex;justify-content:space-between;align-items:center;background:#C91E24;color:#ffffff;padding:14px 18px;border-radius:6px;">
        <div>
          <div style="font-size:12px;opacity:0.9;">SIAM FEED & FOOD • ใบสรุปคำสั่งซื้อไก่สดล่วงหน้า</div>
          <div style="font-size:22px;font-weight:700;margin-top:2px;">ลูกค้า: ${escapeHtml(customerName)}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:12px;opacity:0.9;">รอบสัปดาห์ขาย</div>
          <div style="font-size:14px;font-weight:700;">${escapeHtml(weekRangeLabel)}</div>
          <div style="font-size:11px;margin-top:2px;">สถานะ: ${escapeHtml(confirmedLabel)}</div>
        </div>
      </div>

      <div style="margin-top:16px;">
        <div style="font-size:14px;font-weight:700;color:#991b1b;margin-bottom:6px;">
          1. สรุปยอดรวมทั้งสัปดาห์ (แยกตามสินค้า)
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
          <thead>
            <tr style="background:#1f2937;color:#ffffff;">
              <th style="border:1px solid #374151;padding:7px 10px;text-align:left;">สินค้า / ชิ้นส่วน</th>
              <th style="border:1px solid #374151;padding:7px 10px;text-align:center;">ราคา (บ./กก.)</th>
              <th style="border:1px solid #374151;padding:7px 10px;text-align:right;">น้ำหนักรวม</th>
              <th style="border:1px solid #374151;padding:7px 10px;text-align:right;">ยอดเงินรวม</th>
            </tr>
          </thead>
          <tbody>${productRowsHtml}</tbody>
        </table>
      </div>

      <div style="margin-top:18px;">
        <div style="font-size:14px;font-weight:700;color:#991b1b;margin-bottom:6px;">
          2. ตารางวันและเวลารับสินค้า (${dailyRows.length} รายการ)
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#1f2937;color:#ffffff;">
              <th style="border:1px solid #374151;padding:6px 8px;text-align:left;width:32px;">#</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:left;">วันที่รับ</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:left;">ช่วงเวลารับของ</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:left;">สินค้า</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:right;">กก.</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:right;">ราคา</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:right;">รวม (บ.)</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:center;">สถานะ</th>
            </tr>
          </thead>
          <tbody>${dailyRowsHtml}</tbody>
        </table>
      </div>

      <div style="margin-top:16px;display:flex;justify-content:space-between;align-items:center;background:#fef2f2;border:1.5px solid #C91E24;padding:12px 16px;border-radius:6px;">
        <div style="font-size:14px;font-weight:700;color:#111827;">
          ยอดรวมสุทธิทั้งสัปดาห์ (${totalKg.toLocaleString()} กก.)
        </div>
        <div style="font-size:22px;font-weight:700;color:#C91E24;">
          ${grandTotal.toLocaleString()} บาท
        </div>
      </div>

      ${noticeHtml}

      <div style="margin-top:14px;font-size:11px;color:#6b7280;display:flex;justify-content:space-between;">
        <span>เอกสารสรุปยอดสั่งซื้อไก่สด SIAM FEED &amp; FOOD</span>
        <span>พิมพ์/ออกเอกสารเมื่อ ${new Date().toLocaleDateString('th-TH')}</span>
      </div>
    </div>
  `;

  document.body.appendChild(container);
  try {
    await exportElementToPdf(container, `ใบสรุปยอด-${customerName}.pdf`);
  } finally {
    document.body.removeChild(container);
  }
}

export interface ProductionSummaryProductOverview {
  product: string;
  shiftANetSupplyKg: number;
  shiftAReservedKg: number;
  shiftAEndCumulativeKg: number;
  shiftBNetSupplyKg: number;
  shiftBReservedKg: number;
  shiftBEndCumulativeKg: number;
  totalReservedKg: number;
}

export interface ProductionSummaryShiftDayRow {
  dayIndex?: number;
  dayLabel: string;
  isClosed: boolean;
  netSupplyKg: number;
  deductedKg: number;
  cumulativeKg: number;
  dailyNetKg?: number;
  provenanceNote?: string;
  reservedKg: number;
  bookings: { customer: string; kg: number }[];
}

export interface ProductionSummaryProductTable {
  product: string;
  shiftARows: ProductionSummaryShiftDayRow[];
  shiftAWeekNetSupply: number;
  shiftAWeekReserved: number;
  shiftAEndCumulative: number;
  shiftBRows: ProductionSummaryShiftDayRow[];
  shiftBWeekNetSupply: number;
  shiftBWeekReserved: number;
  shiftBEndCumulative: number;
}

export interface ProductionSummaryCustomerSection {
  customerName: string;
  totalKg: number;
  billsCount: number;
  productDigest: string;
  pickups: {
    dayLabel: string;
    shiftTag: string;
    product: string;
    kg: number;
    status: string;
  }[];
}

export interface ProductionSummaryReportData {
  weekRangeLabel: string;
  totalNetSupplyKg: number;
  totalDeductedKg: number;
  totalBookedKg: number;
  weekEndCumulativeKg: number;
  activeCustomersCount: number;
  activeBillsCount: number;
  productShiftOverview: ProductionSummaryProductOverview[];
  productExcelTables: ProductionSummaryProductTable[];
  customerSections: ProductionSummaryCustomerSection[];
}

function formatCumCell(val: number): string {
  if (val < 0) return `<span style="color:#b91c1c;font-weight:700;">ขาด ${Math.abs(val).toLocaleString()}</span>`;
  if (val === 0) return `<span style="color:#6b7280;">0</span>`;
  return `<span style="color:#15803d;font-weight:700;">${val.toLocaleString()}</span>`;
}

/**
 * Combined A4 Landscape PDF for Factory Production + Sales Management:
 * 1) Weekly Product x Shift (กะ A / กะ B) Overview
 * 2) Excel-Style Side-by-Side Schedule per Product (กะ A | กะ B, อา.–ส.)
 * 3) All Customers Combined Weekly Allocation in ONE Document
 */
export async function exportProductionSummaryPdf(
  data: ProductionSummaryReportData
): Promise<void> {
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '1122px';
  container.style.background = '#ffffff';
  container.style.color = '#111827';
  container.style.fontFamily = '"Noto Sans Thai", "Prompt", sans-serif';
  container.style.padding = '20px';
  container.style.boxSizing = 'border-box';
  container.style.zIndex = '-1';

  const overviewRowsHtml = data.productShiftOverview
    .map(
      (p, idx) => `
      <tr style="background:${idx % 2 === 1 ? '#f9fafb' : '#ffffff'};">
        <td style="border:1px solid #d1d5db;padding:6px 8px;font-weight:700;">${escapeHtml(p.product)}</td>
        <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${p.shiftANetSupplyKg.toLocaleString()}</td>
        <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;font-weight:600;">${p.shiftAReservedKg.toLocaleString()}</td>
        <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${formatCumCell(p.shiftAEndCumulativeKg)}</td>
        <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${p.shiftBNetSupplyKg.toLocaleString()}</td>
        <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;font-weight:600;">${p.shiftBReservedKg.toLocaleString()}</td>
        <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${formatCumCell(p.shiftBEndCumulativeKg)}</td>
        <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;font-weight:700;color:#b91c1c;">${p.totalReservedKg.toLocaleString()}</td>
      </tr>
    `
    )
    .join('');

  const renderShiftMiniTable = (
    product: string,
    shiftTitle: string,
    rows: ProductionSummaryShiftDayRow[],
    weekNet: number,
    weekRes: number,
    endCum: number
  ) => {
    const bodyHtml = rows
      .map((r, idx) => {
        const wc = getWeekdayColor(typeof r.dayIndex === 'number' ? r.dayIndex : idx);
        const custText =
          r.bookings.length > 0
            ? r.bookings
                .map((b) => `${escapeHtml(b.customer)} (${b.kg.toLocaleString()})`)
                .join(' · ')
            : r.isClosed
              ? 'หยุด'
              : '—';
        const provHtml = r.provenanceNote
          ? `<div style="font-size:9px;color:#047857;font-weight:500;margin-top:2px;line-height:1.2;">${escapeHtml(r.provenanceNote)}</div>`
          : '';
        const dailyNetVal = r.dailyNetKg ?? 0;
        const dailyNetText = r.isClosed
          ? '—'
          : dailyNetVal > 0
            ? `<span style="color:#047857;font-weight:700;">+${dailyNetVal.toLocaleString()}</span>`
            : dailyNetVal < 0
              ? `<span style="color:#b91c1c;font-weight:700;">-${Math.abs(dailyNetVal).toLocaleString()}</span>`
              : `<span style="color:#6b7280;">0</span>`;
        return `
          <tr style="background:${r.isClosed ? '#fef2f2' : idx % 2 === 1 ? '#f9fafb' : '#ffffff'};">
            <td style="border:1px solid #d1d5db;padding:4px 6px;white-space:nowrap;font-weight:700;background:${wc.pdfBgHex};color:${wc.pdfTextHex};">${escapeHtml(r.dayLabel)}${r.isClosed ? ' (ปิด)' : ''}</td>
            <td style="border:1px solid #d1d5db;padding:4px 6px;text-align:right;">${r.isClosed ? '—' : r.netSupplyKg.toLocaleString()}</td>
            <td style="border:1px solid #d1d5db;padding:4px 6px;text-align:right;vertical-align:top;">
              <div>${formatCumCell(r.cumulativeKg)}</div>
              ${provHtml}
            </td>
            <td style="border:1px solid #d1d5db;padding:4px 6px;">${custText}</td>
            <td style="border:1px solid #d1d5db;padding:4px 6px;text-align:right;white-space:nowrap;">${dailyNetText}</td>
          </tr>
        `;
      })
      .join('');

    return `
      <div style="flex:1;min-width:0;border:1px solid #cbd5e1;border-radius:4px;overflow:hidden;">
        <div style="background:#f3f4f6;padding:5px 8px;font-size:11.5px;font-weight:700;display:flex;justify-content:space-between;border-bottom:1px solid #cbd5e1;">
          <span>${escapeHtml(product)} · ${escapeHtml(shiftTitle)}</span>
          <span>ปลายสัปดาห์: ${formatCumCell(endCum)} กก.</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:10.5px;">
          <thead>
            <tr style="background:#1f2937;color:#ffffff;">
              <th style="border:1px solid #374151;padding:4px 6px;text-align:left;width:72px;">วัน</th>
              <th style="border:1px solid #374151;padding:4px 6px;text-align:right;width:62px;">มีสุทธิ</th>
              <th style="border:1px solid #374151;padding:4px 6px;text-align:right;width:96px;">เหลือสะสม</th>
              <th style="border:1px solid #374151;padding:4px 6px;text-align:left;">ลูกค้าที่เข้ารับ (กก.)</th>
              <th style="border:1px solid #374151;padding:4px 6px;text-align:right;width:54px;">ท้ายกะ</th>
            </tr>
          </thead>
          <tbody>${bodyHtml}</tbody>
          <tfoot>
            <tr style="background:#f8fafc;font-weight:700;">
              <td style="border:1px solid #d1d5db;padding:4px 6px;">รวมสัปดาห์</td>
              <td style="border:1px solid #d1d5db;padding:4px 6px;text-align:right;">${weekNet.toLocaleString()}</td>
              <td style="border:1px solid #d1d5db;padding:4px 6px;text-align:right;">${formatCumCell(endCum)}</td>
              <td style="border:1px solid #d1d5db;padding:4px 6px;text-align:right;">จองรวม ${weekRes.toLocaleString()} กก.</td>
              <td style="border:1px solid #d1d5db;padding:4px 6px;text-align:right;">${formatCumCell(endCum)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  };

  const excelTablesHtml = data.productExcelTables
    .map(
      (pt) => `
      <div style="display:flex;gap:10px;margin-bottom:10px;align-items:flex-start;">
        ${renderShiftMiniTable(
          pt.product,
          'กะ A (เช้า 06:00–15:40)',
          pt.shiftARows,
          pt.shiftAWeekNetSupply,
          pt.shiftAWeekReserved,
          pt.shiftAEndCumulative
        )}
        ${renderShiftMiniTable(
          pt.product,
          'กะ B (ค่ำ 20:00–04:00)',
          pt.shiftBRows,
          pt.shiftBWeekNetSupply,
          pt.shiftBWeekReserved,
          pt.shiftBEndCumulative
        )}
      </div>
    `
    )
    .join('');

  const customersRowsHtml =
    data.customerSections.length > 0
      ? data.customerSections
          .map((c, idx) => {
            const pickupSummary = c.pickups
              .map(
                (p) =>
                  `${escapeHtml(p.dayLabel)} ${escapeHtml(p.shiftTag.split(' ')[0] + ' ' + p.shiftTag.split(' ')[1])} · ${escapeHtml(p.product)} ${p.kg.toLocaleString()} กก.`
              )
              .join(' | ');
            return `
              <tr style="background:${idx % 2 === 1 ? '#f9fafb' : '#ffffff'};">
                <td style="border:1px solid #d1d5db;padding:5px 7px;text-align:center;">${idx + 1}</td>
                <td style="border:1px solid #d1d5db;padding:5px 7px;font-weight:700;">${escapeHtml(c.customerName)}</td>
                <td style="border:1px solid #d1d5db;padding:5px 7px;text-align:right;font-weight:700;color:#b91c1c;">${c.totalKg.toLocaleString()}</td>
                <td style="border:1px solid #d1d5db;padding:5px 7px;">${escapeHtml(c.productDigest)}</td>
                <td style="border:1px solid #d1d5db;padding:5px 7px;font-size:10.5px;">${pickupSummary}</td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="5" style="border:1px solid #d1d5db;padding:10px;text-align:center;color:#6b7280;">ยังไม่มีรายการจองลูกค้าในสัปดาห์นี้</td></tr>`;

  container.innerHTML = `
    <div style="background:#ffffff;color:#111827;">
      <div style="display:flex;justify-content:space-between;align-items:center;background:#C91E24;color:#ffffff;padding:12px 18px;border-radius:6px;">
        <div>
          <div style="font-size:11.5px;opacity:0.9;">SIAM FEED &amp; FOOD • เอกสารรวมฝ่ายผลิต &amp; จัดสรรยอดขายทั้งหมด</div>
          <div style="font-size:20px;font-weight:700;margin-top:2px;">สรุปรวมยอดผลิต-จอง-เหลือ &amp; รายการลูกค้าทั้งหมด (รอบ ${escapeHtml(data.weekRangeLabel)})</div>
        </div>
        <div style="text-align:right;font-size:11.5px;">
          <div>ลูกค้า ${data.activeCustomersCount} ราย • ${data.activeBillsCount} รายการจอง</div>
          <div>ออกเอกสารเมื่อ ${new Date().toLocaleDateString('th-TH')}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:10px;">
        <div style="border:1px solid #d1d5db;border-radius:6px;padding:8px 12px;background:#f9fafb;">
          <div style="font-size:11px;color:#4b5563;">ยอดมีสุทธิขายทั้งสัปดาห์ (หลังหักช่องทาง ${data.totalDeductedKg.toLocaleString()})</div>
          <div style="font-size:18px;font-weight:700;">${data.totalNetSupplyKg.toLocaleString()} กก.</div>
        </div>
        <div style="border:1px solid #d1d5db;border-radius:6px;padding:8px 12px;background:#f9fafb;">
          <div style="font-size:11px;color:#4b5563;">ยอดลูกค้าจองรวมทั้งหมด</div>
          <div style="font-size:18px;font-weight:700;color:#b91c1c;">${data.totalBookedKg.toLocaleString()} กก.</div>
        </div>
        <div style="border:1px solid #d1d5db;border-radius:6px;padding:8px 12px;background:#f9fafb;">
          <div style="font-size:11px;color:#4b5563;">คงเหลือสะสมปลายสัปดาห์</div>
          <div style="font-size:18px;font-weight:700;">${formatCumCell(data.weekEndCumulativeKg)} กก.</div>
        </div>
        <div style="border:1px solid #d1d5db;border-radius:6px;padding:8px 12px;background:#f9fafb;">
          <div style="font-size:11px;color:#4b5563;">จำนวนลูกค้า / รายการ</div>
          <div style="font-size:18px;font-weight:700;">${data.activeCustomersCount} ราย / ${data.activeBillsCount} บิล</div>
        </div>
      </div>

      <div style="margin-top:12px;">
        <div style="font-size:13px;font-weight:700;color:#991b1b;margin-bottom:5px;">
          1. สรุปรวมทั้งสัปดาห์แยกตามสินค้า และ กะ A / กะ B (กก.)
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11px;">
          <thead>
            <tr style="background:#1f2937;color:#ffffff;">
              <th style="border:1px solid #374151;padding:6px 8px;text-align:left;">สินค้า</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:right;">กะ A มีสุทธิ</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:right;">กะ A จองลูกค้า</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:right;">กะ A สะสม</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:right;">กะ B มีสุทธิ</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:right;">กะ B จองลูกค้า</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:right;">กะ B สะสม</th>
              <th style="border:1px solid #374151;padding:6px 8px;text-align:right;">รวมจองทั้งหมด</th>
            </tr>
          </thead>
          <tbody>${overviewRowsHtml}</tbody>
        </table>
      </div>

      <div style="margin-top:14px;">
        <div style="font-size:13px;font-weight:700;color:#991b1b;margin-bottom:5px;">
          2. ตารางรายวัน กะ A คู่ กะ B (อา.–ส.) และลูกค้าที่เข้ารับแต่ละรอบ
        </div>
        ${excelTablesHtml}
      </div>

      <div style="margin-top:12px;">
        <div style="font-size:13px;font-weight:700;color:#991b1b;margin-bottom:5px;">
          3. สรุปรวมรายลูกค้าทุกรายในสัปดาห์นี้ (${data.customerSections.length} ราย)
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11px;">
          <thead>
            <tr style="background:#1f2937;color:#ffffff;">
              <th style="border:1px solid #374151;padding:5px 7px;text-align:center;width:30px;">#</th>
              <th style="border:1px solid #374151;padding:5px 7px;text-align:left;width:150px;">ชื่อลูกค้า</th>
              <th style="border:1px solid #374151;padding:5px 7px;text-align:right;width:85px;">รวม (กก.)</th>
              <th style="border:1px solid #374151;padding:5px 7px;text-align:left;width:220px;">สรุปแยกสินค้า</th>
              <th style="border:1px solid #374151;padding:5px 7px;text-align:left;">ตารางวัน-กะรับของ</th>
            </tr>
          </thead>
          <tbody>${customersRowsHtml}</tbody>
        </table>
      </div>
    </div>
  `;

  document.body.appendChild(container);
  try {
    await exportElementToPdf(
      container,
      `สรุปรวมส่งฝ่ายผลิต-${data.weekRangeLabel}.pdf`,
      { orientation: 'landscape' }
    );
  } finally {
    document.body.removeChild(container);
  }
}
