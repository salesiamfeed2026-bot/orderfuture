import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  DAYS_SHORT,
  SHIFTS_14,
  formatThaiWeekRange,
  useAppStore,
} from '../store/useAppStore';
import { isItemAnnouncedPrice } from '../utils/customerExcelSummary';
import {
  PAYMENT_CARD_IMAGE_URL,
  THAI_BANKS,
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
  writeCompanyPaymentInfo,
  writeInvoices,
  type CompanyPaymentInfo,
  type InvoiceLineItem,
  type InvoiceRecord,
  type InvoiceStatus,
  type InvoiceVatMode,
} from '../utils/invoiceStore';
import { exportElementToPdf, exportElementToPng } from '../utils/pdfExport';
import { CuteChickenSprite } from './CuteChickenSprite';
import { CuteIcon } from './CuteIcons';

type InvoiceTab = 'editor' | 'history' | 'bank';

function makeBlankInvoice(
  existing: InvoiceRecord[],
  paymentInfo: CompanyPaymentInfo,
  customerName = '',
  weekStartDate?: string
): InvoiceRecord {
  const today = getTodayIso();
  const nowIso = new Date().toISOString();
  return {
    id: createInvoiceId(),
    invoiceNo: generateNextInvoiceNo(existing, today),
    issueDate: today,
    dueDate: today,
    customerName,
    customerPhone: '',
    customerAddress: '',
    customerTaxId: '',
    weekStartDate,
    items: [
      {
        id: createInvoiceItemId(),
        description: '',
        shiftNote: '',
        qtyKg: 0,
        unitPrice: 0,
      },
    ],
    discountBaht: 0,
    vatMode: 'none',
    note: paymentInfo.defaultNote,
    status: 'รอโอน',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

const STATUS_BADGE_MAP: Record<
  InvoiceStatus,
  { label: string; badgeClass: string; stampClass: string }
> = {
  รอโอน: {
    label: 'รอโอนเงิน',
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700',
    stampClass: 'border-amber-500 text-amber-600 bg-amber-50',
  },
  โอนแล้ว: {
    label: 'โอนแล้ว ✓',
    badgeClass:
      'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700',
    stampClass: 'border-emerald-600 text-emerald-700 bg-emerald-50',
  },
  ยกเลิก: {
    label: 'ยกเลิก',
    badgeClass:
      'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700',
    stampClass: 'border-rose-600 text-rose-600 bg-rose-50',
  },
};

export const InvoiceView: React.FC = () => {
  const { state, setScreen, showToast, selectedConfirmCustomer } = useAppStore();

  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() => readInvoices());
  const [paymentInfo, setPaymentInfo] = useState<CompanyPaymentInfo>(() =>
    readCompanyPaymentInfo()
  );
  const [activeTab, setActiveTab] = useState<InvoiceTab>('editor');
  const [draft, setDraft] = useState<InvoiceRecord>(() => {
    const existing = readInvoices();
    const pay = readCompanyPaymentInfo();
    return makeBlankInvoice(existing, pay, selectedConfirmCustomer || '', state.weekStartDate);
  });
  const [importCustomer, setImportCustomer] = useState<string>(
    selectedConfirmCustomer || ''
  );
  const [importShiftFilter, setImportShiftFilter] = useState<'all' | 'A' | 'B'>('all');
  const [historyFilter, setHistoryFilter] = useState<'all' | InvoiceStatus>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [bankCustomMode, setBankCustomMode] = useState(
    () =>
      !THAI_BANKS.includes(
        readCompanyPaymentInfo().bankName as (typeof THAI_BANKS)[number]
      )
  );
  const [linePreviewText, setLinePreviewText] = useState<string | null>(null);

  const invoiceCardRef = useRef<HTMLDivElement | null>(null);

  // Distinct active customers from current week's reservations
  const availableCustomers = useMemo(() => {
    const map = new Map<string, { name: string; count: number; totalKg: number }>();
    state.reservations.forEach((r) => {
      if (r.status === 'ยกเลิก') return;
      const name = r.customer.trim();
      if (!name) return;
      const cur = map.get(name) || { name, count: 0, totalKg: 0 };
      cur.count += 1;
      cur.totalKg += r.kg;
      map.set(name, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'th'));
  }, [state.reservations]);

  const effectiveImportCustomer =
    importCustomer && availableCustomers.some((c) => c.name === importCustomer)
      ? importCustomer
      : availableCustomers[0]?.name || '';

  const draftTotals = useMemo(
    () => calculateInvoiceTotals(draft.items, draft.discountBaht, draft.vatMode),
    [draft.items, draft.discountBaht, draft.vatMode]
  );

  const hasAnnouncedWarning = useMemo(
    () => draft.items.some((i) => i.isAnnouncedFallback),
    [draft.items]
  );

  const isEditingExisting = useMemo(
    () => invoices.some((inv) => inv.id === draft.id),
    [invoices, draft.id]
  );

  const hasBankSetup = Boolean(
    paymentInfo.accountNumber.trim() || paymentInfo.promptPayId.trim()
  );

  // Stats for history tab
  const historyStats = useMemo(() => {
    let pendingBaht = 0;
    let pendingCount = 0;
    let paidBaht = 0;
    let paidCount = 0;
    invoices.forEach((inv) => {
      const t = calculateInvoiceTotals(inv.items, inv.discountBaht, inv.vatMode);
      if (inv.status === 'รอโอน') {
        pendingBaht += t.grandTotal;
        pendingCount += 1;
      } else if (inv.status === 'โอนแล้ว') {
        paidBaht += t.grandTotal;
        paidCount += 1;
      }
    });
    return {
      totalCount: invoices.length,
      pendingBaht,
      pendingCount,
      paidBaht,
      paidCount,
    };
  }, [invoices]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return invoices
      .filter((inv) => (historyFilter === 'all' ? true : inv.status === historyFilter))
      .filter((inv) => {
        if (!q) return true;
        return (
          inv.customerName.toLowerCase().includes(q) ||
          inv.invoiceNo.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }, [invoices, historyFilter, historySearch]);

  const persistInvoices = (next: InvoiceRecord[]) => {
    setInvoices(next);
    writeInvoices(next);
  };

  const handleImportFromReservations = () => {
    if (!effectiveImportCustomer) {
      showToast('ยังไม่มีลูกค้าจองในสัปดาห์นี้');
      return;
    }
    const matching = state.reservations.filter((r) => {
      if (r.status === 'ยกเลิก') return false;
      if (r.customer.trim() !== effectiveImportCustomer) return false;
      if (importShiftFilter !== 'all') {
        const def = SHIFTS_14.find((s) => s.id === r.shiftId);
        const code = def?.shift || r.shiftCode;
        if (code !== importShiftFilter) return false;
      }
      return true;
    });

    if (matching.length === 0) {
      showToast('ไม่พบรายการจองตามเงื่อนไขที่เลือก');
      return;
    }

    // Group neatly by product + unit price + shift code
    const grouped = new Map<
      string,
      {
        description: string;
        shiftCode: string;
        dayShorts: Set<string>;
        qtyKg: number;
        unitPrice: number;
        isAnnouncedFallback: boolean;
      }
    >();

    matching.forEach((r) => {
      const def = SHIFTS_14.find((s) => s.id === r.shiftId);
      const shiftCode = def?.shift || r.shiftCode || 'A';
      const dayShort = def ? DAYS_SHORT[def.saleDayIndex] : '';
      const announced = isItemAnnouncedPrice(r);
      const fallbackPrice = Number(state.announcedPrices[r.product]) || 0;
      const unitPrice = announced ? fallbackPrice : Number(r.price) || 0;
      const key = `${r.product.trim()}__${shiftCode}__${unitPrice}__${announced ? 'ann' : 'fix'}`;
      const existing = grouped.get(key) || {
        description: r.product.trim() || 'สินค้าไก่สด',
        shiftCode,
        dayShorts: new Set<string>(),
        qtyKg: 0,
        unitPrice,
        isAnnouncedFallback: announced,
      };
      if (dayShort) existing.dayShorts.add(dayShort);
      existing.qtyKg += Number(r.kg) || 0;
      grouped.set(key, existing);
    });

    const newItems: InvoiceLineItem[] = Array.from(grouped.values()).map((g) => ({
      id: createInvoiceItemId(),
      description: g.description,
      shiftNote: `กะ ${g.shiftCode}${g.dayShorts.size > 0 ? ` · ${Array.from(g.dayShorts).join('/')}` : ''}`,
      qtyKg: g.qtyKg,
      unitPrice: g.unitPrice,
      isAnnouncedFallback: g.isAnnouncedFallback,
    }));

    setDraft((prev) => ({
      ...prev,
      customerName: effectiveImportCustomer,
      weekStartDate: state.weekStartDate,
      items: newItems,
      updatedAt: new Date().toISOString(),
    }));
    const hasAnn = newItems.some((i) => i.isAnnouncedFallback);
    showToast(
      hasAnn
        ? `ดึง ${newItems.length} รายการของ ${effectiveImportCustomer} แล้ว — โปรดเช็กราคาตามประกาศ`
        : `ดึง ${newItems.length} รายการของ ${effectiveImportCustomer} เรียบร้อย`
    );
  };

  const handleImportFromSurplus = () => {
    const activeLots = state.surplusLots.filter((l) => l.remainingKg > 0);
    if (activeLots.length === 0) {
      showToast('ยังไม่มีรายการของเหลือคงเหลือวันนี้');
      return;
    }
    const newItems: InvoiceLineItem[] = activeLots.map((lot) => ({
      id: createInvoiceItemId(),
      description: `${lot.product}${lot.lotCode ? ` (ล็อต ${lot.lotCode})` : ''}`,
      shiftNote: 'ของเหลือรายวัน',
      qtyKg: lot.remainingKg,
      unitPrice: Number(lot.announcedPrice) || Number(state.announcedPrices[lot.product]) || 0,
    }));
    setDraft((prev) => ({
      ...prev,
      items:
        prev.items.length === 1 && !prev.items[0].description.trim() && prev.items[0].qtyKg === 0
          ? newItems
          : [...prev.items, ...newItems],
      updatedAt: new Date().toISOString(),
    }));
    showToast(`เพิ่มรายการของเหลือ ${newItems.length} รายการแล้ว`);
  };

  const handleAddItem = () => {
    setDraft((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: createInvoiceItemId(),
          description: '',
          shiftNote: '',
          qtyKg: 0,
          unitPrice: 0,
        },
      ],
    }));
  };

  const handleUpdateItem = (id: string, patch: Partial<InvoiceLineItem>) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === id
          ? {
              ...item,
              ...patch,
              ...(patch.unitPrice !== undefined ? { isAnnouncedFallback: false } : {}),
            }
          : item
      ),
    }));
  };

  const handleRemoveItem = (id: string) => {
    setDraft((prev) => {
      const next = prev.items.filter((i) => i.id !== id);
      return {
        ...prev,
        items:
          next.length > 0
            ? next
            : [{ id: createInvoiceItemId(), description: '', shiftNote: '', qtyKg: 0, unitPrice: 0 }],
      };
    });
  };

  const handleSaveInvoice = () => {
    if (!draft.customerName.trim()) {
      showToast('กรุณากรอกชื่อลูกค้าก่อนบันทึกใบแจ้งหนี้');
      return;
    }
    const validItems = draft.items.filter((i) => i.description.trim() || i.qtyKg > 0);
    if (validItems.length === 0) {
      showToast('กรุณาเพิ่มรายการสินค้าอย่างน้อย 1 รายการ');
      return;
    }
    const nowIso = new Date().toISOString();
    const record: InvoiceRecord = {
      ...draft,
      customerName: draft.customerName.trim(),
      invoiceNo: draft.invoiceNo.trim() || generateNextInvoiceNo(invoices, draft.issueDate),
      items: validItems,
      updatedAt: nowIso,
      paidAt: draft.status === 'โอนแล้ว' ? draft.paidAt || nowIso : undefined,
    };
    const exists = invoices.some((i) => i.id === record.id);
    const nextList = exists
      ? invoices.map((i) => (i.id === record.id ? record : i))
      : [record, ...invoices];
    persistInvoices(nextList);
    setDraft(record);
    showToast(
      exists
        ? `อัปเดตใบแจ้งหนี้ ${record.invoiceNo} แล้ว`
        : `บันทึกใบแจ้งหนี้ ${record.invoiceNo} เรียบร้อย`
    );
  };

  const handleNewBlankInvoice = () => {
    setDraft(makeBlankInvoice(invoices, paymentInfo, '', state.weekStartDate));
    setLinePreviewText(null);
    setActiveTab('editor');
    showToast('เริ่มใบแจ้งหนี้ฉบับใหม่แล้ว');
  };

  const handleSavePaymentInfo = () => {
    const cleaned: CompanyPaymentInfo = {
      ...paymentInfo,
      companyName: paymentInfo.companyName.trim() || 'SIAM FEED & FOOD',
      branchName: paymentInfo.branchName.trim(),
      address: paymentInfo.address.trim(),
      taxId: paymentInfo.taxId.trim(),
      phone: paymentInfo.phone.trim(),
      bankName: paymentInfo.bankName.trim(),
      accountName: paymentInfo.accountName.trim(),
      accountNumber: paymentInfo.accountNumber.trim(),
      promptPayId: paymentInfo.promptPayId.trim(),
      defaultNote: paymentInfo.defaultNote.trim(),
    };
    setPaymentInfo(cleaned);
    writeCompanyPaymentInfo(cleaned);
    showToast('บันทึกข้อมูลบัญชีรับโอนเรียบร้อย');
  };

  const handleToggleInvoiceStatus = (invId: string, nextStatus: InvoiceStatus) => {
    const nowIso = new Date().toISOString();
    const nextList = invoices.map((inv) =>
      inv.id === invId
        ? {
            ...inv,
            status: nextStatus,
            paidAt: nextStatus === 'โอนแล้ว' ? nowIso : undefined,
            updatedAt: nowIso,
          }
        : inv
    );
    persistInvoices(nextList);
    if (draft.id === invId) {
      setDraft((prev) => ({
        ...prev,
        status: nextStatus,
        paidAt: nextStatus === 'โอนแล้ว' ? nowIso : undefined,
        updatedAt: nowIso,
      }));
    }
    showToast(`เปลี่ยนสถานะเป็น "${STATUS_BADGE_MAP[nextStatus].label}" แล้ว`);
  };

  const handleDeleteInvoice = (invId: string) => {
    const target = invoices.find((i) => i.id === invId);
    const nextList = invoices.filter((i) => i.id !== invId);
    persistInvoices(nextList);
    if (draft.id === invId) {
      setDraft(makeBlankInvoice(nextList, paymentInfo, '', state.weekStartDate));
    }
    showToast(`ลบใบแจ้งหนี้ ${target?.invoiceNo || ''} แล้ว`);
  };

  const copyTextSafe = async (text: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(toastMsg);
    } catch {
      showToast('คัดลอกอัตโนมัติไม่ได้ กรุณาคัดลอกจากกล่องข้อความด้านล่าง');
    }
  };

  const handleCopyLineText = async (target: InvoiceRecord = draft) => {
    const text = buildInvoiceLineText(target, paymentInfo);
    setLinePreviewText(text);
    await copyTextSafe(text, 'คัดลอกข้อความใบแจ้งหนี้ส่ง LINE แล้ว');
  };

  const handleDownloadPng = async () => {
    if (!invoiceCardRef.current) return;
    setIsExportingPng(true);
    try {
      const cust = draft.customerName.trim() || 'ลูกค้า';
      await exportElementToPng(
        invoiceCardRef.current,
        `ใบแจ้งหนี้-${draft.invoiceNo}-${cust}.png`
      );
      showToast('บันทึกรูปใบแจ้งหนี้ส่ง LINE เรียบร้อย');
    } catch {
      showToast('สร้างรูปภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!invoiceCardRef.current) return;
    setIsExportingPdf(true);
    try {
      const cust = draft.customerName.trim() || 'ลูกค้า';
      await exportElementToPdf(
        invoiceCardRef.current,
        `ใบแจ้งหนี้-${draft.invoiceNo}-${cust}.pdf`,
        { orientation: 'portrait' }
      );
      showToast('ดาวน์โหลด PDF ใบแจ้งหนี้เรียบร้อย');
    } catch {
      showToast('สร้างไฟล์ PDF ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const statusMeta = STATUS_BADGE_MAP[draft.status];

  return (
    <div className="min-h-screen flex flex-col pb-12 text-slate-900 dark:text-slate-100">
      {/* Candy-Jewel Teal/Emerald/Amber Header */}
      <header className="sticky top-[52px] lg:top-0 z-20 mx-3 md:mx-6 mt-2 md:mt-3 rounded-3xl glass-panel overflow-hidden border-2 border-teal-300/85 dark:border-teal-500/40 shadow-[0_12px_32px_-8px_rgba(20,184,166,0.34)] no-print">
        <div className="h-1.5 w-full bg-gradient-to-r from-teal-400 via-emerald-500 to-amber-400" />
        <div className="px-4 md:px-5 py-3 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-teal-500/12 via-emerald-400/10 to-amber-400/12">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setScreen('customer-confirm')}
              aria-label="กลับหน้าสรุปลูกค้า"
              className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-md shadow-teal-500/30 flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 active:scale-95 transition-transform"
            >
              <CuteIcon name="arrow-back" size={18} />
            </button>
            <span className="hidden sm:inline-flex w-10 h-10 rounded-2xl bg-white/85 dark:bg-slate-900/70 border border-teal-200 dark:border-teal-500/30 shadow-sm items-center justify-center shrink-0">
              <CuteChickenSprite variant="confirm" size={30} active />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-[19px] md:text-[21px] font-extrabold leading-tight truncate bg-gradient-to-r from-teal-600 via-emerald-600 to-amber-600 dark:from-teal-200 dark:via-emerald-200 dark:to-amber-200 bg-clip-text text-transparent">
                ใบแจ้งหนี้ (สำหรับโอนเงิน)
              </h1>
              <p className="font-label text-[12px] font-semibold text-teal-900/80 dark:text-teal-100/80 truncate">
                ออกใบแจ้งหนี้ดึงยอดจองอัตโนมัติ · บันทึกรูป PNG / PDF ส่งลูกค้าทาง LINE
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewBlankInvoice}
              className="h-9 px-3.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-teal-300 dark:border-teal-500/40 text-teal-800 dark:text-teal-200 font-label text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer hover:scale-[1.02] transition-transform whitespace-nowrap"
            >
              <CuteIcon name="plus" size={16} />
              <span>ออกบิลใหม่</span>
            </button>
            <button
              type="button"
              onClick={handleSaveInvoice}
              className="h-9 px-4 rounded-xl cta-emerald-gradient text-white font-label text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer shadow-md hover:scale-[1.03] transition-transform whitespace-nowrap"
            >
              <CuteIcon name="check" size={16} />
              <span>{isEditingExisting ? 'อัปเดตบิล' : 'บันทึกบิล'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 md:px-6 py-4 flex flex-col gap-4">
        {/* Vibrant Tab Switcher */}
        <div className="flex flex-wrap items-center gap-2 no-print">
          {(
            [
              {
                id: 'editor',
                label: 'ออกใบแจ้งหนี้',
                icon: 'doc' as const,
                activeCls: 'bg-gradient-to-r from-teal-500 to-emerald-500 text-white shadow-md',
                idleCls: 'glass-panel text-teal-900 dark:text-teal-100 border border-teal-200/80',
              },
              {
                id: 'history',
                label: `ประวัติ & ติดตามโอน (${historyStats.totalCount})`,
                icon: 'check' as const,
                activeCls: 'cta-amber-gradient text-white shadow-md',
                idleCls: 'glass-panel text-amber-900 dark:text-amber-100 border border-amber-200/80',
              },
              {
                id: 'bank',
                label: hasBankSetup ? 'ข้อมูลบัญชีรับโอน ✓' : 'ตั้งค่าบัญชีรับโอน (!)',
                icon: 'settings' as const,
                activeCls: 'cta-violet-gradient text-white shadow-md',
                idleCls: 'glass-panel text-violet-900 dark:text-violet-100 border border-violet-200/80',
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`h-10 px-4 rounded-2xl font-label text-[13px] font-bold flex items-center gap-2 cursor-pointer transition-all hover:scale-[1.02] whitespace-nowrap ${
                activeTab === tab.id ? tab.activeCls : tab.idleCls
              }`}
            >
              <CuteIcon name={tab.icon} size={17} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Warning banner if seller bank details aren't configured yet */}
        {!hasBankSetup && activeTab === 'editor' && (
          <div className="no-print rounded-2xl glass-card-amber border-2 border-amber-300/90 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-950 dark:text-amber-100 font-label text-[13px] font-semibold">
              <CuteIcon name="warning" size={18} />
              <span>ยังไม่ได้กรอกเลขบัญชีธนาคารรับโอน — ตั้งค่าครั้งเดียวระบบจะเติมลงทุกใบแจ้งหนี้ให้อัตโนมัติ</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('bank')}
              className="h-8 px-3.5 rounded-xl cta-amber-gradient text-white font-label text-[12px] font-bold cursor-pointer whitespace-nowrap"
            >
              กรอกบัญชีรับโอน →
            </button>
          </div>
        )}

        {/* TAB 1: EDITOR + LIVE CRISP WHITE INVOICE PREVIEW */}
        {activeTab === 'editor' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* LEFT: Form Editor */}
            <section className="xl:col-span-6 flex flex-col gap-4 no-print">
              {/* Quick Import Bar */}
              <div className="rounded-3xl glass-panel border border-teal-200/80 dark:border-teal-500/30 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-[15px] font-bold text-teal-800 dark:text-teal-200 flex items-center gap-1.5">
                    <CuteIcon name="sparkles" size={18} />
                    <span>ดึงยอดอัตโนมัติ (ไม่ต้องพิมพ์ซ้ำ)</span>
                  </h2>
                  <span className="font-label text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    รอบ {formatThaiWeekRange(state.weekStartDate)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    value={effectiveImportCustomer}
                    onChange={(e) => setImportCustomer(e.target.value)}
                    className="sm:col-span-6 h-10 px-3 rounded-xl bg-white/90 dark:bg-slate-900 border border-teal-200 dark:border-slate-700 font-label text-[13px] font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {availableCustomers.length === 0 ? (
                      <option value="">ยังไม่มีลูกค้าจองในสัปดาห์นี้</option>
                    ) : (
                      availableCustomers.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} ({c.totalKg.toLocaleString('th-TH')} กก.)
                        </option>
                      ))
                    )}
                  </select>
                  <select
                    value={importShiftFilter}
                    onChange={(e) => setImportShiftFilter(e.target.value as 'all' | 'A' | 'B')}
                    className="sm:col-span-3 h-10 px-2.5 rounded-xl bg-white/90 dark:bg-slate-900 border border-teal-200 dark:border-slate-700 font-label text-[13px] font-semibold text-slate-800 dark:text-slate-100"
                  >
                    <option value="all">ทั้ง 2 กะ</option>
                    <option value="A">เฉพาะกะ A</option>
                    <option value="B">เฉพาะกะ B</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleImportFromReservations}
                    disabled={availableCustomers.length === 0}
                    className="sm:col-span-3 h-10 px-3 rounded-xl cta-sky-gradient text-white font-label text-[12.5px] font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                  >
                    ดึงยอดจอง
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleImportFromSurplus}
                    className="h-8 px-3 rounded-xl bg-pink-50 dark:bg-pink-950/50 border border-pink-300/80 dark:border-pink-600/40 text-pink-800 dark:text-pink-200 font-label text-[12px] font-bold cursor-pointer hover:bg-pink-100 transition-colors"
                  >
                    + ดึงจากของเหลือวันนี้
                  </button>
                  {hasAnnouncedWarning && (
                    <span className="font-label text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">
                      * มีรายการ “ราคาตามประกาศ” กรุณาตรวจสอบราคาจริงด้านล่างก่อนส่ง
                    </span>
                  )}
                </div>
              </div>

              {/* Invoice Header & Customer Details */}
              <div className="rounded-3xl glass-panel border border-white/75 dark:border-white/15 p-4 flex flex-col gap-3">
                <h2 className="font-display text-[15px] font-bold text-slate-800 dark:text-white">
                  1. ข้อมูลบิลและลูกค้า
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      เลขที่ใบแจ้งหนี้
                    </span>
                    <input
                      type="text"
                      value={draft.invoiceNo}
                      onChange={(e) => setDraft({ ...draft, invoiceNo: e.target.value })}
                      className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[13px] font-semibold"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      วันที่ออกบิล
                    </span>
                    <input
                      type="date"
                      value={draft.issueDate}
                      onChange={(e) => setDraft({ ...draft, issueDate: e.target.value })}
                      className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      ครบกำหนดโอน
                    </span>
                    <input
                      type="date"
                      value={draft.dueDate}
                      onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
                      className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px]"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                    ช่วงเวลารับสินค้า (ถ้ามี)
                  </span>
                  <input
                    type="text"
                    placeholder="เช่น วันนี้ 29 ธ.ค. รอบบ่าย / พรุ่งนี้เช้า 06:00 น."
                    value={draft.pickupWindow || ''}
                    onChange={(e) => setDraft({ ...draft, pickupWindow: e.target.value })}
                    className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      ชื่อลูกค้า / ร้าน *
                    </span>
                    <input
                      type="text"
                      placeholder="เช่น เจ๊แดง ตลาดไท"
                      value={draft.customerName}
                      onChange={(e) => setDraft({ ...draft, customerName: e.target.value })}
                      className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13.5px] font-semibold"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      เบอร์โทรลูกค้า (ถ้ามี)
                    </span>
                    <input
                      type="text"
                      placeholder="08x-xxx-xxxx"
                      value={draft.customerPhone || ''}
                      onChange={(e) => setDraft({ ...draft, customerPhone: e.target.value })}
                      className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="sm:col-span-2 flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      ที่อยู่ลูกค้า (ถ้ามี)
                    </span>
                    <input
                      type="text"
                      placeholder="ที่อยู่สำหรับออกเอกสาร"
                      value={draft.customerAddress || ''}
                      onChange={(e) => setDraft({ ...draft, customerAddress: e.target.value })}
                      className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      เลขผู้เสียภาษีลูกค้า
                    </span>
                    <input
                      type="text"
                      placeholder="13 หลัก (ถ้ามี)"
                      value={draft.customerTaxId || ''}
                      onChange={(e) => setDraft({ ...draft, customerTaxId: e.target.value })}
                      className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[12.5px]"
                    />
                  </label>
                </div>
              </div>

              {/* Line Items Editor */}
              <div className="rounded-3xl glass-panel border border-white/75 dark:border-white/15 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-[15px] font-bold text-slate-800 dark:text-white">
                    2. รายการสินค้า ({draft.items.length})
                  </h2>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="h-8 px-3 rounded-xl cta-emerald-gradient text-white font-label text-[12px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <CuteIcon name="plus" size={14} />
                    <span>เพิ่มแถว</span>
                  </button>
                </div>

                <div className="flex flex-col gap-2.5">
                  {draft.items.map((item, idx) => {
                    const rowTotal = (Number(item.qtyKg) || 0) * (Number(item.unitPrice) || 0);
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl p-3 border flex flex-col gap-2 ${
                          item.isAnnouncedFallback
                            ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-300 dark:border-amber-600/50'
                            : 'bg-white/85 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-[11.5px] font-bold text-slate-500">
                            รายการ #{idx + 1}
                            {item.isAnnouncedFallback && (
                              <span className="ml-2 text-amber-700 dark:text-amber-300">
                                (ดึงจากราคาประกาศ — ตรวจแก้ได้)
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            aria-label="ลบรายการ"
                            className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950/50 flex items-center justify-center cursor-pointer"
                          >
                            <CuteIcon name="trash" size={15} />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <input
                            type="text"
                            placeholder="ชื่อสินค้า เช่น อกคู่มีหนัง"
                            value={item.description}
                            onChange={(e) =>
                              handleUpdateItem(item.id, { description: e.target.value })
                            }
                            className="sm:col-span-7 h-9 px-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 font-label text-[13px] font-semibold"
                          />
                          <input
                            type="text"
                            placeholder="หมายเหตุ/กะ เช่น กะ A จันทร์"
                            value={item.shiftNote || ''}
                            onChange={(e) =>
                              handleUpdateItem(item.id, { shiftNote: e.target.value })
                            }
                            className="sm:col-span-5 h-9 px-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 font-label text-[12.5px]"
                          />
                        </div>

                        <div className="grid grid-cols-3 gap-2 items-end">
                          <label className="flex flex-col gap-0.5">
                            <span className="font-label text-[11px] text-slate-500">
                              จำนวน (กก.)
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={item.qtyKg === 0 ? '' : item.qtyKg}
                              placeholder="0"
                              onChange={(e) =>
                                handleUpdateItem(item.id, {
                                  qtyKg: Number(e.target.value) || 0,
                                })
                              }
                              className="h-9 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 font-mono text-[13px] font-bold tabular-nums text-right"
                            />
                          </label>
                          <label className="flex flex-col gap-0.5">
                            <span className="font-label text-[11px] text-slate-500">
                              ราคา (บ./กก.)
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={item.unitPrice === 0 ? '' : item.unitPrice}
                              placeholder="0"
                              onChange={(e) =>
                                handleUpdateItem(item.id, {
                                  unitPrice: Number(e.target.value) || 0,
                                })
                              }
                              className="h-9 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 font-mono text-[13px] font-bold tabular-nums text-right"
                            />
                          </label>
                          <div className="flex flex-col items-end justify-center h-9 px-2 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-700/40">
                            <span className="font-mono text-[13px] font-extrabold text-teal-800 dark:text-teal-200 tabular-nums">
                              {formatBaht(rowTotal)} บ.
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Discount, VAT, Status & Note */}
              <div className="rounded-3xl glass-panel border border-white/75 dark:border-white/15 p-4 flex flex-col gap-3">
                <h2 className="font-display text-[15px] font-bold text-slate-800 dark:text-white">
                  3. ส่วนลด ภาษี สถานะ และหมายเหตุ
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      ส่วนลดท้ายบิล (บาท)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={draft.discountBaht === 0 ? '' : draft.discountBaht}
                      placeholder="0"
                      onChange={(e) =>
                        setDraft({ ...draft, discountBaht: Number(e.target.value) || 0 })
                      }
                      className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[13px] font-bold text-right tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      ภาษีมูลค่าเพิ่ม (VAT)
                    </span>
                    <select
                      value={draft.vatMode}
                      onChange={(e) =>
                        setDraft({ ...draft, vatMode: e.target.value as InvoiceVatMode })
                      }
                      className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px] font-semibold"
                    >
                      <option value="none">ไม่มี VAT</option>
                      <option value="exclude">บวก VAT 7% เพิ่ม</option>
                      <option value="include">ราคารวม VAT 7% แล้ว</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                      สถานะการโอน
                    </span>
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        setDraft({ ...draft, status: e.target.value as InvoiceStatus })
                      }
                      className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px] font-semibold"
                    >
                      <option value="รอโอน">รอโอนเงิน</option>
                      <option value="โอนแล้ว">โอนแล้ว ✓</option>
                      <option value="ยกเลิก">ยกเลิก</option>
                    </select>
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                    หมายเหตุถึงลูกค้า
                  </span>
                  <textarea
                    rows={2}
                    value={draft.note}
                    onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                    placeholder="เช่น กรุณาโอนก่อน 16:00 น. และส่งสลิปทาง LINE"
                    className="p-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px] resize-none"
                  />
                </label>
              </div>
            </section>

            {/* RIGHT: Live Crisp White Invoice Preview + Export Actions */}
            <section className="xl:col-span-6 flex flex-col gap-3 xl:sticky xl:top-[92px]">
              {/* Primary Share/Export Action Bar */}
              <div className="no-print grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={isExportingPng}
                  onClick={() => void handleDownloadPng()}
                  className="h-11 px-3 rounded-2xl cta-emerald-gradient text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50 hover:scale-[1.02] transition-transform whitespace-nowrap"
                >
                  <CuteIcon name={isExportingPng ? 'hourglass' : 'image'} size={17} />
                  <span>{isExportingPng ? 'กำลังสร้าง...' : 'รูปส่ง LINE'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyLineText(draft)}
                  className="h-11 px-3 rounded-2xl cta-sky-gradient text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md hover:scale-[1.02] transition-transform whitespace-nowrap"
                >
                  <CuteIcon name="copy" size={17} />
                  <span>คัดลอกข้อความ</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={() => void handleDownloadPdf()}
                  className="h-11 px-3 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50 hover:scale-[1.02] transition-transform whitespace-nowrap"
                >
                  <CuteIcon name={isExportingPdf ? 'hourglass' : 'pdf'} size={17} />
                  <span>{isExportingPdf ? 'กำลังสร้าง...' : 'โหลด PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-11 px-3 rounded-2xl cta-violet-gradient text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md hover:scale-[1.02] transition-transform whitespace-nowrap"
                >
                  <CuteIcon name="print" size={17} />
                  <span>พิมพ์ A4</span>
                </button>
              </div>

              {/* Crisp White Printable / Shareable Invoice Sheet */}
              <div
                ref={invoiceCardRef}
                className="bg-white text-slate-900 rounded-2xl border border-slate-300 shadow-xl overflow-hidden"
              >
                {/* Top Red/Teal Corporate Accent */}
                <div className="h-2.5 w-full bg-gradient-to-r from-rose-600 via-red-600 to-amber-500" />

                <div className="p-5 sm:p-7 flex flex-col gap-5">
                  {/* Seller & Invoice Title Header */}
                  <div className="flex flex-wrap justify-between items-start gap-4 border-b-2 border-slate-200 pb-4">
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-[20px] sm:text-[22px] font-extrabold text-slate-900 leading-tight">
                        {paymentInfo.companyName}
                        {paymentInfo.branchName ? (
                          <span className="ml-2 text-[12px] font-semibold text-slate-500">
                            ({paymentInfo.branchName})
                          </span>
                        ) : null}
                      </div>
                      {paymentInfo.address && (
                        <p className="text-[12px] text-slate-600 mt-1 leading-relaxed">
                          {paymentInfo.address}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[12px] text-slate-600 mt-1">
                        {paymentInfo.taxId && (
                          <span>เลขประจำตัวผู้เสียภาษี: {paymentInfo.taxId}</span>
                        )}
                        {paymentInfo.phone && <span>โทร: {paymentInfo.phone}</span>}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-display text-[22px] sm:text-[24px] font-extrabold text-rose-700 leading-none">
                        ใบแจ้งหนี้
                      </div>
                      <div className="text-[11px] font-bold tracking-widest text-slate-500 uppercase mt-1">
                        INVOICE
                      </div>
                      <div
                        className={`inline-block mt-2 px-2.5 py-0.5 rounded-full border-2 font-label text-[11px] font-extrabold ${statusMeta.stampClass}`}
                      >
                        {statusMeta.label}
                      </div>
                    </div>
                  </div>

                  {/* Customer Info & Invoice Meta Box */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-[12.5px]">
                    <div className="sm:col-span-7 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                      <div className="text-[11px] font-bold text-slate-500 mb-1">
                        เรียกเก็บเงินจาก (ลูกค้า)
                      </div>
                      <div className="text-[15.5px] font-extrabold text-slate-900">
                        {draft.customerName.trim() || '— ยังไม่ได้ระบุชื่อลูกค้า —'}
                      </div>
                      {draft.customerAddress && (
                        <div className="text-slate-600 mt-0.5 leading-snug">
                          {draft.customerAddress}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-slate-600 mt-1">
                        {draft.customerPhone && <span>โทร: {draft.customerPhone}</span>}
                        {draft.customerTaxId && <span>Tax ID: {draft.customerTaxId}</span>}
                      </div>
                    </div>

                    <div className="sm:col-span-5 rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col justify-between gap-1.5">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 font-medium">เลขที่:</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {draft.invoiceNo || '-'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 font-medium">วันที่ออก:</span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {formatThaiDateLabel(draft.issueDate)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2 pt-1 border-t border-slate-200">
                        <span className="text-rose-700 font-bold">ครบกำหนดโอน:</span>
                        <span className="font-extrabold text-rose-700 tabular-nums">
                          {formatThaiDateLabel(draft.dueDate)}
                        </span>
                      </div>
                      {draft.pickupWindow && (
                        <div className="flex justify-between gap-2 pt-1 border-t border-slate-200">
                          <span className="text-sky-700 font-bold">รับสินค้า:</span>
                          <span className="font-bold text-sky-800">{draft.pickupWindow}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Itemized Table */}
                  <div className="overflow-x-auto rounded-xl border border-slate-300">
                    <table className="w-full border-collapse text-[12.5px]">
                      <thead>
                        <tr className="bg-slate-900 text-white">
                          <th className="py-2.5 px-2.5 text-center w-9 font-bold">#</th>
                          <th className="py-2.5 px-3 text-left font-bold">รายการสินค้า</th>
                          <th className="py-2.5 px-2.5 text-right w-20 font-bold">กก.</th>
                          <th className="py-2.5 px-2.5 text-right w-22 font-bold">ราคา/กก.</th>
                          <th className="py-2.5 px-3 text-right w-28 font-bold">จำนวนเงิน</th>
                        </tr>
                      </thead>
                      <tbody>
                        {draft.items.filter((i) => i.description.trim() || i.qtyKg > 0).length ===
                        0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-6 text-center text-slate-400 font-medium"
                            >
                              ยังไม่มีรายการสินค้า — กด “ดึงยอดจอง” หรือพิมพ์รายการด้านซ้าย
                            </td>
                          </tr>
                        ) : (
                          draft.items
                            .filter((i) => i.description.trim() || i.qtyKg > 0)
                            .map((item, idx) => {
                              const lineTotal =
                                (Number(item.qtyKg) || 0) * (Number(item.unitPrice) || 0);
                              return (
                                <tr
                                  key={item.id}
                                  className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}
                                >
                                  <td className="py-2.5 px-2.5 text-center text-slate-500 border-t border-slate-200 tabular-nums">
                                    {idx + 1}
                                  </td>
                                  <td className="py-2.5 px-3 border-t border-slate-200">
                                    <div className="font-bold text-slate-900">
                                      {item.description || '-'}
                                    </div>
                                    {item.shiftNote && (
                                      <div className="text-[11px] text-slate-500">
                                        {item.shiftNote}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-right border-t border-slate-200 font-mono font-semibold tabular-nums">
                                    {item.qtyKg.toLocaleString('th-TH')}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-right border-t border-slate-200 font-mono font-semibold tabular-nums">
                                    {formatBaht(item.unitPrice)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right border-t border-slate-200 font-mono font-bold text-slate-900 tabular-nums">
                                    {formatBaht(lineTotal)}
                                  </td>
                                </tr>
                              );
                            })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary Totals + Thai Baht Text */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
                    <div className="sm:col-span-7 flex flex-col justify-between gap-2">
                      <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5">
                        <div className="text-[11px] font-bold text-rose-700">
                          จำนวนเงินตัวอักษร
                        </div>
                        <div className="text-[13.5px] font-extrabold text-slate-900 mt-0.5">
                          ({numberToThaiBahtText(draftTotals.grandTotal)})
                        </div>
                      </div>
                      <div className="text-[12px] text-slate-600 px-1">
                        รวมน้ำหนักทั้งหมด:{' '}
                        <strong className="text-slate-900 tabular-nums">
                          {draftTotals.totalKg.toLocaleString('th-TH')} กก.
                        </strong>
                      </div>
                    </div>

                    <div className="sm:col-span-5 rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-col gap-1.5 text-[12.5px]">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-600">รวมเป็นเงิน</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatBaht(draftTotals.subtotal)} บ.
                        </span>
                      </div>
                      {draftTotals.discount > 0 && (
                        <div className="flex justify-between gap-2 text-rose-700">
                          <span>ส่วนลด</span>
                          <span className="font-mono font-semibold tabular-nums">
                            -{formatBaht(draftTotals.discount)} บ.
                          </span>
                        </div>
                      )}
                      {draft.vatMode === 'exclude' && (
                        <div className="flex justify-between gap-2 text-slate-600">
                          <span>ภาษีมูลค่าเพิ่ม 7%</span>
                          <span className="font-mono font-semibold tabular-nums">
                            {formatBaht(draftTotals.vatAmount)} บ.
                          </span>
                        </div>
                      )}
                      {draft.vatMode === 'include' && (
                        <div className="flex justify-between gap-2 text-slate-500 text-[11.5px]">
                          <span>(รวม VAT 7% แล้ว)</span>
                          <span className="font-mono tabular-nums">
                            {formatBaht(draftTotals.vatAmount)} บ.
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between items-baseline gap-2 pt-2 mt-1 border-t-2 border-rose-500">
                        <span className="font-extrabold text-slate-900 text-[13.5px]">
                          ยอดโอนสุทธิ
                        </span>
                        <span className="font-mono font-extrabold text-rose-700 text-[19px] tabular-nums">
                          {formatBaht(draftTotals.grandTotal)} บ.
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bank Transfer Details Box */}
                  <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50/70 p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-display text-[13.5px] font-extrabold text-emerald-900">
                        ช่องทางการโอนเงินชำระค่าสินค้า
                      </div>
                      {paymentInfo.accountNumber && (
                        <button
                          type="button"
                          onClick={() =>
                            void copyTextSafe(
                              paymentInfo.accountNumber,
                              'คัดลอกเลขบัญชีแล้ว'
                            )
                          }
                          className="no-print px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-label text-[11px] font-bold cursor-pointer hover:bg-emerald-700"
                        >
                          คัดลอกเลขบัญชี
                        </button>
                      )}
                    </div>

                    {hasBankSetup ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
                        {paymentInfo.accountNumber && (
                          <div>
                            <div className="font-bold text-slate-900">
                              {paymentInfo.bankName}
                            </div>
                            <div className="font-mono text-[17px] font-extrabold text-emerald-800 tracking-wide mt-0.5 tabular-nums">
                              {paymentInfo.accountNumber}
                            </div>
                            {paymentInfo.accountName && (
                              <div className="text-slate-700 font-medium">
                                ชื่อบัญชี: {paymentInfo.accountName}
                              </div>
                            )}
                          </div>
                        )}
                        {paymentInfo.promptPayId && (
                          <div className="sm:border-l sm:border-emerald-300 sm:pl-3">
                            <div className="font-bold text-slate-900">พร้อมเพย์ (PromptPay)</div>
                            <div className="font-mono text-[16px] font-extrabold text-emerald-800 tracking-wide mt-0.5 tabular-nums">
                              {paymentInfo.promptPayId}
                            </div>
                            {paymentInfo.accountName && (
                              <div className="text-slate-700 font-medium">
                                ชื่อ: {paymentInfo.accountName}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-[12.5px] text-amber-800 font-medium">
                        กรุณากรอกเลขบัญชีธนาคารในแท็บ “ตั้งค่าบัญชีรับโอน” เพื่อแสดงข้อมูลให้ลูกค้าโอน
                      </div>
                    )}
                  </div>

                  {/* Note & Footer Signatures */}
                  {draft.note && (
                    <div className="text-[12px] text-slate-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      <strong>หมายเหตุ:</strong> {draft.note}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-8 pt-5 mt-1 border-t border-slate-200 text-center text-[11.5px] text-slate-500">
                    <div>
                      <div className="border-b border-dashed border-slate-400 h-7 mb-1.5" />
                      <div>ผู้รับสินค้า / ผู้ชำระเงิน</div>
                    </div>
                    <div>
                      <div className="border-b border-dashed border-slate-400 h-7 mb-1.5" />
                      <div>ผู้ออกใบแจ้งหนี้ ({paymentInfo.companyName})</div>
                    </div>
                  </div>
                </div>
              </div>

              {linePreviewText && (
                <div className="no-print rounded-2xl glass-panel border border-sky-200 p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-[12px] font-bold text-sky-800 dark:text-sky-200">
                      ตัวอย่างข้อความที่คัดลอกส่ง LINE
                    </span>
                    <button
                      type="button"
                      onClick={() => setLinePreviewText(null)}
                      className="text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <CuteIcon name="close" size={16} />
                    </button>
                  </div>
                  <pre className="text-[12px] font-body whitespace-pre-wrap bg-white/90 dark:bg-slate-900 rounded-xl p-3 border border-slate-200 dark:border-slate-700">
                    {linePreviewText}
                  </pre>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: INVOICE HISTORY & PAYMENT TRACKING */}
        {activeTab === 'history' && (
          <section className="flex flex-col gap-4 no-print">
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-3xl p-4 text-white bg-gradient-to-br from-amber-500 via-orange-500 to-yellow-500 shadow-lg">
                <div className="font-label text-[12.5px] font-bold text-white/90">
                  ยอดรอโอน ({historyStats.pendingCount} บิล)
                </div>
                <div className="font-mono text-[26px] font-extrabold tabular-nums mt-1">
                  {formatBaht(historyStats.pendingBaht)} บ.
                </div>
              </div>
              <div className="rounded-3xl p-4 text-white bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500 shadow-lg">
                <div className="font-label text-[12.5px] font-bold text-white/90">
                  โอนแล้ว ({historyStats.paidCount} บิล)
                </div>
                <div className="font-mono text-[26px] font-extrabold tabular-nums mt-1">
                  {formatBaht(historyStats.paidBaht)} บ.
                </div>
              </div>
              <div className="rounded-3xl p-4 text-white bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-500 shadow-lg">
                <div className="font-label text-[12.5px] font-bold text-white/90">
                  ใบแจ้งหนี้ทั้งหมด
                </div>
                <div className="font-mono text-[26px] font-extrabold tabular-nums mt-1">
                  {historyStats.totalCount} บิล
                </div>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="rounded-2xl glass-panel border border-white/75 p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'รอโอน', 'โอนแล้ว', 'ยกเลิก'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setHistoryFilter(st)}
                    className={`h-8 px-3 rounded-xl font-label text-[12px] font-bold cursor-pointer transition-all ${
                      historyFilter === st
                        ? 'cta-sky-gradient text-white shadow-xs'
                        : 'bg-white/80 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {st === 'all' ? 'ทั้งหมด' : STATUS_BADGE_MAP[st].label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="ค้นหาชื่อลูกค้า หรือเลขบิล..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="h-9 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[12.5px] min-w-[220px]"
              />
            </div>

            {/* History List */}
            {filteredHistory.length === 0 ? (
              <div className="rounded-3xl glass-panel border border-white/75 p-10 text-center flex flex-col items-center gap-3">
                <CuteChickenSprite variant="confirm" size={52} active />
                <div className="font-display text-[16px] font-bold text-slate-700 dark:text-slate-200">
                  ยังไม่มีใบแจ้งหนี้ที่ตรงเงื่อนไข
                </div>
                <button
                  type="button"
                  onClick={handleNewBlankInvoice}
                  className="h-10 px-4 rounded-xl cta-emerald-gradient text-white font-label text-[13px] font-bold cursor-pointer"
                >
                  + สร้างใบแจ้งหนี้ใบแรก
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {filteredHistory.map((inv) => {
                  const totals = calculateInvoiceTotals(
                    inv.items,
                    inv.discountBaht,
                    inv.vatMode
                  );
                  const meta = STATUS_BADGE_MAP[inv.status];
                  return (
                    <motion.div
                      key={inv.id}
                      whileHover={{ scale: 1.005 }}
                      className="rounded-2xl glass-panel border border-white/80 dark:border-white/15 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[13px] font-extrabold text-teal-800 dark:text-teal-200">
                            {inv.invoiceNo}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border font-label text-[11px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="font-display text-[16px] font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                          {inv.customerName}
                        </div>
                        <div className="font-label text-[12px] text-slate-500 dark:text-slate-300 mt-0.5 tabular-nums">
                          ออก {formatThaiDateLabel(inv.issueDate)} · ครบกำหนด{' '}
                          {formatThaiDateLabel(inv.dueDate)} ·{' '}
                          {totals.totalKg.toLocaleString('th-TH')} กก.
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="font-mono text-[18px] font-extrabold text-rose-600 dark:text-rose-300 tabular-nums mr-2">
                          {formatBaht(totals.grandTotal)} บ.
                        </div>

                        {inv.status !== 'โอนแล้ว' ? (
                          <button
                            type="button"
                            onClick={() => handleToggleInvoiceStatus(inv.id, 'โอนแล้ว')}
                            className="h-9 px-3 rounded-xl cta-emerald-gradient text-white font-label text-[12px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            กดโอนแล้ว ✓
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleInvoiceStatus(inv.id, 'รอโอน')}
                            className="h-9 px-3 rounded-xl bg-amber-100 text-amber-800 border border-amber-300 font-label text-[12px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            เปลี่ยนเป็นรอโอน
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setDraft(inv);
                            setActiveTab('editor');
                          }}
                          className="h-9 px-3 rounded-xl cta-sky-gradient text-white font-label text-[12px] font-bold cursor-pointer flex items-center gap-1"
                        >
                          <CuteIcon name="edit" size={14} />
                          <span>เปิดดู</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleCopyLineText(inv)}
                          className="h-9 px-3 rounded-xl bg-white/90 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 font-label text-[12px] font-bold cursor-pointer flex items-center gap-1"
                        >
                          <CuteIcon name="copy" size={14} />
                          <span>LINE</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteInvoice(inv.id)}
                          aria-label="ลบใบแจ้งหนี้"
                          className="h-9 w-9 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-700 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                        >
                          <CuteIcon name="trash" size={15} />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: SELLER & BANK ACCOUNT SETUP */}
        {activeTab === 'bank' && (
          <section className="max-w-2xl w-full mx-auto rounded-3xl glass-panel border-2 border-violet-200/90 dark:border-violet-500/35 p-5 flex flex-col gap-4 no-print">
            <div>
              <h2 className="font-display text-[18px] font-extrabold text-violet-800 dark:text-violet-200">
                ตั้งค่าข้อมูลผู้ขายและบัญชีรับโอน
              </h2>
              <p className="font-label text-[12.5px] text-slate-600 dark:text-slate-300 mt-0.5">
                กรอกครั้งเดียว ระบบจะนำไปแสดงในใบแจ้งหนี้ทุกฉบับและข้อความส่ง LINE อัตโนมัติ (เก็บไว้ในเครื่องนี้)
              </p>
            </div>

            <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300/80 p-3 flex flex-col sm:flex-row items-center gap-3">
              <img
                src={PAYMENT_CARD_IMAGE_URL}
                alt="บัตรช่องทางชำระเงิน บริษัท สยามฟีดแอนด์ฟู้ด จำกัด"
                className="w-28 h-28 rounded-xl object-cover border border-amber-200 shadow-sm shrink-0"
              />
              <div className="flex-1 min-w-0 text-center sm:text-left">
                <div className="font-display text-[14px] font-bold text-amber-950 dark:text-amber-100">
                  รูปบัตรช่องทางชำระเงิน (พร้อมส่งลูกค้า)
                </div>
                <div className="font-label text-[12px] text-slate-700 dark:text-slate-300 mt-0.5">
                  ธนาคารกสิกรไทย (ออมทรัพย์) · 038-153-1341 · บริษัท สยามฟีดแอนด์ฟู้ด จำกัด
                </div>
                <a
                  href={PAYMENT_CARD_IMAGE_URL}
                  download="ช่องทางชำระเงิน-สยามฟีดแอนด์ฟู้ด-0381531341.jpg"
                  className="inline-flex items-center gap-1.5 mt-2 h-8 px-3 rounded-xl cta-amber-gradient text-white font-label text-[12px] font-bold"
                >
                  <CuteIcon name="download" size={14} />
                  <span>บันทึกรูปบัตรเลขบัญชี</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                  ชื่อบริษัท / ชื่อร้าน
                </span>
                <input
                  type="text"
                  value={paymentInfo.companyName}
                  onChange={(e) =>
                    setPaymentInfo({ ...paymentInfo, companyName: e.target.value })
                  }
                  className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13.5px] font-semibold"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                  สาขา (ถ้ามี)
                </span>
                <input
                  type="text"
                  placeholder="สำนักงานใหญ่"
                  value={paymentInfo.branchName}
                  onChange={(e) =>
                    setPaymentInfo({ ...paymentInfo, branchName: e.target.value })
                  }
                  className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px]"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                ที่อยู่บริษัท / โรงงาน
              </span>
              <input
                type="text"
                placeholder="เลขที่ ถนน ตำบล อำเภอ จังหวัด รหัสไปรษณีย์"
                value={paymentInfo.address}
                onChange={(e) => setPaymentInfo({ ...paymentInfo, address: e.target.value })}
                className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                  เลขประจำตัวผู้เสียภาษี (13 หลัก)
                </span>
                <input
                  type="text"
                  value={paymentInfo.taxId}
                  onChange={(e) => setPaymentInfo({ ...paymentInfo, taxId: e.target.value })}
                  className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[13px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                  เบอร์โทรติดต่อ
                </span>
                <input
                  type="text"
                  value={paymentInfo.phone}
                  onChange={(e) => setPaymentInfo({ ...paymentInfo, phone: e.target.value })}
                  className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px]"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700 flex flex-col gap-3">
              <h3 className="font-display text-[15px] font-bold text-emerald-700 dark:text-emerald-300">
                บัญชีธนาคารรับโอนเงิน
              </h3>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                    ธนาคาร
                  </span>
                  <button
                    type="button"
                    onClick={() => setBankCustomMode((v) => !v)}
                    className="font-label text-[11.5px] font-bold text-violet-700 dark:text-violet-300 underline cursor-pointer"
                  >
                    {bankCustomMode ? 'เลือกจากรายการ' : 'พิมพ์ชื่อธนาคารเอง'}
                  </button>
                </div>
                {bankCustomMode ? (
                  <input
                    type="text"
                    placeholder="ระบุชื่อธนาคาร"
                    value={paymentInfo.bankName}
                    onChange={(e) =>
                      setPaymentInfo({ ...paymentInfo, bankName: e.target.value })
                    }
                    className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px]"
                  />
                ) : (
                  <select
                    value={paymentInfo.bankName}
                    onChange={(e) =>
                      setPaymentInfo({ ...paymentInfo, bankName: e.target.value })
                    }
                    className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px] font-semibold"
                  >
                    {THAI_BANKS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                    เลขที่บัญชีธนาคาร
                  </span>
                  <input
                    type="text"
                    placeholder="xxx-x-xxxxx-x"
                    value={paymentInfo.accountNumber}
                    onChange={(e) =>
                      setPaymentInfo({ ...paymentInfo, accountNumber: e.target.value })
                    }
                    className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[14px] font-bold"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                    ชื่อบัญชี
                  </span>
                  <input
                    type="text"
                    placeholder="บจก. ... / ชื่อ-นามสกุล"
                    value={paymentInfo.accountName}
                    onChange={(e) =>
                      setPaymentInfo({ ...paymentInfo, accountName: e.target.value })
                    }
                    className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px] font-semibold"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                  เบอร์โทร / เลขพร้อมเพย์ (ถ้ามี)
                </span>
                <input
                  type="text"
                  placeholder="08x-xxx-xxxx หรือเลขนิติบุคคล 13 หลัก"
                  value={paymentInfo.promptPayId}
                  onChange={(e) =>
                    setPaymentInfo({ ...paymentInfo, promptPayId: e.target.value })
                  }
                  className="h-10 px-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[13.5px]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                  เงื่อนไข / หมายเหตุเริ่มต้นในใบแจ้งหนี้
                </span>
                <textarea
                  rows={2}
                  value={paymentInfo.defaultNote}
                  onChange={(e) =>
                    setPaymentInfo({ ...paymentInfo, defaultNote: e.target.value })
                  }
                  className="p-3 rounded-xl bg-white/95 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-label text-[13px] resize-none"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleSavePaymentInfo}
                className="h-11 px-6 rounded-2xl cta-emerald-gradient text-white font-label text-[13.5px] font-bold cursor-pointer shadow-md hover:scale-[1.02] transition-transform"
              >
                บันทึกข้อมูลบัญชีรับโอน ✓
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
