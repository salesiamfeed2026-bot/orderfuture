export type InvoiceStatus = 'รอโอน' | 'โอนแล้ว' | 'ยกเลิก';
export type InvoiceVatMode = 'none' | 'exclude' | 'include';

export interface InvoiceLineItem {
  id: string;
  description: string;
  shiftNote?: string;
  qtyKg: number;
  unitPrice: number;
  isAnnouncedFallback?: boolean;
}

export interface InvoiceRecord {
  id: string;
  invoiceNo: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  customerTaxId?: string;
  weekStartDate?: string;
  pickupWindow?: string;
  items: InvoiceLineItem[];
  discountBaht: number;
  vatMode: InvoiceVatMode;
  note: string;
  status: InvoiceStatus;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyPaymentInfo {
  companyName: string;
  branchName: string;
  address: string;
  taxId: string;
  phone: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  promptPayId: string;
  defaultNote: string;
}

export interface InvoiceTotals {
  subtotal: number;
  discount: number;
  afterDiscount: number;
  vatAmount: number;
  grandTotal: number;
  totalKg: number;
}

const INVOICES_STORAGE_KEY = 'siam_poultry_invoices_v1';
const PAYMENT_INFO_STORAGE_KEY = 'siam_poultry_invoice_payment_v1';

export const PAYMENT_CARD_IMAGE_URL =
  '/assets/aistudio/24777aa33ec1106ea9c127f2c017c75d69402eda_temp_tl_7d6c4bb4.jpg';

export const THAI_BANKS = [
  'ธนาคารกสิกรไทย (ออมทรัพย์)',
  'ธนาคารกสิกรไทย (KBANK)',
  'ธนาคารไทยพาณิชย์ (SCB)',
  'ธนาคารกรุงเทพ (BBL)',
  'ธนาคารกรุงไทย (KTB)',
  'ธนาคารกรุงศรีอยุธยา (BAY)',
  'ธนาคารทหารไทยธนชาต (ttb)',
  'ธนาคารออมสิน (GSB)',
  'ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร (ธ.ก.ส.)',
] as const;

export const DEFAULT_COMPANY_PAYMENT_INFO: CompanyPaymentInfo = {
  companyName: 'บริษัท สยามฟีดแอนด์ฟู้ด จำกัด',
  branchName: 'สำนักงานใหญ่',
  address: '',
  taxId: '',
  phone: '',
  bankName: 'ธนาคารกสิกรไทย (ออมทรัพย์)',
  accountName: 'บริษัท สยามฟีดแอนด์ฟู้ด จำกัด',
  accountNumber: '038-153-1341',
  promptPayId: '',
  defaultNote: 'หลังการโอนเงินชำระสินค้า กรุณาแจ้งการชำระ โดยส่งเข้ากลุ่มไลน์',
};

export function createInvoiceId(): string {
  return `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createInvoiceItemId(): string {
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatThaiDateLabel(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function generateNextInvoiceNo(existing: InvoiceRecord[], issueDateIso?: string): string {
  const dateIso = issueDateIso || getTodayIso();
  const compact = dateIso.replace(/-/g, '');
  const prefix = `INV-${compact}-`;
  let maxSeq = 0;
  existing.forEach((inv) => {
    if (inv.invoiceNo && inv.invoiceNo.startsWith(prefix)) {
      const tail = Number(inv.invoiceNo.slice(prefix.length));
      if (Number.isFinite(tail) && tail > maxSeq) maxSeq = tail;
    }
  });
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function calculateInvoiceTotals(
  items: InvoiceLineItem[],
  discountBaht: number,
  vatMode: InvoiceVatMode
): InvoiceTotals {
  const totalKg = items.reduce((sum, item) => sum + (Number(item.qtyKg) || 0), 0);
  const rawSubtotal = items.reduce(
    (sum, item) => sum + (Number(item.qtyKg) || 0) * (Number(item.unitPrice) || 0),
    0
  );
  const subtotal = Math.round(rawSubtotal * 100) / 100;
  const discount = Math.max(0, Math.min(subtotal, Number(discountBaht) || 0));
  const afterDiscount = Math.round((subtotal - discount) * 100) / 100;

  if (vatMode === 'exclude') {
    const vatAmount = Math.round(afterDiscount * 0.07 * 100) / 100;
    const grandTotal = Math.round((afterDiscount + vatAmount) * 100) / 100;
    return { subtotal, discount, afterDiscount, vatAmount, grandTotal, totalKg };
  }
  if (vatMode === 'include') {
    const vatAmount = Math.round((afterDiscount - afterDiscount / 1.07) * 100) / 100;
    return {
      subtotal,
      discount,
      afterDiscount,
      vatAmount,
      grandTotal: afterDiscount,
      totalKg,
    };
  }
  return {
    subtotal,
    discount,
    afterDiscount,
    vatAmount: 0,
    grandTotal: afterDiscount,
    totalKg,
  };
}

/**
 * Convert numeric amount (e.g. 12345.50) to Thai Baht text (e.g. หนึ่งหมื่นสองพันสามร้อยสี่สิบห้าบาทห้าสิบสตางค์).
 */
export function numberToThaiBahtText(amount: number): string {
  const num = Number(amount);
  if (!Number.isFinite(num) || num === 0) return 'ศูนย์บาทถ้วน';
  const negative = num < 0;
  const abs = Math.abs(num);
  const fixed = abs.toFixed(2);
  const [intPartStr, decPartStr] = fixed.split('.');

  const digits = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const units = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];

  const readGroup = (str: string): string => {
    let result = '';
    const len = str.length;
    for (let i = 0; i < len; i++) {
      const n = Number(str[i]);
      const pos = len - i - 1;
      if (n === 0) continue;
      if (pos === 0 && n === 1 && len > 1 && str !== '1') {
        result += 'เอ็ด';
      } else if (pos === 1 && n === 2) {
        result += 'ยี่สิบ';
      } else if (pos === 1 && n === 1) {
        result += 'สิบ';
      } else {
        result += digits[n] + units[pos];
      }
    }
    return result;
  };

  const readInteger = (str: string): string => {
    const clean = str.replace(/^0+/, '');
    if (!clean) return 'ศูนย์';
    const chunks: string[] = [];
    for (let i = clean.length; i > 0; i -= 6) {
      chunks.unshift(clean.slice(Math.max(0, i - 6), i));
    }
    return chunks
      .map((chunk, idx) => {
        const read = readGroup(chunk);
        if (!read && idx < chunks.length - 1) return 'ล้าน';
        return read + (idx < chunks.length - 1 ? 'ล้าน' : '');
      })
      .join('');
  };

  const bahtText = `${readInteger(intPartStr)}บาท`;
  const satangVal = Number(decPartStr);
  const satangText = satangVal === 0 ? 'ถ้วน' : `${readGroup(decPartStr)}สตางค์`;
  return `${negative ? 'ลบ' : ''}${bahtText}${satangText}`;
}

export function formatBaht(val: number): string {
  const num = Number(val) || 0;
  const hasDec = Math.abs(num - Math.round(num)) > 0.001;
  return num.toLocaleString('th-TH', {
    minimumFractionDigits: hasDec ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

export function readInvoices(): InvoiceRecord[] {
  try {
    const raw = localStorage.getItem(INVOICES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as InvoiceRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeInvoices(list: InvoiceRecord[]): void {
  try {
    localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function readCompanyPaymentInfo(): CompanyPaymentInfo {
  try {
    const raw = localStorage.getItem(PAYMENT_INFO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_COMPANY_PAYMENT_INFO };
    const parsed = JSON.parse(raw) as Partial<CompanyPaymentInfo>;
    return {
      companyName: parsed.companyName?.trim() || DEFAULT_COMPANY_PAYMENT_INFO.companyName,
      branchName: parsed.branchName ?? DEFAULT_COMPANY_PAYMENT_INFO.branchName,
      address: parsed.address ?? '',
      taxId: parsed.taxId ?? '',
      phone: parsed.phone ?? '',
      bankName: parsed.bankName?.trim() || DEFAULT_COMPANY_PAYMENT_INFO.bankName,
      accountName: parsed.accountName?.trim() || DEFAULT_COMPANY_PAYMENT_INFO.accountName,
      accountNumber: parsed.accountNumber?.trim() || DEFAULT_COMPANY_PAYMENT_INFO.accountNumber,
      promptPayId: parsed.promptPayId ?? '',
      defaultNote: parsed.defaultNote?.trim() || DEFAULT_COMPANY_PAYMENT_INFO.defaultNote,
    };
  } catch {
    return { ...DEFAULT_COMPANY_PAYMENT_INFO };
  }
}

export function writeCompanyPaymentInfo(info: CompanyPaymentInfo): void {
  try {
    localStorage.setItem(PAYMENT_INFO_STORAGE_KEY, JSON.stringify(info));
  } catch {
    // ignore storage errors
  }
}

export function buildInvoiceLineText(
  invoice: InvoiceRecord,
  payment: CompanyPaymentInfo
): string {
  const totals = calculateInvoiceTotals(invoice.items, invoice.discountBaht, invoice.vatMode);
  const itemLines = invoice.items
    .filter((i) => i.description.trim() || i.qtyKg > 0)
    .map((item, idx) => {
      const lineTotal = (Number(item.qtyKg) || 0) * (Number(item.unitPrice) || 0);
      const shiftSuffix = item.shiftNote ? ` (${item.shiftNote})` : '';
      return `${idx + 1}. ${item.description}${shiftSuffix}\n   ${item.qtyKg.toLocaleString('th-TH')} กก. × ${formatBaht(item.unitPrice)} บ. = ${formatBaht(lineTotal)} บ.`;
    });

  const bankLines: string[] = [];
  if (payment.bankName && payment.accountNumber) {
    bankLines.push(`🏦 ${payment.bankName}`);
    bankLines.push(`   เลขบัญชี: ${payment.accountNumber}`);
    if (payment.accountName) bankLines.push(`   ชื่อบัญชี: ${payment.accountName}`);
  }
  if (payment.promptPayId) {
    bankLines.push(`📱 พร้อมเพย์: ${payment.promptPayId}`);
  }

  return [
    `🧾 ใบแจ้งหนี้ (${invoice.invoiceNo})`,
    `${payment.companyName}${payment.branchName ? ` (${payment.branchName})` : ''}`,
    `ลูกค้า: ${invoice.customerName || '-'}`,
    ...(invoice.pickupWindow ? [`ช่วงเวลารับสินค้า: ${invoice.pickupWindow}`] : []),
    `วันที่ออก: ${formatThaiDateLabel(invoice.issueDate)} | ครบกำหนดโอน: ${formatThaiDateLabel(invoice.dueDate)}`,
    '--------------------',
    ...(itemLines.length > 0 ? itemLines : ['• ยังไม่มีรายการสินค้า']),
    '--------------------',
    `รวมน้ำหนัก: ${totals.totalKg.toLocaleString('th-TH')} กก.`,
    ...(totals.discount > 0 ? [`ส่วนลด: -${formatBaht(totals.discount)} บาท`] : []),
    ...(invoice.vatMode === 'exclude'
      ? [`ภาษีมูลค่าเพิ่ม 7%: ${formatBaht(totals.vatAmount)} บาท`]
      : invoice.vatMode === 'include'
        ? [`(รวมภาษีมูลค่าเพิ่ม 7% แล้ว ${formatBaht(totals.vatAmount)} บาท)`]
        : []),
    `💰 ยอดโอนสุทธิ: ${formatBaht(totals.grandTotal)} บาท`,
    `(${numberToThaiBahtText(totals.grandTotal)})`,
    ...(bankLines.length > 0 ? ['', 'ช่องทางโอนเงิน:', ...bankLines] : []),
    ...(invoice.note ? ['', `หมายเหตุ: ${invoice.note}`] : []),
  ].join('\n');
}

export function buildConfirmLineText(
  invoice: InvoiceRecord,
  payment: CompanyPaymentInfo
): string {
  const totals = calculateInvoiceTotals(invoice.items, invoice.discountBaht, invoice.vatMode);
  const itemLines = invoice.items
    .filter((i) => i.description.trim() || i.qtyKg > 0)
    .map((item, idx) => {
      const lineTotal = (Number(item.qtyKg) || 0) * (Number(item.unitPrice) || 0);
      const shiftSuffix = item.shiftNote ? ` (${item.shiftNote})` : '';
      return `${idx + 1}. ${item.description}${shiftSuffix}\n   ${item.qtyKg.toLocaleString('th-TH')} กก. × ${formatBaht(item.unitPrice)} บ. = ${formatBaht(lineTotal)} บ.`;
    });

  return [
    `✅ ใบคอนเฟิร์มคำสั่งซื้อ`,
    `${payment.companyName}${payment.branchName ? ` (${payment.branchName})` : ''}`,
    `ลูกค้า: ${invoice.customerName || '-'}`,
    `วันที่ยืนยัน: ${formatThaiDateLabel(invoice.issueDate)}`,
    `ช่วงเวลารับสินค้า: ${invoice.pickupWindow || 'รอนัดหมายรับสินค้า'}`,
    '--------------------',
    ...(itemLines.length > 0 ? itemLines : ['• ยังไม่มีรายการสินค้า']),
    '--------------------',
    `รวมน้ำหนัก: ${totals.totalKg.toLocaleString('th-TH')} กก.`,
    `ยอดรวมสุทธิ: ${formatBaht(totals.grandTotal)} บาท`,
    `(${numberToThaiBahtText(totals.grandTotal)})`,
    '',
    'กรุณาตรวจสอบรายการสินค้าและเวลารับสินค้า หากถูกต้องแจ้งยืนยันในแชทได้เลยครับ',
  ].join('\n');
}
