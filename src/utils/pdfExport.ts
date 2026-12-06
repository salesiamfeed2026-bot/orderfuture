import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';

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
  fileName: string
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
    orientation: 'portrait',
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
  pickupDateLabel: string;
  pickupWindowLabel: string;
  product: string;
  kg: number;
  price: number;
  total: number;
  status: string;
  paid: boolean;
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
          .map(
            (r, idx) => `
              <tr style="background:${idx % 2 === 1 ? '#f9fafb' : '#ffffff'};">
                <td style="border:1px solid #d1d5db;padding:6px 8px;">${idx + 1}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;font-weight:600;">${escapeHtml(r.pickupDateLabel)}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(r.pickupWindowLabel)}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;font-weight:600;">${escapeHtml(r.product)}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${r.kg.toLocaleString()}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${r.price}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;font-weight:600;">${r.total.toLocaleString()}</td>
                <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:center;font-size:11px;">${escapeHtml(r.status)} • ${r.paid ? 'ชำระแล้ว' : 'รอชำระ'}</td>
              </tr>
            `
          )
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
