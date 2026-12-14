import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import type { CustomerExcelSummaryData } from './customerExcelSummary';
import { getWeekdayColor } from './weekdayColors';

function sanitizeFileName(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_')
    .slice(0, 80);
}

async function waitForFonts(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed if fonts promise rejects
    }
  }
}

async function renderLightCanvas(element: HTMLElement): Promise<HTMLCanvasElement> {
  return html2canvas(element, {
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
}

/**
 * Capture a clean light-mode HTML card and download it as a high-res PNG image (for LINE sharing).
 */
export async function exportElementToPng(
  element: HTMLElement,
  fileName: string
): Promise<void> {
  await waitForFonts();
  const canvas = await renderLightCanvas(element);
  const dataUrl = canvas.toDataURL('image/png');
  const finalName = sanitizeFileName(fileName).endsWith('.png')
    ? sanitizeFileName(fileName)
    : `${sanitizeFileName(fileName)}.png`;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = finalName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Capture a single HTML element cleanly and save as A4 PDF (used by PriceApprovalMemoModal).
 */
export async function exportElementToPdf(
  element: HTMLElement,
  fileName: string,
  options?: { orientation?: 'portrait' | 'landscape' }
): Promise<void> {
  await waitForFonts();
  const canvas = await renderLightCanvas(element);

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

/**
 * Pack discrete HTML blocks onto A4 pages cleanly WITHOUT ever slicing a table or row in half.
 * Any block that does not fit in the remaining height of the current page starts cleanly on the next page.
 */
async function exportBlocksToPdf(
  blocks: HTMLElement[],
  fileName: string,
  options?: {
    orientation?: 'portrait' | 'landscape';
    marginMm?: number;
    gapMm?: number;
    forcePageBreakBeforeBlock?: (index: number) => boolean;
  }
): Promise<void> {
  await waitForFonts();

  const pdf = new jsPDF({
    orientation: options?.orientation || 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();
  const marginMm = options?.marginMm ?? 10;
  const footerReserveMm = 7;
  const gapMm = options?.gapMm ?? 4.5;
  const contentWidthMm = pageWidthMm - marginMm * 2;
  const maxBottomMm = pageHeightMm - marginMm - footerReserveMm;
  const usablePageHeightMm = maxBottomMm - marginMm;

  let cursorY = marginMm;
  let hasContentOnCurrentPage = false;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const canvas = await renderLightCanvas(block);
    const naturalHeightMm = (canvas.height / canvas.width) * contentWidthMm;

    const forceBreak = options?.forcePageBreakBeforeBlock?.(i) ?? false;
    if (hasContentOnCurrentPage && (forceBreak || cursorY + naturalHeightMm > maxBottomMm)) {
      pdf.addPage();
      cursorY = marginMm;
      hasContentOnCurrentPage = false;
    }

    let drawWidthMm = contentWidthMm;
    let drawHeightMm = naturalHeightMm;
    let drawX = marginMm;

    // If a single block somehow exceeds 1 page height, scale down cleanly instead of slicing rows
    if (drawHeightMm > usablePageHeightMm) {
      const ratio = usablePageHeightMm / drawHeightMm;
      drawHeightMm = usablePageHeightMm;
      drawWidthMm = contentWidthMm * ratio;
      drawX = marginMm + (contentWidthMm - drawWidthMm) / 2;
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.96);
    pdf.addImage(imgData, 'JPEG', drawX, cursorY, drawWidthMm, drawHeightMm);
    cursorY += drawHeightMm + gapMm;
    hasContentOnCurrentPage = true;
  }

  // Add subtle ASCII page numbers at the bottom right of every page (always crisp, zero font garbling)
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(148, 163, 184);
    pdf.text('SIAM FEED & FOOD', marginMm, pageHeightMm - 5);
    pdf.text(`Page ${p} / ${totalPages}`, pageWidthMm - marginMm, pageHeightMm - 5, {
      align: 'right',
    });
  }

  const finalName = sanitizeFileName(fileName).endsWith('.pdf')
    ? sanitizeFileName(fileName)
    : `${sanitizeFileName(fileName)}.pdf`;
  pdf.save(finalName);
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createOffscreenHost(widthPx: number): HTMLDivElement {
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-12000px';
  host.style.top = '0';
  host.style.width = `${widthPx}px`;
  host.style.background = '#ffffff';
  host.style.color = '#0f172a';
  host.style.fontFamily = '"Noto Sans Thai", "Prompt", sans-serif';
  host.style.boxSizing = 'border-box';
  host.style.zIndex = '-1';
  return host;
}

function createBlockEl(html: string, widthPx: number): HTMLElement {
  const el = document.createElement('div');
  el.style.width = `${widthPx}px`;
  el.style.background = '#ffffff';
  el.style.color = '#0f172a';
  el.style.fontFamily = '"Noto Sans Thai", "Prompt", sans-serif';
  el.style.boxSizing = 'border-box';
  el.innerHTML = html;
  return el;
}

/**
 * Build a crisp Excel-style A4 summary sheet for a customer grouped by pickup shift.
 */
export async function exportCustomerSummaryPdf(params: {
  excelSummary: CustomerExcelSummaryData;
  hasShiftBUnpaid: boolean;
  allPaid: boolean;
  confirmedLabel: string;
}): Promise<void> {
  const { excelSummary, hasShiftBUnpaid, allPaid, confirmedLabel } = params;
  const { customerName, weekRangeLabel, shiftTables, totalKg, totalFixedBaht, hasAnnouncedPrice, hasFixedPrice } =
    excelSummary;

  const widthPx = 794;
  const host = createOffscreenHost(widthPx);
  const blocks: HTMLElement[] = [];

  // Block 1: Clean Customer Masthead
  const totalSummaryText = hasAnnouncedPrice
    ? hasFixedPrice
      ? `${totalKg.toLocaleString()} กก. · ${totalFixedBaht.toLocaleString()} บ. + ส่วนราคาตามประกาศ`
      : `${totalKg.toLocaleString()} กก. · ตามราคาประกาศ`
    : `${totalKg.toLocaleString()} กก. · ${totalFixedBaht.toLocaleString()} บาท`;

  const headerBlock = createBlockEl(
    `
    <div style="border-top:4px solid #C91E24;border-left:1px solid #cbd5e1;border-right:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;border-radius:6px;padding:16px 20px;background:#ffffff;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
        <div>
          <div style="font-size:11.5px;color:#64748b;font-weight:600;">SIAM FEED &amp; FOOD · ตารางสรุปยอดรับสินค้าลูกค้า</div>
          <div style="font-size:23px;font-weight:700;color:#0f172a;margin-top:3px;">ลูกค้า: ${escapeHtml(customerName)}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:15px;font-weight:700;color:#0f172a;">รอบ ${escapeHtml(weekRangeLabel)}</div>
          <div style="font-size:12px;color:#334155;margin-top:3px;">สถานะ: <strong>${escapeHtml(confirmedLabel)}</strong></div>
          <div style="font-size:13px;font-weight:700;color:#b91c1c;margin-top:3px;">รวมทั้งสัปดาห์ ${escapeHtml(totalSummaryText)}</div>
        </div>
      </div>
    </div>
    `,
    widthPx
  );
  blocks.push(headerBlock);

  // Block 2+: One clean Excel-style table per active shift (A / B)
  if (shiftTables.length === 0) {
    blocks.push(
      createBlockEl(
        `<div style="border:1px solid #cbd5e1;border-radius:6px;padding:24px;text-align:center;color:#64748b;font-size:13px;">ยังไม่มีรายการจองสินค้าในสัปดาห์นี้</div>`,
        widthPx
      )
    );
  } else {
    shiftTables.forEach((table) => {
      const isShiftB = table.shiftCode === 'B';
      const bannerGrad = isShiftB
        ? 'linear-gradient(90deg, #5B21B6 0%, #7C3AED 100%)'
        : 'linear-gradient(90deg, #B45309 0%, #D97706 100%)';

      const priceHeadersHtml = table.productColumns
        .map(
          (col) => `
          <th style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:8px 12px;text-align:center;background:#FFF3F2;color:#0f172a;font-size:12.5px;font-weight:700;">
            ${escapeHtml(col.priceText)}
          </th>`
        )
        .join('');

      const customerProductHeadersHtml = table.productColumns
        .map(
          (col) => `
          <th style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:8px 12px;text-align:center;background:#ffffff;color:#0f172a;font-size:13.5px;font-weight:700;">
            ${escapeHtml(`${col.product} (${customerName})`)}
          </th>`
        )
        .join('');

      const dayRowsHtml = table.days
        .map((d) => {
          const wc = getWeekdayColor(d.dayIndex);
          const qtyCellsHtml = table.productColumns
            .map((col) => {
              const cell = d.cellsByProduct[col.product];
              const valText = cell && cell.kg > 0 ? cell.kg.toLocaleString() : '&nbsp;';
              return `
                <td style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:9px 12px;text-align:center;background:${wc.pdfBgHex};color:${wc.pdfTextHex};font-weight:700;font-size:14px;">
                  ${valText}
                </td>`;
            })
            .join('');

          return `
            <tr>
              <td style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:9px 12px;text-align:left;background:#ffffff;color:#0f172a;font-size:12.5px;white-space:nowrap;">
                ${escapeHtml(d.dateNumeric)}
              </td>
              <td style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:9px 12px;text-align:center;background:${wc.pdfBgHex};color:${wc.pdfTextHex};font-size:12.5px;font-weight:700;white-space:nowrap;">
                ${escapeHtml(d.dayFullName)}
              </td>
              ${qtyCellsHtml}
            </tr>
          `;
        })
        .join('');

      const totalCellsHtml = table.productColumns
        .map(
          (col) => `
          <td style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:10px 12px;text-align:center;background:#FFF3F2;color:#0f172a;font-size:15px;font-weight:800;">
            ${col.totalKg.toLocaleString()}
            ${
              col.hasFixedPrice && !col.hasAnnouncedPrice
                ? `<div style="font-size:11px;font-weight:600;color:#b91c1c;">(${col.totalFixedBaht.toLocaleString()} บ.)</div>`
                : ''
            }
          </td>`
        )
        .join('');

      const cardFooterMsg =
        table.shiftCode === 'A'
          ? allPaid
            ? 'ชำระเงินครบแล้ว'
            : 'กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า'
          : allPaid
            ? 'ชำระเงินครบแล้ว'
            : table.hasAnnouncedPrice && !table.hasFixedPrice
              ? 'คิดราคาตามประกาศวันรับสินค้า'
              : 'กรุณาตรวจสอบยอดและยืนยัน';

      const shiftTableBlock = createBlockEl(
        `
        <div style="border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;background:#ffffff;">
          <div style="background:${bannerGrad};padding:14px 18px;color:#ffffff;display:flex;justify-content:space-between;align-items:flex-start;">
            <div>
              <div style="font-size:12px;opacity:0.92;font-weight:600;">กะที่จะเข้ารับ: ${escapeHtml(table.shiftShortTitle)} (${escapeHtml(table.shiftTimeRange)} น.)</div>
              <div style="font-size:21px;font-weight:700;margin-top:2px;">ลูกค้า: ${escapeHtml(customerName)}</div>
            </div>
            <div style="text-align:right;">
              ${
                excelSummary.weekCode
                  ? `<div style="display:inline-block;padding:3px 12px;border-radius:999px;background:rgba(255,255,255,0.22);font-size:12px;font-weight:700;">${escapeHtml(excelSummary.weekCode)}</div>`
                  : ''
              }
              <div style="font-size:11px;opacity:0.9;margin-top:4px;">${escapeHtml(weekRangeLabel)}</div>
            </div>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead>
              <tr style="background:#FFF3F2;">
                <th style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:8px 12px;text-align:left;color:#0f172a;width:130px;font-weight:700;">วันที่</th>
                <th style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:8px 12px;text-align:center;color:#0f172a;width:120px;font-weight:700;">${escapeHtml(table.shiftShortTitle)}</th>
                ${priceHeadersHtml}
              </tr>
              <tr style="background:#ffffff;">
                <th style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:8px 12px;"></th>
                <th style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:8px 12px;text-align:center;color:#0f172a;font-weight:700;">วัน</th>
                ${customerProductHeadersHtml}
              </tr>
            </thead>
            <tbody>
              ${dayRowsHtml}
            </tbody>
            <tfoot>
              <tr style="background:#FFF3F2;">
                <td style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:10px 12px;text-align:left;color:#0f172a;font-weight:700;">รวม (กก.)</td>
                <td style="border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;padding:10px 12px;"></td>
                ${totalCellsHtml}
              </tr>
            </tfoot>
          </table>
          <div style="padding:10px 14px;text-align:center;font-size:11.5px;color:#475569;background:#ffffff;">
            ${escapeHtml(table.shiftShortTitle.replace('สินค้า', ''))} รับของ ${escapeHtml(table.shiftTimeRange)} น. • ${escapeHtml(cardFooterMsg)}
          </div>
        </div>
        `,
        widthPx
      );
      blocks.push(shiftTableBlock);
    });
  }

  // Final Block: Payment Summary + Notice
  const noticeHtml = hasShiftBUnpaid
    ? `<div style="margin-top:10px;background:#fffbeb;border:1px solid #f59e0b;color:#92400e;padding:10px 14px;border-radius:6px;font-size:12.5px;font-weight:600;text-align:center;">
         รอบรับเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า
       </div>`
    : `<div style="margin-top:10px;background:#f0fdf4;border:1px solid #86efac;color:#166534;padding:10px 14px;border-radius:6px;font-size:12.5px;font-weight:600;text-align:center;">
         ${allPaid ? '✓ รับชำระเงินครบเรียบร้อยแล้ว ขอบคุณที่ใช้บริการ' : 'กรุณาตรวจสอบตารางรับสินค้าและแจ้งยืนยันยอด'}
       </div>`;

  const footerRightText = hasAnnouncedPrice
    ? hasFixedPrice
      ? `${totalFixedBaht.toLocaleString()} บ. + ตามราคาประกาศ`
      : 'ราคาตามประกาศวันรับสินค้า'
    : `${totalFixedBaht.toLocaleString()} บาท`;

  const footerBlock = createBlockEl(
    `
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;background:#fef2f2;border:1.5px solid #C91E24;padding:12px 18px;border-radius:6px;">
        <div style="font-size:14px;font-weight:700;color:#0f172a;">
          ยอดรวมสุทธิทั้งสัปดาห์ (${totalKg.toLocaleString()} กก.)
        </div>
        <div style="font-size:19px;font-weight:700;color:#C91E24;">
          ${escapeHtml(footerRightText)}
        </div>
      </div>
      ${noticeHtml}
      <div style="margin-top:10px;font-size:11px;color:#64748b;display:flex;justify-content:space-between;">
        <span>เอกสารสรุปยอดสั่งซื้อไก่สด SIAM FEED &amp; FOOD</span>
        <span>ออกเอกสารเมื่อ ${new Date().toLocaleDateString('th-TH')}</span>
      </div>
    </div>
    `,
    widthPx
  );
  blocks.push(footerBlock);

  blocks.forEach((b) => host.appendChild(b));
  document.body.appendChild(host);
  try {
    await exportBlocksToPdf(blocks, `ใบสรุปยอด-${customerName}.pdf`, {
      orientation: 'portrait',
      marginMm: 10,
      gapMm: 5,
    });
  } finally {
    document.body.removeChild(host);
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
  if (val < 0) {
    return `<span style="color:#b91c1c;font-weight:700;">ขาด ${Math.abs(val).toLocaleString()}</span>`;
  }
  if (val === 0) {
    return `<span style="color:#94a3b8;">—</span>`;
  }
  return `<span style="color:#15803d;font-weight:700;">${val.toLocaleString()}</span>`;
}

function formatNumOrDash(val: number, color = '#0f172a', bold = false): string {
  if (val === 0) return `<span style="color:#94a3b8;">—</span>`;
  return `<span style="color:${color};${bold ? 'font-weight:700;' : 'font-weight:600;'}">${val.toLocaleString()}</span>`;
}

/**
 * Combined A4 Landscape PDF for Factory Production & Management.
 * Uses clean block-based pagination so NO product table or customer row is ever cut across page boundaries.
 */
export async function exportProductionSummaryPdf(
  data: ProductionSummaryReportData
): Promise<void> {
  const widthPx = 1140;
  const host = createOffscreenHost(widthPx);
  const blocks: HTMLElement[] = [];

  // ───────────────────────────────────────────────────────────────
  // BLOCK 1: Executive Header + 4 KPI Strip + Table 1 Overview
  // ───────────────────────────────────────────────────────────────
  const overviewRowsHtml = data.productShiftOverview
    .map(
      (p, idx) => `
      <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
        <td style="border:1px solid #cbd5e1;padding:8px 12px;font-weight:700;color:#0f172a;">${escapeHtml(p.product)}</td>
        <td style="border:1px solid #cbd5e1;padding:8px 10px;text-align:right;">${formatNumOrDash(p.shiftANetSupplyKg)}</td>
        <td style="border:1px solid #cbd5e1;padding:8px 10px;text-align:right;">${formatNumOrDash(p.shiftAReservedKg)}</td>
        <td style="border:1px solid #cbd5e1;padding:8px 10px;text-align:right;">${formatCumCell(p.shiftAEndCumulativeKg)}</td>
        <td style="border:1px solid #cbd5e1;padding:8px 10px;text-align:right;">${formatNumOrDash(p.shiftBNetSupplyKg)}</td>
        <td style="border:1px solid #cbd5e1;padding:8px 10px;text-align:right;">${formatNumOrDash(p.shiftBReservedKg)}</td>
        <td style="border:1px solid #cbd5e1;padding:8px 10px;text-align:right;">${formatCumCell(p.shiftBEndCumulativeKg)}</td>
        <td style="border:1px solid #cbd5e1;padding:8px 12px;text-align:right;">${formatNumOrDash(p.totalReservedKg, '#b91c1c', true)}</td>
      </tr>
    `
    )
    .join('');

  const page1OverviewBlock = createBlockEl(
    `
    <div>
      <!-- Clean White Executive Masthead with Brand Red Accent Line -->
      <div style="border-top:4px solid #C91E24;border-left:1px solid #e2e8f0;border-right:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;border-radius:6px;padding:16px 20px;background:#ffffff;display:flex;justify-content:space-between;align-items:center;gap:16px;">
        <div>
          <div style="font-size:11.5px;color:#64748b;font-weight:600;letter-spacing:0.01em;">
            SIAM FEED &amp; FOOD · เอกสารแผนผลิตและจัดสรรยอดขายล่วงหน้า
          </div>
          <div style="font-size:21px;font-weight:700;color:#0f172a;margin-top:2px;">
            สรุปรวมยอดผลิต–จอง–เหลือ และรายการลูกค้า (รอบ ${escapeHtml(data.weekRangeLabel)})
          </div>
        </div>
        <div style="text-align:right;font-size:12px;color:#334155;line-height:1.5;">
          <div>ลูกค้าจอง <strong>${data.activeCustomersCount}</strong> ราย · <strong>${data.activeBillsCount}</strong> รายการ</div>
          <div style="color:#64748b;">ออกเอกสารเมื่อ ${new Date().toLocaleDateString('th-TH')}</div>
        </div>
      </div>

      <!-- Clean 4-Column KPI Summary -->
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:12px;">
        <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px 14px;background:#f8fafc;">
          <div style="font-size:11.5px;color:#475569;">ยอดมีสุทธิขายทั้งสัปดาห์ (หักช่องทาง ${data.totalDeductedKg.toLocaleString()})</div>
          <div style="font-size:20px;font-weight:700;color:#0f172a;margin-top:2px;">${data.totalNetSupplyKg.toLocaleString()} กก.</div>
        </div>
        <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px 14px;background:#f8fafc;">
          <div style="font-size:11.5px;color:#475569;">ยอดลูกค้าจองรวมทั้งหมด</div>
          <div style="font-size:20px;font-weight:700;color:#b91c1c;margin-top:2px;">${data.totalBookedKg.toLocaleString()} กก.</div>
        </div>
        <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px 14px;background:#f8fafc;">
          <div style="font-size:11.5px;color:#475569;">คงเหลือสะสมปลายสัปดาห์</div>
          <div style="font-size:20px;font-weight:700;color:#0f172a;margin-top:2px;">${data.weekEndCumulativeKg < 0 ? `ขาด ${Math.abs(data.weekEndCumulativeKg).toLocaleString()}` : data.weekEndCumulativeKg.toLocaleString()} กก.</div>
        </div>
        <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px 14px;background:#f8fafc;">
          <div style="font-size:11.5px;color:#475569;">จำนวนลูกค้า / รายการ</div>
          <div style="font-size:20px;font-weight:700;color:#0f172a;margin-top:2px;">${data.activeCustomersCount} ราย / ${data.activeBillsCount} บิล</div>
        </div>
      </div>

      <!-- Section 1 Table: Weekly Product x Shift Summary -->
      <div style="margin-top:16px;">
        <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:8px;">
          1. สรุปภาพรวมทั้งสัปดาห์แยกตามสินค้า และ กะ A / กะ B (หน่วย: กก.)
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#1e293b;color:#ffffff;">
              <th rowspan="2" style="border:1px solid #334155;padding:7px 12px;text-align:left;vertical-align:middle;">สินค้า</th>
              <th colspan="3" style="border:1px solid #334155;padding:6px 10px;text-align:center;background:#334155;">กะ A · รอบเช้า (06:00–15:40)</th>
              <th colspan="3" style="border:1px solid #334155;padding:6px 10px;text-align:center;background:#334155;">กะ B · รอบค่ำ (20:00–04:00)</th>
              <th rowspan="2" style="border:1px solid #334155;padding:7px 12px;text-align:right;vertical-align:middle;">รวมจองทั้งหมด</th>
            </tr>
            <tr style="background:#1e293b;color:#e2e8f0;font-size:11px;">
              <th style="border:1px solid #334155;padding:5px 10px;text-align:right;">มีสุทธิ</th>
              <th style="border:1px solid #334155;padding:5px 10px;text-align:right;">จองลูกค้า</th>
              <th style="border:1px solid #334155;padding:5px 10px;text-align:right;">เหลือสะสม</th>
              <th style="border:1px solid #334155;padding:5px 10px;text-align:right;">มีสุทธิ</th>
              <th style="border:1px solid #334155;padding:5px 10px;text-align:right;">จองลูกค้า</th>
              <th style="border:1px solid #334155;padding:5px 10px;text-align:right;">เหลือสะสม</th>
            </tr>
          </thead>
          <tbody>${overviewRowsHtml}</tbody>
        </table>
      </div>
    </div>
    `,
    widthPx
  );
  blocks.push(page1OverviewBlock);

  // ───────────────────────────────────────────────────────────────
  // BLOCKS 2..M: Customer Summary Table in clean non-splitting chunks
  // ───────────────────────────────────────────────────────────────
  const custChunkSize = 12;
  const custChunks: ProductionSummaryCustomerSection[][] =
    data.customerSections.length > 0
      ? Array.from({ length: Math.ceil(data.customerSections.length / custChunkSize) }, (_, i) =>
          data.customerSections.slice(i * custChunkSize, (i + 1) * custChunkSize)
        )
      : [[]];

  custChunks.forEach((chunk, chunkIdx) => {
    const startIdx = chunkIdx * custChunkSize;
    const rowsHtml =
      chunk.length > 0
        ? chunk
            .map((c, idx) => {
              const pickupSummary = c.pickups
                .map((p) => {
                  const shiftShort = p.shiftTag.split(' ').slice(0, 2).join(' ');
                  return `${escapeHtml(p.dayLabel)} ${escapeHtml(shiftShort)} · ${escapeHtml(p.product)} ${p.kg.toLocaleString()} กก.`;
                })
                .join('  |  ');
              return `
                <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
                  <td style="border:1px solid #cbd5e1;padding:7px 8px;text-align:center;color:#64748b;">${startIdx + idx + 1}</td>
                  <td style="border:1px solid #cbd5e1;padding:7px 10px;font-weight:700;color:#0f172a;">${escapeHtml(c.customerName)}</td>
                  <td style="border:1px solid #cbd5e1;padding:7px 10px;text-align:right;font-weight:700;color:#b91c1c;">${c.totalKg.toLocaleString()}</td>
                  <td style="border:1px solid #cbd5e1;padding:7px 10px;color:#0f172a;">${escapeHtml(c.productDigest)}</td>
                  <td style="border:1px solid #cbd5e1;padding:7px 10px;font-size:11px;line-height:1.4;color:#334155;">${pickupSummary}</td>
                </tr>
              `;
            })
            .join('')
        : `<tr><td colspan="5" style="border:1px solid #cbd5e1;padding:12px;text-align:center;color:#64748b;">ยังไม่มีรายการจองลูกค้าในสัปดาห์นี้</td></tr>`;

    const titleText =
      chunkIdx === 0
        ? `2. สรุปจัดสรรรายลูกค้าทั้งหมดในสัปดาห์นี้ (${data.customerSections.length} ราย)`
        : `2. สรุปจัดสรรรายลูกค้าทั้งหมด (ต่อ · รายที่ ${startIdx + 1}–${startIdx + chunk.length})`;

    const custBlock = createBlockEl(
      `
      <div>
        <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:8px;">
          ${titleText}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#1e293b;color:#ffffff;">
              <th style="border:1px solid #334155;padding:7px 8px;text-align:center;width:36px;">#</th>
              <th style="border:1px solid #334155;padding:7px 10px;text-align:left;width:165px;">ชื่อลูกค้า</th>
              <th style="border:1px solid #334155;padding:7px 10px;text-align:right;width:90px;">รวม (กก.)</th>
              <th style="border:1px solid #334155;padding:7px 10px;text-align:left;width:240px;">สรุปแยกสินค้า</th>
              <th style="border:1px solid #334155;padding:7px 10px;text-align:left;">ตารางวัน–กะรับสินค้า</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      `,
      widthPx
    );
    blocks.push(custBlock);
  });

  // ───────────────────────────────────────────────────────────────
  // BLOCKS M+1..N: Daily Shift Schedule — ONE COMPLETE PRODUCT PER BLOCK
  // Starts cleanly on a fresh page so 2 full products fit per Landscape A4 page with ZERO mid-table slicing
  // ───────────────────────────────────────────────────────────────
  const firstDailyTableBlockIdx = blocks.length;

  const renderShiftMiniTable = (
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
                .map(
                  (b) =>
                    `<span style="font-weight:600;color:#0f172a;">${escapeHtml(b.customer)}</span> <span style="color:#b91c1c;font-weight:700;">${b.kg.toLocaleString()}</span>`
                )
                .join(' <span style="color:#cbd5e1;">·</span> ')
            : r.isClosed
              ? '<span style="color:#9f1239;font-weight:600;">หยุด</span>'
              : '<span style="color:#94a3b8;">—</span>';
        const provHtml = r.provenanceNote
          ? `<div style="font-size:9.5px;color:#047857;font-weight:500;margin-top:2px;line-height:1.25;">${escapeHtml(r.provenanceNote)}</div>`
          : '';
        const dailyNetVal = r.dailyNetKg ?? 0;
        const dailyNetText = r.isClosed
          ? '<span style="color:#94a3b8;">—</span>'
          : dailyNetVal > 0
            ? `<span style="color:#047857;font-weight:700;">+${dailyNetVal.toLocaleString()}</span>`
            : dailyNetVal < 0
              ? `<span style="color:#b91c1c;font-weight:700;">-${Math.abs(dailyNetVal).toLocaleString()}</span>`
              : `<span style="color:#94a3b8;">—</span>`;

        return `
          <tr style="background:${r.isClosed ? '#fff1f2' : idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
            <td style="border:1px solid #cbd5e1;padding:6px 8px;white-space:nowrap;font-weight:700;background:${wc.pdfBgHex};color:${wc.pdfTextHex};">${escapeHtml(r.dayLabel)}${r.isClosed ? ' (ปิด)' : ''}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${r.isClosed ? '<span style="color:#94a3b8;">—</span>' : formatNumOrDash(r.netSupplyKg)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;vertical-align:middle;">
              <div>${formatCumCell(r.cumulativeKg)}</div>
              ${provHtml}
            </td>
            <td style="border:1px solid #cbd5e1;padding:6px 9px;line-height:1.35;">${custText}</td>
            <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;white-space:nowrap;">${dailyNetText}</td>
          </tr>
        `;
      })
      .join('');

    return `
      <div style="flex:1;min-width:0;border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;background:#ffffff;">
        <div style="background:#f1f5f9;padding:7px 10px;font-size:12px;font-weight:700;color:#0f172a;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #cbd5e1;">
          <span>${escapeHtml(shiftTitle)}</span>
          <span style="font-size:11.5px;font-weight:600;color:#475569;">ปลายสัปดาห์: ${formatCumCell(endCum)} กก.</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <thead>
            <tr style="background:#1e293b;color:#ffffff;">
              <th style="border:1px solid #334155;padding:5px 8px;text-align:left;width:82px;">วัน</th>
              <th style="border:1px solid #334155;padding:5px 8px;text-align:right;width:66px;">มีสุทธิ</th>
              <th style="border:1px solid #334155;padding:5px 8px;text-align:right;width:96px;">เหลือสะสม</th>
              <th style="border:1px solid #334155;padding:5px 9px;text-align:left;">ลูกค้าที่เข้ารับ (กก.)</th>
              <th style="border:1px solid #334155;padding:5px 8px;text-align:right;width:58px;">ท้ายกะ</th>
            </tr>
          </thead>
          <tbody>${bodyHtml}</tbody>
          <tfoot>
            <tr style="background:#f8fafc;font-weight:700;color:#0f172a;">
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">รวมสัปดาห์</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${weekNet.toLocaleString()}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${formatCumCell(endCum)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 9px;text-align:right;">จองรวม ${weekRes.toLocaleString()} กก.</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${formatCumCell(endCum)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  };

  data.productExcelTables.forEach((pt, idx) => {
    const sectionHeader =
      idx === 0
        ? `<div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:8px;">
             3. ตารางรายวัน กะ A คู่ กะ B (อา.–ส.) แยกตามสินค้า
           </div>`
        : '';

    const productBlock = createBlockEl(
      `
      <div>
        ${sectionHeader}
        <div style="font-size:13px;font-weight:700;color:#991b1b;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
          <span>สินค้า: ${escapeHtml(pt.product)}</span>
          <span style="font-size:11.5px;color:#475569;font-weight:600;">
            จองรวม ${(pt.shiftAWeekReserved + pt.shiftBWeekReserved).toLocaleString()} กก. (กะ A ${pt.shiftAWeekReserved.toLocaleString()} · กะ B ${pt.shiftBWeekReserved.toLocaleString()})
          </span>
        </div>
        <div style="display:flex;gap:12px;align-items:flex-start;">
          ${renderShiftMiniTable(
            'กะ A · รอบเช้า (06:00–15:40)',
            pt.shiftARows,
            pt.shiftAWeekNetSupply,
            pt.shiftAWeekReserved,
            pt.shiftAEndCumulative
          )}
          ${renderShiftMiniTable(
            'กะ B · รอบค่ำ (20:00–04:00)',
            pt.shiftBRows,
            pt.shiftBWeekNetSupply,
            pt.shiftBWeekReserved,
            pt.shiftBEndCumulative
          )}
        </div>
      </div>
      `,
      widthPx
    );
    blocks.push(productBlock);
  });

  blocks.forEach((b) => host.appendChild(b));
  document.body.appendChild(host);
  try {
    await exportBlocksToPdf(blocks, `สรุปรวมส่งฝ่ายผลิต-${data.weekRangeLabel}.pdf`, {
      orientation: 'landscape',
      marginMm: 8,
      gapMm: 5,
      forcePageBreakBeforeBlock: (idx) => idx === firstDailyTableBlockIdx,
    });
  } finally {
    document.body.removeChild(host);
  }
}
