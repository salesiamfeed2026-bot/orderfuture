import React, { useEffect, useMemo, useRef, useState } from 'react';

import {
  DAYS_FULL,
  DAYS_SHORT,
  cleanCustomerDisplayName,
  formatThaiDayDate,
  getRecommendedSurplusPrice,
  normalizeCustomerName,
  normalizeProductBaseName,
  useAppStore,
} from '../store/useAppStore';
import type { SurplusBid, SurplusBidItem, SurplusCondition, SurplusTabId } from '../types';
import {
  analyzeSurplusDocument,
  prepareDocumentForAi,
  type SurplusExtractionItem,
} from '../utils/aiDocumentClient';
import { exportElementToPdf, exportElementToPng } from '../utils/pdfExport';
import { motion } from 'motion/react';
import { getWeekdayColor } from '../utils/weekdayColors';
import { CuteIcon } from './CuteIcons';
import { CuteChickenSprite } from './CuteChickenSprite';
import {
  WorkflowStepFooter,
  WorkflowStepper,
  type WorkflowStepItem,
} from './WorkflowStepNav';
import {
  createInvoiceId,
  createInvoiceItemId,
  generateNextInvoiceNo,
  getTodayIso,
  readCompanyPaymentInfo,
  readInvoices,
  writeInvoices,
  type InvoiceRecord,
} from '../utils/invoiceStore';
import { SurplusConfirmInvoiceModal } from './SurplusConfirmInvoiceModal';

const CORE_SURPLUS_DEFAULTS = ['อกไก่', 'น่องติดสะโพก', 'โครงไก่', 'สันใน'];
const COMMON_EXTRA_PARTS: { name: string; defaultPrice: number }[] = [
  { name: 'ปีกกลาง', defaultPrice: 95 },
  { name: 'ปีกบน', defaultPrice: 68 },
  { name: 'ปลายปีก', defaultPrice: 45 },
  { name: 'ตีนไก่', defaultPrice: 72 },
  { name: 'เครื่องใน', defaultPrice: 48 },
  { name: 'ตับไก่', defaultPrice: 52 },
  { name: 'หนังไก่', defaultPrice: 38 },
  { name: 'เอ็นข้อไก่', defaultPrice: 88 },
  { name: 'เนื้อสะโพกล้วน', defaultPrice: 78 },
  { name: 'เนื้อน่องติดหนัง', defaultPrice: 64 },
];

const PICKUP_SHIFT_OPTIONS = ['กะเช้า (A)', 'กะดึก (B)', 'รอบบ่าย', 'รอบเย็น'] as const;

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatPickupDateThai(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [y, m, d] = parts;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y + 543}`;
}

function buildPickupNote(
  pickupDate: string,
  pickupShift: string,
  rawNote: string
): string | undefined {
  const parts: string[] = [];
  if (pickupDate) {
    const label = formatPickupDateThai(pickupDate);
    parts.push(`รับสินค้า: ${label}${pickupShift ? ` ${pickupShift}` : ''}`);
  } else if (pickupShift) {
    parts.push(`รับสินค้า: ${pickupShift}`);
  }
  const trimmed = rawNote.trim();
  if (trimmed) parts.push(trimmed);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

function extractPickupFromNote(note?: string): { pickupWindow?: string; noteBody: string } {
  if (!note) return { noteBody: '' };
  const match = note.match(/^รับสินค้า:\s*([^·]+?)(?:\s*·\s*(.*))?$/);
  if (!match) return { noteBody: note };
  return {
    pickupWindow: match[1].trim(),
    noteBody: (match[2] || '').trim(),
  };
}

export const DailySurplus: React.FC = () => {
  const {
    state,
    setScreen,
    surplusTab,
    setSurplusTab,
    isDark,
    toggleTheme,
    toastMessage,
    showToast,
    getSaleDayInfo,
    addSurplusLot,
    addSurplusLotsBatch,
    updateSurplusLot,
    deleteSurplusLot,
    addSurplusProduct,
    removeSurplusProduct,
    updateSurplusProductPrice,
    importSaleDaySurplus,
    addSurplusBid,
    updateSurplusBid,
    mergeDuplicateCustomerBids,
    removeSurplusBid,
    executeRecommendedPlan,
    executeSurplusBid,
    toggleSurplusBidBundle,
    sellProductToBid,
    totalSurplusRemainingKg,
    optimalSurplusPlan,
  } = useAppStore();

  const coreProductSet = useMemo(
    () => new Set([...CORE_SURPLUS_DEFAULTS, ...state.products]),
    [state.products]
  );

  const productOptions = useMemo(() => {
    const set = new Set<string>([
      ...CORE_SURPLUS_DEFAULTS,
      ...state.products,
      ...(state.surplusProducts || []),
    ]);
    state.surplusLots.forEach((l) => {
      if (l.product) set.add(l.product);
    });
    return Array.from(set);
  }, [state.products, state.surplusProducts, state.surplusLots]);

  const getReferencePrice = (prodName: string): number => {
    if (!prodName) return 60;
    const customPrice = state.surplusPrices?.[prodName];
    if (typeof customPrice === 'number' && customPrice > 0) return customPrice;
    const directAnnounced = state.announcedPrices[prodName];
    if (typeof directAnnounced === 'number' && directAnnounced > 0) return directAnnounced;
    const baseKey = normalizeProductBaseName(prodName);
    const baseAnnounced = state.announcedPrices[baseKey];
    if (typeof baseAnnounced === 'number' && baseAnnounced > 0) return baseAnnounced;
    const preset = COMMON_EXTRA_PARTS.find((p) => p.name === prodName);
    return preset ? preset.defaultPrice : 60;
  };

  // Add surplus lot form
  const [lotProduct, setLotProduct] = useState('อกไก่');
  const [lotKg, setLotKg] = useState('');
  const [lotPrice, setLotPrice] = useState(() => String(getReferencePrice('อกไก่')));
  const [lotBatchText, setLotBatchText] = useState(() => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm} (อายุ 0 วัน)`;
  });
  const [lotCondition, setLotCondition] = useState<SurplusCondition>('ปกติ');
  const [importDayIdx, setImportDayIdx] = useState<number>(1);

  // Add custom surplus item state
  const [showAddProductBox, setShowAddProductBox] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductPrice, setNewProductPrice] = useState('65');
  const [showCatalogManager, setShowCatalogManager] = useState(false);
  const [editingCatalogPrices, setEditingCatalogPrices] = useState<Record<string, string>>({});

  // Lot search & inline lot editor
  const [lotSearch, setLotSearch] = useState('');
  const [editingLotId, setEditingLotId] = useState<string | null>(null);
  const [editingLotKg, setEditingLotKg] = useState('');

  // AI surplus image / file scanner state
  const [showAiSurplusPanel, setShowAiSurplusPanel] = useState(false);
  const [aiSurplusFile, setAiSurplusFile] = useState<File | null>(null);
  const [aiSurplusPreviewUrl, setAiSurplusPreviewUrl] = useState<string | null>(null);
  const [aiSurplusText, setAiSurplusText] = useState('');
  const [aiSurplusLoading, setAiSurplusLoading] = useState(false);
  const [aiSurplusError, setAiSurplusError] = useState<string | null>(null);
  const [aiSurplusSummary, setAiSurplusSummary] = useState<string | null>(null);
  const [aiSurplusItems, setAiSurplusItems] = useState<SurplusExtractionItem[]>([]);
  const [aiSurplusDragActive, setAiSurplusDragActive] = useState(false);
  const aiSurplusInputRef = useRef<HTMLInputElement | null>(null);

  // Customer summary & price share modal state
  const [showShareSummaryModal, setShowShareSummaryModal] = useState(false);
  const [sharePreviewMode, setSharePreviewMode] = useState<'text' | 'image'>('text');
  const [sharePriceMode, setSharePriceMode] = useState<'recommended' | 'announced' | 'hide'>(
    'recommended'
  );
  const [shareShowKg, setShareShowKg] = useState(true);
  const [shareGroupSameProduct, setShareGroupSameProduct] = useState(true);
  const [shareShowCondition, setShareShowCondition] = useState(false);
  const [shareHeaderTitle, setShareHeaderTitle] = useState(() => {
    const todayStr = new Date().toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return `รายการของเหลือพร้อมส่งวันนี้ (${todayStr})`;
  });
  const [shareFooterNote, setShareFooterNote] = useState(
    'สนใจรายการไหนทักแจ้งจำนวนได้เลยครับ'
  );
  const [shareExcludedKeys, setShareExcludedKeys] = useState<Record<string, boolean>>({});
  const [shareCustomPrices, setShareCustomPrices] = useState<Record<string, string>>({});
  const [isExportingSharePng, setIsExportingSharePng] = useState(false);
  const shareCardRef = useRef<HTMLDivElement | null>(null);

  // Boss executive summary state
  const [bossSearch, setBossSearch] = useState('');
  const [bossSort, setBossSort] = useState<'value-desc' | 'pct-desc' | 'kg-desc'>('value-desc');
  const [isExportingBossFile, setIsExportingBossFile] = useState<'png' | 'pdf' | null>(null);
  const bossReportRef = useRef<HTMLDivElement | null>(null);

  // Instant confirmation + invoice modal after approving/previewing a surplus sale
  const [activeConfirmInvoice, setActiveConfirmInvoice] = useState<{
    invoice: InvoiceRecord;
    approved: boolean;
    initialMode?: 'confirm' | 'invoice';
  } | null>(null);
  const [surplusInvoicesTick, setSurplusInvoicesTick] = useState(0);

  const todaySurplusInvoices = useMemo(() => {
    const todayIso = getTodayIso();
    return readInvoices()
      .filter(
        (inv) =>
          inv.issueDate === todayIso &&
          inv.items.some((it) => (it.shiftNote || '').includes('ของเหลือ'))
      )
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surplusInvoicesTick]);

  // Recover surplus sales recorded in state.auditLogs before invoice auto-generation existed
  const recoveredSalesFromLogs = useMemo(() => {
    const existingKeys = new Set(
      todaySurplusInvoices.map((inv) => {
        const sumBaht = Math.round(inv.items.reduce((s, it) => s + it.qtyKg * it.unitPrice, 0));
        return `${inv.customerName.trim().toLowerCase()}::${sumBaht}`;
      })
    );
    const parseNum = (s: string) => Number(String(s).replace(/,/g, '')) || 0;
    const results: {
      logId: string;
      time: string;
      customer: string;
      product: string;
      kg: number;
      cash: number;
    }[] = [];

    for (const log of state.auditLogs) {
      const msg = (log.message || '').trim();
      // Stop at full app reset marker so pre-reset ghost bills never reappear
      if (msg.includes('รีเซ็ตระบบเริ่มใหม่ทั้งหมด')) break;
      // Pattern 1: executeSurplusBid -> ปิดการขายของเหลือให้ <customer> (<kg> กก. · <cash> บ.)
      const m1 = msg.match(
        /^ปิดการขายของเหลือให้\s+(.+?)\s*\(([\d,]+(?:\.\d+)?)\s*กก\.\s*·\s*([\d,]+(?:\.\d+)?)\s*บ\.\)$/
      );
      if (m1) {
        const customer = m1[1].trim();
        const kg = parseNum(m1[2]);
        const cash = Math.round(parseNum(m1[3]));
        const key = `${customer.toLowerCase()}::${cash}`;
        if (!existingKeys.has(key) && kg > 0 && cash > 0) {
          results.push({
            logId: log.id,
            time: log.time,
            customer,
            product: 'สินค้าของเหลือ (รวมตามบิล)',
            kg,
            cash,
          });
        }
        continue;
      }
      // Pattern 2: sellProductToBid -> ขาย <product> <kg> กก. ให้ <customer> (<cash> บ.)
      const m2 = msg.match(
        /^ขาย\s+(.+?)\s+([\d,]+(?:\.\d+)?)\s*กก\.\s*ให้\s+(.+?)\s*\(([\d,]+(?:\.\d+)?)\s*บ\.\)$/
      );
      if (m2) {
        const product = m2[1].trim();
        const kg = parseNum(m2[2]);
        const customer = m2[3].trim();
        const cash = Math.round(parseNum(m2[4]));
        const key = `${customer.toLowerCase()}::${cash}`;
        if (!existingKeys.has(key) && kg > 0 && cash > 0) {
          results.push({
            logId: log.id,
            time: log.time,
            customer,
            product,
            kg,
            cash,
          });
        }
      }
      if (results.length >= 20) break;
    }
    return results;
  }, [state.auditLogs, todaySurplusInvoices]);

  const handleOpenRecoveredSaleInvoice = (entry: {
    logId: string;
    time: string;
    customer: string;
    product: string;
    kg: number;
    cash: number;
  }) => {
    const avgPrice = entry.kg > 0 ? Math.round((entry.cash / entry.kg) * 100) / 100 : entry.cash;
    const exactMatch = Math.abs(avgPrice * entry.kg - entry.cash) <= 0.5;
    const item = exactMatch
      ? { product: entry.product, kg: entry.kg, pricePerKg: avgPrice }
      : {
          product: `${entry.product} (${entry.kg.toLocaleString('th-TH')} กก.)`,
          kg: 1,
          pricePerKg: entry.cash,
        };
    const record = createSurplusInvoiceRecord(
      entry.customer,
      [item],
      `ดึงจากประวัติขาย ${entry.time}`,
      true
    );
    setActiveConfirmInvoice({ invoice: record, approved: true });
    showToast(`ดึงบิล ${entry.customer} (${entry.cash.toLocaleString('th-TH')} บ.) พร้อมส่ง LINE แล้ว!`);
  };

  const createSurplusInvoiceRecord = (
    customerName: string,
    items: { product: string; kg: number; pricePerKg: number }[],
    note?: string,
    persist = false
  ): InvoiceRecord => {
    const existing = readInvoices();
    const pay = readCompanyPaymentInfo();
    const todayIso = getTodayIso();
    const nowIso = new Date().toISOString();
    const parsedPickup = extractPickupFromNote(note);
    const record: InvoiceRecord = {
      id: createInvoiceId(),
      invoiceNo: generateNextInvoiceNo(existing, todayIso),
      issueDate: todayIso,
      dueDate: todayIso,
      customerName: customerName.trim() || 'ลูกค้า',
      pickupWindow: parsedPickup.pickupWindow,
      items: items.map((it) => ({
        id: createInvoiceItemId(),
        description: it.product,
        shiftNote: 'ของเหลือรายวัน',
        qtyKg: Number(it.kg) || 0,
        unitPrice: Number(it.pricePerKg) || 0,
      })),
      discountBaht: 0,
      vatMode: 'none',
      note: parsedPickup.noteBody
        ? `${pay.defaultNote} · ${parsedPickup.noteBody}`
        : pay.defaultNote,
      status: 'รอโอน',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    if (persist) {
      writeInvoices([record, ...existing]);
      setSurplusInvoicesTick((t) => t + 1);
    }
    return record;
  };

  const handlePreviewSurplusInvoice = (
    customerName: string,
    items: { product: string; kg: number; pricePerKg: number }[],
    note?: string,
    initialMode: 'confirm' | 'invoice' = 'confirm'
  ) => {
    const record = createSurplusInvoiceRecord(customerName, items, note, false);
    setActiveConfirmInvoice({ invoice: record, approved: false, initialMode });
  };

  const handleApproveBidAndShowInvoice = (
    bidIds: string[],
    customerName: string,
    items: { product: string; kg: number; pricePerKg: number }[],
    note?: string
  ) => {
    const ok = executeSurplusBid(bidIds);
    if (!ok) return;
    const record = createSurplusInvoiceRecord(customerName, items, note, true);
    setActiveConfirmInvoice({ invoice: record, approved: true, initialMode: 'invoice' });
    showToast(`อนุมัติขายให้ ${customerName} แล้ว · สร้างใบแจ้งหนี้ ${record.invoiceNo} พร้อมส่ง LINE!`);
  };

  const handleSellSingleProductAndShowInvoice = (
    bidIds: string[],
    customerName: string,
    product: string,
    kg: number,
    pricePerKg: number
  ) => {
    const ok = sellProductToBid(bidIds, product);
    if (!ok) return;
    const record = createSurplusInvoiceRecord(
      customerName,
      [{ product, kg, pricePerKg }],
      undefined,
      true
    );
    setActiveConfirmInvoice({ invoice: record, approved: true, initialMode: 'invoice' });
    showToast(`ขาย ${product} ให้ ${customerName} แล้ว · เปิดใบแจ้งหนี้พร้อมส่ง LINE!`);
  };

  // Add bid form (single or multi-item bundle)
  const [bidCustomer, setBidCustomer] = useState('');
  const [bidProduct, setBidProduct] = useState('อกไก่');
  const [bidKg, setBidKg] = useState('');
  const [bidPrice, setBidPrice] = useState('');
  const [bidPickupDate, setBidPickupDate] = useState<string>(() => getTomorrowIso());
  const [bidPickupShift, setBidPickupShift] = useState<string>('กะเช้า (A)');
  const [bidNote, setBidNote] = useState('');
  const [bidIsBundle, setBidIsBundle] = useState(false);
  const [draftBidItems, setDraftBidItems] = useState<SurplusBidItem[]>([]);

  // Inline edit existing bid state
  const [editingBidId, setEditingBidId] = useState<string | null>(null);
  const [editBidCustomer, setEditBidCustomer] = useState('');
  const [editBidItems, setEditBidItems] = useState<SurplusBidItem[]>([]);
  const [editBidIsBundle, setEditBidIsBundle] = useState(false);
  const [editBidNote, setEditBidNote] = useState('');
  const [editAddProduct, setEditAddProduct] = useState('อกไก่');
  const [editAddKg, setEditAddKg] = useState('');
  const [editAddPrice, setEditAddPrice] = useState('');

  const availableByProduct = useMemo(
    () =>
      state.surplusLots.reduce<Record<string, number>>((acc, lot) => {
        acc[lot.product] = (acc[lot.product] || 0) + lot.remainingKg;
        return acc;
      }, {}),
    [state.surplusLots]
  );

  // Keep bidProduct synced with an available stock product when current selection has 0 stock
  useEffect(() => {
    const inStock = Object.entries(availableByProduct)
      .filter(([, rem]) => rem > 0)
      .map(([p]) => p);
    if (inStock.length > 0 && !(availableByProduct[bidProduct] > 0)) {
      setBidProduct(inStock[0]);
    } else if (!productOptions.includes(bidProduct) && productOptions.length > 0) {
      setBidProduct(productOptions[0]);
    }
  }, [availableByProduct, bidProduct, productOptions]);

  // Keep lotPrice synced when user selects another product
  const handleSelectLotProduct = (nextProd: string) => {
    if (nextProd === '__ADD_NEW__') {
      setShowAddProductBox(true);
      return;
    }
    setLotProduct(nextProd);
    setLotPrice(String(getReferencePrice(nextProd)));
  };

  const handleCreateSurplusProduct = (customName?: string, customPrice?: number) => {
    const nameToAdd = (customName ?? newProductName).trim();
    if (!nameToAdd) {
      showToast('กรุณาพิมพ์ชื่อสินค้าที่จะเพิ่ม');
      return;
    }
    const parsedPrice = Number(customPrice ?? newProductPrice);
    const priceVal = Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice) : 60;
    const ok = addSurplusProduct(nameToAdd, priceVal);
    if (ok || productOptions.includes(nameToAdd)) {
      setLotProduct(nameToAdd);
      setLotPrice(String(priceVal));
      if (!customName) {
        setNewProductName('');
        setNewProductPrice('65');
        setShowAddProductBox(false);
      }
    }
  };

  const highestBidForProduct = (prodName: string): number | null => {
    let maxPrice = 0;
    state.surplusBids.forEach((b) => {
      b.items.forEach((it) => {
        if (it.product === prodName && it.pricePerKg > maxPrice) {
          maxPrice = Math.round(it.pricePerKg);
        }
      });
    });
    return maxPrice > 0 ? maxPrice : null;
  };

  const handleAddSurplusLot = () => {
    const kg = Number(lotKg) || 0;
    if (kg <= 0) {
      showToast('กรุณาระบุจำนวน กก. ที่เหลือ');
      return;
    }
    const ageMatch = lotBatchText.match(/อายุ\s*(\d+)/);
    const ageDays = ageMatch ? Number(ageMatch[1]) : 0;
    const lotCode = `L-${String(new Date().getDate()).padStart(2, '0')}${String(
      new Date().getMonth() + 1
    ).padStart(2, '0')}`;
    const parsedPrice = Number(lotPrice);
    const announcedPrice =
      Number.isFinite(parsedPrice) && parsedPrice > 0
        ? Math.round(parsedPrice)
        : getReferencePrice(lotProduct);

    addSurplusLot({
      product: lotProduct,
      lotCode,
      ageDays,
      condition: lotCondition,
      remainingKg: kg,
      announcedPrice,
    });
    setLotKg('');
  };

  const handleSelectAiSurplusFile = async (file: File | null) => {
    setAiSurplusError(null);
    if (!file) {
      setAiSurplusFile(null);
      setAiSurplusPreviewUrl(null);
      return;
    }
    setAiSurplusFile(file);
    try {
      const prepared = await prepareDocumentForAi(file);
      if (prepared.previewDataUrl && prepared.mimeType.startsWith('image/')) {
        setAiSurplusPreviewUrl(prepared.previewDataUrl);
      } else {
        setAiSurplusPreviewUrl(null);
      }
    } catch (err) {
      setAiSurplusPreviewUrl(null);
      setAiSurplusError(err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ที่เลือกได้');
    }
  };

  const handlePasteAiSurplus = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const pastedFile = item.getAsFile();
        if (pastedFile) {
          e.preventDefault();
          const ext = pastedFile.type.split('/')[1] || 'png';
          const namedFile = new File([pastedFile], `clipboard-surplus.${ext}`, {
            type: pastedFile.type,
          });
          void handleSelectAiSurplusFile(namedFile);
          showToast('วางรูปภาพจากคลิปบอร์ดแล้ว');
          return;
        }
      }
    }
  };

  const handleAnalyzeSurplusWithAi = async () => {
    if (!aiSurplusFile && !aiSurplusText.trim()) {
      setAiSurplusError('กรุณาเลือกรูปภาพ วางรูป (Ctrl+V) หรือพิมพ์รายการของเหลือก่อนให้ AI อ่าน');
      return;
    }
    setAiSurplusLoading(true);
    setAiSurplusError(null);
    try {
      const priceMap = productOptions.reduce<Record<string, number>>((acc, p) => {
        acc[p] = getReferencePrice(p);
        return acc;
      }, {});
      const { result, prepared } = await analyzeSurplusDocument({
        products: productOptions,
        announcedPrices: priceMap,
        file: aiSurplusFile,
        pastedText: aiSurplusText,
      });
      if (prepared?.previewDataUrl && prepared.mimeType.startsWith('image/')) {
        setAiSurplusPreviewUrl(prepared.previewDataUrl);
      }
      const normalizedItems: SurplusExtractionItem[] = (result.items || []).map((it) => {
        const rawName = String(it.product || '').trim();
        const matchedOption =
          productOptions.find(
            (p) =>
              p === rawName ||
              normalizeProductBaseName(p) === normalizeProductBaseName(rawName)
          ) || rawName;
        const resolvedPrice =
          it.announcedPrice > 0 ? it.announcedPrice : getReferencePrice(matchedOption);
        return {
          ...it,
          product: matchedOption,
          announcedPrice: resolvedPrice,
        };
      });
      setAiSurplusSummary(result.summary);
      setAiSurplusItems(normalizedItems);
      if (normalizedItems.length === 0) {
        setAiSurplusError(
          'AI อ่านรูป/ไฟล์แล้วไม่พบรายการสินค้าที่เหลือ ลองถ่าย/ครอปเฉพาะตารางให้ชัดขึ้นหรือพิมพ์ข้อความเพิ่ม'
        );
      } else {
        showToast(`AI อ่านพบของเหลือ ${normalizedItems.length} รายการ`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถอ่านรูปภาพด้วย AI ได้';
      setAiSurplusError(msg);
      showToast(msg);
    } finally {
      setAiSurplusLoading(false);
    }
  };

  const handleApplyAiSurplus = (mode: 'append' | 'replace') => {
    const valid = aiSurplusItems.filter((it) => it.product.trim() && (Number(it.remainingKg) || 0) > 0);
    if (valid.length === 0) {
      setAiSurplusError('ไม่มีรายการที่มีน้ำหนักมากกว่า 0 กก. สำหรับบันทึก');
      return;
    }
    const now = new Date();
    const defaultLotCode = `L-${String(now.getDate()).padStart(2, '0')}${String(
      now.getMonth() + 1
    ).padStart(2, '0')}`;
    const count = addSurplusLotsBatch(
      valid.map((it) => ({
        product: it.product.trim(),
        lotCode: it.lotCode.trim() || defaultLotCode,
        ageDays: Math.max(0, Math.round(Number(it.ageDays) || 0)),
        condition: it.condition,
        remainingKg: Number(it.remainingKg) || 0,
        announcedPrice:
          Number(it.announcedPrice) > 0
            ? Math.round(Number(it.announcedPrice))
            : getReferencePrice(it.product.trim()),
      })),
      mode
    );
    if (count > 0) {
      setShowAiSurplusPanel(false);
      setAiSurplusFile(null);
      setAiSurplusPreviewUrl(null);
      setAiSurplusText('');
      setAiSurplusSummary(null);
      setAiSurplusItems([]);
      setAiSurplusError(null);
    }
  };

  const handleAddDraftBidItem = () => {
    const kg = Number(bidKg) || 0;
    const price = Number(bidPrice) || 0;
    if (kg <= 0 || price <= 0) {
      showToast('กรุณาระบุจำนวน กก. และราคาที่เสนอ');
      return;
    }
    setDraftBidItems((prev) => [...prev, { product: bidProduct, kg, pricePerKg: price }]);
    setBidKg('');
    setBidPrice('');
    showToast(`เพิ่ม ${bidProduct} ${kg} กก. ลงรายการข้อเสนอแล้ว`);
  };

  const handleAddBid = () => {
    const cust = bidCustomer.trim() || 'ลูกค้าใหม่';
    const currentKg = Number(bidKg) || 0;
    const currentPrice = Number(bidPrice) || 0;

    let items: SurplusBidItem[] = [...draftBidItems];
    if (items.length > 0) {
      if (currentKg > 0 && currentPrice > 0) {
        items.push({ product: bidProduct, kg: currentKg, pricePerKg: currentPrice });
      }
    } else {
      const refPrice = getReferencePrice(bidProduct);
      items = [
        {
          product: bidProduct,
          kg: currentKg > 0 ? currentKg : 50,
          pricePerKg: currentPrice > 0 ? currentPrice : Math.max(1, Math.round(refPrice * 0.9)),
        },
      ];
    }

    const combinedNote = buildPickupNote(bidPickupDate, bidPickupShift, bidNote);
    addSurplusBid({
      customer: cust,
      items,
      isBundle: bidIsBundle,
      note: combinedNote,
    });
    setBidCustomer('');
    setBidKg('');
    setBidPrice('');
    setBidNote('');
    setBidIsBundle(false);
    setDraftBidItems([]);
    showToast(
      `บันทึกออเดอร์ ${cust} แล้ว! กด "1. ส่งคอนเฟิร์มลูกค้า" ที่การ์ดด้านล่างได้ทันที`
    );
  };

  const existingBidCustomers = useMemo(() => {
    const seen = new Map<string, string>();
    state.surplusBids.forEach((b) => {
      const clean = cleanCustomerDisplayName(b.customer);
      const norm = normalizeCustomerName(clean);
      if (norm && !seen.has(norm)) {
        seen.set(norm, clean);
      }
    });
    return Array.from(seen.values());
  }, [state.surplusBids]);

  const matchedExistingCustomer = useMemo(() => {
    const norm = normalizeCustomerName(bidCustomer);
    if (!norm) return null;
    const found = state.surplusBids.find((b) => normalizeCustomerName(b.customer) === norm);
    return found ? cleanCustomerDisplayName(found.customer) || found.customer : null;
  }, [bidCustomer, state.surplusBids]);

  const startEditBid = (bid: SurplusBid) => {
    setEditingBidId(bid.id);
    setEditBidCustomer(cleanCustomerDisplayName(bid.customer) || bid.customer);
    setEditBidItems(bid.items.map((it) => ({ ...it })));
    setEditBidIsBundle(Boolean(bid.isBundle));
    setEditBidNote(bid.note || '');
    const defaultExtraProd =
      productOptions.find((p) => !bid.items.some((it) => it.product === p)) ||
      productOptions[0] ||
      'อกไก่';
    setEditAddProduct(defaultExtraProd);
    setEditAddKg('');
    setEditAddPrice('');
  };

  const cancelEditBid = () => {
    setEditingBidId(null);
    setEditBidItems([]);
    setEditAddKg('');
    setEditAddPrice('');
  };

  const handleAppendEditItem = () => {
    const kg = Number(editAddKg) || 0;
    const price = Number(editAddPrice) || 0;
    if (kg <= 0 || price <= 0) {
      showToast('กรุณาระบุจำนวน กก. และราคาที่เสนอ');
      return;
    }
    setEditBidItems((prev) => [
      ...prev,
      { product: editAddProduct, kg, pricePerKg: price },
    ]);
    setEditAddKg('');
    setEditAddPrice('');
  };

  const handleSaveEditBid = () => {
    if (!editingBidId) return;
    const cust = cleanCustomerDisplayName(editBidCustomer);
    if (!cust) {
      showToast('กรุณาระบุชื่อลูกค้า');
      return;
    }
    const nextItems = [...editBidItems];
    const pendingKg = Number(editAddKg) || 0;
    const pendingPrice = Number(editAddPrice) || 0;
    if (pendingKg > 0 && pendingPrice > 0) {
      nextItems.push({ product: editAddProduct, kg: pendingKg, pricePerKg: pendingPrice });
    }
    const validItems = nextItems
      .map((it) => ({
        product: it.product.trim(),
        kg: Number(it.kg) || 0,
        pricePerKg: Number(it.pricePerKg) || 0,
      }))
      .filter((it) => it.product && it.kg > 0 && it.pricePerKg > 0);
    if (validItems.length === 0) {
      showToast('ต้องมีรายการสินค้าที่จำนวนและราคามากกว่า 0 อย่างน้อย 1 รายการ');
      return;
    }
    const ok = updateSurplusBid(editingBidId, {
      customer: cust,
      items: validItems,
      isBundle: editBidIsBundle,
      note: editBidNote.trim() || undefined,
    });
    if (ok) {
      cancelEditBid();
    }
  };

  const openBidEditorFromAnalysis = (bidId: string) => {
    const target = state.surplusBids.find((b) => b.id === bidId);
    if (!target) return;
    startEditBid(target);
    setSurplusTab('bids');
  };

  const handleExecutePlan = () => {
    const legs = optimalSurplusPlan.plannedSaleLegs;
    if (legs.length === 0) {
      executeRecommendedPlan();
      return;
    }
    // Group legs by customer before executing so each customer gets one clean invoice
    const byCustomer = new Map<
      string,
      { customer: string; items: { product: string; kg: number; pricePerKg: number }[] }
    >();
    legs.forEach((leg) => {
      const key = leg.customer.trim().toLowerCase();
      const group = byCustomer.get(key) || { customer: leg.customer.trim(), items: [] };
      leg.items.forEach((it) => {
        if (it.kg > 0) {
          group.items.push({ product: it.product, kg: it.kg, pricePerKg: it.pricePerKg });
        }
      });
      byCustomer.set(key, group);
    });

    executeRecommendedPlan();

    const createdList: InvoiceRecord[] = [];
    const existing = readInvoices();
    const pay = readCompanyPaymentInfo();
    const todayIso = getTodayIso();
    const nowIso = new Date().toISOString();
    let seqPool = [...existing];
    byCustomer.forEach((group) => {
      if (group.items.length === 0) return;
      const rec: InvoiceRecord = {
        id: createInvoiceId(),
        invoiceNo: generateNextInvoiceNo(seqPool, todayIso),
        issueDate: todayIso,
        dueDate: todayIso,
        customerName: group.customer || 'ลูกค้า',
        items: group.items.map((it) => ({
          id: createInvoiceItemId(),
          description: it.product,
          shiftNote: 'ของเหลือรายวัน',
          qtyKg: Number(it.kg) || 0,
          unitPrice: Number(it.pricePerKg) || 0,
        })),
        discountBaht: 0,
        vatMode: 'none',
        note: pay.defaultNote,
        status: 'รอโอน',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      seqPool = [rec, ...seqPool];
      createdList.push(rec);
    });

    if (createdList.length > 0) {
      writeInvoices(seqPool);
      setSurplusInvoicesTick((t) => t + 1);
      setActiveConfirmInvoice({ invoice: createdList[0], approved: true });
      showToast(
        createdList.length > 1
          ? `ปิดการขายแล้ว! สร้างใบแจ้งหนี้ ${createdList.length} ราย กดส่ง LINE ได้ทันที`
          : `ปิดการขายให้ ${createdList[0].customerName} แล้ว! ส่งใบแจ้งหนี้ LINE ได้ทันที`
      );
    }
  };

  const selectedImportInfo = getSaleDayInfo(importDayIdx);
  const selectedImportUnsoldTotal = selectedImportInfo.isSaleDayClosed
    ? 0
    : selectedImportInfo.rows.reduce((s, r) => s + Math.max(0, r.remainingKg), 0);

  const tabs: WorkflowStepItem<SurplusTabId>[] = [
    {
      id: 'stock',
      number: 1,
      label: 'ของเหลือวันนี้',
      sub: totalSurplusRemainingKg > 0 ? `เหลือ ${totalSurplusRemainingKg.toLocaleString()} กก.` : 'ลงรายการ & ส่วนลด',
      status: state.surplusLots.length > 0 ? 'done' : 'pending',
    },
    {
      id: 'bids',
      number: 2,
      label: 'ข้อเสนอลูกค้า',
      sub: state.surplusBids.length > 0 ? `ลงแล้ว ${state.surplusBids.length} ข้อเสนอ` : 'บันทึกราคาเสนอซื้อ',
      status: state.surplusBids.length > 0 ? 'done' : 'pending',
      badgeText: state.surplusBids.length > 0 ? `${state.surplusBids.length}` : undefined,
    },
    {
      id: 'analyze',
      number: 3,
      label: 'เทียบควรขายใคร',
      sub: 'เปรียบเทียบความคุ้มค่า',
      status: 'pending',
    },
    {
      id: 'boss',
      number: 4,
      label: 'สรุปส่งหัวหน้า',
      sub: 'ปิดยอด & ส่ง LINE',
      status: 'pending',
    },
  ];
  const surplusStepIdx = tabs.findIndex((t) => t.id === surplusTab);
  const currentSurplusStep = tabs[Math.max(0, surplusStepIdx)];
  const prevSurplusStep = surplusStepIdx > 0 ? tabs[surplusStepIdx - 1] : null;
  const nextSurplusStep =
    surplusStepIdx >= 0 && surplusStepIdx < tabs.length - 1 ? tabs[surplusStepIdx + 1] : null;

  const totalSoldTodayKg = useMemo(
    () => state.surplusLots.reduce((s, l) => s + l.soldKg, 0),
    [state.surplusLots]
  );

  const filteredLots = useMemo(() => {
    const q = lotSearch.trim().toLowerCase();
    if (!q) return state.surplusLots;
    return state.surplusLots.filter(
      (l) => l.product.toLowerCase().includes(q) || l.lotCode.toLowerCase().includes(q)
    );
  }, [state.surplusLots, lotSearch]);

  const formatKgDisplay = (val: number): string => {
    const rounded = Math.round((Number(val) || 0) * 100) / 100;
    return rounded.toLocaleString();
  };

  const shareSummaryRows = useMemo(() => {
    const availableLots = state.surplusLots.filter((l) => l.remainingKg > 0);
    if (!shareGroupSameProduct) {
      return availableLots.map((lot) => {
        const recommendedPrice = getRecommendedSurplusPrice(lot, state.discountRules);
        return {
          key: lot.id,
          product: lot.product,
          subtitle: `ล็อต ${lot.lotCode}`,
          remainingKg: Math.round(lot.remainingKg * 100) / 100,
          recommendedPrice,
          announcedPrice: Math.round(lot.announcedPrice),
          conditionLabel: lot.condition,
        };
      });
    }

    const grouped = new Map<
      string,
      {
        product: string;
        remainingKg: number;
        weightedRecSum: number;
        weightedAnnSum: number;
        conditions: Set<SurplusCondition>;
        lotCount: number;
      }
    >();

    availableLots.forEach((lot) => {
      const rec = getRecommendedSurplusPrice(lot, state.discountRules);
      const existing = grouped.get(lot.product);
      if (existing) {
        existing.remainingKg += lot.remainingKg;
        existing.weightedRecSum += lot.remainingKg * rec;
        existing.weightedAnnSum += lot.remainingKg * lot.announcedPrice;
        existing.conditions.add(lot.condition);
        existing.lotCount += 1;
      } else {
        grouped.set(lot.product, {
          product: lot.product,
          remainingKg: lot.remainingKg,
          weightedRecSum: lot.remainingKg * rec,
          weightedAnnSum: lot.remainingKg * lot.announcedPrice,
          conditions: new Set([lot.condition]),
          lotCount: 1,
        });
      }
    });

    return Array.from(grouped.entries()).map(([product, g]) => {
      const safeKg = g.remainingKg > 0 ? g.remainingKg : 1;
      return {
        key: `group:${product}`,
        product,
        subtitle: g.lotCount > 1 ? `รวม ${g.lotCount} ล็อต` : '',
        remainingKg: Math.round(g.remainingKg * 100) / 100,
        recommendedPrice: Math.round(g.weightedRecSum / safeKg),
        announcedPrice: Math.round(g.weightedAnnSum / safeKg),
        conditionLabel: Array.from(g.conditions).join('/'),
      };
    });
  }, [state.surplusLots, state.discountRules, shareGroupSameProduct]);

  const activeShareRows = useMemo(
    () =>
      shareSummaryRows
        .filter((row) => !shareExcludedKeys[row.key])
        .map((row) => {
          const customRaw = shareCustomPrices[row.key];
          const customNum = customRaw !== undefined ? Number(customRaw) : NaN;
          const basePrice =
            sharePriceMode === 'announced' ? row.announcedPrice : row.recommendedPrice;
          const effectivePrice =
            sharePriceMode === 'hide'
              ? null
              : Number.isFinite(customNum) && customNum > 0
                ? Math.round(customNum)
                : basePrice;
          return {
            ...row,
            basePrice,
            effectivePrice,
          };
        }),
    [shareSummaryRows, shareExcludedKeys, shareCustomPrices, sharePriceMode]
  );

  const activeShareTotalKg = useMemo(
    () =>
      Math.round(activeShareRows.reduce((sum, r) => sum + r.remainingKg, 0) * 100) / 100,
    [activeShareRows]
  );

  const shareSummaryText = useMemo(() => {
    if (activeShareRows.length === 0) return '';
    const lines: string[] = [];
    if (shareHeaderTitle.trim()) {
      lines.push(shareHeaderTitle.trim());
    }
    activeShareRows.forEach((row, idx) => {
      const parts: string[] = [];
      if (shareShowKg) {
        parts.push(`เหลือ ${formatKgDisplay(row.remainingKg)} กก.`);
      }
      if (row.effectivePrice !== null) {
        parts.push(`${row.effectivePrice.toLocaleString()} บ./กก.`);
      }
      if (shareShowCondition && row.conditionLabel && row.conditionLabel !== 'ปกติ') {
        parts.push(`(${row.conditionLabel})`);
      }
      const detail = parts.length > 0 ? ` — ${parts.join(' · ')}` : '';
      lines.push(`${idx + 1}. ${row.product}${detail}`);
    });
    const totalLine = shareShowKg
      ? `รวม ${activeShareRows.length} รายการ (${formatKgDisplay(activeShareTotalKg)} กก.)`
      : `รวม ${activeShareRows.length} รายการ`;
    lines.push(totalLine);
    if (shareFooterNote.trim()) {
      lines.push(shareFooterNote.trim());
    }
    return lines.join('\n');
  }, [
    activeShareRows,
    activeShareTotalKg,
    shareHeaderTitle,
    shareFooterNote,
    shareShowKg,
    shareShowCondition,
  ]);

  const handleCopyShareText = async () => {
    if (!shareSummaryText) {
      showToast('กรุณาเลือกสินค้าอย่างน้อย 1 รายการก่อนคัดลอก');
      return;
    }
    try {
      await navigator.clipboard.writeText(shareSummaryText);
      showToast(`คัดลอกสรุปของเหลือ ${activeShareRows.length} รายการแล้ว`);
    } catch {
      const el = document.createElement('textarea');
      el.value = shareSummaryText;
      el.style.position = 'fixed';
      el.style.left = '-9999px';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      showToast(`คัดลอกสรุปของเหลือ ${activeShareRows.length} รายการแล้ว`);
    }
  };

  const handleDownloadSharePng = async () => {
    if (!shareCardRef.current || activeShareRows.length === 0) {
      showToast('กรุณาเลือกสินค้าอย่างน้อย 1 รายการก่อนบันทึกรูป');
      return;
    }
    setIsExportingSharePng(true);
    try {
      const d = new Date();
      const dateSlug = `${String(d.getDate()).padStart(2, '0')}-${String(
        d.getMonth() + 1
      ).padStart(2, '0')}-${d.getFullYear() + 543}`;
      await exportElementToPng(shareCardRef.current, `สรุปของเหลือ-${dateSlug}.png`);
      showToast('บันทึกรูปภาพสรุปของเหลือส่ง LINE แล้ว');
    } catch {
      showToast('ไม่สามารถสร้างรูปภาพได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsExportingSharePng(false);
    }
  };

  const bossCustomerSummaries = useMemo(() => {
    const highestOfferByProduct: Record<string, { maxPrice: number; topCustomer: string }> = {};
    optimalSurplusPlan.bidEvaluations.forEach((ev) => {
      ev.bid.items.forEach((it) => {
        const prod = it.product.trim();
        if (!prod || it.pricePerKg <= 0) return;
        const cur = highestOfferByProduct[prod];
        if (!cur || it.pricePerKg > cur.maxPrice) {
          highestOfferByProduct[prod] = {
            maxPrice: it.pricePerKg,
            topCustomer: ev.bid.customer,
          };
        }
      });
    });

    const recPriceByProduct: Record<string, number> = {};
    state.surplusLots.forEach((lot) => {
      if (lot.remainingKg > 0 && recPriceByProduct[lot.product] === undefined) {
        recPriceByProduct[lot.product] = getRecommendedSurplusPrice(lot, state.discountRules);
      }
    });

    const allocatedLookup = new Map<string, number>();
    optimalSurplusPlan.productComparisons.forEach((pc) => {
      pc.offers.forEach((off) => {
        if (off.allocatedKg > 0) {
          allocatedLookup.set(`${pc.product}::${off.bidIds.join('_')}`, off.allocatedKg);
        }
      });
    });

    const rows = optimalSurplusPlan.bidEvaluations.map((ev) => {
      const { bid } = ev;
      const mergedItemsMap = new Map<string, { product: string; kg: number; valueSum: number }>();
      bid.items.forEach((it) => {
        const prod = it.product.trim();
        if (!prod || it.kg <= 0) return;
        const prev = mergedItemsMap.get(prod);
        if (prev) {
          prev.kg += it.kg;
          prev.valueSum += it.kg * it.pricePerKg;
        } else {
          mergedItemsMap.set(prod, {
            product: prod,
            kg: it.kg,
            valueSum: it.kg * it.pricePerKg,
          });
        }
      });

      const items = Array.from(mergedItemsMap.values()).map((m) => {
        const offeredPrice = Math.round((m.valueSum / (m.kg || 1)) * 100) / 100;
        const normalPrice = getReferencePrice(m.product);
        const recPrice = recPriceByProduct[m.product] ?? normalPrice;
        const stockKg = availableByProduct[m.product] || 0;
        const diffNormalBaht = Math.round((offeredPrice - normalPrice) * 100) / 100;
        const diffNormalPct =
          normalPrice > 0 ? ((offeredPrice - normalPrice) / normalPrice) * 100 : 0;
        const bestInfo = highestOfferByProduct[m.product];
        const bestPrice = bestInfo ? bestInfo.maxPrice : offeredPrice;
        const topCustomer = bestInfo ? bestInfo.topCustomer : bid.customer;
        const isHighest = offeredPrice >= bestPrice;
        const allocatedKg = allocatedLookup.get(`${m.product}::${ev.bidIds.join('_')}`) || 0;
        const lineTotal = Math.round(m.valueSum);
        return {
          product: m.product,
          kg: Math.round(m.kg * 100) / 100,
          offeredPrice,
          normalPrice,
          recPrice,
          stockKg: Math.round(stockKg * 100) / 100,
          diffNormalBaht,
          diffNormalPct,
          bestPrice,
          topCustomer,
          isHighest,
          allocatedKg: Math.round(allocatedKg * 100) / 100,
          lineTotal,
        };
      });

      const totalKg = Math.round(items.reduce((s, it) => s + it.kg, 0) * 100) / 100;
      const totalOfferBaht = items.reduce((s, it) => s + it.lineTotal, 0);
      const totalNormalBaht = Math.round(
        items.reduce((s, it) => s + it.kg * it.normalPrice, 0)
      );
      const diffTotalBaht = totalOfferBaht - totalNormalBaht;
      const diffTotalPct =
        totalNormalBaht > 0 ? ((totalOfferBaht - totalNormalBaht) / totalNormalBaht) * 100 : 0;
      const allocatedTotalKg =
        Math.round(items.reduce((s, it) => s + it.allocatedKg, 0) * 100) / 100;

      return {
        bid,
        bidIds: ev.bidIds,
        accepted: ev.accepted,
        statusLabel: ev.statusLabel,
        reasonDetail: ev.reasonDetail,
        items,
        totalKg,
        totalOfferBaht,
        totalNormalBaht,
        diffTotalBaht,
        diffTotalPct,
        allocatedTotalKg,
      };
    });

    const q = bossSearch.trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            r.bid.customer.toLowerCase().includes(q) ||
            r.items.some((it) => it.product.toLowerCase().includes(q))
        )
      : rows;

    return [...filtered].sort((a, b) => {
      if (bossSort === 'pct-desc') return b.diffTotalPct - a.diffTotalPct;
      if (bossSort === 'kg-desc') return b.totalKg - a.totalKg;
      return b.totalOfferBaht - a.totalOfferBaht;
    });
  }, [
    optimalSurplusPlan.bidEvaluations,
    optimalSurplusPlan.productComparisons,
    state.surplusLots,
    state.discountRules,
    availableByProduct,
    bossSearch,
    bossSort,
  ]);

  const bossTotals = useMemo(() => {
    const customerCount = bossCustomerSummaries.length;
    const totalBills = bossCustomerSummaries.reduce((s, c) => s + c.bidIds.length, 0);
    const totalKg =
      Math.round(bossCustomerSummaries.reduce((s, c) => s + c.totalKg, 0) * 100) / 100;
    const totalOfferBaht = bossCustomerSummaries.reduce((s, c) => s + c.totalOfferBaht, 0);
    const totalNormalBaht = bossCustomerSummaries.reduce((s, c) => s + c.totalNormalBaht, 0);
    const diffBaht = totalOfferBaht - totalNormalBaht;
    const diffPct = totalNormalBaht > 0 ? (diffBaht / totalNormalBaht) * 100 : 0;
    return {
      customerCount,
      totalBills,
      totalKg,
      totalOfferBaht,
      totalNormalBaht,
      diffBaht,
      diffPct,
    };
  }, [bossCustomerSummaries]);

  const bossSummaryText = useMemo(() => {
    if (bossCustomerSummaries.length === 0) return '';
    const todayStr = new Date().toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const lines: string[] = [
      `📊 สรุปข้อเสนอลูกค้าของเหลือ (${todayStr})`,
      `ลูกค้าเสนอราคา ${bossTotals.customerCount} ราย (${bossTotals.totalBills} บิล) · รวม ${formatKgDisplay(bossTotals.totalKg)} กก. · มูลค่ารวม ${bossTotals.totalOfferBaht.toLocaleString()} บ. (${bossTotals.diffPct >= 0 ? '+' : ''}${bossTotals.diffPct.toFixed(1)}% เทียบราคาปกติ)`,
      '',
    ];
    bossCustomerSummaries.forEach((c, idx) => {
      lines.push(
        `${idx + 1}. คุณ${c.bid.customer.replace(/^คุณ/, '')} [${c.bid.isBundle ? 'รับทั้งชุด' : 'แยกขายได้'} · ${c.statusLabel}] — รวม ${formatKgDisplay(c.totalKg)} กก. (${c.totalOfferBaht.toLocaleString()} บ., ${c.diffTotalPct >= 0 ? '+' : ''}${c.diffTotalPct.toFixed(1)}%)`
      );
      c.items.forEach((it) => {
        const bestTag = it.isHighest
          ? 'ราคาสูงสุด'
          : `ต่ำกว่าสูงสุด ${Math.round((it.bestPrice - it.offeredPrice) * 100) / 100} บ.`;
        lines.push(
          `   • ${it.product}: ${formatKgDisplay(it.kg)} กก. @ ${it.offeredPrice.toLocaleString()} บ. (ปกติ ${it.normalPrice.toLocaleString()} บ. · ${bestTag}) = ${it.lineTotal.toLocaleString()} บ.`
        );
      });
      if (c.bid.note) {
        lines.push(`   หมายเหตุ: ${c.bid.note}`);
      }
    });
    return lines.join('\n');
  }, [bossCustomerSummaries, bossTotals]);

  const handleCopyBossSummaryText = async () => {
    if (!bossSummaryText) {
      showToast('ยังไม่มีข้อเสนอลูกค้าให้คัดลอก');
      return;
    }
    try {
      await navigator.clipboard.writeText(bossSummaryText);
      showToast(`คัดลอกสรุปข้อเสนอ ${bossCustomerSummaries.length} รายส่งหัวหน้าแล้ว`);
    } catch {
      const el = document.createElement('textarea');
      el.value = bossSummaryText;
      el.style.position = 'fixed';
      el.style.left = '-9999px';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      showToast(`คัดลอกสรุปข้อเสนอ ${bossCustomerSummaries.length} รายส่งหัวหน้าแล้ว`);
    }
  };

  const handleExportBossReport = async (format: 'png' | 'pdf') => {
    if (!bossReportRef.current || bossCustomerSummaries.length === 0) {
      showToast('ยังไม่มีข้อเสนอลูกค้าสำหรับส่งออก');
      return;
    }
    setIsExportingBossFile(format);
    try {
      const d = new Date();
      const dateSlug = `${String(d.getDate()).padStart(2, '0')}-${String(
        d.getMonth() + 1
      ).padStart(2, '0')}-${d.getFullYear() + 543}`;
      if (format === 'png') {
        await exportElementToPng(bossReportRef.current, `สรุปข้อเสนอลูกค้า-${dateSlug}.png`);
        showToast('บันทึกรูปสรุปข้อเสนอส่งหัวหน้า (PNG) แล้ว');
      } else {
        await exportElementToPdf(bossReportRef.current, `สรุปข้อเสนอลูกค้า-${dateSlug}.pdf`, {
          orientation: 'portrait',
        });
        showToast('ดาวน์โหลด PDF สรุปข้อเสนอส่งหัวหน้าแล้ว');
      }
    } catch {
      showToast('ไม่สามารถสร้างไฟล์สรุปได้ กรุณาลองอีกครั้ง');
    } finally {
      setIsExportingBossFile(null);
    }
  };

  const sortedBidProductOptions = useMemo(() => {
    return [...productOptions].sort((a, b) => {
      const aStock = availableByProduct[a] || 0;
      const bStock = availableByProduct[b] || 0;
      if (aStock > 0 && bStock <= 0) return -1;
      if (bStock > 0 && aStock <= 0) return 1;
      return bStock - aStock;
    });
  }, [productOptions, availableByProduct]);

  const unaddedCommonParts = useMemo(
    () => COMMON_EXTRA_PARTS.filter((part) => !productOptions.includes(part.name)),
    [productOptions]
  );

  const customProductsList = state.surplusProducts || [];

  return (
    <div className="min-h-screen flex flex-col pb-8 text-light-on-background dark:text-dark-on-background">
      {/* Candy-Jewel Pink/Rose/Orange Header */}
      <header className="sticky top-[52px] lg:top-0 z-20 mx-3 md:mx-6 mt-2 md:mt-3 rounded-3xl glass-panel overflow-hidden border-2 border-pink-300/80 dark:border-pink-500/40 shadow-[0_12px_32px_-8px_rgba(244,63,94,0.34)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-pink-500 via-rose-500 to-orange-400" />
        <div className="px-4 md:px-5 py-3 bg-gradient-to-r from-pink-500/12 via-rose-500/8 to-orange-400/12">
          <div className="max-w-md md:max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setScreen('home')}
                aria-label="กลับหน้าวันนี้"
                className="w-10 h-10 rounded-2xl bg-gradient-to-br from-pink-500 via-rose-500 to-orange-400 text-white shadow-md shadow-rose-500/30 flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 active:scale-95 transition-transform"
              >
                <CuteIcon name="arrow-back" size={18} />
              </button>
              <span className="hidden sm:inline-flex w-10 h-10 rounded-2xl bg-white/85 dark:bg-slate-900/70 border border-pink-200 dark:border-pink-500/30 shadow-sm items-center justify-center shrink-0">
                <CuteChickenSprite variant="surplus" size={30} active />
              </span>
              <div className="min-w-0">
                <h1 className="font-display text-[19px] md:text-[21px] font-extrabold leading-tight truncate bg-gradient-to-r from-pink-600 via-rose-600 to-orange-500 dark:from-pink-200 dark:via-rose-200 dark:to-orange-200 bg-clip-text text-transparent">
                  4. ขายของเหลือ
                </h1>
                <p className="font-label text-[12px] font-semibold text-rose-900/80 dark:text-rose-100/80 truncate tabular-nums">
                  {formatThaiDayDate(state.weekStartDate, new Date().getDay())} · ขั้นที่ {currentSurplusStep.number} จาก {tabs.length} · เหลือ {totalSurplusRemainingKg.toLocaleString()} กก.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShareExcludedKeys({});
                  setShowShareSummaryModal(true);
                }}
                disabled={shareSummaryRows.length === 0}
                className="h-9 px-4 rounded-xl cta-emerald-gradient text-white font-label text-[12.5px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer shadow-md transition-transform hover:scale-[1.03]"
              >
                <CuteIcon name="share" size={16} />
                <span className="hidden sm:inline">สรุปของเหลือส่งลูกค้า</span>
                <span className="sm:hidden">ส่งลูกค้า</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-4 max-w-md md:max-w-5xl mx-auto w-full flex flex-col gap-4">
        <WorkflowStepper
          steps={tabs}
          activeId={surplusTab}
          onSelect={setSurplusTab}
          ariaLabel="ขั้นตอนขายของเหลือประจำวัน"
        />

        {/* Persistent Sold Bills Strip — ALWAYS accessible across all Surplus tabs */}
        {(todaySurplusInvoices.length > 0 || recoveredSalesFromLogs.length > 0) && (
          <section className="rounded-2xl bg-emerald-50/95 dark:bg-emerald-950/50 border-2 border-emerald-400/80 dark:border-emerald-500/50 px-4 py-3 flex flex-col gap-2.5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-display text-[14px] font-extrabold text-emerald-900 dark:text-emerald-100">
                ✓ บิลของเหลือที่ขายแล้ว (
                {todaySurplusInvoices.length + recoveredSalesFromLogs.length} รายการ) —
                กดเปิดเพื่อส่งรูป/ใบแจ้งหนี้ให้ลูกค้า
              </div>
              <button
                type="button"
                onClick={() => setScreen('invoice')}
                className="font-label text-[12px] font-bold text-emerald-700 dark:text-emerald-300 underline cursor-pointer"
              >
                ดูประวัติใบแจ้งหนี้ทั้งหมด →
              </button>
            </div>
            {todaySurplusInvoices.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {todaySurplusInvoices.map((inv) => {
                  const sumBaht = Math.round(
                    inv.items.reduce((s, it) => s + it.qtyKg * it.unitPrice, 0)
                  );
                  return (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => setActiveConfirmInvoice({ invoice: inv, approved: true })}
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border-2 border-emerald-400 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 text-slate-900 dark:text-white font-label text-[12.5px] font-bold flex items-center gap-2 cursor-pointer shadow-xs transition-transform hover:scale-[1.02]"
                    >
                      <span>{inv.customerName}</span>
                      <span className="font-mono text-rose-600 dark:text-rose-300 tabular-nums">
                        {sumBaht.toLocaleString('th-TH')} บ.
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[11px]">
                        ส่ง LINE →
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {recoveredSalesFromLogs.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="font-label text-[11.5px] font-bold text-amber-800 dark:text-amber-300">
                  ดึงจากรายการที่เคยกดขายไปแล้ว (กดเพื่อสร้างใบแจ้งหนี้ส่งลูกค้าย้อนหลัง):
                </div>
                <div className="flex flex-wrap gap-2">
                  {recoveredSalesFromLogs.map((entry) => (
                    <button
                      key={entry.logId}
                      type="button"
                      onClick={() => handleOpenRecoveredSaleInvoice(entry)}
                      className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border-2 border-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-slate-900 dark:text-white font-label text-[12.5px] font-bold flex items-center gap-2 cursor-pointer shadow-xs transition-transform hover:scale-[1.02]"
                    >
                      <span>{entry.customer}</span>
                      <span className="text-[11px] font-normal text-slate-600 dark:text-slate-300">
                        {entry.kg.toLocaleString('th-TH')} กก.
                      </span>
                      <span className="font-mono text-rose-600 dark:text-rose-300 tabular-nums">
                        {entry.cash.toLocaleString('th-TH')} บ.
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-extrabold">
                        ออกบิลส่ง LINE →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 1: สรุป & ลงของเหลือ */}
        {surplusTab === 'stock' && (
          <section aria-labelledby="tab-stock" className="flex flex-col gap-gutter-lg">
            {/* Add Surplus Form + Quick Custom Item Creator */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    ลงของเหลือเพิ่มภายในวัน
                  </h2>
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    เลือกสินค้าหรือเพิ่มชิ้นส่วนใหม่ได้ทันที พร้อมกำหนดราคาปกติอ้างอิง
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAiSurplusPanel((v) => !v);
                      setAiSurplusError(null);
                    }}
                    className={`min-h-[40px] px-3 rounded-md border font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      showAiSurplusPanel
                        ? 'bg-brand-red text-white border-brand-red'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    <CuteIcon name={showAiSurplusPanel ? 'close' : 'scanner'} size={18} />
                    <span>{showAiSurplusPanel ? 'ปิด AI อ่านรูป' : 'AI อ่านรูปของเหลือ'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddProductBox((v) => !v)}
                    className={`min-h-[40px] px-3 rounded-md border font-label text-label-sm flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                      showAddProductBox
                        ? 'bg-brand-red text-white border-brand-red'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    <CuteIcon name={showAddProductBox ? 'close' : 'plus'} size={18} />
                    <span>{showAddProductBox ? 'ปิดช่องเพิ่มสินค้า' : 'เพิ่มตัวสินค้าใหม่'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCatalogManager((v) => !v)}
                    className="min-h-[40px] px-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:border-brand-red font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap shrink-0"
                  >
                    จัดการสินค้า ({productOptions.length})
                  </button>
                </div>
              </div>

              {/* AI Image / File Surplus Scanner Panel */}
              {showAiSurplusPanel && (
                <div
                  onPaste={handlePasteAiSurplus}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setAiSurplusDragActive(true);
                  }}
                  onDragLeave={() => setAiSurplusDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setAiSurplusDragActive(false);
                    const dropped = e.dataTransfer.files?.[0] || null;
                    if (dropped) {
                      void handleSelectAiSurplusFile(dropped);
                    }
                  }}
                  className={`rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border p-gutter-sm md:p-gutter-md flex flex-col gap-gutter-sm transition-colors ${
                    aiSurplusDragActive
                      ? 'border-brand-red bg-light-surface-container dark:bg-dark-surface-container-high'
                      : 'border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                        <CuteIcon name="camera" size={20} />
                        <span>AI อ่านรายการของเหลือจากรูปภาพ / ใบเช็กสต็อก</span>
                      </h3>
                      <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        เลือกรูป ถ่ายภาพ ลากไฟล์มาวาง กด Ctrl+V วางรูปจาก LINE หรือวางข้อความ เพื่อให้ AI แยกชื่อสินค้าและน้ำหนัก (กก.)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => aiSurplusInputRef.current?.click()}
                      className="min-h-[42px] px-3.5 rounded-md bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <CuteIcon name="image" size={18} />
                      <span>
                        {aiSurplusFile ? aiSurplusFile.name : 'เลือกรูปภาพ / PDF / Excel (JPG, PNG)'}
                      </span>
                    </button>
                    {(aiSurplusFile || aiSurplusText) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAiSurplusFile(null);
                          setAiSurplusPreviewUrl(null);
                          setAiSurplusText('');
                          setAiSurplusError(null);
                        }}
                        className="min-h-[36px] px-2.5 rounded-md font-label text-label-sm text-light-error dark:text-dark-error hover:underline whitespace-nowrap shrink-0"
                      >
                        ล้างไฟล์/ข้อความ
                      </button>
                    )}
                    <input
                      ref={aiSurplusInputRef}
                      type="file"
                      accept="image/*,.pdf,.xlsx,.xls,.csv,.txt"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        void handleSelectAiSurplusFile(f);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </div>

                  {aiSurplusPreviewUrl && (
                    <div className="rounded-md overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-white dark:bg-dark-surface-container-lowest max-h-56 flex items-center justify-center p-2">
                      <img
                        src={aiSurplusPreviewUrl}
                        alt="ตัวอย่างรูปภาพของเหลือสำหรับให้ AI อ่าน"
                        referrerPolicy="no-referrer"
                        className="max-h-52 w-auto object-contain rounded-sm"
                      />
                    </div>
                  )}

                  <textarea
                    rows={2}
                    value={aiSurplusText}
                    onChange={(e) => setAiSurplusText(e.target.value)}
                    placeholder="หรือวางข้อความ/รูปจาก LINE ที่นี่ (Ctrl+V) เช่น 'เหลือวันนี้: อกไก่ 350 กก., น่องติดสะโพก 180 กก. ค้าง 1 วัน, ปีกกลาง 95 กก.'"
                    className="w-full p-2.5 rounded-md bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />

                  {aiSurplusError && (
                    <div
                      role="alert"
                      className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 font-label text-label-sm flex items-start gap-2"
                    >
                      <CuteIcon name="error" size={18} className="mt-0.5" />
                      <span>{aiSurplusError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={aiSurplusLoading}
                    onClick={() => void handleAnalyzeSurplusWithAi()}
                    className="min-h-[42px] w-full rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 font-label text-[13.5px] font-semibold disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CuteIcon name={aiSurplusLoading ? 'hourglass' : 'sparkles'} size={18} />
                    <span>
                      {aiSurplusLoading ? 'กำลังให้ AI อ่านรูปของเหลือ...' : 'ให้ AI อ่านรายการของเหลือ'}
                    </span>
                  </button>

                  {aiSurplusItems.length > 0 && (
                    <div className="flex flex-col gap-2.5 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-label text-label-sm text-success dark:text-success-container">
                          {aiSurplusSummary}
                        </p>
                        <div className="flex items-center gap-3 font-mono text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          <span>
                            {aiSurplusItems.length} รายการ · รวม{' '}
                            {Math.round(
                              aiSurplusItems.reduce((s, it) => s + (Number(it.remainingKg) || 0), 0) *
                                100
                            ) / 100}{' '}
                            กก.
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setAiSurplusItems((prev) => [
                                ...prev,
                                {
                                  product: productOptions[0] || 'อกไก่',
                                  remainingKg: 0,
                                  ageDays: 0,
                                  condition: 'ปกติ',
                                  announcedPrice: getReferencePrice(productOptions[0] || 'อกไก่'),
                                  lotCode: '',
                                  note: '',
                                },
                              ])
                            }
                            className="font-label text-label-sm text-brand-red dark:text-dark-primary hover:underline whitespace-nowrap shrink-0"
                          >
                            + เพิ่มแถว
                          </button>
                        </div>
                      </div>

                      <datalist id="ai-surplus-product-list">
                        {productOptions.map((p) => (
                          <option key={p} value={p} />
                        ))}
                      </datalist>

                      <div className="max-h-80 overflow-y-auto flex flex-col gap-2 pr-0.5">
                        {aiSurplusItems.map((item, idx) => {
                          const isNewProduct =
                            Boolean(item.product.trim()) &&
                            !productOptions.includes(item.product.trim());
                          return (
                            <div
                              key={`${idx}-${item.lotCode}`}
                              className="rounded-md bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col gap-2"
                            >
                              <div className="grid grid-cols-12 gap-2 items-end">
                                <div className="col-span-12 sm:col-span-4 flex flex-col gap-0.5">
                                  <div className="flex items-center justify-between gap-1">
                                    <label className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                      สินค้า
                                    </label>
                                    {isNewProduct && (
                                      <span className="font-label text-[11px] text-brand-red dark:text-dark-primary">
                                        สินค้าใหม่ (เพิ่มอัตโนมัติ)
                                      </span>
                                    )}
                                  </div>
                                  <input
                                    type="text"
                                    list="ai-surplus-product-list"
                                    value={item.product}
                                    onChange={(e) => {
                                      const nextName = e.target.value;
                                      setAiSurplusItems((prev) =>
                                        prev.map((row, i) =>
                                          i === idx
                                            ? {
                                                ...row,
                                                product: nextName,
                                                announcedPrice:
                                                  productOptions.includes(nextName) &&
                                                  row.announcedPrice <= 0
                                                    ? getReferencePrice(nextName)
                                                    : row.announcedPrice,
                                              }
                                            : row
                                        )
                                      );
                                    }}
                                    className="w-full min-h-[38px] px-2.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                                  />
                                </div>

                                <div className="col-span-5 sm:col-span-2 flex flex-col gap-0.5">
                                  <label className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    เหลือ (กก.)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={item.remainingKg}
                                    onChange={(e) => {
                                      const val = Math.max(0, Number(e.target.value) || 0);
                                      setAiSurplusItems((prev) =>
                                        prev.map((row, i) =>
                                          i === idx ? { ...row, remainingKg: val } : row
                                        )
                                      );
                                    }}
                                    className="w-full min-h-[38px] px-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-right tabular-nums"
                                  />
                                </div>

                                <div className="col-span-5 sm:col-span-2 flex flex-col gap-0.5">
                                  <label className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    ราคาปกติ (บ.)
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={10000}
                                    value={item.announcedPrice}
                                    onChange={(e) => {
                                      const val = Math.max(0, Number(e.target.value) || 0);
                                      setAiSurplusItems((prev) =>
                                        prev.map((row, i) =>
                                          i === idx ? { ...row, announcedPrice: val } : row
                                        )
                                      );
                                    }}
                                    className="w-full min-h-[38px] px-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-right tabular-nums"
                                  />
                                </div>

                                <div className="col-span-6 sm:col-span-2 flex flex-col gap-0.5">
                                  <label className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    สภาพ
                                  </label>
                                  <select
                                    value={item.condition}
                                    onChange={(e) => {
                                      const cond = e.target.value as SurplusCondition;
                                      setAiSurplusItems((prev) =>
                                        prev.map((row, i) =>
                                          i === idx ? { ...row, condition: cond } : row
                                        )
                                      );
                                    }}
                                    className="w-full min-h-[38px] px-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
                                  >
                                    <option value="ปกติ">ปกติ (ใหม่)</option>
                                    <option value="ดี">ดี</option>
                                    <option value="พอใช้">พอใช้</option>
                                    <option value="ควรรีบขาย">ควรรีบขาย</option>
                                  </select>
                                </div>

                                <div className="col-span-4 sm:col-span-1 flex flex-col gap-0.5">
                                  <label className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    อายุ(วัน)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={30}
                                    value={item.ageDays}
                                    onChange={(e) => {
                                      const age = Math.max(0, Math.round(Number(e.target.value) || 0));
                                      setAiSurplusItems((prev) =>
                                        prev.map((row, i) =>
                                          i === idx ? { ...row, ageDays: age } : row
                                        )
                                      );
                                    }}
                                    className="w-full min-h-[38px] px-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-right tabular-nums"
                                  />
                                </div>

                                <div className="col-span-2 sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAiSurplusItems((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                    aria-label={`ลบแถว ${item.product}`}
                                    className="w-9 h-[38px] rounded-sm flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/40 transition-colors"
                                  >
                                    <CuteIcon name="close" size={16} />
                                  </button>
                                </div>
                              </div>

                              {(item.lotCode || item.note) && (
                                <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  {[
                                    item.lotCode ? `ล็อต ${item.lotCode}` : '',
                                    item.note ? item.note : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {state.surplusLots.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleApplyAiSurplus('append')}
                            className="min-h-[42px] px-3 rounded-md bg-brand-red text-white font-label text-label-md hover:bg-light-primary whitespace-nowrap"
                          >
                            เพิ่มต่อจากของเดิม ({aiSurplusItems.length} รายการ)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApplyAiSurplus('replace')}
                            className="min-h-[42px] px-3 rounded-md bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-md text-light-on-surface dark:text-dark-on-surface whitespace-nowrap"
                          >
                            ล้างของเดิมแล้วใช้ชุดนี้แทน
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleApplyAiSurplus('append')}
                          className="min-h-[42px] w-full px-4 rounded-md bg-brand-red text-white font-label text-label-md hover:bg-light-primary whitespace-nowrap"
                        >
                          บันทึกของเหลือทั้งหมด ({aiSurplusItems.length} รายการ)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Inline Add Custom Surplus Product Panel */}
              {showAddProductBox && (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm md:p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      เพิ่มตัวสินค้าใหม่สำหรับขายของเหลือรายวัน
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      ไม่กระทบตารางขายล่วงหน้าหลัก
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm">
                    <input
                      type="text"
                      value={newProductName}
                      onChange={(e) => setNewProductName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateSurplusProduct();
                        }
                      }}
                      placeholder="ชื่อสินค้า เช่น ปีกกลาง, ตีนไก่, เครื่องใน"
                      className="sm:col-span-6 min-h-[44px] px-3 rounded-md bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                    />
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={newProductPrice}
                      onChange={(e) => setNewProductPrice(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateSurplusProduct();
                        }
                      }}
                      placeholder="ราคาปกติ (บ./กก.)"
                      className="sm:col-span-3 min-h-[44px] px-3 rounded-md bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => handleCreateSurplusProduct()}
                      className="sm:col-span-3 min-h-[44px] px-4 rounded-md bg-brand-red text-white font-label text-label-md hover:opacity-95 whitespace-nowrap"
                    >
                      บันทึกสินค้าใหม่
                    </button>
                  </div>

                  {unaddedCommonParts.length > 0 && (
                    <div className="flex flex-col gap-1.5 pt-1">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        กดเพิ่มด่วน (ชิ้นส่วนที่มักเหลือในวัน):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {unaddedCommonParts.map((part) => (
                          <button
                            key={part.name}
                            type="button"
                            onClick={() => handleCreateSurplusProduct(part.name, part.defaultPrice)}
                            className="min-h-[34px] px-2.5 py-1 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-white dark:bg-dark-surface-container-low hover:border-brand-red font-label text-label-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-1 whitespace-nowrap tabular-nums transition-colors"
                          >
                            <span>+ {part.name}</span>
                            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              ({part.defaultPrice} บ.)
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Expandable Surplus Catalog & Reference Price Manager */}
              {showCatalogManager && (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm md:p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      รายการสินค้าขายของเหลือ ({productOptions.length} รายการ)
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      แก้ราคาอ้างอิงเพื่อคำนวณส่วนลดแม่นยำ
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {productOptions.map((prod) => {
                      const isCore = coreProductSet.has(prod);
                      const isRemovable = !isCore && customProductsList.includes(prod);
                      const curRef = getReferencePrice(prod);
                      const draftVal = editingCatalogPrices[prod] ?? String(curRef);
                      return (
                        <div
                          key={prod}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant"
                        >
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => handleSelectLotProduct(prod)}
                              className="font-body text-body-md text-left text-light-on-surface dark:text-dark-on-surface hover:text-brand-red truncate block w-full"
                              title="คลิกเพื่อเลือกสินค้านี้"
                            >
                              {prod}
                            </button>
                            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {isCore ? 'สินค้าหลัก' : 'เพิ่มเองรายวัน'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="number"
                              min={1}
                              max={10000}
                              aria-label={`ราคาอ้างอิง ${prod}`}
                              value={draftVal}
                              onChange={(e) =>
                                setEditingCatalogPrices((prev) => ({
                                  ...prev,
                                  [prod]: e.target.value,
                                }))
                              }
                              onBlur={() => {
                                const num = Number(editingCatalogPrices[prod]);
                                if (
                                  editingCatalogPrices[prod] !== undefined &&
                                  Number.isFinite(num) &&
                                  num > 0 &&
                                  Math.round(num) !== curRef
                                ) {
                                  updateSurplusProductPrice(prod, num);
                                }
                              }}
                              className="w-16 min-h-[34px] px-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-right tabular-nums"
                            />
                            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              บ.
                            </span>
                            {isRemovable && (
                              <button
                                type="button"
                                onClick={() => removeSurplusProduct(prod)}
                                aria-label={`นำ ${prod} ออกจากรายการ`}
                                className="w-7 h-7 rounded-sm flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/50 transition-colors"
                              >
                                <CuteIcon name="close" size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Log Surplus Lot Inputs */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-gutter-sm">
                <div className="col-span-2 md:col-span-2 flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    สินค้า
                  </label>
                  <select
                    value={lotProduct}
                    onChange={(e) => handleSelectLotProduct(e.target.value)}
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  >
                    {productOptions.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    <option value="__ADD_NEW__">+ เพิ่มสินค้าใหม่...</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    จำนวน (กก.)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={lotKg}
                    onChange={(e) => setLotKg(e.target.value)}
                    placeholder="เช่น 120"
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ราคาปกติ (บ./กก.)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={lotPrice}
                    onChange={(e) => setLotPrice(e.target.value)}
                    placeholder="60"
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                  />
                </div>

                <div className="col-span-2 md:col-span-1 flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    สภาพสินค้า
                  </label>
                  <select
                    value={lotCondition}
                    onChange={(e) => setLotCondition(e.target.value as SurplusCondition)}
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  >
                    <option value="ปกติ">
                      ปกติ / สินค้าใหม่ (-{state.discountRules.conditionNormalPct ?? 0}%)
                    </option>
                    <option value="ดี">ดี (-{state.discountRules.conditionGoodPct}%)</option>
                    <option value="พอใช้">พอใช้ (-{state.discountRules.conditionFairPct}%)</option>
                    <option value="ควรรีบขาย">
                      ควรรีบขาย (-{state.discountRules.conditionUrgentPct}%)
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-end">
                <div className="sm:col-span-7 flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    วันผลิต / ล็อตและอายุ
                  </label>
                  <input
                    type="text"
                    value={lotBatchText}
                    onChange={(e) => setLotBatchText(e.target.value)}
                    placeholder="เช่น 09/12 (อายุ 0 วัน)"
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddSurplusLot}
                  className="sm:col-span-5 min-h-[44px] px-5 rounded-md bg-brand-red text-white font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change whitespace-nowrap"
                >
                  บันทึกของเหลือ ({lotProduct})
                </button>
              </div>
            </article>

            {/* Surplus Lots Summary & List */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    สรุปของเหลือวันนี้ ({state.surplusLots.length} ล็อต)
                  </h2>
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    คงเหลือรวม {totalSurplusRemainingKg.toLocaleString()} กก. · ขายแล้ววันนี้{' '}
                    {totalSoldTodayKg.toLocaleString()} กก.
                  </p>
                </div>

                {state.surplusLots.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setShareExcludedKeys({});
                        setShowShareSummaryModal(true);
                      }}
                      disabled={shareSummaryRows.length === 0}
                      className="min-h-[40px] px-3.5 rounded-md bg-brand-red text-white hover:bg-light-primary font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-45 transition-colors"
                    >
                      <CuteIcon name="share" size={18} />
                      <span>สรุปของเหลือ &amp; ราคาส่งลูกค้า</span>
                    </button>
                    <div className="relative flex-1 sm:flex-initial sm:w-60">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        className="text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      >
                        <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2.2" />
                        <path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                      </svg>
                      <input
                        type="text"
                        value={lotSearch}
                        onChange={(e) => setLotSearch(e.target.value)}
                        placeholder="ค้นหาสินค้าหรือรหัสล็อต..."
                        className="w-full min-h-[40px] pl-9 pr-3 rounded-2xl bg-white/80 dark:bg-dark-surface-container-low/80 border border-white/60 dark:border-white/15 font-body text-body-md"
                      />
                    </div>
                  </div>
                )}
              </div>

              {filteredLots.length === 0 ? (
                <article className="rounded-3xl glass-panel border border-white/60 dark:border-white/15 p-gutter-lg text-center flex flex-col items-center gap-2">
                  <CuteIcon name="box" size={40} ambient />
                  <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {state.surplusLots.length === 0
                      ? 'ยังไม่มีรายการของเหลือวันนี้'
                      : 'ไม่พบสินค้าที่ค้นหา'}
                  </p>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {state.surplusLots.length === 0
                      ? 'ลงรายการของเหลือจากฟอร์มด้านบน หรือกดดึงยอดเหลือจากวันขายล่วงหน้าด้านล่าง'
                      : 'ลองพิมพ์ชื่อสินค้าอื่น หรือล้างคำค้นหา'}
                  </p>
                </article>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                  {filteredLots.map((lot) => {
                    const recPrice = getRecommendedSurplusPrice(lot, state.discountRules);
                    const topBid = highestBidForProduct(lot.product);
                    const isEditing = editingLotId === lot.id;
                    const condTextCls =
                      lot.condition === 'ควรรีบขาย'
                        ? 'text-light-error dark:text-dark-error'
                        : lot.condition === 'พอใช้'
                          ? 'text-warning dark:text-warning-container'
                          : lot.condition === 'ดี'
                            ? 'text-success dark:text-success-container'
                            : 'text-light-on-surface dark:text-dark-on-surface';

                    return (
                      <article
                        key={lot.id}
                        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                                {lot.product}
                              </h3>
                              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                ล็อต {lot.lotCode}
                              </span>
                            </div>
                            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              อายุ {lot.ageDays} วัน · ปกติ {lot.announcedPrice} บ. · แนะนำ{' '}
                              {recPrice} บ./กก.
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <select
                              aria-label={`เปลี่ยนสภาพ ${lot.product}`}
                              value={lot.condition}
                              onChange={(e) =>
                                updateSurplusLot(lot.id, {
                                  condition: e.target.value as SurplusCondition,
                                })
                              }
                              className={`min-h-[32px] px-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm ${condTextCls}`}
                            >
                              <option value="ปกติ">สภาพ: ปกติ (ใหม่)</option>
                              <option value="ดี">สภาพ: ดี</option>
                              <option value="พอใช้">สภาพ: พอใช้</option>
                              <option value="ควรรีบขาย">สภาพ: ควรรีบขาย</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => deleteSurplusLot(lot.id)}
                              aria-label={`ลบรายการ ${lot.product}`}
                              className="w-8 h-8 rounded-md flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/40 transition-colors"
                            >
                              <CuteIcon name="trash" size={18} />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums">
                          <div>
                            <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              คงเหลือ
                            </span>
                            {isEditing ? (
                              <div className="flex items-center gap-1 mt-0.5">
                                <input
                                  type="number"
                                  min={0}
                                  value={editingLotKg}
                                  onChange={(e) => setEditingLotKg(e.target.value)}
                                  className="w-20 min-h-[32px] px-1.5 rounded-sm bg-white dark:bg-dark-surface-container border border-brand-red font-mono text-mono-sm tabular-nums"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextRem = Math.max(0, Number(editingLotKg) || 0);
                                    const diff = lot.remainingKg - nextRem;
                                    updateSurplusLot(lot.id, {
                                      remainingKg: nextRem,
                                      soldKg: Math.max(0, lot.soldKg + (diff > 0 ? diff : 0)),
                                    });
                                    setEditingLotId(null);
                                  }}
                                  className="px-2 min-h-[32px] rounded-sm bg-brand-red text-white font-label text-[11px]"
                                >
                                  บันทึก
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLotId(lot.id);
                                  setEditingLotKg(String(lot.remainingKg));
                                }}
                                title="คลิกเพื่อปรับยอดคงเหลือ"
                                className="hover:text-brand-red underline decoration-dotted underline-offset-4 text-left"
                              >
                                {lot.remainingKg.toLocaleString()} กก.
                              </button>
                            )}
                          </div>
                          <div>
                            <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              ขายแล้ว
                            </span>
                            {lot.soldKg.toLocaleString()} กก.
                          </div>
                          <div>
                            <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              เสนอสูงสุด
                            </span>
                            <span className="text-light-primary dark:text-dark-primary">
                              {topBid ? `${topBid} บ.` : `${Math.max(1, recPrice - 1)} บ.`}
                            </span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 1-Tap Import from Sale Day Unsold Balance */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-md">ดึงยอดเหลือจากวันขาย (ขายล่วงหน้า)</h3>
                <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap">
                  เหลือ {selectedImportUnsoldTotal.toLocaleString()} กก.
                </span>
              </div>
              <div
                className="grid grid-cols-7 gap-1"
                role="group"
                aria-label="เลือกวันขายที่ต้องการดึงยอดเหลือ"
              >
                {DAYS_SHORT.map((label, idx) => {
                  const dInfo = getSaleDayInfo(idx);
                  const dRem = dInfo.isSaleDayClosed
                    ? 0
                    : dInfo.rows.reduce((s, r) => s + Math.max(0, r.remainingKg), 0);
                  const dayColor = getWeekdayColor(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setImportDayIdx(idx)}
                      className={`min-h-[44px] px-1 py-1 rounded-md border font-label text-label-sm flex flex-col items-center justify-center transition-colors duration-state-change ${
                        importDayIdx === idx
                          ? dayColor.pickerActiveClass
                          : `${dayColor.pickerIdleClass} ${dInfo.isSaleDayClosed ? 'opacity-55' : ''}`
                      }`}
                    >
                      <span className={dInfo.isSaleDayClosed ? 'line-through' : ''}>{label}</span>
                      <span className="text-[10px] leading-none opacity-90 tabular-nums">
                        {dInfo.isSaleDayClosed ? 'หยุด' : `${dRem}`}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={selectedImportUnsoldTotal <= 0}
                onClick={() => importSaleDaySurplus(importDayIdx)}
                className="min-h-[44px] w-full rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-lg flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <CuteIcon name="download" size={20} />
                <span>
                  ดึงยอดเหลือวันขาย{DAYS_FULL[importDayIdx]}เข้าของเหลือ (
                  {selectedImportUnsoldTotal.toLocaleString()} กก.)
                </span>
              </button>
            </article>
          </section>
        )}

        {/* TAB 2: ฟอร์มเดียวบันทึกข้อเสนอลูกค้า */}
        {surplusTab === 'bids' && (
          <section aria-labelledby="tab-bids" className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                บันทึกข้อเสนอลูกค้า
              </h2>
              {state.surplusBids.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSurplusTab('boss')}
                  className="min-h-[38px] px-3.5 rounded-2xl glass-card-violet font-label text-label-sm font-bold text-violet-800 dark:text-violet-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <CuteIcon name="doc" size={18} />
                  <span>ดูหน้าสรุปข้อเสนอส่งหัวหน้า</span>
                </button>
              )}
            </div>

            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <div className="grid grid-cols-2 gap-gutter-sm">
                <div className="col-span-2 flex flex-col gap-1.5">
                  <input
                    type="text"
                    list="surplus-bid-customers"
                    value={bidCustomer}
                    onChange={(e) => setBidCustomer(e.target.value)}
                    placeholder="ชื่อลูกค้า (พิมพ์ชื่อเดิมจะรวมเข้าข้อเสนอเดียวกัน)"
                    className="w-full min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                  <datalist id="surplus-bid-customers">
                    {existingBidCustomers.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                  {existingBidCustomers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        เลือกลูกค้าเดิมเพื่อเพิ่มรายการ/รวมบิล:
                      </span>
                      {existingBidCustomers.map((name) => {
                        const isSelected =
                          normalizeCustomerName(bidCustomer) === normalizeCustomerName(name);
                        return (
                          <button
                            key={name}
                            type="button"
                            onClick={() => setBidCustomer(name)}
                            className={`px-2 py-0.5 rounded-sm border font-label text-[11px] transition-colors whitespace-nowrap ${
                              isSelected
                                ? 'border-brand-red text-brand-red dark:text-dark-primary bg-light-surface-container dark:bg-dark-surface-container-high'
                                : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:border-brand-red'
                            }`}
                          >
                            {name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {matchedExistingCustomer && (
                    <p className="font-label text-[11px] text-success dark:text-success-container">
                      พบชื่อ &ldquo;{matchedExistingCustomer}&rdquo; อยู่แล้ว — เมื่อบันทึก
                      ระบบจะรวมเข้าข้อเสนอเดียวกันให้อัตโนมัติ (หรือกดแก้ไขที่การ์ดด้านล่างได้)
                    </p>
                  )}
                </div>
                <select
                  value={bidProduct}
                  onChange={(e) => setBidProduct(e.target.value)}
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                >
                  {sortedBidProductOptions.map((p) => {
                    const rem = availableByProduct[p] || 0;
                    return (
                      <option key={p} value={p}>
                        {rem > 0 ? `${p} (เหลือ ${rem.toLocaleString()} กก.)` : `${p} (ยังไม่ลงเหลือ)`}
                      </option>
                    );
                  })}
                </select>
                <input
                  type="number"
                  min={1}
                  value={bidKg}
                  onChange={(e) => setBidKg(e.target.value)}
                  placeholder="จำนวน (กก.)"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                />
                <div className="flex flex-col gap-1">
                  <input
                    type="number"
                    min={1}
                    value={bidPrice}
                    onChange={(e) => setBidPrice(e.target.value)}
                    placeholder="ราคาที่เสนอ (บ./กก.)"
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                  />
                  {(() => {
                    const annPrice = getReferencePrice(bidProduct);
                    const matchingLot = state.surplusLots.find((l) => l.product === bidProduct);
                    const recPrice = matchingLot
                      ? getRecommendedSurplusPrice(matchingLot, state.discountRules)
                      : null;
                    return (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBidPrice(String(annPrice))}
                          className="px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline tabular-nums"
                        >
                          ราคาปกติ ({annPrice} บ.)
                        </button>
                        {recPrice !== null && (
                          <button
                            type="button"
                            onClick={() => setBidPrice(String(recPrice))}
                            className="px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-success dark:text-success-container hover:underline tabular-nums"
                          >
                            ราคาแนะนำ ({recPrice} บ.)
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <input
                  type="text"
                  value={bidNote}
                  onChange={(e) => setBidNote(e.target.value)}
                  placeholder="โน้ตต่อรอง (ถ้ามี)"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
              </div>

              {/* Pickup Date & Shift Selector (saved directly with the order!) */}
              <div className="rounded-xl bg-sky-50/90 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-700/60 p-3 flex flex-col gap-2">
                <div className="font-label text-[12px] font-extrabold text-sky-900 dark:text-sky-200">
                  วันที่ &amp; กะที่ลูกค้ารับสินค้า (จะไปขึ้นบนใบคอนเฟิร์มและใบแจ้งหนี้อัตโนมัติ)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={bidPickupDate}
                    onChange={(e) => setBidPickupDate(e.target.value)}
                    aria-label="วันที่รับสินค้า"
                    className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-sky-300 dark:border-slate-600 font-label text-[13px] font-bold text-slate-900 dark:text-white"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {PICKUP_SHIFT_OPTIONS.map((shiftLabel) => (
                      <button
                        key={shiftLabel}
                        type="button"
                        onClick={() => setBidPickupShift(shiftLabel)}
                        className={`h-9 px-3 rounded-xl font-label text-[12px] font-bold cursor-pointer transition-colors ${
                          bidPickupShift === shiftLabel
                            ? 'bg-sky-600 text-white shadow-sm'
                            : 'bg-white dark:bg-slate-800 border border-sky-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-sky-100'
                        }`}
                      >
                        {shiftLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-gutter-sm cursor-pointer select-none min-h-[40px]">
                  <input
                    type="checkbox"
                    checked={bidIsBundle}
                    onChange={(e) => setBidIsBundle(e.target.checked)}
                    className="w-5 h-5 rounded-sm text-brand-red focus:ring-brand-red border-light-outline"
                  />
                  <span className="font-label text-label-lg">
                    บังคับรับทั้งชุด (ไม่แยกขายรายตัว)
                  </span>
                </label>
                <button
                  type="button"
                  onClick={handleAddDraftBidItem}
                  className="min-h-[36px] px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-primary dark:text-dark-primary flex items-center gap-1 whitespace-nowrap"
                >
                  <CuteIcon name="plus" size={16} />
                  <span>เพิ่มสินค้าในบิลนี้</span>
                </button>
              </div>

              {draftBidItems.length > 0 && (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-brand-red/40 p-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-brand-red dark:text-dark-primary">
                      รายการสินค้าของลูกค้ารายนี้ ({draftBidItems.length} รายการ)
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftBidItems([])}
                      className="font-label text-label-sm text-light-on-surface-variant hover:underline"
                    >
                      ล้างรายการ
                    </button>
                  </div>
                  {draftBidItems.map((it, idx) => (
                    <div
                      key={`${it.product}-${idx}`}
                      className="flex items-center justify-between gap-2 text-body-md font-mono tabular-nums bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-2.5 py-1 rounded-sm"
                    >
                      <span className="font-body truncate">
                        {idx + 1}. {it.product} ({it.kg} กก. @ {it.pricePerKg} บ.)
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span>{Math.round(it.kg * it.pricePerKg).toLocaleString()} บ.</span>
                        <button
                          type="button"
                          aria-label="ลบรายการในบิล"
                          onClick={() =>
                            setDraftBidItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-light-error dark:text-dark-error"
                        >
                          <CuteIcon name="close" size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handleAddBid}
                className="min-h-[48px] w-full rounded-md bg-brand-red text-white font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change"
              >
                {draftBidItems.length > 0
                  ? `บันทึกข้อเสนอ${bidIsBundle ? 'ทั้งชุด ' : ''}(${
                      draftBidItems.length +
                      ((Number(bidKg) || 0) > 0 && (Number(bidPrice) || 0) > 0 ? 1 : 0)
                    } รายการ)`
                  : 'บันทึกข้อเสนอ'}
              </button>
            </article>

            {optimalSurplusPlan.duplicateCustomerCount > 0 && (
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-warning/60 px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    พบข้อเสนอชื่อลูกค้าเดียวกันแยกกันอยู่ {optimalSurplusPlan.duplicateCustomerCount} ราย
                  </p>
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ระบบวิเคราะห์รวมชื่อให้แล้วในหน้าควรขายใคร หรือกดรวมเป็นบิลเดียวถาวรได้ที่นี่
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => mergeDuplicateCustomerBids()}
                  className="min-h-[36px] px-3 rounded-md bg-brand-red text-white font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0"
                >
                  รวมชื่อซ้ำทั้งหมดเป็นบิลเดียว
                </button>
              </div>
            )}

            {/* Recorded Bids */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              {state.surplusBids.map((bid) => {
                const isEditingBid = editingBidId === bid.id;
                const totalKg = bid.items.reduce((s, it) => s + it.kg, 0);
                const totalAmount = Math.round(
                  bid.items.reduce((s, it) => s + it.kg * it.pricePerKg, 0)
                );
                const announcedTotal = bid.items.reduce(
                  (s, it) => s + it.kg * getReferencePrice(it.product),
                  0
                );
                const diffPct =
                  announcedTotal > 0
                    ? (((totalAmount - announcedTotal) / announcedTotal) * 100).toFixed(1)
                    : '0.0';

                if (isEditingBid) {
                  const editTotal = Math.round(
                    editBidItems.reduce((s, it) => s + (Number(it.kg) || 0) * (Number(it.pricePerKg) || 0), 0)
                  );
                  const editProdChoices = Array.from(
                    new Set([...productOptions, ...editBidItems.map((it) => it.product)])
                  );

                  return (
                    <article
                      key={bid.id}
                      className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-brand-red p-gutter-md flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-md text-brand-red dark:text-dark-primary">
                          แก้ไขข้อเสนอ / ราคา
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          รวม {editTotal.toLocaleString()} บ.
                        </span>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          ชื่อลูกค้า
                        </label>
                        <input
                          type="text"
                          list="surplus-bid-customers"
                          value={editBidCustomer}
                          onChange={(e) => setEditBidCustomer(e.target.value)}
                          placeholder="ชื่อลูกค้า"
                          className="min-h-[40px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                        />
                      </div>

                      <div className="flex flex-col gap-2">
                        <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          รายการสินค้าและราคาที่เสนอ (แก้ราคา/กก. ได้ทันที)
                        </span>
                        {editBidItems.map((it, idx) => (
                          <div
                            key={`${bid.id}-edit-${idx}`}
                            className="grid grid-cols-12 gap-1.5 items-center"
                          >
                            <select
                              aria-label={`สินค้าแถว ${idx + 1}`}
                              value={it.product}
                              onChange={(e) =>
                                setEditBidItems((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, product: e.target.value } : row
                                  )
                                )
                              }
                              className="col-span-5 min-h-[38px] px-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm"
                            >
                              {editProdChoices.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min={1}
                              aria-label={`จำนวน กก. ${it.product}`}
                              value={it.kg || ''}
                              onChange={(e) =>
                                setEditBidItems((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, kg: Number(e.target.value) || 0 } : row
                                  )
                                )
                              }
                              placeholder="กก."
                              className="col-span-3 min-h-[38px] px-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-right tabular-nums"
                            />
                            <input
                              type="number"
                              min={1}
                              aria-label={`ราคา บ./กก. ${it.product}`}
                              value={it.pricePerKg || ''}
                              onChange={(e) =>
                                setEditBidItems((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx
                                      ? { ...row, pricePerKg: Number(e.target.value) || 0 }
                                      : row
                                  )
                                )
                              }
                              placeholder="บ./กก."
                              className="col-span-3 min-h-[38px] px-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-brand-red/60 font-mono text-mono-sm text-right tabular-nums"
                            />
                            <button
                              type="button"
                              disabled={editBidItems.length <= 1}
                              onClick={() =>
                                setEditBidItems((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                              }
                              aria-label={`ลบรายการ ${it.product}`}
                              className="col-span-1 h-[38px] rounded-sm flex items-center justify-center text-light-on-surface-variant hover:text-light-error disabled:opacity-30"
                            >
                              <CuteIcon name="close" size={14} />
                            </button>
                          </div>
                        ))}

                        {/* Quick append extra item into existing bid */}
                        <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-12 gap-1.5 items-center">
                          <select
                            aria-label="เพิ่มสินค้าในบิลนี้"
                            value={editAddProduct}
                            onChange={(e) => setEditAddProduct(e.target.value)}
                            className="col-span-5 min-h-[36px] px-2 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm"
                          >
                            {editProdChoices.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={1}
                            value={editAddKg}
                            onChange={(e) => setEditAddKg(e.target.value)}
                            placeholder="+ กก."
                            className="col-span-3 min-h-[36px] px-2 rounded-sm bg-white dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-right tabular-nums"
                          />
                          <input
                            type="number"
                            min={1}
                            value={editAddPrice}
                            onChange={(e) => setEditAddPrice(e.target.value)}
                            placeholder="+ บ./กก."
                            className="col-span-2 min-h-[36px] px-2 rounded-sm bg-white dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-right tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={handleAppendEditItem}
                            className="col-span-2 min-h-[36px] px-1.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-[11px] text-brand-red dark:text-dark-primary whitespace-nowrap"
                          >
                            + เพิ่ม
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2">
                        <input
                          type="text"
                          value={editBidNote}
                          onChange={(e) => setEditBidNote(e.target.value)}
                          placeholder="โน้ตต่อรอง (ถ้ามี)"
                          className="min-h-[38px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm"
                        />
                        <label className="flex items-center gap-2 cursor-pointer select-none min-h-[32px]">
                          <input
                            type="checkbox"
                            checked={editBidIsBundle}
                            onChange={(e) => setEditBidIsBundle(e.target.checked)}
                            className="w-4 h-4 rounded-sm text-brand-red focus:ring-brand-red border-light-outline"
                          />
                          <span className="font-label text-label-sm">
                            บังคับรับทั้งชุด (ไม่แยกขายรายตัว)
                          </span>
                        </label>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
                        <button
                          type="button"
                          onClick={cancelEditBid}
                          className="min-h-[38px] px-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-brand-red whitespace-nowrap"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveEditBid}
                          className="min-h-[38px] px-4 rounded-md bg-brand-red text-white font-label text-label-sm hover:opacity-95 whitespace-nowrap"
                        >
                          บันทึกการแก้ไข
                        </button>
                      </div>
                    </article>
                  );
                }

                return (
                  <article
                    key={bid.id}
                    className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <h4 className="font-title text-title-md">{bid.customer}</h4>
                          <span
                            className={`font-label text-label-sm whitespace-nowrap ${
                              bid.isBundle
                                ? 'text-light-tertiary dark:text-dark-tertiary'
                                : 'text-success dark:text-success-container'
                            }`}
                          >
                            · {bid.isBundle ? 'รับทั้งชุด' : 'แยกขายรายตัวได้'}
                          </span>
                        </div>
                        <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          รวม {totalKg.toLocaleString()} กก. · เฉลี่ยจากราคาปกติ {diffPct}%
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface whitespace-nowrap mr-1">
                          {totalAmount.toLocaleString()} บ.
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditBid(bid)}
                          aria-label={`แก้ไขข้อเสนอ ${bid.customer}`}
                          title="แก้ไขราคา / รายการ / ชื่อลูกค้า"
                          className="min-h-[32px] px-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red flex items-center gap-1 font-label text-[11px] text-light-on-surface dark:text-dark-on-surface whitespace-nowrap transition-colors"
                        >
                          <CuteIcon name="edit" size={15} />
                          <span>แก้ไข</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSurplusBid(bid.id)}
                          aria-label={`ลบข้อเสนอ ${bid.customer}`}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/50 transition-colors"
                        >
                          <CuteIcon name="trash" size={18} />
                        </button>
                      </div>
                    </div>

                    <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-2 flex flex-col gap-1 font-body text-body-md tabular-nums">
                      {bid.items.map((it, i) => (
                        <div
                          key={`${bid.id}-${it.product}-${i}`}
                          className="flex items-center justify-between gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        >
                          <span className="truncate">
                            {it.product} {it.kg.toLocaleString()} กก.
                          </span>
                          <span className="font-mono shrink-0 text-light-on-surface dark:text-dark-on-surface">
                            @ {it.pricePerKg.toLocaleString()} บ./กก.
                          </span>
                        </div>
                      ))}
                    </div>

                    {(() => {
                      const parsed = extractPickupFromNote(bid.note);
                      return (
                        <>
                          {parsed.pickupWindow && (
                            <div className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-300 dark:border-sky-700 font-label text-[11.5px] font-bold text-sky-800 dark:text-sky-200">
                              <span>รับสินค้า: {parsed.pickupWindow}</span>
                            </div>
                          )}
                          {parsed.noteBody && (
                            <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              โน้ต: {parsed.noteBody}
                            </p>
                          )}
                        </>
                      );
                    })()}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                      {bid.items.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => toggleSurplusBidBundle(bid.id)}
                          className="min-h-[30px] px-2.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-brand-red whitespace-nowrap"
                        >
                          {bid.isBundle ? 'ปลดล็อกเป็นแยกขายรายตัวได้' : 'ตั้งเป็นรับทั้งชุด'}
                        </button>
                      ) : (
                        <span />
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handlePreviewSurplusInvoice(
                              bid.customer,
                              bid.items,
                              bid.note,
                              'confirm'
                            )
                          }
                          className="min-h-[34px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-400 text-emerald-800 dark:text-emerald-200 font-label text-[12px] font-bold cursor-pointer hover:bg-emerald-100 whitespace-nowrap"
                        >
                          1. ส่งคอนเฟิร์มลูกค้า
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleApproveBidAndShowInvoice(
                              [bid.id],
                              bid.customer,
                              bid.items,
                              bid.note
                            )
                          }
                          className="min-h-[34px] px-3 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 text-white font-label text-[12px] font-bold cursor-pointer hover:opacity-95 shadow-sm whitespace-nowrap"
                        >
                          2. ยืนยันขาย &amp; ส่งใบแจ้งหนี้
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 3 (BOSS): หน้าสรุปข้อเสนอลูกค้าแต่ละคนสำหรับหัวหน้าดู */}
        {surplusTab === 'boss' && (
          <section aria-labelledby="tab-boss" className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  สรุปข้อเสนอลูกค้าแต่ละคน (สำหรับหัวหน้าดู)
                </h2>
                <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  รวมบิลลูกค้าแต่ละราย เทียบราคาปกติ ราคาแนะนำ และผู้ให้ราคาสูงสุดของแต่ละสินค้าในหน้าเดียว
                </p>
              </div>

              {bossCustomerSummaries.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyBossSummaryText()}
                    className="min-h-[40px] px-3.5 rounded-md bg-brand-red text-white hover:bg-light-primary font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <CuteIcon name="copy" size={18} />
                    <span>คัดลอกส่งหัวหน้า (LINE)</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExportingBossFile !== null}
                    onClick={() => void handleExportBossReport('png')}
                    className="min-h-[40px] px-3 rounded-2xl glass-card-sky font-label text-label-sm font-bold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                  >
                    <CuteIcon name="image" size={18} />
                    <span>
                      {isExportingBossFile === 'png' ? 'กำลังสร้างรูป...' : 'บันทึกรูป (PNG)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isExportingBossFile !== null}
                    onClick={() => void handleExportBossReport('pdf')}
                    className="min-h-[40px] px-3 rounded-2xl glass-card-rose font-label text-label-sm font-bold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                  >
                    <CuteIcon name={isExportingBossFile === 'pdf' ? 'hourglass' : 'pdf'} size={18} />
                    <span>{isExportingBossFile === 'pdf' ? 'กำลังสร้าง PDF...' : 'PDF'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* 4-Column Executive KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  ลูกค้าที่เสนอราคา
                </span>
                <p className="font-mono text-title-lg text-light-on-surface dark:text-dark-on-surface tabular-nums mt-0.5">
                  {bossTotals.customerCount} ราย{' '}
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ({bossTotals.totalBills} บิล)
                  </span>
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  จำนวนขอซื้อรวม
                </span>
                <p className="font-mono text-title-lg text-light-on-surface dark:text-dark-on-surface tabular-nums mt-0.5">
                  {formatKgDisplay(bossTotals.totalKg)} กก.
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  มูลค่าข้อเสนอรวม
                </span>
                <p className="font-mono text-title-lg text-brand-red dark:text-dark-primary tabular-nums mt-0.5">
                  {bossTotals.totalOfferBaht.toLocaleString()} บ.
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  เทียบราคาปกติรวม
                </span>
                <p
                  className={`font-mono text-title-lg tabular-nums mt-0.5 ${
                    bossTotals.diffPct >= 0
                      ? 'text-success dark:text-success-container'
                      : bossTotals.diffPct <= -15
                        ? 'text-light-error dark:text-dark-error'
                        : 'text-warning dark:text-warning-container'
                  }`}
                >
                  {bossTotals.diffPct >= 0 ? '+' : ''}
                  {bossTotals.diffPct.toFixed(1)}%
                </p>
              </div>
            </div>

            {/* Search & Sort Controls */}
            {state.surplusBids.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[220px] sm:max-w-xs">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    className="text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2.2" />
                    <path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                  </svg>
                  <input
                    type="text"
                    value={bossSearch}
                    onChange={(e) => setBossSearch(e.target.value)}
                    placeholder="ค้นหาชื่อลูกค้า หรือ สินค้า..."
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                </div>

                <div
                  role="group"
                  aria-label="เรียงลำดับลูกค้า"
                  className="flex items-center gap-1 p-1 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
                >
                  {(
                    [
                      { id: 'value-desc', label: 'มูลค่าสูงสุด' },
                      { id: 'pct-desc', label: 'ราคาดีสุดเทียบปกติ' },
                      { id: 'kg-desc', label: 'น้ำหนักมากสุด' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBossSort(opt.id)}
                      className={`px-3 py-1.5 rounded-sm font-label text-label-sm whitespace-nowrap transition-colors ${
                        bossSort === opt.id
                          ? 'bg-white dark:bg-dark-surface-container-high text-brand-red dark:text-dark-primary shadow-sm'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Per-Customer Detailed Offer Breakdown */}
            {bossCustomerSummaries.length === 0 ? (
              <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg text-center flex flex-col items-center gap-2">
                <CuteIcon name="doc" size={38} ambient />
                <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {state.surplusBids.length === 0
                    ? 'ยังไม่มีข้อเสนอลูกค้าสำหรับสรุปให้หัวหน้า'
                    : 'ไม่พบลูกค้าหรือสินค้าที่ค้นหา'}
                </p>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {state.surplusBids.length === 0
                    ? 'ไปที่แท็บ ข้อเสนอลูกค้า เพื่อบันทึกข้อเสนอของลูกค้าแต่ละรายก่อน'
                    : 'ลองเปลี่ยนคำค้นหาใหม่'}
                </p>
                {state.surplusBids.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setSurplusTab('bids')}
                    className="mt-1 min-h-[40px] px-4 rounded-md bg-brand-red text-white font-label text-label-md"
                  >
                    ไปลงข้อเสนอลูกค้า
                  </button>
                )}
              </article>
            ) : (
              <div className="flex flex-col gap-gutter-md">
                {bossCustomerSummaries.map((cust, custIdx) => {
                  const statusColor = cust.accepted
                    ? 'text-success dark:text-success-container'
                    : cust.statusLabel === 'สต็อกไม่พอ'
                      ? 'text-light-error dark:text-dark-error'
                      : 'text-warning dark:text-warning-container';
                  const diffCls =
                    cust.diffTotalPct >= 0
                      ? 'text-success dark:text-success-container'
                      : cust.diffTotalPct <= -15
                        ? 'text-light-error dark:text-dark-error'
                        : 'text-warning dark:text-warning-container';

                  return (
                    <article
                      key={cust.bidIds.join('_')}
                      className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-3"
                    >
                      {/* Customer Summary Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="font-mono text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              {String(custIdx + 1).padStart(2, '0')}.
                            </span>
                            <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                              {cust.bid.customer}
                            </h3>
                            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              · {cust.bid.isBundle ? 'รับทั้งชุด' : 'แยกขายรายตัวได้'}
                            </span>
                            <span className={`font-label text-label-sm ${statusColor}`}>
                              · {cust.statusLabel}
                            </span>
                          </div>
                          <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
                            ขอซื้อ {cust.items.length} รายการ · รวม{' '}
                            {formatKgDisplay(cust.totalKg)} กก. · มูลค่าตามราคาปกติ{' '}
                            {cust.totalNormalBaht.toLocaleString()} บ.
                            {cust.bid.note ? ` · โน้ต: ${cust.bid.note}` : ''}
                          </p>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <div className="font-mono text-title-lg text-light-on-surface dark:text-dark-on-surface">
                            {cust.totalOfferBaht.toLocaleString()} บาท
                          </div>
                          <div className={`font-mono text-label-sm ${diffCls}`}>
                            {cust.diffTotalBaht >= 0 ? '+' : ''}
                            {cust.diffTotalBaht.toLocaleString()} บ. (
                            {cust.diffTotalPct >= 0 ? '+' : ''}
                            {cust.diffTotalPct.toFixed(1)}% เทียบปกติ)
                          </div>
                        </div>
                      </div>

                      {/* Itemized Table */}
                      <div className="overflow-x-auto border-t border-light-outline-variant dark:border-dark-outline-variant pt-2">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              <th className="py-1.5 pr-3">สินค้า (เหลือคลัง)</th>
                              <th className="py-1.5 pr-3 text-right">ขอซื้อ (กก.)</th>
                              <th className="py-1.5 pr-3 text-right">เสนอ (บ./กก.)</th>
                              <th className="py-1.5 pr-3 text-right">ปกติ / แนะนำ</th>
                              <th className="py-1.5 pr-3 text-right">เทียบราคาปกติ</th>
                              <th className="py-1.5 pr-3">เทียบเจ้าอื่น</th>
                              <th className="py-1.5 text-right">รวมเป็นเงิน</th>
                            </tr>
                          </thead>
                          <tbody className="font-body text-body-md divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 tabular-nums">
                            {cust.items.map((it) => {
                              const overStock = it.kg > it.stockKg;
                              const itemDiffCls =
                                it.diffNormalPct >= 0
                                  ? 'text-success dark:text-success-container'
                                  : it.diffNormalPct <= -15
                                    ? 'text-light-error dark:text-dark-error'
                                    : 'text-warning dark:text-warning-container';
                              return (
                                <tr key={`${cust.bidIds.join('_')}-${it.product}`}>
                                  <td className="py-2 pr-3 font-medium text-light-on-surface dark:text-dark-on-surface">
                                    <div>{it.product}</div>
                                    <div
                                      className={`font-label text-[11px] font-normal ${
                                        it.stockKg <= 0
                                          ? 'text-light-error dark:text-dark-error'
                                          : overStock
                                            ? 'text-warning dark:text-warning-container'
                                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                      }`}
                                    >
                                      {it.stockKg <= 0
                                        ? 'ไม่มีสต็อกในคลัง'
                                        : `คลังเหลือ ${formatKgDisplay(it.stockKg)} กก.${
                                            overStock ? ' (ขอเกินสต็อก)' : ''
                                          }`}
                                    </div>
                                  </td>
                                  <td className="py-2 pr-3 text-right font-mono">
                                    {formatKgDisplay(it.kg)}
                                  </td>
                                  <td className="py-2 pr-3 text-right font-mono font-semibold text-light-on-surface dark:text-dark-on-surface">
                                    {it.offeredPrice.toLocaleString()} บ.
                                  </td>
                                  <td className="py-2 pr-3 text-right font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    {it.normalPrice.toLocaleString()} / {it.recPrice.toLocaleString()} บ.
                                  </td>
                                  <td className={`py-2 pr-3 text-right font-mono text-label-sm ${itemDiffCls}`}>
                                    {it.diffNormalBaht >= 0 ? '+' : ''}
                                    {it.diffNormalBaht.toLocaleString()} บ. (
                                    {it.diffNormalPct >= 0 ? '+' : ''}
                                    {it.diffNormalPct.toFixed(1)}%)
                                  </td>
                                  <td className="py-2 pr-3 font-label text-label-sm">
                                    {it.isHighest ? (
                                      <span className="text-success dark:text-success-container">
                                        เสนอสูงสุด
                                      </span>
                                    ) : (
                                      <span className="text-light-error dark:text-dark-error">
                                        ต่ำกว่าสูงสุด {Math.round((it.bestPrice - it.offeredPrice) * 100) / 100} บ. ({it.topCustomer} @ {it.bestPrice})
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 text-right font-mono text-light-on-surface dark:text-dark-on-surface">
                                    {it.lineTotal.toLocaleString()} บ.
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Footer Decision / Action Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                        <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          ประเมิน: {cust.reasonDetail}
                          {cust.allocatedTotalKg > 0
                            ? ` · แผนแนะนำขาย ${formatKgDisplay(cust.allocatedTotalKg)} กก.`
                            : ''}
                        </span>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              handlePreviewSurplusInvoice(
                                cust.bid.customer,
                                cust.items.map((it) => ({
                                  product: it.product,
                                  kg: it.kg,
                                  pricePerKg: it.offeredPrice,
                                })),
                                cust.bid.note,
                                'confirm'
                              )
                            }
                            className="min-h-[32px] px-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-400 dark:border-emerald-600 text-emerald-800 dark:text-emerald-200 font-label text-label-sm font-bold whitespace-nowrap cursor-pointer hover:bg-emerald-100"
                          >
                            1. ส่งคอนเฟิร์มลูกค้า
                          </button>
                          <button
                            type="button"
                            onClick={() => openBidEditorFromAnalysis(cust.bid.id)}
                            className="min-h-[32px] px-3 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap cursor-pointer"
                          >
                            แก้ไขข้อเสนอ
                          </button>
                          {cust.statusLabel !== 'สต็อกไม่พอ' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleApproveBidAndShowInvoice(
                                  cust.bidIds,
                                  cust.bid.customer,
                                  cust.items.map((it) => ({
                                    product: it.product,
                                    kg: it.kg,
                                    pricePerKg: it.offeredPrice,
                                  })),
                                  cust.bid.note
                                )
                              }
                              className="min-h-[32px] px-3 rounded-lg bg-gradient-to-r from-rose-500 to-orange-500 text-white hover:opacity-95 font-label text-label-sm font-bold whitespace-nowrap cursor-pointer shadow-sm"
                            >
                              2. ยืนยันขาย &amp; ส่งใบแจ้งหนี้
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Offscreen Light-Mode Executive Report Card for Crisp PNG & PDF Export */}
            <div className="fixed left-[-12000px] top-0 pointer-events-none">
              <div
                ref={bossReportRef}
                style={{
                  width: '820px',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
                  fontFamily: '"Noto Sans Thai", "Prompt", sans-serif',
                }}
                className="p-6 bg-white text-slate-900"
              >
                <div
                  style={{ borderTop: '4px solid #C91E24' }}
                  className="border border-slate-200 rounded-md p-4 flex items-center justify-between gap-4 bg-white"
                >
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      SIAM FEED &amp; FOOD · สรุปข้อเสนอลูกค้าของเหลือรายวัน
                    </div>
                    <div className="text-[20px] font-bold text-slate-900 mt-0.5">
                      รายงานสรุปข้อเสนอราคาลูกค้าแต่ละราย (เสนอผู้บริหาร)
                    </div>
                  </div>
                  <div className="text-right text-[12px] text-slate-600 tabular-nums">
                    <div>
                      ลูกค้า {bossTotals.customerCount} ราย · {bossTotals.totalBills} บิล
                    </div>
                    <div>ออกรายงานเมื่อ {new Date().toLocaleDateString('th-TH')}</div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-3 mt-3 tabular-nums">
                  <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div className="text-[11px] text-slate-500">ลูกค้าที่เสนอซื้อ</div>
                    <div className="text-[17px] font-bold text-slate-900">
                      {bossTotals.customerCount} ราย ({bossTotals.totalBills} บิล)
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div className="text-[11px] text-slate-500">ปริมาณขอซื้อรวม</div>
                    <div className="text-[17px] font-bold text-slate-900">
                      {formatKgDisplay(bossTotals.totalKg)} กก.
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div className="text-[11px] text-slate-500">มูลค่าเสนอรวม</div>
                    <div className="text-[17px] font-bold text-[#C91E24]">
                      {bossTotals.totalOfferBaht.toLocaleString()} บ.
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div className="text-[11px] text-slate-500">เทียบราคาปกติรวม</div>
                    <div className="text-[17px] font-bold text-slate-900">
                      {bossTotals.diffPct >= 0 ? '+' : ''}
                      {bossTotals.diffPct.toFixed(1)}%
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-3 mt-4">
                  {bossCustomerSummaries.map((cust, custIdx) => (
                    <div
                      key={`print-${cust.bidIds.join('_')}`}
                      className="border border-slate-300 rounded-md overflow-hidden bg-white"
                    >
                      <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-300 flex items-center justify-between gap-3 tabular-nums">
                        <div className="font-bold text-[14px] text-slate-900">
                          {custIdx + 1}. {cust.bid.customer}{' '}
                          <span className="text-[11.5px] font-normal text-slate-600">
                            · {cust.bid.isBundle ? 'รับทั้งชุด' : 'แยกขายได้'} · {cust.statusLabel}
                          </span>
                        </div>
                        <div className="text-[13px] font-bold text-[#C91E24]">
                          {formatKgDisplay(cust.totalKg)} กก. ·{' '}
                          {cust.totalOfferBaht.toLocaleString()} บ. (
                          {cust.diffTotalPct >= 0 ? '+' : ''}
                          {cust.diffTotalPct.toFixed(1)}%)
                        </div>
                      </div>
                      <table className="w-full border-collapse text-[12px] tabular-nums">
                        <thead>
                          <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                            <th className="px-3 py-1.5 text-left font-bold">สินค้า</th>
                            <th className="px-3 py-1.5 text-right font-bold">ขอซื้อ (กก.)</th>
                            <th className="px-3 py-1.5 text-right font-bold">เสนอ (บ./กก.)</th>
                            <th className="px-3 py-1.5 text-right font-bold">ปกติ / แนะนำ</th>
                            <th className="px-3 py-1.5 text-right font-bold">เทียบปกติ</th>
                            <th className="px-3 py-1.5 text-left font-bold">เทียบคู่แข่ง</th>
                            <th className="px-3 py-1.5 text-right font-bold">รวม (บ.)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cust.items.map((it) => (
                            <tr
                              key={`print-${cust.bidIds.join('_')}-${it.product}`}
                              className="border-b border-slate-100"
                            >
                              <td className="px-3 py-1.5 font-semibold text-slate-900">
                                {it.product}
                              </td>
                              <td className="px-3 py-1.5 text-right">
                                {formatKgDisplay(it.kg)}
                              </td>
                              <td className="px-3 py-1.5 text-right font-bold text-slate-900">
                                {it.offeredPrice.toLocaleString()}
                              </td>
                              <td className="px-3 py-1.5 text-right text-slate-600">
                                {it.normalPrice} / {it.recPrice}
                              </td>
                              <td className="px-3 py-1.5 text-right">
                                {it.diffNormalPct >= 0 ? '+' : ''}
                                {it.diffNormalPct.toFixed(1)}%
                              </td>
                              <td className="px-3 py-1.5">
                                {it.isHighest
                                  ? 'ราคาสูงสุด'
                                  : `ต่ำกว่าสูงสุด ${Math.round((it.bestPrice - it.offeredPrice) * 100) / 100} บ.`}
                              </td>
                              <td className="px-3 py-1.5 text-right font-bold">
                                {it.lineTotal.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {cust.bid.note && (
                        <div className="px-3 py-1.5 bg-slate-50 text-[11px] text-slate-600">
                          หมายเหตุ: {cust.bid.note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: สรุปแผนปิดการขายวันนี้ ("ควรขายใคร") */}
        {surplusTab === 'analyze' && (
          <section aria-labelledby="tab-analyze" className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  แผนปล่อยของเหลือวันนี้ (&ldquo;ควรขายใคร&rdquo;)
                </h2>
                <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  จัดลำดับขายออกภายในวันนี้ให้ได้เงินสดสูงสุดและค้างสต็อกน้อยที่สุด (ชื่อลูกค้าเดียวกันรวมวิเคราะห์ให้อัตโนมัติ)
                </p>
              </div>
            </div>

            {optimalSurplusPlan.duplicateCustomerCount > 0 && (
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-warning/60 px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    ตรวจพบลูกค้าชื่อเดียวกันแยกบันทึกอยู่ {optimalSurplusPlan.duplicateCustomerCount} ราย — AI รวมวิเคราะห์ให้เป็นรายเดียวกันแล้ว
                  </p>
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    กดรวมบิลเพื่อยุบการ์ดซ้ำในแท็บข้อเสนอลูกค้าให้เหลือบิลเดียว
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => mergeDuplicateCustomerBids()}
                  className="min-h-[36px] px-3 rounded-md bg-brand-red text-white font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0"
                >
                  รวมบิลชื่อซ้ำเข้าด้วยกัน
                </button>
              </div>
            )}

            {/* 4-Column Same-Day Clearance KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  ของเหลือทั้งหมดวันนี้
                </span>
                <p className="font-mono text-title-lg text-light-on-surface dark:text-dark-on-surface tabular-nums mt-0.5">
                  {optimalSurplusPlan.totalStockKg.toLocaleString()} กก.
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  ขายออกได้วันนี้ (ตามแผน)
                </span>
                <p className="font-mono text-title-lg text-success dark:text-success-container tabular-nums mt-0.5">
                  {optimalSurplusPlan.soldTodayKg.toLocaleString()} กก.{' '}
                  <span className="text-label-sm font-label">
                    ({optimalSurplusPlan.clearancePct}%)
                  </span>
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  เงินสดรับวันนี้
                </span>
                <p className="font-mono text-title-lg text-brand-red dark:text-dark-primary tabular-nums mt-0.5">
                  {optimalSurplusPlan.cashToday.toLocaleString()} บ.
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  ยังไม่มีผู้รับซื้อวันนี้
                </span>
                <p className="font-mono text-title-lg text-warning dark:text-warning-container tabular-nums mt-0.5">
                  {optimalSurplusPlan.unsoldKg.toLocaleString()} กก.{' '}
                  <span className="text-label-sm font-label">
                    ({optimalSurplusPlan.unsoldLots.length} ล็อต)
                  </span>
                </p>
              </div>
            </div>

            {/* Section 1: Per-Product Price Comparison ("ตัวไหนควรขายให้ใคร ได้ราคาดีกว่ากัน") */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    เทียบราคาแยกตามสินค้า — ตัวไหนควรขายให้ใคร
                  </h3>
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    เรียงราคาที่ลูกค้าเสนอจากสูงสุดไปต่ำสุด เพื่อดูทันทีว่าสินค้าแต่ละตัวขายให้ใครคุ้มกว่า
                  </p>
                </div>
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {optimalSurplusPlan.productComparisons.filter((pc) => pc.offers.length > 0).length}{' '}
                  สินค้าที่มีผู้เสนอ
                </span>
              </div>

              {optimalSurplusPlan.productComparisons.filter((pc) => pc.offers.length > 0).length ===
              0 ? (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md text-center flex flex-col items-center gap-2">
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ยังไม่มีข้อเสนอราคาสินค้าจากลูกค้า — เพิ่มข้อเสนอเพื่อดูตารางเทียบราคาทีละสินค้า
                  </p>
                  <button
                    type="button"
                    onClick={() => setSurplusTab('bids')}
                    className="min-h-[36px] px-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-sm text-brand-red dark:text-dark-primary"
                  >
                    ไปลงข้อเสนอลูกค้า
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-gutter-md">
                  {optimalSurplusPlan.productComparisons
                    .filter((pc) => pc.offers.length > 0)
                    .map((pc) => {
                      const refPrice = getReferencePrice(pc.product);
                      return (
                        <div
                          key={pc.product}
                          className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/50 dark:bg-dark-surface-container/50 p-gutter-sm md:p-gutter-md flex flex-col gap-2"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <h4 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                                {pc.product}
                              </h4>
                              <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                                เหลือ {pc.stockKg.toLocaleString()} กก. · ปกติ{' '}
                                {refPrice.toLocaleString()} บ./กก.
                              </span>
                            </div>
                            <span
                              className={`font-label text-label-sm tabular-nums ${
                                pc.allocatedKg > 0
                                  ? 'text-success dark:text-success-container'
                                  : 'text-warning dark:text-warning-container'
                              }`}
                            >
                              {pc.summaryNote}
                            </span>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  <th className="py-1.5 pr-3">ผู้เสนอราคา</th>
                                  <th className="py-1.5 pr-3 text-right">จำนวนที่ขอ</th>
                                  <th className="py-1.5 pr-3 text-right">ราคาที่เสนอ</th>
                                  <th className="py-1.5 pr-3 text-right">เทียบดีสุด / ปกติ</th>
                                  <th className="py-1.5 pr-3">สถานะ</th>
                                  <th className="py-1.5 text-right">เลือกขายตัวนี้</th>
                                </tr>
                              </thead>
                              <tbody className="font-body text-body-md divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 tabular-nums">
                                {pc.offers.map((offer) => {
                                  const vsNormalPct =
                                    refPrice > 0
                                      ? (((offer.pricePerKg - refPrice) / refPrice) * 100).toFixed(1)
                                      : '0.0';
                                  const statusText =
                                    offer.allocatedKg > 0
                                      ? `แนะนำขาย ${offer.allocatedKg.toLocaleString()} กก.`
                                      : pc.stockKg <= 0
                                        ? 'ไม่มีสต็อก'
                                        : offer.isBundle
                                          ? 'ติดเงื่อนไขรับทั้งชุด'
                                          : 'ราคาต่ำกว่า / ครบโควตา';
                                  const statusColor =
                                    offer.allocatedKg > 0
                                      ? 'text-success dark:text-success-container'
                                      : offer.isBundle
                                        ? 'text-warning dark:text-warning-container'
                                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant';

                                  return (
                                    <tr key={`${pc.product}-${offer.bidIds.join('_')}`}>
                                      <td className="py-2 pr-3 font-medium text-light-on-surface dark:text-dark-on-surface">
                                        {offer.customer}
                                        {offer.isBundle && (
                                          <span className="font-label text-[11px] text-light-tertiary dark:text-dark-tertiary font-normal ml-1.5">
                                            · รับทั้งชุด
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-2 pr-3 text-right font-mono">
                                        {offer.kg.toLocaleString()} กก.
                                      </td>
                                      <td
                                        className={`py-2 pr-3 text-right font-mono ${
                                          offer.isHighestPrice
                                            ? 'text-success dark:text-success-container font-semibold'
                                            : 'text-light-on-surface dark:text-dark-on-surface'
                                        }`}
                                      >
                                        {offer.pricePerKg.toLocaleString()} บ./กก.
                                      </td>
                                      <td className="py-2 pr-3 text-right font-mono text-label-sm">
                                        {offer.isHighestPrice ? (
                                          <span className="text-success dark:text-success-container">
                                            ราคาดีสุด ({vsNormalPct}%)
                                          </span>
                                        ) : (
                                          <span className="text-light-error dark:text-dark-error">
                                            {offer.diffVsBestBahtPerKg} บ. ({vsNormalPct}%)
                                          </span>
                                        )}
                                      </td>
                                      <td className={`py-2 pr-3 font-label text-label-sm ${statusColor}`}>
                                        {statusText}
                                      </td>
                                      <td className="py-2 text-right">
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => openBidEditorFromAnalysis(offer.bidId)}
                                            className="min-h-[28px] px-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap"
                                          >
                                            แก้ราคา
                                          </button>
                                          {!offer.allocatedKg && offer.isBundle && pc.stockKg > 0 && (
                                            <button
                                              type="button"
                                              onClick={() => toggleSurplusBidBundle(offer.bidIds)}
                                              className="min-h-[28px] px-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-[11px] text-light-on-surface dark:text-dark-on-surface whitespace-nowrap"
                                            >
                                              ปลดล็อกเป็นแยกขาย
                                            </button>
                                          )}
                                          {pc.stockKg > 0 && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleSellSingleProductAndShowInvoice(
                                                  offer.bidIds,
                                                  offer.customer,
                                                  pc.product,
                                                  offer.kg,
                                                  offer.pricePerKg
                                                )
                                              }
                                              className="min-h-[28px] px-2.5 rounded-sm bg-emerald-600 text-white hover:bg-emerald-700 font-label text-[11px] font-bold whitespace-nowrap cursor-pointer"
                                            >
                                              ขาย &amp; ออกบิล
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </article>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-start">
              {/* Left: Recommended Same-Day Buyers */}
              <article className="lg:col-span-6 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-brand-red p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label text-label-md text-brand-red dark:text-dark-primary flex items-center gap-1.5 whitespace-nowrap">
                    <CuteIcon name="sell" size={20} ambient />
                    <span>แผนขายออกวันนี้ที่คุ้มที่สุด</span>
                  </span>
                  <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    เลือก {optimalSurplusPlan.selectedBids.length} ราย ·{' '}
                    {optimalSurplusPlan.soldTodayKg.toLocaleString()} กก.
                  </span>
                </div>

                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ยอดเงินสดที่ได้จากการขายวันนี้
                  </span>
                  <p className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {optimalSurplusPlan.cashToday.toLocaleString()} บาท
                  </p>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {optimalSurplusPlan.totalStockKg > 0
                      ? `ปล่อยออกวันนี้ ${optimalSurplusPlan.soldTodayKg.toLocaleString()} จาก ${optimalSurplusPlan.totalStockKg.toLocaleString()} กก. (${optimalSurplusPlan.clearancePct}%)`
                      : 'ยังไม่ได้ลงยอดของเหลือวันนี้'}
                  </p>
                </div>

                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm flex flex-col gap-2 font-body text-body-md tabular-nums">
                  {optimalSurplusPlan.steps.length > 0 ? (
                    optimalSurplusPlan.steps.map((step, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-2">
                        <span className="leading-snug">{step.label}</span>
                        <span className="font-mono shrink-0 text-light-on-surface dark:text-dark-on-surface">
                          {step.amount.toLocaleString()} บ.
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="flex flex-col gap-2 py-1">
                      <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {state.surplusBids.length === 0
                          ? 'ยังไม่มีข้อเสนอราคาจากลูกค้าในวันนี้'
                          : 'ข้อเสนอที่มีอยู่ติดเงื่อนไขรับทั้งชุดหรือยังไม่ตรงกับสต็อกที่เหลือ — ลองกดปลดล็อกเป็นแยกขายในตารางด้านบนหรือด้านขวา'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSurplusTab('bids')}
                        className="self-start min-h-[36px] px-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-white dark:bg-dark-surface-container-low hover:border-brand-red font-label text-label-sm text-brand-red dark:text-dark-primary"
                      >
                        ไปเพิ่มข้อเสนอลูกค้า
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={optimalSurplusPlan.selectedBids.length === 0}
                  onClick={handleExecutePlan}
                  className="min-h-[48px] w-full rounded-md bg-brand-red text-white font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {optimalSurplusPlan.selectedBids.length > 0
                    ? `ยืนยันปิดการขายทั้งหมดตามแผน (${optimalSurplusPlan.cashToday.toLocaleString()} บ.)`
                    : 'ยังไม่มีรายการพร้อมขายตามแผน'}
                </button>
              </article>

              {/* Right: Customer Offer Evaluation Table */}
              <article className="lg:col-span-6 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-title text-title-md">ภาพรวมข้อเสนอรายลูกค้า</h3>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {optimalSurplusPlan.bidEvaluations.length} ราย ({state.surplusBids.length} บิล)
                  </span>
                </div>

                {optimalSurplusPlan.bidEvaluations.length === 0 ? (
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant py-4 text-center">
                    ยังไม่มีข้อเสนอลูกค้า — กดแท็บ &ldquo;ข้อเสนอลูกค้า&rdquo; เพื่อบันทึกผู้สนใจซื้อ
                  </p>
                ) : (
                  <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {optimalSurplusPlan.bidEvaluations.map((ev) => {
                      const { bid } = ev;
                      const totalAmount = Math.round(
                        bid.items.reduce((s, it) => s + it.kg * it.pricePerKg, 0)
                      );
                      const announcedTotal = bid.items.reduce(
                        (s, it) => s + it.kg * getReferencePrice(it.product),
                        0
                      );
                      const diffNum =
                        announcedTotal > 0
                          ? ((totalAmount - announcedTotal) / announcedTotal) * 100
                          : 0;
                      const diffCls =
                        diffNum <= -20
                          ? 'text-light-error dark:text-dark-error'
                          : diffNum <= -12
                            ? 'text-warning dark:text-warning-container'
                            : 'text-success dark:text-success-container';

                      const statusCls = ev.accepted
                        ? 'text-success dark:text-success-container'
                        : ev.statusLabel === 'สต็อกไม่พอ'
                          ? 'text-light-error dark:text-dark-error'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant';

                      const itemDesc = bid.items
                        .map((it) => `${it.product} ${it.kg.toLocaleString()} กก. @ ${it.pricePerKg}`)
                        .join(' + ');

                      return (
                        <div key={ev.bidIds.join('_')} className="py-3 flex flex-col gap-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                                  {bid.customer}
                                </span>
                                {ev.bidIds.length > 1 && (
                                  <span className="font-label text-[11px] text-light-primary dark:text-dark-primary">
                                    (รวม {ev.bidIds.length} บิล)
                                  </span>
                                )}
                                <span
                                  className={`font-label text-label-sm ${
                                    bid.isBundle
                                      ? 'text-light-tertiary dark:text-dark-tertiary'
                                      : 'text-success dark:text-success-container'
                                  }`}
                                >
                                  · {bid.isBundle ? 'รับทั้งชุด' : 'แยกขายรายตัวได้'}
                                </span>
                                <span className={`font-label text-label-sm ${statusCls}`}>
                                  · {ev.statusLabel}
                                </span>
                              </div>
                              <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                                {itemDesc}
                              </p>
                              <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                เหตุผล: {ev.reasonDetail}
                              </p>
                            </div>

                            <div className="text-right shrink-0 tabular-nums flex flex-col items-end">
                              <div className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">
                                {totalAmount.toLocaleString()} บ.
                              </div>
                              <div className={`font-mono text-label-sm ${diffCls}`}>
                                {diffNum.toFixed(1)}%
                              </div>
                              <div className="mt-1 flex flex-wrap justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openBidEditorFromAnalysis(bid.id)}
                                  className="px-2 min-h-[28px] rounded-sm border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap"
                                >
                                  แก้ไขราคา
                                </button>
                                {bid.items.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleSurplusBidBundle(ev.bidIds)}
                                    className="px-2 min-h-[28px] rounded-sm border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap"
                                  >
                                    {bid.isBundle ? 'ปลดล็อกแยกขาย' : 'ตั้งเป็นรับทั้งชุด'}
                                  </button>
                                )}
                                {ev.statusLabel !== 'สต็อกไม่พอ' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleApproveBidAndShowInvoice(
                                        ev.bidIds,
                                        bid.customer,
                                        bid.items.map((it) => ({
                                          product: it.product,
                                          kg: it.kg,
                                          pricePerKg: it.pricePerKg,
                                        })),
                                        bid.note
                                      )
                                    }
                                    className="px-2.5 min-h-[28px] rounded-sm border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-[11px] font-bold text-brand-red dark:text-dark-primary whitespace-nowrap cursor-pointer"
                                  >
                                    ขาย &amp; ออกบิลเลย
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            </div>

            {/* Remaining Unsold Stock That Still Needs Buyers Today */}
            {optimalSurplusPlan.unsoldLots.length > 0 && (
              <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                      ของเหลือที่ยังไม่มีคนรับวันนี้ ({optimalSurplusPlan.unsoldKg.toLocaleString()} กก.)
                    </h3>
                    <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      รายการด้านล่างควรหาลูกค้าปล่อยออกภายในวันนี้ — กด &ldquo;ลงข้อเสนอ&rdquo; เพื่อบันทึกผู้ซื้อทันที
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <th className="py-2 pr-3">สินค้า</th>
                        <th className="py-2 pr-3">สภาพ</th>
                        <th className="py-2 pr-3 text-right">เหลือปล่อย (กก.)</th>
                        <th className="py-2 pr-3 text-right">ราคาปกติ</th>
                        <th className="py-2 pr-3 text-right">แนะนำปล่อยวันนี้</th>
                        <th className="py-2 text-right">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="font-body text-body-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant tabular-nums">
                      {optimalSurplusPlan.unsoldLots.map((u) => (
                        <tr key={u.lot.id}>
                          <td className="py-2.5 pr-3 font-medium text-light-on-surface dark:text-dark-on-surface">
                            {u.lot.product}{' '}
                            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-normal">
                              ({u.lot.lotCode})
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-label text-label-sm">
                            {u.lot.condition}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {u.remainingKg.toLocaleString()}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {u.lot.announcedPrice.toLocaleString()} บ.
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-brand-red dark:text-dark-primary">
                            {u.recommendedUnitPrice.toLocaleString()} บ./กก.
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setBidProduct(u.lot.product);
                                setBidKg(String(u.remainingKg));
                                setBidPrice(String(u.recommendedUnitPrice));
                                setSurplusTab('bids');
                              }}
                              className="min-h-[32px] px-3 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-sm text-brand-red dark:text-dark-primary whitespace-nowrap"
                            >
                              + ลงข้อเสนอ
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>
            )}
          </section>
        )}
        <WorkflowStepFooter
          currentStepLabel={`ขั้นที่ ${currentSurplusStep.number}/${tabs.length} · ${currentSurplusStep.label}`}
          hint={currentSurplusStep.sub}
          prevLabel={prevSurplusStep ? `ย้อนกลับ: ${prevSurplusStep.label}` : 'กลับไป 3. สรุปลูกค้า (LINE)'}
          onPrev={
            prevSurplusStep ? () => setSurplusTab(prevSurplusStep.id) : () => setScreen('customer-confirm')
          }
          nextLabel={
            nextSurplusStep
              ? `ถัดไป: ${nextSurplusStep.number}. ${nextSurplusStep.label}`
              : 'เสร็จครบขั้นตอน · กลับหน้าวันนี้'
          }
          onNext={
            nextSurplusStep ? () => setSurplusTab(nextSurplusStep.id) : () => setScreen('home')
          }
        />
      </main>

      {/* Customer Summary & Price Share Modal */}
      {showShareSummaryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-surplus-modal-title"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowShareSummaryModal(false);
            }
          }}
        >
          <div className="w-full max-w-3xl max-h-[92vh] rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 px-gutter-md py-3 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="min-w-0">
                <h2
                  id="share-surplus-modal-title"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface truncate"
                >
                  สรุปของเหลือ &amp; ราคาส่งลูกค้า
                </h2>
                <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  เลือก {activeShareRows.length} / {shareSummaryRows.length} รายการ · รวม{' '}
                  {formatKgDisplay(activeShareTotalKg)} กก.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowShareSummaryModal(false)}
                aria-label="ปิดหน้าต่างสรุปส่งลูกค้า"
                className="w-9 h-9 rounded-md flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors shrink-0"
              >
                <CuteIcon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-gutter-md flex flex-col gap-gutter-md">
              {/* Price Mode & Display Controls */}
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    เลือกราคาที่จะแสดงให้ลูกค้า:
                  </span>
                  <div
                    role="group"
                    aria-label="เลือกรูปแบบราคาส่งลูกค้า"
                    className="flex items-center gap-1 p-1 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                    {(
                      [
                        { id: 'recommended', label: 'ราคาแนะนำขาย' },
                        { id: 'announced', label: 'ราคาปกติ' },
                        { id: 'hide', label: 'ไม่แสดงราคา' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSharePriceMode(opt.id);
                          setShareCustomPrices({});
                        }}
                        className={`px-3 py-1.5 rounded-sm font-label text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                          sharePriceMode === opt.id
                            ? 'bg-brand-red text-white'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none font-label text-label-sm">
                    <input
                      type="checkbox"
                      checked={shareShowKg}
                      onChange={(e) => setShareShowKg(e.target.checked)}
                      className="w-4 h-4 rounded-sm text-brand-red focus:ring-brand-red border-light-outline"
                    />
                    <span>แสดงน้ำหนักที่เหลือ (กก.)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none font-label text-label-sm">
                    <input
                      type="checkbox"
                      checked={shareGroupSameProduct}
                      onChange={(e) => setShareGroupSameProduct(e.target.checked)}
                      className="w-4 h-4 rounded-sm text-brand-red focus:ring-brand-red border-light-outline"
                    />
                    <span>รวมรายการชื่อสินค้าเดียวกัน</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none font-label text-label-sm">
                    <input
                      type="checkbox"
                      checked={shareShowCondition}
                      onChange={(e) => setShareShowCondition(e.target.checked)}
                      className="w-4 h-4 rounded-sm text-brand-red focus:ring-brand-red border-light-outline"
                    />
                    <span>แสดงหมายเหตุสภาพ</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={shareHeaderTitle}
                    onChange={(e) => setShareHeaderTitle(e.target.value)}
                    placeholder="หัวข้อข้อความ เช่น รายการของเหลือพร้อมส่งวันนี้"
                    className="min-h-[38px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                  <input
                    type="text"
                    value={shareFooterNote}
                    onChange={(e) => setShareFooterNote(e.target.value)}
                    placeholder="ข้อความท้ายรายการ เช่น สนใจรายการไหนทักแจ้งได้เลยครับ"
                    className="min-h-[38px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                </div>
              </div>

              {/* Select Items & Optional Price Override */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    เลือกสินค้าและปรับราคาที่ต้องการส่ง ({activeShareRows.length} รายการ)
                  </span>
                  <div className="flex items-center gap-3 font-label text-label-sm">
                    <button
                      type="button"
                      onClick={() => setShareExcludedKeys({})}
                      className="text-brand-red dark:text-dark-primary hover:underline whitespace-nowrap"
                    >
                      เลือกทั้งหมด
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const allOff: Record<string, boolean> = {};
                        shareSummaryRows.forEach((r) => {
                          allOff[r.key] = true;
                        });
                        setShareExcludedKeys(allOff);
                      }}
                      className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:underline whitespace-nowrap"
                    >
                      ล้างทั้งหมด
                    </button>
                  </div>
                </div>

                <div className="max-h-52 overflow-y-auto rounded-md border border-light-outline-variant dark:border-dark-outline-variant divide-y divide-light-outline-variant dark:divide-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
                  {shareSummaryRows.map((row) => {
                    const checked = !shareExcludedKeys[row.key];
                    const basePrice =
                      sharePriceMode === 'announced'
                        ? row.announcedPrice
                        : row.recommendedPrice;
                    const priceInputVal =
                      shareCustomPrices[row.key] !== undefined
                        ? shareCustomPrices[row.key]
                        : String(basePrice);

                    return (
                      <div
                        key={row.key}
                        className={`flex items-center justify-between gap-2 px-3 py-1.5 ${
                          checked ? '' : 'opacity-50'
                        }`}
                      >
                        <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setShareExcludedKeys((prev) => ({
                                ...prev,
                                [row.key]: !e.target.checked,
                              }))
                            }
                            className="w-4 h-4 rounded-sm text-brand-red focus:ring-brand-red border-light-outline shrink-0"
                          />
                          <span className="font-body text-body-md truncate text-light-on-surface dark:text-dark-on-surface">
                            {row.product}
                          </span>
                          {row.subtitle && (
                            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 hidden sm:inline">
                              {row.subtitle}
                            </span>
                          )}
                        </label>

                        <div className="flex items-center gap-2.5 shrink-0 font-mono text-mono-sm tabular-nums">
                          <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {formatKgDisplay(row.remainingKg)} กก.
                          </span>
                          {sharePriceMode !== 'hide' && (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                max={10000}
                                disabled={!checked}
                                aria-label={`ราคาขายส่งลูกค้า ${row.product}`}
                                value={priceInputVal}
                                onChange={(e) =>
                                  setShareCustomPrices((prev) => ({
                                    ...prev,
                                    [row.key]: e.target.value,
                                  }))
                                }
                                className="w-16 min-h-[30px] px-1.5 rounded-sm bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-right tabular-nums"
                              />
                              <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                บ.
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Preview Switcher: Text vs Image Card */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ตัวอย่างที่จะส่งให้ลูกค้า:
                  </span>
                  <div
                    role="tablist"
                    className="flex items-center gap-1 p-1 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sharePreviewMode === 'text'}
                      onClick={() => setSharePreviewMode('text')}
                      className={`px-3 py-1 rounded-sm font-label text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                        sharePreviewMode === 'text'
                          ? 'bg-white dark:bg-dark-surface-container-high text-brand-red dark:text-dark-primary shadow-sm'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      ข้อความส่ง LINE
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sharePreviewMode === 'image'}
                      onClick={() => setSharePreviewMode('image')}
                      className={`px-3 py-1 rounded-sm font-label text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                        sharePreviewMode === 'image'
                          ? 'bg-white dark:bg-dark-surface-container-high text-brand-red dark:text-dark-primary shadow-sm'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      รูปภาพตารางส่ง LINE
                    </button>
                  </div>
                </div>

                {sharePreviewMode === 'text' && (
                  <textarea
                    readOnly
                    rows={8}
                    value={shareSummaryText || 'กรุณาเลือกสินค้าอย่างน้อย 1 รายการ'}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md leading-relaxed tabular-nums"
                  />
                )}

                {/* Always render capture card when image tab active, or offscreen when on text tab so "บันทึกรูป" works anytime */}
                <div
                  className={
                    sharePreviewMode === 'image'
                      ? 'rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-slate-100 dark:bg-dark-surface-container p-3 overflow-auto flex justify-center'
                      : 'fixed left-[-12000px] top-0 pointer-events-none'
                  }
                >
                  <div
                    ref={shareCardRef}
                    style={{
                      width: '540px',
                      backgroundColor: '#ffffff',
                      color: '#0f172a',
                      fontFamily: '"Noto Sans Thai", "Prompt", sans-serif',
                    }}
                    className="rounded-lg border border-slate-200 overflow-hidden bg-white text-slate-900 shrink-0"
                  >
                    <div
                      style={{ backgroundColor: '#C91E24', color: '#ffffff' }}
                      className="px-5 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold opacity-90">
                          SIAM FEED &amp; FOOD · ของเหลือพร้อมขายวันนี้
                        </div>
                        <div className="text-[17px] font-bold leading-snug mt-0.5">
                          {shareHeaderTitle.trim() || 'รายการของเหลือพร้อมส่งวันนี้'}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[14px] font-bold">
                          {activeShareRows.length} รายการ
                        </div>
                        {shareShowKg && (
                          <div className="text-[12px] opacity-90">
                            รวม {formatKgDisplay(activeShareTotalKg)} กก.
                          </div>
                        )}
                      </div>
                    </div>

                    {activeShareRows.length === 0 ? (
                      <div className="p-6 text-center text-[13px] text-slate-500">
                        กรุณาเลือกสินค้าอย่างน้อย 1 รายการ
                      </div>
                    ) : (
                      <table className="w-full border-collapse text-[13px] tabular-nums">
                        <thead>
                          <tr style={{ backgroundColor: '#FFF3F2', color: '#0f172a' }}>
                            <th className="border-b border-slate-200 px-3 py-2 text-center w-10 font-bold">
                              #
                            </th>
                            <th className="border-b border-slate-200 px-3 py-2 text-left font-bold">
                              รายการสินค้า
                            </th>
                            {shareShowKg && (
                              <th className="border-b border-slate-200 px-3 py-2 text-right font-bold">
                                คงเหลือ (กก.)
                              </th>
                            )}
                            {sharePriceMode !== 'hide' && (
                              <th className="border-b border-slate-200 px-3 py-2 text-right font-bold">
                                ราคา (บ./กก.)
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {activeShareRows.map((row, idx) => (
                            <tr
                              key={row.key}
                              style={{
                                backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff',
                              }}
                            >
                              <td className="border-b border-slate-100 px-3 py-2 text-center text-slate-500">
                                {idx + 1}
                              </td>
                              <td className="border-b border-slate-100 px-3 py-2 font-semibold text-slate-900">
                                {row.product}
                                {shareShowCondition &&
                                  row.conditionLabel &&
                                  row.conditionLabel !== 'ปกติ' && (
                                    <span className="ml-1.5 text-[11px] font-normal text-rose-700">
                                      ({row.conditionLabel})
                                    </span>
                                  )}
                              </td>
                              {shareShowKg && (
                                <td className="border-b border-slate-100 px-3 py-2 text-right font-mono font-semibold text-slate-800">
                                  {formatKgDisplay(row.remainingKg)}
                                </td>
                              )}
                              {sharePriceMode !== 'hide' && (
                                <td className="border-b border-slate-100 px-3 py-2 text-right font-mono font-bold text-[#C91E24]">
                                  {row.effectivePrice?.toLocaleString()} บ.
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[11.5px] text-slate-600">
                      <span>{shareFooterNote.trim() || 'สนใจรายการไหนทักแจ้งจำนวนได้เลยครับ'}</span>
                      <span className="tabular-nums shrink-0">
                        {new Date().toLocaleDateString('th-TH')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="px-gutter-md py-3 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={activeShareRows.length === 0}
                onClick={() => void handleCopyShareText()}
                className="min-h-[44px] px-4 rounded-md bg-brand-red text-white hover:bg-light-primary font-label text-label-md flex items-center justify-center gap-2 disabled:opacity-45 whitespace-nowrap"
              >
                <CuteIcon name="copy" size={18} />
                <span>คัดลอกข้อความส่ง LINE</span>
              </button>
              <button
                type="button"
                disabled={activeShareRows.length === 0 || isExportingSharePng}
                onClick={() => void handleDownloadSharePng()}
                className="min-h-[44px] px-4 rounded-2xl glass-card-sky font-label text-label-md font-bold flex items-center justify-center gap-2 disabled:opacity-45 whitespace-nowrap"
              >
                <CuteIcon name="image" size={18} />
                <span>
                  {isExportingSharePng ? 'กำลังบันทึกรูป...' : 'บันทึกรูปตารางส่ง LINE (PNG)'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}


      <SurplusConfirmInvoiceModal
        invoice={activeConfirmInvoice?.invoice || null}
        approved={!!activeConfirmInvoice?.approved}
        initialMode={activeConfirmInvoice?.initialMode || 'confirm'}
        productSuggestions={productOptions}
        onClose={() => setActiveConfirmInvoice(null)}
        onInvoiceUpdated={(updated) => {
          setActiveConfirmInvoice((prev) => (prev ? { ...prev, invoice: updated } : null));
          setSurplusInvoicesTick((t) => t + 1);
        }}
        onOpenFullInvoice={() => {
          setActiveConfirmInvoice(null);
          setScreen('invoice');
        }}
        onToast={showToast}
      />
    </div>
  );
};
