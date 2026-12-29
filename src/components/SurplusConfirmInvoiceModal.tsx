import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  PAYMENT_CARD_IMAGE_URL,
  buildInvoiceLineText,
  calculateInvoiceTotals,
  formatBaht,
  formatThaiDateLabel,
  numberToThaiBahtText,
  readCompanyPaymentInfo,
  type InvoiceRecord,
} from '../utils/invoiceStore';
import { exportElementToPdf, exportElementToPng } from '../utils/pdfExport';
import { CuteChickenSprite } from './CuteChickenSprite';
import { CuteIcon } from './CuteIcons';

interface SurplusConfirmInvoiceModalProps {
  invoice: InvoiceRecord | null;
  approved: boolean;
  onClose: () => void;
  onOpenFullInvoice: () => void;
  onToast: (msg: string) => void;
}

export const SurplusConfirmInvoiceModal: React.FC<SurplusConfirmInvoiceModalProps> = ({
  invoice,
  approved,
  onClose,
  onOpenFullInvoice,
  onToast,
}) => {
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const paymentInfo = useMemo(() => readCompanyPaymentInfo(), [invoice?.id]);

  const totals = useMemo(
    () =>
      invoice
        ? calculateInvoiceTotals(invoice.items, invoice.discountBaht, invoice.vatMode)
        : null,
    [invoice]
  );

  if (!invoice || !totals) return null;

  const handleDownloadPng = async () => {
    if (!cardRef.current) return;
    setIsExportingPng(true);
    try {
      await exportElementToPng(
        cardRef.current,
        `ใบคอนเฟิร์มแจ้งหนี้-${invoice.customerName}-${invoice.invoiceNo}.png`
      );
      onToast('บันทึกรูปใบคอนเฟิร์ม/แจ้งหนี้ส่ง LINE เรียบร้อย');
    } catch {
      onToast('สร้างรูปภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!cardRef.current) return;
    setIsExportingPdf(true);
    try {
      await exportElementToPdf(
        cardRef.current,
        `ใบคอนเฟิร์มแจ้งหนี้-${invoice.customerName}-${invoice.invoiceNo}.pdf`,
        { orientation: 'portrait' }
      );
      onToast('ดาวน์โหลด PDF เรียบร้อย');
    } catch {
      onToast('สร้าง PDF ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleCopyLineText = async () => {
    const text = buildInvoiceLineText(invoice, paymentInfo);
    try {
      await navigator.clipboard.writeText(text);
      onToast('คัดลอกข้อความพร้อมเลขบัญชีส่ง LINE แล้ว!');
    } catch {
      onToast('คัดลอกอัตโนมัติไม่ได้ กรุณาลองอีกครั้ง');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto no-print"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl glass-panel border-2 border-white/90 dark:border-white/25 shadow-2xl"
      >
        <div
          className={`h-2 w-full ${
            approved
              ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-400'
              : 'bg-gradient-to-r from-sky-500 via-cyan-500 to-emerald-400'
          }`}
        />

        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 border-b border-white/60 dark:border-white/15">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-md shrink-0">
              <CuteChickenSprite variant="confirm" size={28} active />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[17px] sm:text-[19px] font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                {approved
                  ? `อนุมัติขายให้ ${invoice.customerName} แล้ว! พร้อมส่งลูกค้า`
                  : `ใบคอนเฟิร์ม / แจ้งหนี้ (${invoice.customerName})`}
              </h2>
              <p className="font-label text-[12px] text-slate-600 dark:text-slate-300 truncate">
                {approved
                  ? 'บันทึกเข้าหน้า "ใบแจ้งหนี้ (โอนเงิน)" ให้อัตโนมัติแล้ว ไม่มีหายแน่นอน'
                  : 'ส่งให้ลูกค้าตรวจยอดและโอนเงินได้เลย (ยังไม่ตัดสต็อก)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="w-9 h-9 rounded-xl bg-white/85 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer shrink-0"
          >
            <CuteIcon name="close" size={18} />
          </button>
        </div>

        <div className="p-4 sm:p-6 flex flex-col gap-4">
          {/* Primary Share Action Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              disabled={isExportingPng}
              onClick={() => void handleDownloadPng()}
              className="h-11 px-3 rounded-2xl cta-emerald-gradient text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50 whitespace-nowrap"
            >
              <CuteIcon name={isExportingPng ? 'hourglass' : 'image'} size={17} />
              <span>{isExportingPng ? 'กำลังสร้าง...' : 'บันทึกรูปส่ง LINE'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyLineText()}
              className="h-11 px-3 rounded-2xl cta-sky-gradient text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md whitespace-nowrap"
            >
              <CuteIcon name="copy" size={17} />
              <span>คัดลอกข้อความ</span>
            </button>
            <button
              type="button"
              disabled={isExportingPdf}
              onClick={() => void handleDownloadPdf()}
              className="h-11 px-3 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50 whitespace-nowrap"
            >
              <CuteIcon name={isExportingPdf ? 'hourglass' : 'pdf'} size={17} />
              <span>{isExportingPdf ? 'กำลังสร้าง...' : 'โหลด PDF'}</span>
            </button>
            <a
              href={PAYMENT_CARD_IMAGE_URL}
              download="ช่องทางชำระเงิน-สยามฟีดแอนด์ฟู้ด-0381531341.jpg"
              className="h-11 px-3 rounded-2xl cta-amber-gradient text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 shadow-md whitespace-nowrap"
            >
              <CuteIcon name="download" size={17} />
              <span>รูปเลขบัญชี</span>
            </a>
          </div>

          {/* Crisp Pure White Shareable Invoice/Confirm Card */}
          <div
            ref={cardRef}
            className="bg-white text-slate-900 rounded-2xl border-2 border-slate-200 shadow-lg overflow-hidden"
          >
            <div className="h-2.5 w-full bg-gradient-to-r from-rose-600 via-orange-500 to-amber-400" />
            <div className="p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-wrap justify-between items-start gap-3 border-b-2 border-slate-200 pb-3.5">
                <div>
                  <div className="text-[11.5px] font-bold text-rose-700">
                    {paymentInfo.companyName}
                  </div>
                  <div className="font-display text-[21px] font-extrabold text-slate-900 leading-tight mt-0.5">
                    ใบคอนเฟิร์มขาย &amp; ใบแจ้งหนี้
                  </div>
                  <div className="text-[14px] font-bold text-slate-800 mt-1">
                    ลูกค้า: {invoice.customerName}
                  </div>
                </div>
                <div className="text-right text-[12px] text-slate-600 shrink-0">
                  <div className="font-mono font-bold text-slate-900">
                    {invoice.invoiceNo}
                  </div>
                  <div>วันที่ {formatThaiDateLabel(invoice.issueDate)}</div>
                  <span
                    className={`inline-block mt-1.5 px-2.5 py-0.5 rounded-full border-2 font-label text-[11px] font-extrabold ${
                      approved
                        ? 'border-emerald-600 text-emerald-700 bg-emerald-50'
                        : 'border-amber-500 text-amber-700 bg-amber-50'
                    }`}
                  >
                    {approved ? 'อนุมัติขายแล้ว · รอโอนเงิน' : 'รอยืนยัน / รอโอนเงิน'}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-300">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="py-2.5 px-2.5 text-center w-9 font-bold">#</th>
                      <th className="py-2.5 px-3 text-left font-bold">รายการสินค้า</th>
                      <th className="py-2.5 px-2.5 text-right w-24 font-bold">จำนวน (กก.)</th>
                      <th className="py-2.5 px-2.5 text-right w-24 font-bold">ราคา/กก.</th>
                      <th className="py-2.5 px-3 text-right w-28 font-bold">รวมเป็นเงิน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, idx) => {
                      const amt = (Number(item.qtyKg) || 0) * (Number(item.unitPrice) || 0);
                      return (
                        <tr
                          key={item.id}
                          className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}
                        >
                          <td className="py-2.5 px-2.5 text-center border-t border-slate-200 text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 border-t border-slate-200">
                            <div className="font-bold text-slate-900">{item.description}</div>
                            {item.shiftNote && (
                              <div className="text-[11px] text-slate-500">{item.shiftNote}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 text-right border-t border-slate-200 font-mono font-semibold tabular-nums">
                            {item.qtyKg.toLocaleString('th-TH')}
                          </td>
                          <td className="py-2.5 px-2.5 text-right border-t border-slate-200 font-mono font-semibold tabular-nums">
                            {formatBaht(item.unitPrice)} บ.
                          </td>
                          <td className="py-2.5 px-3 text-right border-t border-slate-200 font-mono font-bold text-slate-900 tabular-nums">
                            {formatBaht(amt)} บ.
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap justify-between items-center gap-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3">
                <div>
                  <div className="text-[11.5px] font-bold text-rose-700">
                    รวมน้ำหนัก {totals.totalKg.toLocaleString('th-TH')} กก. · ยอดโอนสุทธิ
                  </div>
                  <div className="text-[12.5px] font-bold text-slate-800 mt-0.5">
                    ({numberToThaiBahtText(totals.grandTotal)})
                  </div>
                </div>
                <div className="font-mono text-[24px] font-extrabold text-rose-700 tabular-nums">
                  {formatBaht(totals.grandTotal)} บาท
                </div>
              </div>

              <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50/80 p-4 text-[13px]">
                <div className="font-extrabold text-emerald-900">
                  ช่องทางโอนเงินชำระค่าสินค้า ({paymentInfo.bankName})
                </div>
                <div className="font-mono text-[20px] font-extrabold text-emerald-800 tracking-wide mt-0.5 tabular-nums">
                  {paymentInfo.accountNumber}
                </div>
                <div className="font-bold text-slate-800">
                  ชื่อบัญชี: {paymentInfo.accountName}
                </div>
                <div className="text-[12px] text-slate-600 mt-1">
                  *{paymentInfo.defaultNote}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenFullInvoice}
              className="h-10 px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 font-label text-[12.5px] font-bold cursor-pointer"
            >
              เปิดดูในหน้าใบแจ้งหนี้ (แก้ไข / VAT / ประวัติ)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-5 rounded-xl cta-violet-gradient text-white font-label text-[12.5px] font-bold cursor-pointer"
            >
              เสร็จสิ้น
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
