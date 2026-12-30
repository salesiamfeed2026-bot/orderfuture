import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  PAYMENT_CARD_IMAGE_URL,
  buildConfirmLineText,
  buildInvoiceLineText,
  calculateInvoiceTotals,
  createInvoiceItemId,
  formatBaht,
  formatThaiDateLabel,
  numberToThaiBahtText,
  readCompanyPaymentInfo,
  readInvoices,
  writeInvoices,
  type InvoiceLineItem,
  type InvoiceRecord,
} from '../utils/invoiceStore';
import { exportElementToPdf, exportElementToPng } from '../utils/pdfExport';
import { CuteChickenSprite } from './CuteChickenSprite';
import { CuteIcon } from './CuteIcons';

const PICKUP_PRESETS = [
  'วันนี้ รอบบ่าย (13:00–17:00 น.)',
  'วันนี้ เย็น (หลัง 17:00 น.)',
  'พรุ่งนี้เช้า (กะ A)',
  'พรุ่งนี้ดึก (กะ B)',
];

const PLACEHOLDER_ITEM_LABEL = 'สินค้าของเหลือ (รวมตามบิล)';

interface SurplusConfirmInvoiceModalProps {
  invoice: InvoiceRecord | null;
  approved: boolean;
  initialMode?: 'confirm' | 'invoice';
  productSuggestions?: string[];
  onClose: () => void;
  onOpenFullInvoice: () => void;
  onInvoiceUpdated?: (updated: InvoiceRecord) => void;
  onToast: (msg: string) => void;
}

export const SurplusConfirmInvoiceModal: React.FC<SurplusConfirmInvoiceModalProps> = ({
  invoice,
  approved,
  initialMode = 'confirm',
  productSuggestions = [],
  onClose,
  onOpenFullInvoice,
  onInvoiceUpdated,
  onToast,
}) => {
  const [docMode, setDocMode] = useState<'confirm' | 'invoice'>('confirm');
  const [draftItems, setDraftItems] = useState<InvoiceLineItem[]>([]);
  const [draftPickupWindow, setDraftPickupWindow] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!invoice) return;
    setDraftItems(invoice.items.map((it) => ({ ...it })));
    setDraftPickupWindow(invoice.pickupWindow || '');
    setIsDirty(false);
    const needsFill =
      !invoice.pickupWindow?.trim() ||
      invoice.items.some((it) => it.description.includes(PLACEHOLDER_ITEM_LABEL));
    setShowEditor(needsFill);
    setDocMode(initialMode);
  }, [invoice?.id, initialMode]);

  const paymentInfo = useMemo(() => readCompanyPaymentInfo(), [invoice?.id]);

  const effectiveInvoice = useMemo<InvoiceRecord | null>(() => {
    if (!invoice) return null;
    return {
      ...invoice,
      pickupWindow: draftPickupWindow.trim() || undefined,
      items: draftItems.length > 0 ? draftItems : invoice.items,
    };
  }, [invoice, draftItems, draftPickupWindow]);

  const totals = useMemo(
    () =>
      effectiveInvoice
        ? calculateInvoiceTotals(
            effectiveInvoice.items,
            effectiveInvoice.discountBaht,
            effectiveInvoice.vatMode
          )
        : null,
    [effectiveInvoice]
  );

  if (!invoice || !effectiveInvoice || !totals) return null;

  const isConfirmView = docMode === 'confirm';
  const hasPlaceholderName = draftItems.some((it) =>
    it.description.includes(PLACEHOLDER_ITEM_LABEL)
  );

  const persistEdits = (silent = false): InvoiceRecord => {
    const nowIso = new Date().toISOString();
    const cleanedItems = draftItems
      .map((it) => ({
        ...it,
        description: it.description.trim() || 'สินค้าไก่สด',
        qtyKg: Math.max(0, Number(it.qtyKg) || 0),
        unitPrice: Math.max(0, Number(it.unitPrice) || 0),
      }))
      .filter((it) => it.qtyKg > 0 || it.description);

    const updated: InvoiceRecord = {
      ...invoice,
      pickupWindow: draftPickupWindow.trim() || undefined,
      items: cleanedItems.length > 0 ? cleanedItems : invoice.items,
      updatedAt: nowIso,
    };

    const existing = readInvoices();
    const found = existing.some((r) => r.id === updated.id);
    if (found) {
      writeInvoices(existing.map((r) => (r.id === updated.id ? updated : r)));
    } else if (approved) {
      writeInvoices([updated, ...existing]);
    }
    setIsDirty(false);
    onInvoiceUpdated?.(updated);
    if (!silent) {
      onToast('บันทึกรายละเอียดชื่อสินค้าและเวลารับสินค้าเรียบร้อยแล้ว!');
    }
    return updated;
  };

  const updateRow = (id: string, patch: Partial<InvoiceLineItem>) => {
    setDraftItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    setIsDirty(true);
  };

  const addRow = () => {
    setDraftItems((prev) => [
      ...prev,
      {
        id: createInvoiceItemId(),
        description: '',
        shiftNote: 'ของเหลือรายวัน',
        qtyKg: 0,
        unitPrice: 0,
      },
    ]);
    setIsDirty(true);
  };

  const removeRow = (id: string) => {
    setDraftItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev));
    setIsDirty(true);
  };

  const handleDownloadPng = async () => {
    if (!cardRef.current) return;
    const latest = isDirty ? persistEdits(true) : effectiveInvoice;
    setIsExportingPng(true);
    try {
      const prefix = isConfirmView ? 'ใบคอนเฟิร์ม' : 'ใบแจ้งหนี้';
      await exportElementToPng(
        cardRef.current,
        `${prefix}-${latest.customerName}-${latest.invoiceNo}.png`
      );
      onToast(
        isConfirmView
          ? 'บันทึกรูปใบคอนเฟิร์มลูกค้าส่ง LINE เรียบร้อย'
          : 'บันทึกรูปใบแจ้งหนี้ (โอนเงิน) ส่ง LINE เรียบร้อย'
      );
    } catch {
      onToast('สร้างรูปภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!cardRef.current) return;
    const latest = isDirty ? persistEdits(true) : effectiveInvoice;
    setIsExportingPdf(true);
    try {
      const prefix = isConfirmView ? 'ใบคอนเฟิร์ม' : 'ใบแจ้งหนี้';
      await exportElementToPdf(
        cardRef.current,
        `${prefix}-${latest.customerName}-${latest.invoiceNo}.pdf`,
        { orientation: 'portrait' }
      );
      onToast(`ดาวน์โหลด PDF ${prefix} เรียบร้อย`);
    } catch {
      onToast('สร้าง PDF ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleCopyLineText = async () => {
    const latest = isDirty ? persistEdits(true) : effectiveInvoice;
    const text = isConfirmView
      ? buildConfirmLineText(latest, paymentInfo)
      : buildInvoiceLineText(latest, paymentInfo);
    try {
      await navigator.clipboard.writeText(text);
      onToast(
        isConfirmView
          ? 'คัดลอกข้อความใบคอนเฟิร์มลูกค้าแล้ว!'
          : 'คัดลอกข้อความใบแจ้งหนี้พร้อมเลขบัญชีแล้ว!'
      );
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
            isConfirmView
              ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-400'
              : 'bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400'
          }`}
        />

        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 border-b border-white/60 dark:border-white/15">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-md shrink-0 ${
                isConfirmView
                  ? 'bg-gradient-to-br from-emerald-400 to-teal-500'
                  : 'bg-gradient-to-br from-rose-500 to-amber-500'
              }`}
            >
              <CuteChickenSprite variant={isConfirmView ? 'confirm' : 'surplus'} size={28} active />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[17px] sm:text-[19px] font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                {approved
                  ? `เอกสารลูกค้า: ${invoice.customerName}`
                  : `ตัวอย่างเอกสาร (${invoice.customerName})`}
              </h2>
              <p className="font-label text-[12px] text-slate-600 dark:text-slate-300 truncate">
                แยกชัดเจน 2 ใบ: กดสลับระหว่าง ใบคอนเฟิร์มลูกค้า กับ ใบแจ้งหนี้ (โอนเงิน)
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

        <div className="p-4 sm:p-6 flex flex-col gap-3.5">
          {/* Document Mode Switcher: Separate Confirm vs Invoice */}
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-white/75 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setDocMode('confirm')}
              className={`h-11 px-3 rounded-xl font-label text-[13px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                isConfirmView
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>1. ใบคอนเฟิร์มลูกค้า</span>
            </button>
            <button
              type="button"
              onClick={() => setDocMode('invoice')}
              className={`h-11 px-3 rounded-xl font-label text-[13px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                !isConfirmView
                  ? 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-md'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>2. ใบแจ้งหนี้ (โอนเงิน)</span>
            </button>
          </div>

          {/* Inline Editor Toggle Banner */}
          <div className="rounded-2xl bg-amber-50/95 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-600/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowEditor((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="font-label text-[12.5px] font-extrabold text-amber-900 dark:text-amber-200">
                {hasPlaceholderName || !draftPickupWindow.trim()
                  ? '⚠ กรุณาระบุชื่อสินค้า / ช่วงเวลารับสินค้าก่อนส่งลูกค้า'
                  : '✎ แก้ไขชื่อสินค้า / ช่วงเวลารับสินค้า / จำนวน'}
              </div>
              <span className="font-label text-[11.5px] font-bold text-amber-800 dark:text-amber-300 shrink-0">
                {showEditor ? 'ซ่อน' : 'แก้ไข'}
              </span>
            </button>

            {showEditor && (
              <div className="px-3.5 pb-3.5 pt-1 flex flex-col gap-3 border-t border-amber-200/80 dark:border-amber-700/50">
                {/* Pickup Window */}
                <div className="flex flex-col gap-1.5">
                  <label className="font-label text-[12px] font-bold text-slate-800 dark:text-slate-100">
                    ช่วงเวลารับสินค้า
                  </label>
                  <input
                    type="text"
                    value={draftPickupWindow}
                    onChange={(e) => {
                      setDraftPickupWindow(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="เช่น วันนี้ 29 ธ.ค. รอบบ่าย / พรุ่งนี้เช้า 06:00 น."
                    className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-slate-600 text-[13px] text-slate-900 dark:text-white"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {PICKUP_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setDraftPickupWindow(preset);
                          setIsDirty(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-300/90 dark:border-slate-600 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-amber-100 cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Editable Line Items */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-[12px] font-bold text-slate-800 dark:text-slate-100">
                      รายการสินค้า
                    </span>
                    <button
                      type="button"
                      onClick={addRow}
                      className="text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300 underline cursor-pointer"
                    >
                      + เพิ่มรายการสินค้า
                    </button>
                  </div>
                  <datalist id="sf-surplus-product-list">
                    {productSuggestions.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                  {draftItems.map((it) => (
                    <div
                      key={it.id}
                      className="grid grid-cols-12 gap-1.5 items-center bg-white/80 dark:bg-slate-900/60 p-2 rounded-xl border border-amber-200 dark:border-slate-700"
                    >
                      <input
                        type="text"
                        list="sf-surplus-product-list"
                        value={it.description}
                        onChange={(e) => updateRow(it.id, { description: e.target.value })}
                        placeholder="ชื่อสินค้า เช่น น่องติดสะโพก"
                        className="col-span-12 sm:col-span-5 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-[12.5px] text-slate-900 dark:text-white"
                      />
                      <input
                        type="number"
                        value={it.qtyKg || ''}
                        onChange={(e) => updateRow(it.id, { qtyKg: Number(e.target.value) })}
                        placeholder="กก."
                        className="col-span-5 sm:col-span-3 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-[12.5px] font-mono text-right text-slate-900 dark:text-white"
                      />
                      <input
                        type="number"
                        value={it.unitPrice || ''}
                        onChange={(e) => updateRow(it.id, { unitPrice: Number(e.target.value) })}
                        placeholder="บ./กก."
                        className="col-span-5 sm:col-span-3 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-[12.5px] font-mono text-right text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => removeRow(it.id)}
                        disabled={draftItems.length <= 1}
                        className="col-span-2 sm:col-span-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                        aria-label="ลบรายการ"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => persistEdits(false)}
                    className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-label text-[12px] font-bold cursor-pointer shadow-sm"
                  >
                    {isDirty ? 'บันทึกการแก้ไข *' : '✓ บันทึกเรียบร้อย'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Primary Share Action Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              disabled={isExportingPng}
              onClick={() => void handleDownloadPng()}
              className="h-11 px-3 rounded-2xl cta-emerald-gradient text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50 whitespace-nowrap"
            >
              <CuteIcon name={isExportingPng ? 'hourglass' : 'image'} size={17} />
              <span>
                {isExportingPng
                  ? 'กำลังสร้าง...'
                  : isConfirmView
                    ? 'รูปใบคอนเฟิร์ม'
                    : 'รูปใบแจ้งหนี้'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyLineText()}
              className="h-11 px-3 rounded-2xl cta-sky-gradient text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md whitespace-nowrap"
            >
              <CuteIcon name="copy" size={17} />
              <span>{isConfirmView ? 'คัดลอกคอนเฟิร์ม' : 'คัดลอกแจ้งหนี้'}</span>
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

          {/* Crisp Pure White Shareable Document Card */}
          <div
            ref={cardRef}
            className="bg-white text-slate-900 rounded-2xl border-2 border-slate-200 shadow-lg overflow-hidden"
          >
            <div
              className={`h-2.5 w-full ${
                isConfirmView
                  ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-400'
                  : 'bg-gradient-to-r from-rose-600 via-orange-500 to-amber-400'
              }`}
            />
            <div className="p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-wrap justify-between items-start gap-3 border-b-2 border-slate-200 pb-3.5">
                <div>
                  <div
                    className={`text-[11.5px] font-bold ${
                      isConfirmView ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {paymentInfo.companyName}
                  </div>
                  <div className="font-display text-[21px] font-extrabold text-slate-900 leading-tight mt-0.5">
                    {isConfirmView ? 'ใบคอนเฟิร์มคำสั่งซื้อ' : 'ใบแจ้งหนี้ (สำหรับโอนเงิน)'}
                  </div>
                  <div className="text-[14px] font-bold text-slate-800 mt-1">
                    ลูกค้า: {effectiveInvoice.customerName}
                  </div>
                  <div className="text-[12.5px] font-bold text-sky-700 mt-1">
                    ช่วงเวลารับสินค้า: {effectiveInvoice.pickupWindow || 'ยังไม่ระบุ (กดแก้ไขด้านบน)'}
                  </div>
                </div>
                <div className="text-right text-[12px] text-slate-600 shrink-0">
                  <div className="font-mono font-bold text-slate-900">
                    {effectiveInvoice.invoiceNo}
                  </div>
                  <div>วันที่ {formatThaiDateLabel(effectiveInvoice.issueDate)}</div>
                  {!isConfirmView && (
                    <div className="text-rose-600 font-bold">
                      ครบกำหนด {formatThaiDateLabel(effectiveInvoice.dueDate)}
                    </div>
                  )}
                  <span
                    className={`inline-block mt-1.5 px-2.5 py-0.5 rounded-full border-2 font-label text-[11px] font-extrabold ${
                      isConfirmView
                        ? 'border-emerald-600 text-emerald-700 bg-emerald-50'
                        : approved
                          ? 'border-rose-500 text-rose-700 bg-rose-50'
                          : 'border-amber-500 text-amber-700 bg-amber-50'
                    }`}
                  >
                    {isConfirmView
                      ? 'ยืนยันคำสั่งซื้อแล้ว'
                      : approved
                        ? 'รอโอนชำระเงิน'
                        : 'รอยืนยันยอด / รอโอน'}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-300">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className={isConfirmView ? 'bg-emerald-900 text-white' : 'bg-slate-900 text-white'}>
                      <th className="py-2.5 px-2.5 text-center w-9 font-bold">#</th>
                      <th className="py-2.5 px-3 text-left font-bold">รายการสินค้า</th>
                      <th className="py-2.5 px-2.5 text-right w-24 font-bold">จำนวน (กก.)</th>
                      <th className="py-2.5 px-2.5 text-right w-24 font-bold">ราคา/กก.</th>
                      <th className="py-2.5 px-3 text-right w-28 font-bold">รวมเป็นเงิน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {effectiveInvoice.items.map((item, idx) => {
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
                            <div className="font-bold text-slate-900">
                              {item.description || '-'}
                            </div>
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

              <div
                className={`flex flex-wrap justify-between items-center gap-3 rounded-xl border px-4 py-3 ${
                  isConfirmView
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-rose-50 border-rose-200'
                }`}
              >
                <div>
                  <div
                    className={`text-[11.5px] font-bold ${
                      isConfirmView ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    รวมน้ำหนัก {totals.totalKg.toLocaleString('th-TH')} กก. ·{' '}
                    {isConfirmView ? 'มูลค่ารวมคำสั่งซื้อ' : 'ยอดโอนสุทธิ'}
                  </div>
                  <div className="text-[12.5px] font-bold text-slate-800 mt-0.5">
                    ({numberToThaiBahtText(totals.grandTotal)})
                  </div>
                </div>
                <div
                  className={`font-mono text-[24px] font-extrabold tabular-nums ${
                    isConfirmView ? 'text-emerald-800' : 'text-rose-700'
                  }`}
                >
                  {formatBaht(totals.grandTotal)} บาท
                </div>
              </div>

              {isConfirmView ? (
                <div className="rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-[12.5px] text-slate-700">
                  <div className="font-bold text-sky-900">
                    หมายเหตุการยืนยันคำสั่งซื้อ
                  </div>
                  <div className="mt-0.5">
                    กรุณาตรวจสอบรายการสินค้า จำนวน และช่วงเวลารับสินค้า หากข้อมูลถูกต้องสามารถแจ้งยืนยันในแชทได้ทันที
                  </div>
                  <div className="mt-1 text-[11.5px] text-slate-500">
                    *เอกสารนี้เป็นใบคอนเฟิร์มคำสั่งซื้อ (กดแท็บ &ldquo;2. ใบแจ้งหนี้ (โอนเงิน)&rdquo; เพื่อส่งเลขบัญชีรับโอน)
                  </div>
                </div>
              ) : (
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
              )}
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
