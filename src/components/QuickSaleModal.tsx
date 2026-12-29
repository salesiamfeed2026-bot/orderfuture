import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  DAYS_FULL,
  SALE_DAY_ORDER,
  SHIFTS_14,
  formatSaleDayNumMonth,
  useAppStore,
} from '../store/useAppStore';
import type { ShiftCode } from '../types';
import {
  PAYMENT_CARD_IMAGE_URL,
  buildInvoiceLineText,
  calculateInvoiceTotals,
  createInvoiceId,
  createInvoiceItemId,
  formatBaht,
  formatThaiDateLabel,
  generateNextInvoiceNo,
  getTodayIso,
  numberToThaiBahtText,
  readCompanyPaymentInfo,
  readInvoices,
  writeInvoices,
  type InvoiceRecord,
} from '../utils/invoiceStore';
import { exportElementToPng } from '../utils/pdfExport';
import { getWeekdayColor } from '../utils/weekdayColors';
import { CuteChickenSprite } from './CuteChickenSprite';
import { CuteIcon } from './CuteIcons';

interface QuickRow {
  id: string;
  dayIndex: number;
  shiftCode: ShiftCode;
  product: string;
  kg: string;
  price: string;
  useAnnouncedPrice: boolean;
}

interface QuickSaleModalProps {
  open: boolean;
  onClose: () => void;
  defaultCustomer?: string;
}

function makeQuickRow(dayIndex: number, defaultProduct: string, defaultPrice: number): QuickRow {
  return {
    id: `qr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    dayIndex,
    shiftCode: 'A',
    product: defaultProduct,
    kg: '',
    price: defaultPrice > 0 ? String(defaultPrice) : '',
    useAnnouncedPrice: defaultPrice <= 0,
  };
}

export const QuickSaleModal: React.FC<QuickSaleModalProps> = ({
  open,
  onClose,
  defaultCustomer = '',
}) => {
  const {
    state,
    addReservation,
    setSelectedConfirmCustomer,
    setScreen,
    showToast,
  } = useAppStore();

  const todayIdx = new Date().getDay();
  const initialDay = (SALE_DAY_ORDER as readonly number[]).includes(todayIdx) ? todayIdx : 1;
  const firstProduct = state.products[0] || 'อก';
  const firstPrice = Number(state.announcedPrices[firstProduct]) || 0;

  const [step, setStep] = useState<'form' | 'done'>('form');
  const [customerName, setCustomerName] = useState(defaultCustomer);
  const [rows, setRows] = useState<QuickRow[]>(() => [
    makeQuickRow(initialDay, firstProduct, firstPrice),
  ]);
  const [createdInvoice, setCreatedInvoice] = useState<InvoiceRecord | null>(null);
  const [isExportingPng, setIsExportingPng] = useState(false);

  const shareCardRef = useRef<HTMLDivElement | null>(null);
  const paymentInfo = useMemo(() => readCompanyPaymentInfo(), [open]);

  const existingCustomerNames = useMemo(() => {
    const set = new Set<string>();
    state.reservations.forEach((r) => {
      const n = r.customer.trim();
      if (n) set.add(n);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [state.reservations]);

  const liveSummary = useMemo(() => {
    let totalKg = 0;
    let totalBaht = 0;
    let hasAnnounced = false;
    rows.forEach((r) => {
      const kg = Number(r.kg) || 0;
      const fallback = Number(state.announcedPrices[r.product]) || 0;
      const p = r.useAnnouncedPrice ? fallback : Number(r.price) || 0;
      totalKg += kg;
      totalBaht += kg * p;
      if (r.useAnnouncedPrice) hasAnnounced = true;
    });
    return { totalKg, totalBaht: Math.round(totalBaht), hasAnnounced };
  }, [rows, state.announcedPrices]);

  if (!open) return null;

  const handleUpdateRow = (id: string, patch: Partial<QuickRow>) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, ...patch };
        if (patch.product && patch.price === undefined) {
          const ann = Number(state.announcedPrices[patch.product]) || 0;
          if (ann > 0 && !next.useAnnouncedPrice) {
            next.price = String(ann);
          }
        }
        return next;
      })
    );
  };

  const handleAddRow = () => {
    const last = rows[rows.length - 1];
    const prod = last?.product || firstProduct;
    const price = Number(state.announcedPrices[prod]) || 0;
    setRows((prev) => [...prev, makeQuickRow(last?.dayIndex ?? initialDay, prod, price)]);
  };

  const handleRemoveRow = (id: string) => {
    setRows((prev) =>
      prev.length > 1 ? prev.filter((r) => r.id !== id) : prev
    );
  };

  const handleSaveAndBuildCard = () => {
    const cleanCustomer = customerName.trim();
    if (!cleanCustomer) {
      showToast('กรุณาพิมพ์หรือเลือกชื่อลูกค้าก่อนครับ');
      return;
    }
    const validRows = rows.filter((r) => (Number(r.kg) || 0) > 0);
    if (validRows.length === 0) {
      showToast('กรุณากรอกจำนวนกิโลกรัมอย่างน้อย 1 รายการครับ');
      return;
    }

    // 1. Save every row directly into real reservations (syncs to Firestore automatically)
    validRows.forEach((row) => {
      const shiftDef =
        SHIFTS_14.find((s) => s.saleDayIndex === row.dayIndex && s.shift === row.shiftCode) ||
        SHIFTS_14[0];
      const kgNum = Number(row.kg) || 0;
      const priceNum = row.useAnnouncedPrice ? 0 : Math.max(0, Math.round(Number(row.price) || 0));
      addReservation({
        customer: cleanCustomer,
        shiftId: shiftDef.id,
        shiftLabel: shiftDef.label,
        shiftCode: row.shiftCode,
        product: row.product,
        kg: kgNum,
        price: priceNum,
        useAnnouncedPrice: row.useAnnouncedPrice,
        weekStartDate: state.weekStartDate,
      });
    });

    // 2. Also create & save an InvoiceRecord so it appears right in Invoice history
    const existingInvoices = readInvoices();
    const todayIso = getTodayIso();
    const nowIso = new Date().toISOString();
    const invoiceRecord: InvoiceRecord = {
      id: createInvoiceId(),
      invoiceNo: generateNextInvoiceNo(existingInvoices, todayIso),
      issueDate: todayIso,
      dueDate: todayIso,
      customerName: cleanCustomer,
      weekStartDate: state.weekStartDate,
      items: validRows.map((row) => {
        const annPrice = Number(state.announcedPrices[row.product]) || 0;
        const unitPrice = row.useAnnouncedPrice ? annPrice : Number(row.price) || 0;
        const dayText = `${DAYS_FULL[row.dayIndex]} (${formatSaleDayNumMonth(
          state.weekStartDate,
          row.dayIndex
        )})`;
        return {
          id: createInvoiceItemId(),
          description: row.product,
          shiftNote: `กะ ${row.shiftCode} · ${dayText}`,
          qtyKg: Number(row.kg) || 0,
          unitPrice,
          isAnnouncedFallback: row.useAnnouncedPrice,
        };
      }),
      discountBaht: 0,
      vatMode: 'none',
      note: paymentInfo.defaultNote,
      status: 'รอโอน',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    writeInvoices([invoiceRecord, ...existingInvoices]);
    setSelectedConfirmCustomer(cleanCustomer);
    setCreatedInvoice(invoiceRecord);
    setStep('done');
    showToast(`บันทึกการขาย & สร้างใบแจ้งหนี้ ${invoiceRecord.invoiceNo} แล้ว!`);
  };

  const handleDownloadSummaryPng = async () => {
    if (!shareCardRef.current || !createdInvoice) return;
    setIsExportingPng(true);
    try {
      await exportElementToPng(
        shareCardRef.current,
        `สรุปยอดโอน-${createdInvoice.customerName}-${createdInvoice.invoiceNo}.png`
      );
      showToast('บันทึกรูปส่ง LINE เรียบร้อยครับ');
    } catch {
      showToast('บันทึกรูปไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleCopyLineText = async () => {
    if (!createdInvoice) return;
    const text = buildInvoiceLineText(createdInvoice, paymentInfo);
    try {
      await navigator.clipboard.writeText(text);
      showToast('คัดลอกข้อความพร้อมเลขบัญชีแล้ว ส่งใน LINE ได้เลย!');
    } catch {
      showToast('คัดลอกอัตโนมัติไม่ได้ กรุณาลองอีกครั้ง');
    }
  };

  const handleDownloadBankCard = () => {
    const link = document.createElement('a');
    link.href = PAYMENT_CARD_IMAGE_URL;
    link.download = 'ช่องทางชำระเงิน-สยามฟีดแอนด์ฟู้ด-0381531341.jpg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('บันทึกรูปบัตรเลขบัญชีเรียบร้อย');
  };

  const handleSellNextCustomer = () => {
    setCustomerName('');
    setRows([makeQuickRow(initialDay, firstProduct, firstPrice)]);
    setCreatedInvoice(null);
    setStep('form');
  };

  const invoiceTotals = createdInvoice
    ? calculateInvoiceTotals(createdInvoice.items, createdInvoice.discountBaht, createdInvoice.vatMode)
    : null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto no-print"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl glass-panel border-2 border-white/90 dark:border-white/25 shadow-2xl"
      >
        {/* Top Vibrant Header */}
        <div className="h-2 w-full bg-gradient-to-r from-emerald-400 via-teal-500 to-amber-400 sticky top-0 z-20" />
        <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 border-b border-white/60 dark:border-white/15 sticky top-2 z-20 glass-panel">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-md shrink-0">
              <CuteChickenSprite variant="confirm" size={28} active />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[18px] sm:text-[20px] font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                {step === 'form'
                  ? 'ขายด่วน → สร้างรูปส่ง LINE ในหน้าเดียว'
                  : 'บันทึกแล้ว! ส่งรูป/เลขบัญชีให้ลูกค้าได้เลย'}
              </h2>
              <p className="font-label text-[12px] text-slate-600 dark:text-slate-300 truncate">
                {step === 'form'
                  ? 'ไม่ต้องสลับหลายหน้า บันทึกจอง + ออกใบแจ้งหนี้ให้พร้อมกันเลย'
                  : 'ข้อมูลลงตาราง 14 กะ และประวัติใบแจ้งหนี้ให้เรียบร้อยแล้ว'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="w-9 h-9 rounded-xl bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <CuteIcon name="close" size={18} />
          </button>
        </div>

        {/* STEP 1: SUPER SIMPLE 1-SCREEN FORM */}
        {step === 'form' && (
          <div className="p-4 sm:p-6 flex flex-col gap-4">
            {/* Customer Input */}
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[13px] font-extrabold text-slate-800 dark:text-white">
                1. ชื่อลูกค้า / ร้าน *
              </span>
              <input
                type="text"
                list="quick-sale-customer-list"
                placeholder="พิมพ์ชื่อลูกค้า เช่น เจ๊แดง ตลาดไท"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                autoFocus
                className="h-11 px-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-300 dark:border-emerald-600/50 font-label text-[15px] font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <datalist id="quick-sale-customer-list">
                {existingCustomerNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </label>

            {/* Quick Items */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="font-label text-[13px] font-extrabold text-slate-800 dark:text-white">
                  2. รายการสินค้าที่ขาย ({rows.length})
                </span>
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="h-8 px-3 rounded-xl cta-sky-gradient text-white font-label text-[12px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <CuteIcon name="plus" size={14} />
                  <span>เพิ่มอีกแถว</span>
                </button>
              </div>

              {rows.map((row, idx) => {
                const wc = getWeekdayColor(row.dayIndex);
                const rowKg = Number(row.kg) || 0;
                const ann = Number(state.announcedPrices[row.product]) || 0;
                const rowPrice = row.useAnnouncedPrice ? ann : Number(row.price) || 0;
                const rowTotal = rowKg * rowPrice;

                return (
                  <div
                    key={row.id}
                    className="rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 p-3 flex flex-col gap-2.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full border font-label text-[11px] font-bold ${wc.badgeClass}`}
                      >
                        รายการ {idx + 1} · {DAYS_FULL[row.dayIndex]}
                      </span>
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.id)}
                          aria-label="ลบแถว"
                          className="text-rose-500 hover:bg-rose-50 p-1 rounded-lg cursor-pointer"
                        >
                          <CuteIcon name="trash" size={15} />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
                      <select
                        value={row.dayIndex}
                        onChange={(e) =>
                          handleUpdateRow(row.id, { dayIndex: Number(e.target.value) })
                        }
                        className="sm:col-span-4 h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-600 font-label text-[12.5px] font-bold"
                      >
                        {SALE_DAY_ORDER.map((dIdx) => (
                          <option key={dIdx} value={dIdx}>
                            {DAYS_FULL[dIdx]} ({formatSaleDayNumMonth(state.weekStartDate, dIdx)})
                          </option>
                        ))}
                      </select>

                      <select
                        value={row.shiftCode}
                        onChange={(e) =>
                          handleUpdateRow(row.id, { shiftCode: e.target.value as ShiftCode })
                        }
                        className="sm:col-span-3 h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-600 font-label text-[12.5px] font-bold"
                      >
                        <option value="A">กะ A (เช้า)</option>
                        <option value="B">กะ B (ค่ำ)</option>
                      </select>

                      <select
                        value={row.product}
                        onChange={(e) =>
                          handleUpdateRow(row.id, { product: e.target.value })
                        }
                        className="col-span-2 sm:col-span-5 h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-600 font-label text-[13px] font-bold"
                      >
                        {state.products.map((prod) => (
                          <option key={prod} value={prod}>
                            {prod}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-12 gap-2 items-end">
                      <label className="col-span-4 flex flex-col gap-0.5">
                        <span className="font-label text-[11px] font-semibold text-slate-500">
                          จำนวน (กก.) *
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="เช่น 100"
                          value={row.kg}
                          onChange={(e) => handleUpdateRow(row.id, { kg: e.target.value })}
                          className="h-10 px-2.5 rounded-xl bg-white dark:bg-slate-800 border-2 border-sky-200 dark:border-slate-600 font-mono text-[14px] font-extrabold text-right tabular-nums"
                        />
                      </label>

                      <label className="col-span-4 flex flex-col gap-0.5">
                        <span className="font-label text-[11px] font-semibold text-slate-500">
                          ราคา/กก.
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          disabled={row.useAnnouncedPrice}
                          placeholder={ann > 0 ? String(ann) : 'ตามประกาศ'}
                          value={row.useAnnouncedPrice ? '' : row.price}
                          onChange={(e) =>
                            handleUpdateRow(row.id, {
                              price: e.target.value,
                              useAnnouncedPrice: false,
                            })
                          }
                          className="h-10 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 font-mono text-[14px] font-bold text-right tabular-nums disabled:opacity-55"
                        />
                      </label>

                      <div className="col-span-4 flex flex-col items-end gap-1">
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.useAnnouncedPrice}
                            onChange={(e) =>
                              handleUpdateRow(row.id, {
                                useAnnouncedPrice: e.target.checked,
                              })
                            }
                            className="accent-emerald-600 w-3.5 h-3.5"
                          />
                          <span className="font-label text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            ตามประกาศ
                          </span>
                        </label>
                        <div className="font-mono text-[13px] font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                          {rowTotal > 0 ? `${formatBaht(rowTotal)} บ.` : '—'}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Live Total + One Big Save & Send Button */}
            <div className="rounded-2xl bg-gradient-to-r from-emerald-50 to-amber-50 dark:from-emerald-950/50 dark:to-amber-950/40 border-2 border-emerald-300/80 dark:border-emerald-600/40 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-label text-[12px] font-bold text-slate-600 dark:text-slate-300">
                  รวมทั้งหมด: <strong className="tabular-nums">{liveSummary.totalKg.toLocaleString('th-TH')} กก.</strong>
                </div>
                <div className="font-mono text-[22px] font-extrabold text-rose-600 dark:text-rose-300 tabular-nums leading-tight">
                  {liveSummary.totalBaht > 0
                    ? `${formatBaht(liveSummary.totalBaht)} บาท`
                    : liveSummary.hasAnnounced
                      ? 'ตามราคาประกาศ'
                      : '0 บาท'}
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveAndBuildCard}
                className="h-12 px-5 rounded-2xl cta-emerald-gradient text-white font-display text-[15px] font-extrabold flex items-center gap-2 cursor-pointer shadow-lg hover:scale-[1.02] active:scale-[0.98] transition-transform whitespace-nowrap"
              >
                <CuteIcon name="check" size={19} />
                <span>บันทึก &amp; สร้างรูปส่ง LINE →</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: INSTANT SHAREABLE CARD + BANK INFO */}
        {step === 'done' && createdInvoice && invoiceTotals && (
          <div className="p-4 sm:p-6 flex flex-col gap-4">
            {/* One-tap Action Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isExportingPng}
                onClick={() => void handleDownloadSummaryPng()}
                className="h-11 px-3 rounded-2xl cta-emerald-gradient text-white font-label text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50 whitespace-nowrap"
              >
                <CuteIcon name={isExportingPng ? 'hourglass' : 'image'} size={17} />
                <span>{isExportingPng ? 'กำลังสร้าง...' : 'บันทึกรูปส่ง LINE'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyLineText()}
                className="h-11 px-3 rounded-2xl cta-sky-gradient text-white font-label text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md whitespace-nowrap"
              >
                <CuteIcon name="copy" size={17} />
                <span>คัดลอกข้อความ</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadBankCard}
                className="col-span-2 sm:col-span-1 h-11 px-3 rounded-2xl cta-amber-gradient text-white font-label text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md whitespace-nowrap"
              >
                <CuteIcon name="download" size={17} />
                <span>รูปบัตรเลขบัญชี</span>
              </button>
            </div>

            {/* Crisp White Shareable Card */}
            <div
              ref={shareCardRef}
              className="bg-white text-slate-900 rounded-2xl border-2 border-slate-200 overflow-hidden shadow-lg"
            >
              <div className="h-2 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500" />
              <div className="p-5 flex flex-col gap-3.5">
                <div className="flex justify-between items-start gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <div className="text-[11px] font-bold text-emerald-700">
                      {paymentInfo.companyName}
                    </div>
                    <div className="font-display text-[19px] font-extrabold text-slate-900 leading-tight mt-0.5">
                      สรุปยอด &amp; ใบแจ้งหนี้
                    </div>
                    <div className="text-[13px] font-bold text-slate-800 mt-1">
                      ลูกค้า: {createdInvoice.customerName}
                    </div>
                  </div>
                  <div className="text-right text-[11.5px] text-slate-600 shrink-0">
                    <div className="font-mono font-bold text-slate-900">
                      {createdInvoice.invoiceNo}
                    </div>
                    <div>วันที่ {formatThaiDateLabel(createdInvoice.issueDate)}</div>
                  </div>
                </div>

                <table className="w-full border-collapse text-[12.5px]">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="py-2 px-2.5 text-left font-bold">รายการ</th>
                      <th className="py-2 px-2 text-right font-bold">กก.</th>
                      <th className="py-2 px-2 text-right font-bold">ราคา</th>
                      <th className="py-2 px-2.5 text-right font-bold">รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {createdInvoice.items.map((item, idx) => {
                      const amt = item.qtyKg * item.unitPrice;
                      return (
                        <tr
                          key={item.id}
                          className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}
                        >
                          <td className="py-2 px-2.5 border-b border-slate-200">
                            <div className="font-bold text-slate-900">{item.description}</div>
                            {item.shiftNote && (
                              <div className="text-[11px] text-slate-500">{item.shiftNote}</div>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right border-b border-slate-200 font-mono font-semibold tabular-nums">
                            {item.qtyKg.toLocaleString('th-TH')}
                          </td>
                          <td className="py-2 px-2 text-right border-b border-slate-200 font-mono tabular-nums">
                            {item.isAnnouncedFallback && item.unitPrice <= 0
                              ? 'ตามประกาศ'
                              : formatBaht(item.unitPrice)}
                          </td>
                          <td className="py-2 px-2.5 text-right border-b border-slate-200 font-mono font-bold tabular-nums">
                            {amt > 0 ? formatBaht(amt) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="flex flex-wrap justify-between items-center gap-2 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
                  <div>
                    <div className="text-[11px] font-bold text-rose-700">
                      รวม {invoiceTotals.totalKg.toLocaleString('th-TH')} กก. · ยอดโอนสุทธิ
                    </div>
                    <div className="text-[12px] font-bold text-slate-700">
                      ({numberToThaiBahtText(invoiceTotals.grandTotal)})
                    </div>
                  </div>
                  <div className="font-mono text-[22px] font-extrabold text-rose-700 tabular-nums">
                    {formatBaht(invoiceTotals.grandTotal)} บ.
                  </div>
                </div>

                {/* Real KBANK Bank Account Box */}
                <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50/80 p-3.5 text-[12.5px]">
                  <div className="font-extrabold text-emerald-900">
                    ช่องทางชำระเงิน ({paymentInfo.bankName})
                  </div>
                  <div className="font-mono text-[19px] font-extrabold text-emerald-800 tracking-wide mt-0.5 tabular-nums">
                    {paymentInfo.accountNumber}
                  </div>
                  <div className="font-bold text-slate-800">
                    ชื่อบัญชี: {paymentInfo.accountName}
                  </div>
                  <div className="text-[11.5px] text-slate-600 mt-1">
                    *{paymentInfo.defaultNote}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Shortcuts */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setScreen('invoice');
                }}
                className="h-10 px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 font-label text-[12.5px] font-bold cursor-pointer"
              >
                เปิดแก้ไขในหน้าใบแจ้งหนี้เต็ม
              </button>
              <button
                type="button"
                onClick={handleSellNextCustomer}
                className="h-10 px-4 rounded-xl cta-violet-gradient text-white font-label text-[12.5px] font-bold cursor-pointer"
              >
                + ขายลูกค้ารายถัดไป
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
