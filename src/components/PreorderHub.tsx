import React, { useMemo, useRef, useState } from 'react';
import {
  DAYS_FULL,
  DAYS_SHORT,
  SALE_DAY_ORDER,
  SHIFTS_14,
  formatCustomerPickupLabel,
  formatSaleDayDate,
  formatSaleDayNumMonth,
  formatShiftProdDate,
  formatTeamShiftBadge,
  formatThaiDayDate,
  formatThaiWeekRange,
  getCustomerPickupWindow,
  normalizeProductBaseName,
  shiftWeekStartDate,
  useAppStore,
} from '../store/useAppStore';
import type {
  ApprovalEvidenceType,
  ApprovalMarketSourceFlag,
  ApprovalPriceItem,
  ApprovalRequestType,
  PendingOrderItem,
  PendingOrderPriority,
  PendingOrderType,
  PreorderTabId,
  ReservationItem,
  ShiftCode,
  WeeklyAllocationStrategy,
} from '../types';
import {
  type CachedApprovalAttachment,
  type PreparedDocumentInput,
  type ProductionExtractionEntry,
  analyzeProductionDocument,
  analyzeQuoteDocument,
  getLocalApprovalAttachment,
  prepareDocumentForAi,
  saveLocalApprovalAttachment,
} from '../utils/aiDocumentClient';
import { PriceApprovalMemoModal } from './PriceApprovalMemoModal';
import { SignedNumberInput } from './SignedNumberInput';
import { exportCustomerSummaryPdf } from '../utils/pdfExport';
import { buildShiftMoveRecommendation, type ShiftStockSlot } from '../utils/shiftAdvisor';

export const PreorderHub: React.FC = () => {
  const {
    state,
    setScreen,
    preorderTab,
    setPreorderTab,
    preorderReserveMode,
    setPreorderReserveMode,
    isDark,
    toggleTheme,
    toastMessage,
    showToast,
    cloudStatus,
    selectedConfirmCustomer,
    setSelectedConfirmCustomer,
    updateShiftCell,
    applyAiProductionImport,
    toggleShiftClosed,
    toggleDayClosed,
    toggleSaleDayClosed,
    getSaleDayInfo,
    setDeductMode,
    updateDeduction,
    updateAnnouncedPrice,
    updateSpecialPriceNote,
    addReservation,
    addMultiItemReservations,
    addMultiShiftReservation,
    moveOrSplitReservation,
    rebalanceSaleDayToActiveShift,
    updateReservationDetails,
    toggleReservationPaid,
    computeWeeklyDistribution,
    addWeeklyBulkReservation,
    setReservationStatus,
    setBatchReservationStatus,
    prioritizedPendingOrders,
    pendingOrdersCount,
    pendingOrdersTotalKg,
    addPendingOrder,
    togglePendingOrderDeposit,
    setPendingOrderPriority,
    cancelPendingOrder,
    deletePendingOrder,
    markPendingOrderScheduled,
    commitPendingOrderToSchedule,
    transferStock,
    submitApproval,
    updateApprovalStatus,
    addProduct,
    addChannel,
    setWeekStartDate,
    exportBackupJson,
    restoreBackupJson,
    reconciliationRows,
  } = useAppStore();

  // Tab 1 state (ยอดผลิต 14 กะ — เรียง กะ A เช้า 06:00–15:40 → กะ B ค่ำ 20:00–04:00)
  const [selectedShift, setSelectedShift] = useState<ShiftCode>('A');
  const [showAddProd, setShowAddProd] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [showAiProdPanel, setShowAiProdPanel] = useState(false);
  const [aiProdFile, setAiProdFile] = useState<File | null>(null);
  const [aiProdText, setAiProdText] = useState('');
  const [aiProdLoading, setAiProdLoading] = useState(false);
  const [aiProdError, setAiProdError] = useState<string | null>(null);
  const [aiProdSummary, setAiProdSummary] = useState<string | null>(null);
  const [aiProdEntries, setAiProdEntries] = useState<ProductionExtractionEntry[]>([]);
  const aiProdInputRef = useRef<HTMLInputElement | null>(null);

  // Shared calendar day selector for Tab 1 (ผลิต), Tab 2 (หักยอด), Tab 3 (จอง), and Tab 4 (ตรวจ)
  const [selectedSaleDay, setSelectedSaleDay] = useState(1); // 0=อา., 1=จ., ... 6=ส.

  // Tab 2 state
  const [deductShift, setDeductShift] = useState<ShiftCode>('A');
  const [userPinnedDeductShift, setUserPinnedDeductShift] = useState(false);
  const [deductProd, setDeductProd] = useState<string>(state.products[0] || 'อก');
  const [showAddChan, setShowAddChan] = useState(false);
  const [newChanName, setNewChanName] = useState('');

  // Tab 3 state (A = รอบเช้าวันนี้ 06:00-15:40, B = รอบค่ำคืนนี้ 20:00-04:00)
  const [resCustomer, setResCustomer] = useState('');
  const [resShiftCode, setResShiftCode] = useState<ShiftCode>('A');
  const [userPinnedShiftKey, setUserPinnedShiftKey] = useState<string | null>(null);
  const [resProduct, setResProduct] = useState(state.products[0] || 'อก');
  const [resKg, setResKg] = useState('');
  const [resUseAnnouncedPrice, setResUseAnnouncedPrice] = useState(true);
  const [resPrice, setResPrice] = useState(String(state.announcedPrices[state.products[0] || 'อก'] || 68));
  const [resPaid, setResPaid] = useState(false);
  const [draftItems, setDraftItems] = useState<{ product: string; kg: number; price: number }[]>([]);
  const [resFilter, setResFilter] = useState<'all' | 'saleday' | 'กะ B' | 'กะ A' | 'unpaid-b'>('all');
  const [editingResId, setEditingResId] = useState<string | null>(null);
  const [movingResId, setMovingResId] = useState<string | null>(null);
  const [editKg, setEditKg] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [isDownloadingDocsPdf, setIsDownloadingDocsPdf] = useState(false);

  // Weekly bulk reservation state (ออเดอร์เหมาทั้งสัปดาห์ เช่น 20 ตัน กระจายเอง)
  const reserveMode = preorderReserveMode;
  const setReserveMode = setPreorderReserveMode;
  const [bulkUnit, setBulkUnit] = useState<'kg' | 'ton'>('ton');
  const [bulkQtyInput, setBulkQtyInput] = useState('20');
  const [bulkStrategy, setBulkStrategy] = useState<WeeklyAllocationStrategy>('capacity');
  const [customAllocations, setCustomAllocations] = useState<Record<string, number> | null>(null);
  const [showAllocationGrid, setShowAllocationGrid] = useState(true);
  const [expandedBatchIds, setExpandedBatchIds] = useState<Record<string, boolean>>({});
  const [auditScope, setAuditScope] = useState<'saleday' | 'weekly'>('saleday');
  const [editingPendingOrderId, setEditingPendingOrderId] = useState<string | null>(null);

  // Incoming Pending Order Queue state (ออเดอร์รอลงยอด)
  const [queueFilter, setQueueFilter] = useState<'ranked' | 'lump' | 'daily' | 'done'>('ranked');
  const [showNewPendingForm, setShowNewPendingForm] = useState<boolean>(
    () => (state.pendingOrders || []).filter((o) => o.status === 'pending').length === 0
  );
  const [poCustomer, setPoCustomer] = useState('');
  const [poOrderType, setPoOrderType] = useState<PendingOrderType>('daily');
  const [poPriority, setPoPriority] = useState<PendingOrderPriority>('normal');
  const [poPaidDeposit, setPoPaidDeposit] = useState(false);
  const [poNote, setPoNote] = useState('');
  const [poDayIndex, setPoDayIndex] = useState(1);
  const [poShiftCode, setPoShiftCode] = useState<ShiftCode>('A');
  const [poProduct, setPoProduct] = useState(state.products[0] || 'อก');
  const [poQty, setPoQty] = useState('');
  const [poLumpUnit, setPoLumpUnit] = useState<'kg' | 'ton'>('ton');
  const [poUseAnnouncedPrice, setPoUseAnnouncedPrice] = useState(true);
  const [poPrice, setPoPrice] = useState(String(state.announcedPrices[state.products[0] || 'อก'] || 68));
  const [poItems, setPoItems] = useState<PendingOrderItem[]>([]);

  // Tab 4 state
  const [fromShiftId, setFromShiftId] = useState('0-B');
  const [toShiftId, setToShiftId] = useState('1-A');
  const [transferProd, setTransferProd] = useState(state.products[0] || 'อก');
  const [transferKg, setTransferKg] = useState('');
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 5 state (Official SIAM FEED & FOOD S&F-SPA Memo)
  const defaultFirstProd = state.products[0] || 'อก';
  const defaultFirstAnnounced = state.announcedPrices[defaultFirstProd] || 68;
  const [appRequesterName, setAppRequesterName] = useState('');
  const [appSalesZone, setAppSalesZone] = useState('');
  const [appCustomer, setAppCustomer] = useState('');
  const [appCustomerContact, setAppCustomerContact] = useState('');
  const [appRequestType, setAppRequestType] = useState<ApprovalRequestType>('ขอยืนราคาเดิม');
  const [appRequestTypeOther, setAppRequestTypeOther] = useState('');
  const [appPriceItems, setAppPriceItems] = useState<ApprovalPriceItem[]>([
    {
      product: defaultFirstProd,
      announcedPrice: defaultFirstAnnounced,
      customerTargetPrice: defaultFirstAnnounced,
      requestedPrice: defaultFirstAnnounced,
    },
  ]);
  const [appExpectedQty, setAppExpectedQty] = useState('');
  const [appDateRange, setAppDateRange] = useState(() => `${formatThaiWeekRange(state.weekStartDate)} (ทั้งสัปดาห์)`);
  const [appMarketSource, setAppMarketSource] = useState('');
  const [appMarketRefPrice, setAppMarketRefPrice] = useState('');
  const [appMarketRefProduct, setAppMarketRefProduct] = useState('');
  const [appMarketRefDate, setAppMarketRefDate] = useState('');
  const [appMarketSourceFlag, setAppMarketSourceFlag] = useState<ApprovalMarketSourceFlag>('');
  const [appEvidenceType, setAppEvidenceType] = useState<ApprovalEvidenceType>('none');
  const [appEvidenceOtherText, setAppEvidenceOtherText] = useState('');
  const [appReason, setAppReason] = useState('');
  const [appAttachmentFile, setAppAttachmentFile] = useState<File | null>(null);
  const [appPreparedAttachment, setAppPreparedAttachment] = useState<PreparedDocumentInput | null>(null);
  const [appAttachmentSummary, setAppAttachmentSummary] = useState('');
  const [appAiLoading, setAppAiLoading] = useState(false);
  const [appAiError, setAppAiError] = useState<string | null>(null);
  const appFileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeMemoRequestId, setActiveMemoRequestId] = useState<string | null>(null);
  const [previewAttachmentModal, setPreviewAttachmentModal] = useState<{
    title: string;
    attachment: CachedApprovalAttachment | null;
    summary?: string;
  } | null>(null);
  const [copiedTextPreview, setCopiedTextPreview] = useState<string | null>(null);

  const saleDayInfo = useMemo(
    () => getSaleDayInfo(selectedSaleDay),
    [getSaleDayInfo, selectedSaleDay]
  );

  // Tab 1 (Production): selectedSaleDay chooses calendar day d -> กะ A เช้า (d-A) or กะ B ค่ำ (d-B)
  const activeProdShift = selectedShift === 'A' ? saleDayInfo.currAShift : saleDayInfo.currBShift;
  const activeShiftId = activeProdShift.id;
  const isActiveShiftClosed = !!state.closedShifts?.[activeShiftId];
  const isCalendarDayFullyClosed = saleDayInfo.isCurrAClosed && saleDayInfo.isCurrBClosed;
  const currentShiftMap = state.shiftProduction[activeShiftId] || {};
  const rawShiftTotal = state.products.reduce((s, p) => s + (currentShiftMap[p] || 0), 0);
  const currentShiftTotal = isActiveShiftClosed ? 0 : rawShiftTotal;
  const dayCurrATotal = saleDayInfo.isCurrAClosed
    ? 0
    : state.products.reduce((s, p) => s + (state.shiftProduction[saleDayInfo.currAShift.id]?.[p] || 0), 0);
  const dayCurrBTotal = saleDayInfo.isCurrBClosed
    ? 0
    : state.products.reduce((s, p) => s + (state.shiftProduction[saleDayInfo.currBShift.id]?.[p] || 0), 0);
  const dayProductionCombinedTotal = dayCurrATotal + dayCurrBTotal;

  const isBothPickupSlotsClosed = saleDayInfo.isSaleDayClosed && saleDayInfo.isCurrBClosed;
  const isShiftPinnedForDay = userPinnedShiftKey === `${selectedSaleDay}-${resShiftCode}`;

  const selectReserveShift = (code: ShiftCode) => {
    setResShiftCode(code);
    setUserPinnedShiftKey(`${selectedSaleDay}-${code}`);
  };

  // Default to Button 1 (รอบเช้าวันนี้ 06:00-15:40 combined pool, shiftCode 'A').
  // Only fall back to tonight's B shift if morning pool is closed and tonight is open.
  const effectiveResShiftCode: ShiftCode =
    resShiftCode === 'A'
      ? saleDayInfo.isSaleDayClosed && !saleDayInfo.isCurrBClosed
        ? 'B'
        : 'A'
      : saleDayInfo.isCurrBClosed && !saleDayInfo.isSaleDayClosed
        ? 'A'
        : !isShiftPinnedForDay && saleDayInfo.isSaleDayClosed
          ? 'B'
          : 'B';

  const activeReserveShift =
    effectiveResShiftCode === 'A' ? saleDayInfo.currAShift : saleDayInfo.currBShift;
  const isActiveReserveShiftClosed =
    effectiveResShiftCode === 'A' ? saleDayInfo.isSaleDayClosed : saleDayInfo.isCurrBClosed;
  const effectiveShiftLabelForSave = activeReserveShift.shortLabel;

  const prevBHasProd =
    !saleDayInfo.isPrevBClosed && saleDayInfo.prevBShiftStock.totalSourceKg > 0;
  const currAHasProd =
    !saleDayInfo.isCurrAClosed &&
    (saleDayInfo.morningPoolStock.totalCurrASourceKg || 0) > 0;

  const effectiveDeductShift: ShiftCode =
    !userPinnedDeductShift && !prevBHasProd && currAHasProd ? 'A' : deductShift;

  const activeDeductProd = state.products.includes(deductProd) ? deductProd : state.products[0];
  const selectedDayDeductMap =
    state.deductionsByDay?.[selectedSaleDay]?.[activeDeductProd] ||
    (selectedSaleDay === 1 ? state.deductions[activeDeductProd] : {}) ||
    {};
  const activeDeductSourceMap =
    selectedSaleDay === 1 && state.deductionMode === 'shift'
      ? state.deductionsByShift[effectiveDeductShift]?.[activeDeductProd] || {}
      : selectedDayDeductMap;
  const deductSum = state.channels.reduce((s, ch) => s + (activeDeductSourceMap[ch] || 0), 0);
  const activeDeductSaleDaySource =
    saleDayInfo.rows.find((r) => r.product === activeDeductProd)?.sourceKg || 0;

  const selectedResSaleRow =
    saleDayInfo.rows.find(
      (r) => normalizeProductBaseName(r.product) === normalizeProductBaseName(resProduct)
    ) || saleDayInfo.rows[0];

  const activeShiftStock =
    effectiveResShiftCode === 'A' ? saleDayInfo.morningPoolStock : saleDayInfo.tonightBShiftStock;

  const selectedShiftProdRow =
    activeShiftStock.rows.find(
      (r) => normalizeProductBaseName(r.product) === normalizeProductBaseName(resProduct)
    ) || activeShiftStock.rows[0];

  const isOverbooked = (Number(resKg) || 0) > (selectedShiftProdRow?.remainingKg ?? 0);

  const getChronologicalSlotsForProduct = (product: string): ShiftStockSlot[] => {
    const baseProd = normalizeProductBaseName(product);
    return SHIFTS_14.map((s) => {
      const info = getSaleDayInfo(s.dayIndex);
      const shiftStock = s.shift === 'A' ? info.morningPoolStock : info.tonightBShiftStock;
      const prodRow = shiftStock.rows.find(
        (r) => normalizeProductBaseName(r.product) === baseProd
      );
      return {
        shift: s,
        pickupLabel: formatCustomerPickupLabel(s.id, s.shift, s.shortLabel, state.weekStartDate),
        isClosed: shiftStock.isClosed,
        remainingKg: prodRow?.remainingKg ?? 0,
        signedRemainingKg: prodRow?.signedRemainingKg ?? 0,
      };
    });
  };

  const newBookingMoveAdvice = useMemo(() => {
    const wantedKg = Number(resKg) || (selectedShiftProdRow?.remainingKg ?? 0) + 1;
    return buildShiftMoveRecommendation({
      slotsChronological: getChronologicalSlotsForProduct(resProduct),
      currentShiftId: activeReserveShift.id,
      neededKg: wantedKg,
    });
  }, [
    resKg,
    resProduct,
    activeReserveShift.id,
    selectedShiftProdRow?.remainingKg,
    getSaleDayInfo,
    state.weekStartDate,
  ]);

  const closedShiftsCount = useMemo(
    () => SHIFTS_14.filter((s) => !!state.closedShifts?.[s.id]).length,
    [state.closedShifts]
  );

  const openTargetShiftsCount = useMemo(() => {
    const open = SHIFTS_14.filter((s) => !state.closedShifts?.[s.id]);
    if (bulkStrategy === 'even-A') return open.filter((s) => s.shift === 'A').length;
    if (bulkStrategy === 'even-B') return open.filter((s) => s.shift === 'B').length;
    return open.length;
  }, [state.closedShifts, bulkStrategy]);

  const bulkTotalKg = useMemo(() => {
    const num = Number(bulkQtyInput) || 0;
    return Math.max(0, Math.round(bulkUnit === 'ton' ? num * 1000 : num));
  }, [bulkQtyInput, bulkUnit]);

  const computedAllocations = useMemo(() => {
    return computeWeeklyDistribution(resProduct, bulkTotalKg, bulkStrategy);
  }, [computeWeeklyDistribution, resProduct, bulkTotalKg, bulkStrategy]);

  const activeAllocations = customAllocations ?? computedAllocations;
  const allocatedSumKg = useMemo(
    () => Object.values(activeAllocations).reduce((s, v) => s + (Number(v) || 0), 0),
    [activeAllocations]
  );

  const weeklyAvailableForProduct = useMemo(() => {
    const row = reconciliationRows.find(
      (r) => normalizeProductBaseName(r.product) === normalizeProductBaseName(resProduct)
    );
    if (!row) return 0;
    return Math.max(0, row.sourceKg - row.reservedKg);
  }, [reconciliationRows, resProduct]);

  const handleAddProductInline = (e: React.FormEvent) => {
    e.preventDefault();
    if (addProduct(newProdName)) {
      setNewProdName('');
      setShowAddProd(false);
    }
  };

  const handleAddChannelInline = (e: React.FormEvent) => {
    e.preventDefault();
    if (addChannel(newChanName)) {
      setNewChanName('');
      setShowAddChan(false);
    }
  };

  const currentResAnnounced = state.announcedPrices[resProduct] || state.announcedPrices[normalizeProductBaseName(resProduct)] || 60;
  const effectiveResPriceValue = resUseAnnouncedPrice
    ? currentResAnnounced
    : Number(resPrice) || currentResAnnounced;

  const currentPoAnnounced = state.announcedPrices[poProduct] || state.announcedPrices[normalizeProductBaseName(poProduct)] || 60;
  const effectivePoPriceValue = poUseAnnouncedPrice
    ? currentPoAnnounced
    : Number(poPrice) || currentPoAnnounced;

  const weeklyDeficitItems = useMemo(() => {
    const items: {
      key: string;
      dayIndex: number;
      label: string;
      product: string;
      signedRemainingKg: number;
      suggestedToShiftId: string;
    }[] = [];
    for (let d = 0; d < 7; d++) {
      const info = getSaleDayInfo(d);
      if (!info.isSaleDayClosed) {
        info.morningPoolStock.rows.forEach((row) => {
          if (row.signedRemainingKg < 0) {
            items.push({
              key: `${d}-A-${row.product}`,
              dayIndex: d,
              label: `รอบเช้า ${formatSaleDayDate(state.weekStartDate, d)} • ${row.product}`,
              product: row.product,
              signedRemainingKg: row.signedRemainingKg,
              suggestedToShiftId: info.currAShift.id,
            });
          }
        });
      }
      if (!info.isCurrBClosed) {
        info.tonightBShiftStock.rows.forEach((row) => {
          if (row.signedRemainingKg < 0) {
            items.push({
              key: `${d}-B-${row.product}`,
              dayIndex: d,
              label: `รอบค่ำ ${formatSaleDayDate(state.weekStartDate, d)} • ${row.product}`,
              product: row.product,
              signedRemainingKg: row.signedRemainingKg,
              suggestedToShiftId: info.currBShift.id,
            });
          }
        });
      }
    }
    return items;
  }, [getSaleDayInfo, state.weekStartDate]);

  const handleAnalyzeProductionWithAi = async () => {
    setAiProdLoading(true);
    setAiProdError(null);
    try {
      const { result } = await analyzeProductionDocument({
        products: state.products,
        weekStartDate: state.weekStartDate,
        file: aiProdFile,
        pastedText: aiProdText,
      });
      setAiProdSummary(result.summary);
      setAiProdEntries(result.entries || []);
      if ((result.entries || []).length === 0) {
        setAiProdError('AI อ่านไฟล์แล้วไม่พบตัวเลขยอดผลิต ลองแนบรูปที่ชัดขึ้นหรือวางข้อความตารางเพิ่ม');
      } else {
        showToast(`AI อ่านยอดผลิตได้ ${result.entries.length} รายการ`);
      }
    } catch (err) {
      setAiProdError(err instanceof Error ? err.message : 'ไม่สามารถวิเคราะห์เอกสารได้');
    } finally {
      setAiProdLoading(false);
    }
  };

  const handleApplyAiProduction = (mode: 'merge' | 'replace') => {
    if (aiProdEntries.length === 0) return;
    applyAiProductionImport(aiProdEntries, mode);
    setShowAiProdPanel(false);
    setAiProdEntries([]);
    setAiProdSummary(null);
    setAiProdFile(null);
    setAiProdText('');
  };

  const handleSelectApprovalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAppAttachmentFile(file);
    setAppAiError(null);
    try {
      const prepared = await prepareDocumentForAi(file);
      setAppPreparedAttachment(prepared);
      if (prepared.mimeType.startsWith('image/')) {
        setAppEvidenceType('chat');
      } else if (prepared.mimeType === 'application/pdf') {
        setAppEvidenceType('quotation');
      } else {
        setAppEvidenceType('other');
      }
      if (!appAttachmentSummary) {
        setAppAttachmentSummary(`แนบไฟล์: ${file.name}`);
      }
      showToast(`แนบไฟล์ ${file.name} แล้ว`);
    } catch (err) {
      setAppAiError(err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์แนบได้');
    }
    e.target.value = '';
  };

  const handleAnalyzeQuoteWithAi = async () => {
    if (!appAttachmentFile && !appAttachmentSummary.trim()) {
      setAppAiError('กรุณาแนบไฟล์ใบเสนอราคา หรือรูปแชทลูกค้าก่อนให้ AI อ่าน');
      return;
    }
    setAppAiLoading(true);
    setAppAiError(null);
    try {
      const { result, prepared } = await analyzeQuoteDocument({
        products: state.products,
        announcedPrices: state.announcedPrices,
        file: appAttachmentFile,
        pastedText: appAttachmentSummary.trim() || undefined,
      });
      if (prepared) setAppPreparedAttachment(prepared);
      if (result.customer) setAppCustomer(result.customer);
      if (result.customerContact) setAppCustomerContact(result.customerContact);

      const resolveProductAndAnnounced = (rawName: string) => {
        const matched =
          state.products.find(
            (p) =>
              p === rawName ||
              normalizeProductBaseName(p) === normalizeProductBaseName(rawName)
          ) ||
          rawName ||
          state.products[0] ||
          'อก';
        const ann =
          state.announcedPrices[matched] ??
          state.announcedPrices[normalizeProductBaseName(matched)] ??
          60;
        return { matched, ann };
      };

      if (result.priceItems && result.priceItems.length > 0) {
        setAppPriceItems(
          result.priceItems.map((it) => {
            const { matched, ann } = resolveProductAndAnnounced(it.product);
            const reqPrice = it.requestedPrice > 0 ? it.requestedPrice : ann;
            const custTarget =
              it.customerTargetPrice > 0 ? it.customerTargetPrice : reqPrice;
            return {
              product: matched,
              announcedPrice: ann,
              customerTargetPrice: custTarget,
              requestedPrice: reqPrice,
            };
          })
        );
      } else if (result.product) {
        const { matched, ann } = resolveProductAndAnnounced(result.product);
        const reqPrice = result.requestedPrice > 0 ? result.requestedPrice : ann;
        setAppPriceItems([
          {
            product: matched,
            announcedPrice: ann,
            customerTargetPrice: reqPrice,
            requestedPrice: reqPrice,
          },
        ]);
      }

      if (result.expectedQty) setAppExpectedQty(result.expectedQty);
      setAppRequestType(result.requestType);
      if (result.dateRange) setAppDateRange(result.dateRange);
      if (result.reason) setAppReason(result.reason);
      if (result.marketSource) setAppMarketSource(result.marketSource);
      if (result.marketRefPrice && result.marketRefPrice > 0) {
        setAppMarketRefPrice(String(result.marketRefPrice));
      }
      if (result.marketRefProduct) setAppMarketRefProduct(result.marketRefProduct);
      if (result.marketRefDate) setAppMarketRefDate(result.marketRefDate);
      if (result.marketSource || (result.marketRefPrice && result.marketRefPrice > 0)) {
        setAppMarketSourceFlag('competitor');
      }
      if (result.evidenceType) setAppEvidenceType(result.evidenceType);
      if (result.attachmentSummary) setAppAttachmentSummary(result.attachmentSummary);
      showToast('AI อ่านข้อมูลลงแบบฟอร์ม S&F-SPA แล้ว');
    } catch (err) {
      setAppAiError(err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ขอราคาได้');
    } finally {
      setAppAiLoading(false);
    }
  };

  const handleAddDraftItem = () => {
    const kg = Number(resKg) || 0;
    if (kg <= 0) {
      showToast('กรุณาระบุน้ำหนัก (กก.) ก่อนเพิ่มลงบิล');
      return;
    }
    const price = effectiveResPriceValue;
    setDraftItems((prev) => [...prev, { product: resProduct, kg, price }]);
    setResKg('');
    showToast(`เพิ่ม ${resProduct} ${kg} กก. ลงบิลแล้ว`);
  };

  const handleSaveReservation = () => {
    if (isActiveReserveShiftClosed) {
      showToast('รอบที่เลือกปิดวันหยุด กรุณาเปิดขายก่อนจอง');
      return;
    }
    const customer = resCustomer.trim() || 'ลูกค้าใหม่';
    const currentKg = Number(resKg) || 0;
    const currentPrice = effectiveResPriceValue;

    if (draftItems.length > 0) {
      const itemsToSave =
        currentKg > 0
          ? [...draftItems, { product: resProduct, kg: currentKg, price: currentPrice }]
          : draftItems;
      addMultiItemReservations({
        customer,
        shiftLabel: effectiveShiftLabelForSave,
        shiftId: activeReserveShift.id,
        shiftCode: activeReserveShift.shift,
        items: itemsToSave,
        paid: resPaid,
      });
      setDraftItems([]);
      setResCustomer('');
      setResKg('');
      setResPaid(false);
      return;
    }

    const kg = currentKg > 0 ? currentKg : 50;
    addReservation({
      customer,
      shiftLabel: effectiveShiftLabelForSave,
      shiftId: activeReserveShift.id,
      shiftCode: activeReserveShift.shift,
      product: resProduct,
      kg,
      price: currentPrice,
      paid: resPaid,
    });
    setResCustomer('');
    setResKg('');
    setResPaid(false);
  };

  const handleSaveWeeklyBulk = () => {
    const customer = resCustomer.trim() || 'ลูกค้าเหมาสัปดาห์';
    const price = effectiveResPriceValue;
    if (allocatedSumKg <= 0) {
      showToast('กรุณาระบุยอดสั่งซื้อ');
      return;
    }
    const strategyName =
      bulkStrategy === 'capacity'
        ? 'ตามสต็อกเหลือ'
        : bulkStrategy === 'even-14'
          ? 'เฉลี่ย 14 กะ'
          : bulkStrategy === 'even-A'
            ? 'เฉลี่ยกะ A'
            : 'เฉลี่ยกะ B';
    addWeeklyBulkReservation({
      customer,
      product: resProduct,
      price,
      allocations: activeAllocations,
      batchLabel: `${bulkUnit === 'ton' ? `${(allocatedSumKg / 1000).toFixed(1)} ตัน` : `${allocatedSumKg.toLocaleString()} กก.`} • ${strategyName}`,
    });
    if (editingPendingOrderId) {
      markPendingOrderScheduled(editingPendingOrderId);
      setEditingPendingOrderId(null);
    }
    setResCustomer('');
    setCustomAllocations(null);
  };

  const handleAddPendingDraftItem = () => {
    const rawNum = Number(poQty) || 0;
    const kg =
      poOrderType === 'lump' && poLumpUnit === 'ton'
        ? Math.round(rawNum * 1000)
        : Math.round(rawNum);
    if (kg <= 0) {
      showToast('กรุณาระบุจำนวนสินค้าก่อนเพิ่ม');
      return;
    }
    const price = effectivePoPriceValue;
    const item: PendingOrderItem =
      poOrderType === 'daily'
        ? { product: poProduct, kg, price, dayIndex: poDayIndex, shiftCode: poShiftCode }
        : { product: poProduct, kg, price };
    setPoItems((prev) => [...prev, item]);
    setPoQty('');
  };

  const handleSaveNewPendingOrder = () => {
    const rawNum = Number(poQty) || 0;
    const inlineKg =
      poOrderType === 'lump' && poLumpUnit === 'ton'
        ? Math.round(rawNum * 1000)
        : Math.round(rawNum);
    const price = effectivePoPriceValue;
    const extraItem: PendingOrderItem | null =
      inlineKg > 0
        ? poOrderType === 'daily'
          ? { product: poProduct, kg: inlineKg, price, dayIndex: poDayIndex, shiftCode: poShiftCode }
          : { product: poProduct, kg: inlineKg, price }
        : null;

    const finalItems = extraItem ? [...poItems, extraItem] : poItems;
    if (finalItems.length === 0) {
      showToast('กรุณาระบุรายการสินค้าและน้ำหนักก่อนบันทึก');
      return;
    }

    addPendingOrder({
      customer: poCustomer.trim() || 'ลูกค้าใหม่',
      orderType: poOrderType,
      priority: poPriority,
      paidDeposit: poPaidDeposit,
      items: finalItems,
      note: poNote.trim() || undefined,
    });

    setPoCustomer('');
    setPoNote('');
    setPoQty('');
    setPoItems([]);
    setPoPaidDeposit(false);
    setPoPriority('normal');
    setShowNewPendingForm(false);
  };

  const handleOpenPendingInWeekly = (orderId: string) => {
    const target = (state.pendingOrders || []).find((o) => o.id === orderId);
    if (!target || target.items.length === 0) return;
    const primaryItem = target.items[0];
    setResCustomer(target.customer);
    setResProduct(primaryItem.product);
    setResPrice(String(primaryItem.price));
    if (primaryItem.kg >= 1000 && primaryItem.kg % 100 === 0) {
      setBulkUnit('ton');
      setBulkQtyInput(String(primaryItem.kg / 1000));
    } else {
      setBulkUnit('kg');
      setBulkQtyInput(String(primaryItem.kg));
    }
    setCustomAllocations(null);
    setEditingPendingOrderId(target.id);
    setReserveMode('weekly');
  };

  const handleTransfer = () => {
    const kg = Number(transferKg) || 0;
    if (kg <= 0) {
      showToast('กรุณาระบุน้ำหนัก (กก.)');
      return;
    }
    const ok = transferStock(fromShiftId, toShiftId, transferProd, kg);
    if (ok) {
      setTransferKg('');
    } else {
      showToast('ยอดต้นทางไม่พอหรือกะซ้ำกัน');
    }
  };

  const handleBackupDownload = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chicken-sales-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('สำรองข้อมูลแล้ว');
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const ok = restoreBackupJson(reader.result);
        if (!ok) showToast('ไฟล์สำรองไม่ถูกต้อง');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Distinct customers from active reservations for Tab 5 dynamic customer summary
  const customerList = useMemo(() => {
    const names = new Set<string>();
    state.reservations.forEach((r) => {
      if (r.status !== 'ยกเลิก' && r.customer.trim()) {
        names.add(r.customer.trim());
      }
    });
    if (names.size === 0 && state.customerConfirmState.customerName.trim()) {
      names.add(state.customerConfirmState.customerName.trim());
    }
    return Array.from(names);
  }, [state.reservations, state.customerConfirmState.customerName]);

  const activeDocsCustomer = customerList.includes(selectedConfirmCustomer)
    ? selectedConfirmCustomer
    : customerList[0] || '';

  const activeDocsItems = useMemo(
    () =>
      activeDocsCustomer
        ? state.reservations.filter(
            (r) => r.status !== 'ยกเลิก' && r.customer.trim() === activeDocsCustomer
          )
        : [],
    [state.reservations, activeDocsCustomer]
  );

  const activeDocsWeeklySummary = useMemo(() => {
    const map = new Map<
      string,
      { product: string; totalKg: number; totalBaht: number; priceSet: Set<number> }
    >();
    activeDocsItems.forEach((r) => {
      const base = normalizeProductBaseName(r.product);
      const prev = map.get(base);
      const baht = Math.round(r.kg * r.price);
      if (prev) {
        prev.totalKg += r.kg;
        prev.totalBaht += baht;
        prev.priceSet.add(r.price);
      } else {
        map.set(base, {
          product: r.product,
          totalKg: r.kg,
          totalBaht: baht,
          priceSet: new Set([r.price]),
        });
      }
    });
    return Array.from(map.values()).map((v) => ({
      product: v.product,
      totalKg: v.totalKg,
      totalBaht: v.totalBaht,
      prices: Array.from(v.priceSet),
    }));
  }, [activeDocsItems]);

  const activeDocsDailyRows = useMemo(() => {
    const dayOrderArr = SALE_DAY_ORDER as readonly number[];
    return [...activeDocsItems].sort((a, b) => {
      const shiftA = SHIFTS_14.find((s) => s.id === a.shiftId);
      const shiftB = SHIFTS_14.find((s) => s.id === b.shiftId);
      const dayA = shiftA?.saleDayIndex ?? 1;
      const dayB = shiftB?.saleDayIndex ?? 1;
      const orderA = dayOrderArr.indexOf(dayA);
      const orderB = dayOrderArr.indexOf(dayB);
      if (orderA !== orderB) return orderA - orderB;
      const codeOrderA = a.shiftCode === 'A' ? 0 : 1;
      const codeOrderB = b.shiftCode === 'A' ? 0 : 1;
      if (codeOrderA !== codeOrderB) return codeOrderA - codeOrderB;
      return a.product.localeCompare(b.product, 'th');
    });
  }, [activeDocsItems]);

  const handleDownloadDocsCustomerPdf = async () => {
    if (!activeDocsCustomer || isDownloadingDocsPdf) return;
    setIsDownloadingDocsPdf(true);
    try {
      const totalKg = activeDocsItems.reduce((s, r) => s + r.kg, 0);
      const grandTotal = Math.round(activeDocsItems.reduce((s, r) => s + r.kg * r.price, 0));
      const hasShiftBUnpaid = activeDocsItems.some(
        (r) => r.shiftCode === 'A' && !r.shiftLabel?.includes('รอรับค่ำ') && !r.paid
      );
      const allPaid = activeDocsItems.length > 0 && activeDocsItems.every((r) => !!r.paid);
      const pendingCount = activeDocsItems.filter((r) => r.status === 'จอง').length;
      const dailyRows = activeDocsDailyRows.map((r) => {
        const shiftDef = SHIFTS_14.find((s) => s.id === r.shiftId);
        const dayIdx = shiftDef?.saleDayIndex ?? 1;
        const win = getCustomerPickupWindow(r.shiftCode, r.shiftLabel);
        return {
          pickupDateLabel: formatSaleDayDate(state.weekStartDate, dayIdx),
          pickupWindowLabel: `${win.periodLabel} (${win.timeRange})`,
          product: r.product,
          kg: r.kg,
          price: r.price,
          total: Math.round(r.kg * r.price),
          status: r.status,
          paid: !!r.paid,
        };
      });

      await exportCustomerSummaryPdf({
        customerName: activeDocsCustomer,
        weekRangeLabel: formatThaiWeekRange(state.weekStartDate),
        weeklyProducts: activeDocsWeeklySummary,
        dailyRows,
        totalKg,
        grandTotal,
        hasShiftBUnpaid,
        allPaid,
        confirmedLabel:
          pendingCount === 0 && activeDocsItems.length > 0
            ? 'ยืนยันครบแล้ว'
            : `รอยืนยัน ${pendingCount} รายการ`,
      });
      showToast(`ดาวน์โหลดไฟล์ PDF ของ ${activeDocsCustomer} เรียบร้อยแล้ว`);
    } catch {
      showToast('ไม่สามารถสร้างไฟล์ PDF ได้ กรุณาลองอีกครั้ง');
    } finally {
      setIsDownloadingDocsPdf(false);
    }
  };

  const handleCopySummaryText = async () => {
    const totalKg = activeDocsItems.reduce((s, r) => s + r.kg, 0);
    const totalBaht = Math.round(activeDocsItems.reduce((s, r) => s + r.kg * r.price, 0));
    const hasShiftBUnpaid = activeDocsItems.some(
      (r) => r.shiftCode === 'A' && !r.shiftLabel?.includes('รอรับค่ำ') && !r.paid
    );

    const productSummaryLines =
      activeDocsWeeklySummary.length > 0
        ? activeDocsWeeklySummary.map(
            (p) =>
              `• ${p.product}: รวม ${p.totalKg.toLocaleString()} กก. (${p.totalBaht.toLocaleString()} บ.)`
          )
        : ['• ยังไม่มีรายการจองคงค้าง'];

    const itemLines =
      activeDocsDailyRows.length > 0
        ? activeDocsDailyRows.map((r) => {
            const pickupText = formatCustomerPickupLabel(
              r.shiftId,
              r.shiftCode,
              r.shiftLabel,
              state.weekStartDate
            );
            return `• ${pickupText} — ${r.product} ${r.kg.toLocaleString()} กก. x ${r.price} บ. = ${Math.round(
              r.kg * r.price
            ).toLocaleString()} บ.`;
          })
        : ['• ยังไม่มีกำหนดการรับสินค้า'];

    const summaryText = [
      `📋 สรุปยอดสั่งซื้อไก่สด (รอบ ${formatThaiWeekRange(state.weekStartDate)})`,
      `ลูกค้า: ${activeDocsCustomer}`,
      '',
      '📦 สรุปยอดรวมทั้งสัปดาห์ (ตามสินค้า):',
      ...productSummaryLines,
      '',
      `🗓️ ตารางวันและเวลารับของ (${activeDocsDailyRows.length} รอบ):`,
      ...itemLines,
      '',
      `💰 รวมทั้งหมด: ${totalKg.toLocaleString()} กก. | ยอดชำระ ${totalBaht.toLocaleString()} บ.`,
      ...(hasShiftBUnpaid
        ? ['⚠️ รอบรับเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า']
        : []),
      `🔗 กดยืนยันยอดนี้: ${window.location.origin}?confirm=${encodeURIComponent(activeDocsCustomer)}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(summaryText);
    } catch {
      // Fallback preview displayed below
    }
    setCopiedTextPreview(summaryText);
    showToast(`คัดลอกยอด ${activeDocsCustomer} แล้ว`);
  };

  const handleCopyConfirmLink = async () => {
    const url = `${window.location.origin}?confirm=${encodeURIComponent(activeDocsCustomer)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`คัดลอกลิงก์ของ ${activeDocsCustomer} แล้ว`);
    } catch {
      setCopiedTextPreview(url);
      showToast('แสดงลิงก์ด้านล่างแล้ว');
    }
  };

  const handleSubmitApproval = () => {
    const cleanItems: ApprovalPriceItem[] = (
      appPriceItems.length > 0
        ? appPriceItems
        : [
            {
              product: defaultFirstProd,
              announcedPrice: defaultFirstAnnounced,
              customerTargetPrice: defaultFirstAnnounced,
              requestedPrice: defaultFirstAnnounced,
            },
          ]
    ).map((it) => ({
      product: it.product.trim() || defaultFirstProd,
      announcedPrice: Math.max(0, Number(it.announcedPrice) || 0),
      customerTargetPrice: Math.max(0, Number(it.customerTargetPrice) || 0),
      requestedPrice: Math.max(0, Number(it.requestedPrice) || Number(it.announcedPrice) || 0),
    }));

    const primary = cleanItems[0];
    const createdId = submitApproval({
      requesterName: appRequesterName.trim() || undefined,
      salesZone: appSalesZone.trim() || undefined,
      customer: appCustomer.trim() || 'ลูกค้าประจำ',
      customerContact: appCustomerContact.trim() || undefined,
      product: primary.product,
      announcedPrice: primary.announcedPrice,
      requestedPrice: primary.requestedPrice,
      priceItems: cleanItems,
      expectedQty: appExpectedQty.trim() || undefined,
      dateRange: appDateRange.trim() || formatThaiWeekRange(state.weekStartDate),
      reason:
        appReason.trim() ||
        (appRequestType === 'ขอยืนราคาเดิม' || appRequestType === 'ยืนราคาทั้งสัปดาห์'
          ? 'ลูกค้าขอยืนราคาเดิมทั้งสัปดาห์'
          : 'ขออนุมัติราคาขายพิเศษ'),
      requestType: appRequestType,
      ...(appRequestType === 'อื่น ๆ' && appRequestTypeOther.trim()
        ? { requestTypeOther: appRequestTypeOther.trim() }
        : {}),
      ...(appMarketSource.trim() ? { marketSource: appMarketSource.trim() } : {}),
      ...(Number(appMarketRefPrice) > 0 ? { marketRefPrice: Number(appMarketRefPrice) } : {}),
      ...(appMarketRefProduct.trim() ? { marketRefProduct: appMarketRefProduct.trim() } : {}),
      ...(appMarketRefDate.trim() ? { marketRefDate: appMarketRefDate.trim() } : {}),
      ...(appMarketSourceFlag ? { marketSourceFlag: appMarketSourceFlag } : {}),
      evidenceType: appEvidenceType,
      ...(appEvidenceType === 'other' && appEvidenceOtherText.trim()
        ? { evidenceOtherText: appEvidenceOtherText.trim() }
        : {}),
      ...(appPreparedAttachment?.fileName || appAttachmentFile?.name
        ? { attachmentName: (appPreparedAttachment?.fileName || appAttachmentFile?.name || '').slice(0, 120) }
        : {}),
      ...(appAttachmentSummary.trim()
        ? { attachmentSummary: appAttachmentSummary.trim().slice(0, 240) }
        : {}),
    });

    if (appPreparedAttachment) {
      saveLocalApprovalAttachment(createdId, {
        name: appPreparedAttachment.fileName,
        mimeType: appPreparedAttachment.mimeType,
        dataUrl: appPreparedAttachment.previewDataUrl,
        textSnippet: appPreparedAttachment.textContent,
      });
    }

    setAppCustomer('');
    setAppCustomerContact('');
    setAppExpectedQty('');
    setAppMarketSource('');
    setAppMarketRefPrice('');
    setAppMarketRefProduct('');
    setAppMarketRefDate('');
    setAppMarketSourceFlag('');
    setAppEvidenceType('none');
    setAppEvidenceOtherText('');
    setAppRequestTypeOther('');
    setAppReason('');
    setAppPriceItems([
      {
        product: defaultFirstProd,
        announcedPrice: defaultFirstAnnounced,
        customerTargetPrice: defaultFirstAnnounced,
        requestedPrice: defaultFirstAnnounced,
      },
    ]);
    setAppAttachmentFile(null);
    setAppPreparedAttachment(null);
    setAppAttachmentSummary('');
    setAppAiError(null);
    setActiveMemoRequestId(createdId);
  };

  const activeMemoRequest = useMemo(
    () => (activeMemoRequestId ? state.approvals.find((a) => a.id === activeMemoRequestId) || null : null),
    [activeMemoRequestId, state.approvals]
  );

  const filteredReservations = state.reservations.filter((r) => {
    if (resFilter === 'all') return true;
    if (resFilter === 'saleday') {
      return (
        r.shiftId === saleDayInfo.currAShift.id ||
        r.shiftId === saleDayInfo.currBShift.id ||
        (!r.shiftId && selectedSaleDay === 1)
      );
    }
    if (resFilter === 'unpaid-b') {
      return r.status !== 'ยกเลิก' && !r.paid;
    }
    if (resFilter === 'กะ B') {
      return r.shiftCode === 'B' || r.shiftLabel.includes('กะ B');
    }
    if (resFilter === 'กะ A') {
      return r.shiftCode === 'A' || r.shiftLabel.includes('กะ A');
    }
    return r.shiftLabel.includes(resFilter);
  });

  const tabs: { id: PreorderTabId; label: string; icon: string }[] = [
    { id: 'prod', label: 'ยอดผลิต', icon: 'inventory_2' },
    { id: 'deduct', label: 'หักยอด', icon: 'content_cut' },
    { id: 'reserve', label: 'จอง', icon: 'bookmark_added' },
    { id: 'audit', label: 'ตรวจ/ย้าย', icon: 'fact_check' },
    { id: 'docs', label: 'เอกสาร', icon: 'description' },
  ];

  return (
    <div className="min-h-screen flex flex-col pb-24 bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Sticky Red Header */}
      <header className="holo-header sticky top-0 z-30 bg-brand-red text-light-on-primary-container px-page-margin md:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-sm no-print">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            onClick={() => setScreen('home')}
            aria-label="กลับหน้าแรก"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-primary transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-title-lg leading-tight text-light-on-primary truncate">
              ขายล่วงหน้า
            </h1>
            <p className="font-label text-label-sm text-light-on-primary/90 truncate">
              รอบ {formatThaiWeekRange(state.weekStartDate)} •{' '}
              {cloudStatus === 'synced' ? 'ซิงก์คลาวด์แล้ว' : 'บันทึกในเครื่อง'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-xs shrink-0">
          <button
            type="button"
            onClick={() => setScreen('customer-confirm')}
            aria-label="สรุปลูกค้าทั้งหมดและยืนยันยอด"
            className="min-h-[34px] px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm flex items-center gap-1 whitespace-nowrap hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              fact_check
            </span>
            <span>สรุปลูกค้า ({customerList.length})</span>
          </button>
          {toastMessage && (
            <span className="hidden md:inline-block px-2.5 py-1 rounded-full bg-black/20 text-light-on-primary font-label text-label-sm whitespace-nowrap">
              {toastMessage}
            </span>
          )}
          <button
            type="button"
            onClick={() => setScreen('preorder-desktop')}
            aria-label="มุมมองตารางคอมพิวเตอร์"
            title="ตาราง 14 กะ (คอมพิวเตอร์)"
            className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center hover:bg-light-primary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[22px]">desktop_windows</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="สลับโหมดสว่างหรือมืด"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-primary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[22px]">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-gutter-lg max-w-md md:max-w-3xl mx-auto w-full flex flex-col gap-gutter-lg">
        {/* Quick Pre-order Week Switcher */}
        <section
          aria-label="สลับสัปดาห์ขายล่วงหน้า"
          className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex flex-wrap items-center justify-between gap-2 no-print"
        >
          <div className="min-w-0">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
              รอบขายล่วงหน้า (อา.–ส.)
            </span>
            <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
              {formatThaiWeekRange(state.weekStartDate)}{' '}
              <span className="font-body text-label-sm opacity-75">
                (เริ่มผลิตคืน {formatThaiDayDate(state.weekStartDate, 0)})
              </span>
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, -1))}
              className="min-h-[36px] px-2.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-brand-red whitespace-nowrap"
            >
              ← สัปดาห์ก่อน
            </button>
            <button
              type="button"
              onClick={() => setWeekStartDate(shiftWeekStartDate(state.weekStartDate, 1))}
              className="min-h-[36px] px-2.5 rounded-md bg-brand-red text-light-on-primary-container font-label text-label-sm whitespace-nowrap"
            >
              สัปดาห์หน้า →
            </button>
          </div>
        </section>

        {/* TAB 1: ยอดผลิต (14 กะ อาทิตย์-เสาร์ x สินค้า) */}
        {preorderTab === 'prod' && (
          <section aria-labelledby="tab-prod" className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                ยอดผลิต 14 กะ
              </h2>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAiProdPanel((v) => !v)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-full font-label text-label-sm flex items-center gap-1 whitespace-nowrap transition-colors ${
                    showAiProdPanel
                      ? 'bg-brand-red text-light-on-primary-container'
                      : 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    auto_awesome
                  </span>
                  <span>AI อ่านไฟล์/รูป</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddProd((v) => !v)}
                  className="px-3 py-1.5 min-h-[36px] rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-label text-label-sm flex items-center gap-1 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    add
                  </span>
                  <span>เพิ่มสินค้า</span>
                </button>
              </div>
            </div>

            {showAiProdPanel && (
              <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-brand-red p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-title text-title-md flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[20px] text-brand-red">
                        document_scanner
                      </span>
                      <span>AI อ่านยอดผลิตจากรูป / Excel / PDF / ข้อความ</span>
                    </h3>
                    <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      แนบตารางแผนผลิตประจำสัปดาห์ AI จะแยกวันขายและกะ B→A ให้ตรวจสอบก่อนนำเข้า
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAiProdPanel(false)}
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-light-surface-container"
                    aria-label="ปิดกล่อง AI อ่านยอดผลิต"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => aiProdInputRef.current?.click()}
                    className="min-h-[42px] px-3.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-sm flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[18px]">upload_file</span>
                    <span>{aiProdFile ? aiProdFile.name : 'เลือกไฟล์ / รูปภาพ (JPG, PNG, PDF, Excel, CSV)'}</span>
                  </button>
                  {aiProdFile && (
                    <button
                      type="button"
                      onClick={() => setAiProdFile(null)}
                      className="font-label text-label-sm text-light-error dark:text-dark-error underline"
                    >
                      ลบไฟล์
                    </button>
                  )}
                  <input
                    ref={aiProdInputRef}
                    type="file"
                    accept="image/*,.pdf,.xlsx,.xls,.csv,.txt"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setAiProdFile(f);
                      setAiProdError(null);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </div>

                <textarea
                  rows={3}
                  value={aiProdText}
                  onChange={(e) => setAiProdText(e.target.value)}
                  placeholder="หรือวางข้อความตารางผลิตจาก LINE / Excel เช่น 'จันทร์ กะ B: อก 500 โครง 300, อังคาร กะ A: อก 450...'"
                  className="w-full p-2.5 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />

                {aiProdError && (
                  <div className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 font-label text-label-sm">
                    {aiProdError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={aiProdLoading}
                  onClick={() => void handleAnalyzeProductionWithAi()}
                  className="min-h-[44px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {aiProdLoading ? 'hourglass_top' : 'auto_awesome'}
                  </span>
                  <span>{aiProdLoading ? 'กำลังให้ AI อ่านตารางผลิต...' : 'ให้ AI อ่านยอดผลิต'}</span>
                </button>

                {aiProdEntries.length > 0 && (
                  <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    {aiProdSummary && (
                      <p className="font-label text-label-sm text-success dark:text-success-container">
                        {aiProdSummary}
                      </p>
                    )}
                    <div className="max-h-60 overflow-y-auto flex flex-col gap-1.5">
                      {aiProdEntries.map((entry, idx) => (
                        <div
                          key={`${entry.dayIndex}-${entry.shift}-${entry.product}-${idx}`}
                          className="grid grid-cols-12 items-center gap-1.5 px-2 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container text-label-sm font-mono tabular-nums"
                        >
                          <span className="col-span-4 font-body truncate">
                            ผลิต {formatShiftProdDate(state.weekStartDate, `${entry.dayIndex}-${entry.shift}`, entry.shift, '')} กะ {entry.shift} (รับ {formatSaleDayDate(state.weekStartDate, entry.saleDayIndex)})
                          </span>
                          <span className="col-span-3 font-body truncate">{entry.product}</span>
                          {entry.isClosed ? (
                            <span className="col-span-3 text-right text-light-error dark:text-dark-error">
                              ปิดหยุด
                            </span>
                          ) : (
                            <SignedNumberInput
                              compact
                              value={entry.kg}
                              ariaLabel={`ยอดผลิต ${entry.product}`}
                              onCommit={(val) => {
                                setAiProdEntries((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, kg: val } : item))
                                );
                              }}
                              className="col-span-3 justify-end"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setAiProdEntries((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="ลบแถวนี้"
                            className="col-span-2 text-right text-light-error dark:text-dark-error"
                          >
                            <span className="material-symbols-outlined text-[16px]">close</span>
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleApplyAiProduction('merge')}
                        className="min-h-[42px] px-2 rounded-md bg-success-container text-on-success-container font-label text-label-sm"
                      >
                        เติม/อัปเดตเฉพาะรายการนี้ ({aiProdEntries.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyAiProduction('replace')}
                        className="min-h-[42px] px-2 rounded-md bg-brand-red text-light-on-primary-container font-label text-label-sm"
                      >
                        แทนที่ยอดทั้งสัปดาห์
                      </button>
                    </div>
                  </div>
                )}
              </article>
            )}

            {showAddProd && (
              <form
                onSubmit={handleAddProductInline}
                className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-brand-red p-gutter-md flex gap-2"
              >
                <input
                  type="text"
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  placeholder="ชื่อสินค้าใหม่ (เช่น ปีกบน)"
                  className="flex-1 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg shrink-0"
                >
                  เพิ่ม
                </button>
              </form>
            )}

            {/* Calendar Day Pills with Real Thai Dates (อา.–ส.) */}
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                เลือกวันเพื่อกรอกยอดผลิต (กะ A เช้า 06:00–15:40 • กะ B ค่ำ 20:00–04:00)
              </span>
              <div className="grid grid-cols-7 gap-1" role="group" aria-label="เลือกวันสำหรับกรอกยอดผลิต">
                {SALE_DAY_ORDER.map((idx) => {
                  const label = DAYS_SHORT[idx];
                  const dateText = formatSaleDayNumMonth(state.weekStartDate, idx);
                  const info = getSaleDayInfo(idx);
                  const allClosed = info.isCurrAClosed && info.isCurrBClosed;
                  const partialClosed = info.isCurrAClosed !== info.isCurrBClosed;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedSaleDay(idx)}
                      className={`min-h-[54px] px-0.5 py-1 rounded-md font-label text-label-sm flex flex-col items-center justify-center transition-colors duration-state-change ${
                        selectedSaleDay === idx
                          ? 'bg-brand-red text-light-on-primary-container'
                          : allClosed
                            ? 'bg-light-error-container/70 text-light-on-error-container'
                            : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      <span className={`leading-tight ${allClosed ? 'line-through' : ''}`}>{label}</span>
                      <span className="text-[9px] leading-tight opacity-85 whitespace-nowrap">
                        {dateText}
                      </span>
                      {allClosed && (
                        <span className="text-[9px] leading-tight opacity-90">หยุด</span>
                      )}
                      {partialClosed && (
                        <span className="text-[9px] leading-tight opacity-80">1 กะ</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Shift Toggle on Calendar Day d: A เช้า (06:00-15:40) -> B ค่ำ (20:00-04:00) */}
            <div className="grid grid-cols-2 p-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high gap-1">
              {(['A', 'B'] as const).map((shiftCode) => {
                const targetShift = shiftCode === 'A' ? saleDayInfo.currAShift : saleDayInfo.currBShift;
                const shiftClosed = !!state.closedShifts?.[targetShift.id];
                const dayDate = formatSaleDayDate(state.weekStartDate, selectedSaleDay);
                const pickup = getCustomerPickupWindow(shiftCode);
                return (
                  <button
                    key={shiftCode}
                    type="button"
                    onClick={() => setSelectedShift(shiftCode)}
                    className={`min-h-[58px] rounded-sm font-label text-label-sm px-2 py-1.5 flex flex-col items-center justify-center text-center transition-colors duration-state-change ${
                      selectedShift === shiftCode
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    <div className="flex items-center gap-1 flex-wrap justify-center">
                      <span>
                        กะ {shiftCode} • ผลิต{shiftCode === 'A' ? 'เช้า' : 'ค่ำ'} {dayDate}
                      </span>
                      {shiftClosed && (
                        <span className="px-1.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container text-[10px] whitespace-nowrap">
                          ปิด
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] opacity-85 font-body leading-tight">
                      ลูกค้า{pickup.shortLabel}{shiftCode === 'B' ? ' • เหลือยกไปเช้าถัดไป' : ''}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Holiday / Closed Controls Bar */}
            <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`material-symbols-outlined text-[20px] shrink-0 ${
                    isActiveShiftClosed
                      ? 'text-light-error dark:text-dark-error'
                      : 'text-success dark:text-success-container'
                  }`}
                  aria-hidden="true"
                >
                  {isActiveShiftClosed ? 'event_busy' : 'storefront'}
                </span>
                <span className="font-label text-label-sm truncate">
                  {formatTeamShiftBadge(activeShiftId, selectedShift, activeProdShift.shortLabel, state.weekStartDate)}:{' '}
                  {isActiveShiftClosed ? 'ปิดวันหยุด (0 กก.)' : 'เปิดผลิตปกติ'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleShiftClosed(activeShiftId)}
                  className={`min-h-[36px] px-3 rounded-md font-label text-label-sm whitespace-nowrap transition-colors duration-state-change ${
                    isActiveShiftClosed
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-light-error-container text-light-on-error-container'
                  }`}
                >
                  {isActiveShiftClosed
                    ? `เปิดกะ ${selectedShift} (${formatSaleDayDate(state.weekStartDate, selectedSaleDay)})`
                    : `ปิดกะ ${selectedShift} (${formatSaleDayDate(state.weekStartDate, selectedSaleDay)})`}
                </button>
                <button
                  type="button"
                  onClick={() => toggleDayClosed(selectedSaleDay)}
                  className="min-h-[36px] px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap"
                >
                  {isCalendarDayFullyClosed ? 'เปิดวันนี้ทั้งวัน' : 'หยุดวันนี้ทั้งวัน'}
                </button>
              </div>
            </div>

            {isActiveShiftClosed && (
              <div className="rounded-md bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                    block
                  </span>
                  <span className="font-body text-label-sm">
                    กะนี้ถูกตั้งเป็นวันหยุด/ปิดชั่วคราว — ระบบนับยอดพร้อมขายเป็น 0 กก. และจะข้ามกะนี้เมื่อกระจายออเดอร์เหมาสัปดาห์
                  </span>
                </div>
              </div>
            )}

            {/* Product Inputs List */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {state.products.map((prod) => (
                <article
                  key={prod}
                  className={`rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md ${
                    isActiveShiftClosed ? 'opacity-55' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {prod}
                    </h3>
                    <span
                      className={`font-label text-label-sm ${
                        !isActiveShiftClosed && (currentShiftMap[prod] ?? 0) < 0
                          ? 'text-light-error dark:text-dark-error font-semibold'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {isActiveShiftClosed
                        ? 'กะปิดหยุด (ค่าเดิมเก็บไว้)'
                        : (currentShiftMap[prod] ?? 0) < 0
                          ? 'ยอดติดลบ / ขาด (กก.)'
                          : 'น้ำหนักที่ได้มา (กก. • ใส่ - ได้)'}
                    </span>
                  </div>
                  <SignedNumberInput
                    ariaLabel={prod}
                    disabled={isActiveShiftClosed}
                    value={currentShiftMap[prod] ?? 0}
                    onCommit={(val) => {
                      updateShiftCell(activeShiftId, prod, val);
                      showToast('บันทึกแล้ว');
                    }}
                  />
                </article>
              ))}
            </div>

            {/* Full Day & Morning Pool Summary Card */}
            <article className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ผลิตวัน {formatSaleDayDate(state.weekStartDate, selectedSaleDay)} (กะ {selectedShift} + ทั้งวัน A+B)
                  </span>
                  <p className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    กะ {selectedShift} {currentShiftTotal.toLocaleString()} กก. • ผลิตวันนี้ {dayProductionCombinedTotal.toLocaleString()} กก.
                    {isActiveShiftClosed && rawShiftTotal > 0 && (
                      <span className="ml-2 font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        (ปิดหยุด • ค่าเดิม {rawShiftTotal.toLocaleString()} กก.)
                      </span>
                    )}
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${
                    isActiveShiftClosed
                      ? 'bg-light-error-container text-light-on-error-container'
                      : saleDayInfo.hasDeficit
                        ? 'bg-light-error-container text-light-on-error-container'
                        : 'bg-success-container text-on-success-container'
                  }`}
                >
                  {isActiveShiftClosed
                    ? 'ปิดหยุดขาย'
                    : saleDayInfo.hasDeficit
                      ? 'บางรายการติดลบ'
                      : 'ซิงก์กับบัญชีแล้ว'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant font-mono text-label-sm tabular-nums">
                <div>
                  <span className="block opacity-75">ยอดรอบเช้า (คืนก่อน+เช้านี้)</span>
                  {(saleDayInfo.morningPoolStock.totalSourceKg || 0).toLocaleString()} กก.
                </div>
                <div>
                  <span className="block opacity-75">หักช่องทาง + จองเช้า</span>
                  {(saleDayInfo.totalDeductedKg + saleDayInfo.morningPoolStock.totalReservedKg).toLocaleString()} กก.
                </div>
                <div>
                  <span className="block opacity-75">เหลือขายรอบเช้า</span>
                  <span
                    className={
                      saleDayInfo.morningPoolStock.totalSignedRemainingKg < 0
                        ? 'text-light-error dark:text-dark-error font-semibold'
                        : 'text-success dark:text-success-container'
                    }
                  >
                    {saleDayInfo.morningPoolStock.totalSignedRemainingKg.toLocaleString()} กก.
                  </span>
                </div>
              </div>
            </article>
          </section>
        )}

        {/* TAB 2: หักยอด & ราคาประกาศ */}
        {preorderTab === 'deduct' && (
          <section aria-labelledby="tab-deduct" className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                หักยอด &amp; ราคาประกาศ
              </h2>
              <button
                type="button"
                onClick={() => setShowAddChan((v) => !v)}
                className="px-3 py-1.5 min-h-[36px] rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-label text-label-sm flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add
                </span>
                <span>เพิ่มช่องหัก</span>
              </button>
            </div>

            {showAddChan && (
              <form
                onSubmit={handleAddChannelInline}
                className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-brand-red p-gutter-md flex gap-2"
              >
                <input
                  type="text"
                  value={newChanName}
                  onChange={(e) => setNewChanName(e.target.value)}
                  placeholder="ชื่อช่องทางใหม่ (เช่น โลตัส)"
                  className="flex-1 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg shrink-0"
                >
                  เพิ่ม
                </button>
              </form>
            )}

            {/* 7-Day Sale Day Selector for Deductions */}
            <div className="grid grid-cols-7 gap-1" role="group" aria-label="เลือกวันขายสำหรับหักยอด">
              {SALE_DAY_ORDER.map((idx) => {
                const label = DAYS_SHORT[idx];
                const dateText = formatSaleDayNumMonth(state.weekStartDate, idx);
                const info = getSaleDayInfo(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedSaleDay(idx)}
                    className={`min-h-[52px] px-0.5 py-1 rounded-md font-label text-label-sm flex flex-col items-center justify-center transition-colors duration-state-change ${
                      selectedSaleDay === idx
                        ? 'bg-brand-red text-light-on-primary-container'
                        : info.isSaleDayClosed
                          ? 'bg-light-error-container/70 text-light-on-error-container'
                          : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    <span className={`leading-tight ${info.isSaleDayClosed ? 'line-through' : ''}`}>{label}</span>
                    <span className="text-[9px] leading-tight opacity-85 whitespace-nowrap">
                      {dateText}
                    </span>
                    {info.isSaleDayClosed && <span className="text-[9px] leading-tight">หยุด</span>}
                  </button>
                );
              })}
            </div>

            {/* Sale Day Formula Banner */}
            <div className="rounded-md bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container px-gutter-md py-gutter-sm flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                  info
                </span>
                <span className="font-body text-body-md truncate">
                  รอบเช้า {formatSaleDayDate(state.weekStartDate, selectedSaleDay)} = กะ B คืน{formatShiftProdDate(state.weekStartDate, saleDayInfo.prevBShift.id, 'B', saleDayInfo.prevBShift.shortLabel)} (เหลือยกมา) + กะ A เช้า{formatSaleDayDate(state.weekStartDate, selectedSaleDay)} − หักช่องทาง
                </span>
              </div>
              <button
                type="button"
                onClick={() => toggleSaleDayClosed(selectedSaleDay)}
                className={`px-2.5 py-1 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${
                  saleDayInfo.isSaleDayClosed
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-light-error-container text-light-on-error-container'
                }`}
              >
                {saleDayInfo.isSaleDayClosed ? 'เปิดรอบเช้าวันนี้' : 'ปิดรอบเช้าวันนี้'}
              </button>
            </div>

            {/* Mode Switch (กะ B / A แยกได้เฉพาะวันจันทร์ หรือรวมรายวันทุกวัน) */}
            {selectedSaleDay === 1 && (
              <>
                <div className="grid grid-cols-2 p-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high gap-1">
                  <button
                    type="button"
                    onClick={() => setDeductMode('day')}
                    className={`min-h-[42px] rounded-sm font-label text-label-lg transition-colors duration-state-change ${
                      state.deductionMode === 'day'
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    หักรวมวัน
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeductMode('shift')}
                    className={`min-h-[42px] rounded-sm font-label text-label-lg transition-colors duration-state-change ${
                      state.deductionMode === 'shift'
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    แยกกะ B / A
                  </button>
                </div>

                {state.deductionMode === 'shift' && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDeductShift('B');
                        setUserPinnedDeductShift(true);
                      }}
                      className={`min-h-[46px] px-2 rounded-md font-label text-label-sm border ${
                        effectiveDeductShift === 'B'
                          ? 'bg-brand-red text-light-on-primary border-brand-red'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      กะ B คืน{formatShiftProdDate(state.weekStartDate, saleDayInfo.prevBShift.id, 'B', saleDayInfo.prevBShift.shortLabel)} (ยกมาเช้า จ.)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeductShift('A');
                        setUserPinnedDeductShift(true);
                      }}
                      className={`min-h-[46px] px-2 rounded-md font-label text-label-sm border ${
                        effectiveDeductShift === 'A'
                          ? 'bg-brand-red text-light-on-primary border-brand-red'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      กะ A เช้า{formatSaleDayDate(state.weekStartDate, selectedSaleDay)} (06:00–15:40)
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Announced Price Card */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  ราคาประกาศ (เปลี่ยนทุก 2 วัน)
                </h3>
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  บาท/กก.
                </span>
              </div>
              <div className="grid grid-cols-2 gap-gutter-sm">
                {state.products.map((prod) => (
                  <div
                    key={prod}
                    className="flex items-center justify-between gap-2 p-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container"
                  >
                    <span className="font-body text-body-md truncate">{prod}</span>
                    <input
                      type="number"
                      min={0}
                      value={state.announcedPrices[prod] ?? 60}
                      onChange={(e) => {
                        updateAnnouncedPrice(prod, Number(e.target.value));
                        showToast('อัปเดตราคาแล้ว');
                      }}
                      className="w-16 text-right rounded-sm border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-mono text-mono-md tabular-nums py-1 px-2"
                    />
                  </div>
                ))}
              </div>
              <input
                type="text"
                value={state.specialPriceNote}
                onChange={(e) => updateSpecialPriceNote(e.target.value)}
                placeholder="โน้ตช่วงวันที่ใช้ราคาพิเศษ (ถ้าไม่ตรงประกาศ)"
                className="w-full min-h-[40px] px-3 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
              />
            </article>

            {/* Deduction Channels */}
            <article
              className={`rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md ${
                saleDayInfo.isSaleDayClosed ? 'opacity-60' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  หักยอด {formatSaleDayDate(state.weekStartDate, selectedSaleDay)} ({activeDeductProd})
                </h3>
                <span
                  className={`px-2.5 py-1 rounded-full font-label text-label-sm tabular-nums whitespace-nowrap ${
                    saleDayInfo.isSaleDayClosed
                      ? 'bg-light-error-container text-light-on-error-container'
                      : deductSum > activeDeductSaleDaySource
                        ? 'bg-light-error-container text-light-on-error-container'
                        : 'bg-success-container text-on-success-container'
                  }`}
                >
                  {saleDayInfo.isSaleDayClosed
                    ? 'วันหยุดขาย (ไม่หักยอด)'
                    : `รวม ${deductSum.toLocaleString()} กก. (${
                        deductSum > activeDeductSaleDaySource ? 'เกินต้นทาง' : 'ตรงยอด'
                      })`}
                </span>
              </div>

              {/* Product Selector Tabs */}
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="เลือกสินค้าสำหรับหักยอด">
                {state.products.map((prod) => (
                  <button
                    key={prod}
                    type="button"
                    onClick={() => setDeductProd(prod)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-md font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                      activeDeductProd === prod
                        ? 'bg-brand-red text-light-on-primary-container'
                        : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {prod}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                {state.channels.map((ch) => (
                  <label key={ch} className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {ch}
                    </span>
                    <input
                      type="number"
                      min={0}
                      disabled={saleDayInfo.isSaleDayClosed}
                      value={activeDeductSourceMap[ch] ?? 0}
                      onChange={(e) => {
                        updateDeduction(
                          activeDeductProd,
                          ch,
                          Number(e.target.value),
                          selectedSaleDay === 1 && state.deductionMode === 'shift'
                            ? effectiveDeductShift
                            : undefined,
                          selectedSaleDay
                        );
                        showToast('บันทึกแล้ว');
                      }}
                      className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums disabled:cursor-not-allowed"
                    />
                  </label>
                ))}
              </div>
            </article>
          </section>
        )}

        {/* TAB 3: จอง */}
        {preorderTab === 'reserve' && (
          <section aria-labelledby="tab-reserve" className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                {reserveMode === 'queue'
                  ? 'คิวออเดอร์รอลงยอด'
                  : reserveMode === 'single'
                    ? `จองยอดลูกค้า (${formatSaleDayDate(state.weekStartDate, selectedSaleDay)})`
                    : 'จองยอดเหมาสัปดาห์ (7 วัน)'}
              </h2>
              {reserveMode === 'single' && (
                <button
                  type="button"
                  onClick={() => toggleSaleDayClosed(selectedSaleDay)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-full font-label text-label-sm flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    saleDayInfo.isSaleDayClosed
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-light-error-container text-light-on-error-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {saleDayInfo.isSaleDayClosed ? 'storefront' : 'event_busy'}
                  </span>
                  <span>
                    {saleDayInfo.isSaleDayClosed ? 'เปิดขายวันนี้' : 'ตั้งเป็นวันหยุด'}
                  </span>
                </button>
              )}
              {reserveMode === 'queue' && (
                <button
                  type="button"
                  onClick={() => setShowNewPendingForm((v) => !v)}
                  className="px-3 py-1.5 min-h-[36px] rounded-full bg-brand-red text-light-on-primary-container font-label text-label-sm flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {showNewPendingForm ? 'close' : 'add'}
                  </span>
                  <span>{showNewPendingForm ? 'ปิดฟอร์ม' : 'รับออเดอร์เข้าคิว'}</span>
                </button>
              )}
            </div>

            {/* 3-Way Top Mode Switcher: คิวรอลง / ระบุวัน/กะ / เหมาสัปดาห์ */}
            <div className="grid grid-cols-3 p-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high gap-1">
              <button
                type="button"
                onClick={() => setReserveMode('queue')}
                className={`min-h-[42px] rounded-sm font-label text-label-sm transition-colors duration-state-change whitespace-nowrap px-1.5 flex items-center justify-center gap-1 ${
                  reserveMode === 'queue'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span>คิวรอลง</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
                    pendingOrdersCount > 0
                      ? 'bg-brand-red text-light-on-primary-container'
                      : 'bg-light-surface-container-high dark:bg-dark-surface-container text-light-on-surface-variant'
                  }`}
                >
                  {pendingOrdersCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingPendingOrderId(null);
                  setReserveMode('single');
                }}
                className={`min-h-[42px] rounded-sm font-label text-label-sm transition-colors duration-state-change whitespace-nowrap px-1.5 ${
                  reserveMode === 'single'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                ระบุวัน/กะ
              </button>
              <button
                type="button"
                onClick={() => {
                  setReserveMode('weekly');
                  setCustomAllocations(null);
                }}
                className={`min-h-[42px] rounded-sm font-label text-label-sm transition-colors duration-state-change whitespace-nowrap px-1.5 ${
                  reserveMode === 'weekly'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                เหมาสัปดาห์
              </button>
            </div>

            {reserveMode === 'queue' && (
              <>
                {/* Pending Queue Summary Strip */}
                {(() => {
                  const lumpCount = prioritizedPendingOrders.filter(
                    (p) => p.order.orderType === 'lump'
                  ).length;
                  const dailyCount = prioritizedPendingOrders.filter(
                    (p) => p.order.orderType === 'daily'
                  ).length;
                  const readyCount = prioritizedPendingOrders.filter(
                    (p) => p.stockReadiness === 'ready'
                  ).length;
                  const alertCount = pendingOrdersCount - readyCount;
                  const doneOrders = (state.pendingOrders || []).filter(
                    (o) => o.status !== 'pending'
                  );

                  const displayedRanked = prioritizedPendingOrders.filter((p) => {
                    if (queueFilter === 'lump') return p.order.orderType === 'lump';
                    if (queueFilter === 'daily') return p.order.orderType === 'daily';
                    return true;
                  });

                  return (
                    <>
                      <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              ยอดรอลงตารางทั้งหมด
                            </span>
                            <p className="font-headline text-headline-md tabular-nums">
                              {pendingOrdersCount} ราย ({pendingOrdersTotalKg.toLocaleString()} กก.)
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2.5 py-1 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-sm">
                              สั่งเป็นก้อน {lumpCount} ราย
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm">
                              ย่อยรายวัน {dailyCount} ราย
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm">
                          <span className="text-success dark:text-success-container">
                            สต็อกพร้อมลงทันที: {readyCount} ราย
                          </span>
                          {alertCount > 0 && (
                            <span className="text-warning dark:text-warning-container">
                              สต็อกตึง/ขาด: {alertCount} ราย
                            </span>
                          )}
                        </div>
                      </article>

                      {/* Quick Add New Incoming Order Form */}
                      {showNewPendingForm && (
                        <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-brand-red p-gutter-md flex flex-col gap-gutter-sm">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-title text-title-md">
                              รับแจ้งออเดอร์ใหม่ (ยังไม่ลงตาราง)
                            </h3>
                            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              เก็บเข้าคิวจัดลำดับ
                            </span>
                          </div>

                          {/* Order Type Switch: ย่อยรายวัน vs สั่งเป็นก้อน */}
                          <div className="grid grid-cols-2 p-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPoOrderType('daily');
                                setPoItems([]);
                              }}
                              className={`min-h-[40px] rounded-sm font-label text-label-sm px-2 transition-colors ${
                                poOrderType === 'daily'
                                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                              }`}
                            >
                              ย่อยรายวัน (ระบุวัน/กะ)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPoOrderType('lump');
                                setPoItems([]);
                              }}
                              className={`min-h-[40px] rounded-sm font-label text-label-sm px-2 transition-colors ${
                                poOrderType === 'lump'
                                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                              }`}
                            >
                              สั่งเป็นก้อน (ไม่ระบุวัน)
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={poCustomer}
                              onChange={(e) => setPoCustomer(e.target.value)}
                              placeholder="ชื่อลูกค้า / ร้าน"
                              className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                            />
                            <input
                              type="text"
                              value={poNote}
                              onChange={(e) => setPoNote(e.target.value)}
                              placeholder="โน้ตเพิ่ม (เช่น ทัก LINE / ขอส่งก่อนศุกร์)"
                              className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                            />
                          </div>

                          {/* Priority & Deposit */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5" role="group" aria-label="ความเร่งด่วน">
                              {(
                                [
                                  { id: 'urgent', label: 'ด่วน / VIP' },
                                  { id: 'normal', label: 'ปกติ' },
                                  { id: 'flexible', label: 'รอได้' },
                                ] as const
                              ).map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => setPoPriority(p.id)}
                                  className={`px-3 py-1.5 min-h-[36px] rounded-md font-label text-label-sm border transition-colors ${
                                    poPriority === p.id
                                      ? p.id === 'urgent'
                                        ? 'bg-brand-red text-light-on-primary-container border-brand-red'
                                        : 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border-transparent'
                                      : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                                  }`}
                                >
                                  {p.label}
                                </button>
                              ))}
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer select-none min-h-[36px]">
                              <input
                                type="checkbox"
                                checked={poPaidDeposit}
                                onChange={(e) => setPoPaidDeposit(e.target.checked)}
                                className="w-4 h-4 rounded-sm text-brand-red border-light-outline"
                              />
                              <span className="font-label text-label-sm">ลูกค้าโอนมัดจำแล้ว</span>
                            </label>
                          </div>

                          {/* Item Builder */}
                          <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col gap-2">
                            {poOrderType === 'daily' && (
                              <>
                                <div className="grid grid-cols-7 gap-1">
                                  {SALE_DAY_ORDER.map((idx) => {
                                    const dLabel = DAYS_SHORT[idx];
                                    const dateText = formatSaleDayNumMonth(state.weekStartDate, idx);
                                    return (
                                      <button
                                        key={idx}
                                        type="button"
                                        onClick={() => {
                                          setPoDayIndex(idx);
                                          const poInfo = getSaleDayInfo(idx);
                                          if (poInfo.isSaleDayClosed && !poInfo.isCurrBClosed) setPoShiftCode('B');
                                          else setPoShiftCode('A');
                                        }}
                                        className={`min-h-[44px] px-0.5 py-1 rounded-sm font-label text-label-sm flex flex-col items-center justify-center ${
                                          poDayIndex === idx
                                            ? 'bg-brand-red text-light-on-primary-container'
                                            : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface-variant'
                                        }`}
                                      >
                                        <span className="leading-tight">{dLabel}</span>
                                        <span className="text-[9px] leading-tight opacity-85 whitespace-nowrap">
                                          {dateText}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {(['A', 'B'] as const).map((sc) => {
                                    const saleDate = formatSaleDayDate(state.weekStartDate, poDayIndex);
                                    const pickup = getCustomerPickupWindow(sc);
                                    return (
                                      <button
                                        key={sc}
                                        type="button"
                                        onClick={() => setPoShiftCode(sc)}
                                        className={`min-h-[46px] px-2 py-1 rounded-sm font-label text-[11px] border flex flex-col items-center justify-center text-center ${
                                          poShiftCode === sc
                                            ? 'bg-brand-red text-light-on-primary-container border-brand-red'
                                            : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border-light-outline-variant dark:border-dark-outline-variant'
                                        }`}
                                      >
                                        <span>
                                          {sc === 'A' ? `รอบเช้าวันนี้ ${saleDate}` : `รอบค่ำคืนนี้ ${saleDate}`}
                                        </span>
                                        <span className="text-[10px] opacity-85 font-body">
                                          กะ {sc} • {pickup.timeRange}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </>
                            )}

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <select
                                value={poProduct}
                                onChange={(e) => {
                                  const p = e.target.value;
                                  setPoProduct(p);
                                  if (poUseAnnouncedPrice) {
                                    setPoPrice(String(state.announcedPrices[p] || 60));
                                  }
                                }}
                                className="col-span-2 sm:col-span-1 min-h-[42px] px-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                              >
                                {state.products.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                              <div className="flex gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  value={poQty}
                                  onChange={(e) => setPoQty(e.target.value)}
                                  placeholder={
                                    poOrderType === 'lump' && poLumpUnit === 'ton' ? 'ตัน' : 'กก.'
                                  }
                                  className="w-full min-h-[42px] px-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-mono tabular-nums"
                                />
                                {poOrderType === 'lump' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPoLumpUnit((u) => (u === 'ton' ? 'kg' : 'ton'))
                                    }
                                    className="px-2.5 min-h-[42px] rounded-md bg-light-surface-container dark:bg-dark-surface-container-low border border-light-outline-variant font-label text-label-sm shrink-0"
                                  >
                                    {poLumpUnit === 'ton' ? 'ตัน' : 'กก.'}
                                  </button>
                                )}
                              </div>
                              <div className="flex flex-col gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  disabled={poUseAnnouncedPrice}
                                  value={poUseAnnouncedPrice ? String(currentPoAnnounced) : poPrice}
                                  onChange={(e) => {
                                    setPoUseAnnouncedPrice(false);
                                    setPoPrice(e.target.value);
                                  }}
                                  placeholder={`ประกาศ ${currentPoAnnounced} บ.`}
                                  className="min-h-[42px] px-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-mono tabular-nums disabled:opacity-75"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = !poUseAnnouncedPrice;
                                    setPoUseAnnouncedPrice(next);
                                    if (next) setPoPrice(String(currentPoAnnounced));
                                  }}
                                  className={`px-2 py-0.5 rounded-sm font-label text-[11px] text-left transition-colors ${
                                    poUseAnnouncedPrice
                                      ? 'bg-success-container text-on-success-container'
                                      : 'bg-light-surface-container dark:bg-dark-surface-container-low text-light-on-surface-variant'
                                  }`}
                                >
                                  {poUseAnnouncedPrice
                                    ? `✓ ราคาตามประกาศ (${currentPoAnnounced} บ.)`
                                    : `ใช้ราคาประกาศ (${currentPoAnnounced} บ.)`}
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={handleAddPendingDraftItem}
                                className="col-span-2 sm:col-span-1 min-h-[42px] px-3 rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-primary dark:text-dark-primary flex items-center justify-center gap-1"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  add
                                </span>
                                <span>{poOrderType === 'daily' ? 'เพิ่มวัน/รายการ' : 'เพิ่มสินค้า'}</span>
                              </button>
                            </div>

                            {poItems.length > 0 && (
                              <div className="flex flex-col gap-1 pt-1">
                                {poItems.map((it, idx) => (
                                  <div
                                    key={`${it.product}-${idx}`}
                                    className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-mono text-label-sm tabular-nums"
                                  >
                                    <span className="font-body truncate">
                                      {poOrderType === 'daily' &&
                                        `${formatTeamShiftBadge(
                                          `${it.dayIndex ?? 1}-${it.shiftCode ?? 'A'}`,
                                          it.shiftCode ?? 'A',
                                          '',
                                          state.weekStartDate
                                        )} • `}
                                      {it.product} {it.kg.toLocaleString()} กก. (@{it.price} บ.)
                                    </span>
                                    <button
                                      type="button"
                                      aria-label="ลบรายการ"
                                      onClick={() =>
                                        setPoItems((prev) => prev.filter((_, i) => i !== idx))
                                      }
                                      className="text-light-error dark:text-dark-error shrink-0"
                                    >
                                      <span className="material-symbols-outlined text-[16px]">close</span>
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={handleSaveNewPendingOrder}
                            className="min-h-[46px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform"
                          >
                            บันทึกเข้าคิวรอลงยอด
                          </button>
                        </article>
                      )}

                      {/* Queue Filter Pills */}
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="กรองคิวรอลงยอด">
                        {[
                          { key: 'ranked' as const, label: `ควรลงก่อน (${pendingOrdersCount})` },
                          { key: 'lump' as const, label: `สั่งเป็นก้อน (${lumpCount})` },
                          { key: 'daily' as const, label: `ย่อยรายวัน (${dailyCount})` },
                          { key: 'done' as const, label: `ลงแล้ว / ยกเลิก (${doneOrders.length})` },
                        ].map((f) => (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => setQueueFilter(f.key)}
                            className={`px-3 py-1.5 min-h-[36px] rounded-full font-label text-label-sm whitespace-nowrap transition-colors ${
                              queueFilter === f.key
                                ? 'bg-brand-red text-light-on-primary-container'
                                : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      {/* Queue Cards */}
                      {queueFilter !== 'done' ? (
                        displayedRanked.length === 0 ? (
                          <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg text-center flex flex-col items-center gap-2">
                            <span className="material-symbols-outlined text-[32px] text-success dark:text-success-container">
                              task_alt
                            </span>
                            <p className="font-title text-title-md">ไม่มีออเดอร์ค้างลงยอดในหมวดนี้</p>
                            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              กด "รับออเดอร์เข้าคิว" ด้านบนเมื่อมีลูกค้าสั่งจองเข้ามาใหม่
                            </p>
                          </article>
                        ) : (
                          <div className="flex flex-col gap-gutter-sm">
                            {displayedRanked.map((entry) => {
                              const { order } = entry;
                              const readinessBadge =
                                entry.stockReadiness === 'ready'
                                  ? 'bg-success-container text-on-success-container'
                                  : entry.stockReadiness === 'tight'
                                    ? 'bg-warning-container text-on-warning-container'
                                    : 'bg-light-error-container text-light-on-error-container';

                              return (
                                <article
                                  key={order.id}
                                  className={`rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 p-gutter-md flex flex-col gap-gutter-sm ${
                                    entry.rank === 1
                                      ? 'border-brand-red'
                                      : 'border-light-outline-variant dark:border-dark-outline-variant'
                                  }`}
                                >
                                  {/* Top Row: Rank + Customer + Type + Time */}
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <span
                                        className={`w-8 h-8 rounded-full font-headline text-title-md flex items-center justify-center shrink-0 tabular-nums ${
                                          entry.rank === 1
                                            ? 'bg-brand-red text-light-on-primary-container'
                                            : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                                        }`}
                                        title={`ลำดับแนะนำที่ ${entry.rank}`}
                                      >
                                        #{entry.rank}
                                      </span>
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <h4 className="font-title text-title-md truncate">
                                            {order.customer}
                                          </h4>
                                          <span
                                            className={`px-2 py-0.5 rounded-full font-label text-[11px] whitespace-nowrap ${
                                              order.orderType === 'lump'
                                                ? 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container'
                                                : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                                            }`}
                                          >
                                            {order.orderType === 'lump'
                                              ? 'สั่งเป็นก้อน'
                                              : 'ย่อยรายวัน'}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => togglePendingOrderDeposit(order.id)}
                                            className={`px-2 py-0.5 rounded-full font-label text-[11px] whitespace-nowrap transition-colors ${
                                              order.paidDeposit
                                                ? 'bg-success-container text-on-success-container'
                                                : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant'
                                            }`}
                                            title="แตะเพื่อสลับสถานะโอนมัดจำ"
                                          >
                                            {order.paidDeposit ? 'โอนมัดจำแล้ว ✓' : 'ยังไม่มัดจำ'}
                                          </button>
                                        </div>
                                        <p className="font-mono text-body-md tabular-nums mt-0.5">
                                          รวม {entry.totalKg.toLocaleString()} กก. (
                                          {(entry.totalKg / 1000).toFixed(2)} ตัน) •{' '}
                                          {entry.totalBaht.toLocaleString()} บ.
                                        </p>
                                      </div>
                                    </div>
                                    <span className="font-label text-label-sm text-light-on-surface-variant shrink-0 tabular-nums">
                                      รับแจ้ง {order.createdAt}
                                    </span>
                                  </div>

                                  {/* Priority Reason Chips & Readiness */}
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`px-2.5 py-0.5 rounded-full font-label text-[11px] ${readinessBadge}`}
                                    >
                                      {entry.stockNote}
                                    </span>
                                    {entry.reasons.map((reason) => (
                                      <span
                                        key={reason}
                                        className="px-2 py-0.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                                      >
                                        {reason}
                                      </span>
                                    ))}
                                  </div>

                                  {/* Order Breakdown Items */}
                                  <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-2.5 flex flex-col gap-1">
                                    {order.items.map((it, idx) => {
                                      const dIdx =
                                        typeof it.dayIndex === 'number'
                                          ? ((it.dayIndex % 7) + 7) % 7
                                          : 1;
                                      const sCode: ShiftCode = it.shiftCode === 'B' ? 'B' : 'A';
                                      const targetShift =
                                        order.orderType === 'daily'
                                          ? sCode === 'B'
                                            ? getSaleDayInfo(dIdx).currBShift
                                            : getSaleDayInfo(dIdx).currAShift
                                          : null;
                                      const isTargetClosed = targetShift
                                        ? sCode === 'B'
                                          ? getSaleDayInfo(dIdx).isCurrBClosed
                                          : getSaleDayInfo(dIdx).isSaleDayClosed
                                        : false;

                                      return (
                                        <div
                                          key={`${it.product}-${idx}`}
                                          className="flex flex-wrap items-center justify-between gap-2 font-mono text-label-sm tabular-nums"
                                        >
                                          <span className="font-body flex items-center gap-1.5">
                                            {targetShift ? (
                                              <span
                                                className={`px-1.5 py-0.5 rounded-sm text-[11px] ${
                                                  isTargetClosed
                                                    ? 'bg-light-error-container text-light-on-error-container line-through'
                                                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high'
                                                }`}
                                              >
                                                {formatTeamShiftBadge(
                                                  targetShift.id,
                                                  sCode,
                                                  targetShift.shortLabel,
                                                  state.weekStartDate
                                                )}
                                              </span>
                                            ) : (
                                              <span className="px-1.5 py-0.5 rounded-sm text-[11px] bg-light-surface-container-lowest dark:bg-dark-surface-container-high">
                                                ก้อนทั้งสัปดาห์
                                              </span>
                                            )}
                                            <span>{it.product}</span>
                                            {isTargetClosed && (
                                              <span className="text-[11px] text-light-error dark:text-dark-error">
                                                (ปิดหยุด)
                                              </span>
                                            )}
                                          </span>
                                          <span>
                                            {it.kg.toLocaleString()} กก. x {it.price} บ.
                                          </span>
                                        </div>
                                      );
                                    })}
                                    {order.note && (
                                      <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                                        โน้ต: {order.note}
                                      </p>
                                    )}
                                  </div>

                                  {/* Quick Priority Switch + Commit Actions */}
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                                    <div className="flex items-center gap-1">
                                      {(
                                        [
                                          { id: 'urgent', label: 'ด่วน' },
                                          { id: 'normal', label: 'ปกติ' },
                                          { id: 'flexible', label: 'รอได้' },
                                        ] as const
                                      ).map((p) => (
                                        <button
                                          key={p.id}
                                          type="button"
                                          onClick={() => setPendingOrderPriority(order.id, p.id)}
                                          className={`px-2 py-1 min-h-[32px] rounded-sm font-label text-[11px] ${
                                            order.priority === p.id
                                              ? 'bg-brand-red text-light-on-primary-container'
                                              : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant'
                                          }`}
                                        >
                                          {p.label}
                                        </button>
                                      ))}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                                      <button
                                        type="button"
                                        onClick={() => cancelPendingOrder(order.id)}
                                        className="px-2.5 py-1.5 min-h-[36px] rounded-sm bg-light-error-container text-light-on-error-container font-label text-label-sm"
                                      >
                                        ยกเลิก
                                      </button>
                                      {order.orderType === 'lump' && (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenPendingInWeekly(order.id)}
                                          className="px-3 py-1.5 min-h-[36px] rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
                                        >
                                          ปรับยอดรายกะก่อน
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => commitPendingOrderToSchedule(order.id)}
                                        className="px-3.5 py-1.5 min-h-[36px] rounded-sm bg-brand-red text-light-on-primary-container font-label text-label-sm flex items-center gap-1 hover:bg-light-primary"
                                      >
                                        <span
                                          className="material-symbols-outlined text-[16px]"
                                          aria-hidden="true"
                                        >
                                          event_available
                                        </span>
                                        <span>ลงยอดเข้าตารางทันที</span>
                                      </button>
                                    </div>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        )
                      ) : doneOrders.length === 0 ? (
                        <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md text-center font-body text-body-md text-light-on-surface-variant">
                          ยังไม่มีออเดอร์ที่ลงยอดแล้วหรือยกเลิกในรอบนี้
                        </article>
                      ) : (
                        <div className="flex flex-col gap-gutter-sm">
                          {doneOrders.map((order) => {
                            const kg = order.items.reduce((s, it) => s + it.kg, 0);
                            return (
                              <article
                                key={order.id}
                                className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center justify-between gap-2 opacity-85"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-title text-title-md truncate">
                                      {order.customer}
                                    </h4>
                                    <span
                                      className={`px-2 py-0.5 rounded-full font-label text-[11px] ${
                                        order.status === 'scheduled'
                                          ? 'bg-success-container text-on-success-container'
                                          : 'bg-light-error-container text-light-on-error-container'
                                      }`}
                                    >
                                      {order.status === 'scheduled'
                                        ? `ลงยอดแล้ว ${order.scheduledAt || ''}`
                                        : 'ยกเลิกแล้ว'}
                                    </span>
                                  </div>
                                  <p className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                                    {order.orderType === 'lump' ? 'สั่งเป็นก้อน' : 'ย่อยรายวัน'} •{' '}
                                    {kg.toLocaleString()} กก.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => deletePendingOrder(order.id)}
                                  className="px-2.5 py-1.5 min-h-[34px] rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm shrink-0"
                                >
                                  ลบ
                                </button>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </>
            )}

            {reserveMode !== 'queue' && reserveMode === 'single' && (
              <>
                {/* 7-Day Sale Day Picker with Real Thai Dates */}
                <div className="flex flex-col gap-1.5">
                  <div className="grid grid-cols-7 gap-1" role="group" aria-label="เลือกวันที่ต้องการจอง">
                    {SALE_DAY_ORDER.map((idx) => {
                      const label = DAYS_SHORT[idx];
                      const dateText = formatSaleDayNumMonth(state.weekStartDate, idx);
                      const info = getSaleDayInfo(idx);
                      const isActive = selectedSaleDay === idx;
                      const isAllClosed = info.isSaleDayClosed && info.isCurrBClosed;
                      const isPartialClosed = info.isSaleDayClosed !== info.isCurrBClosed;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedSaleDay(idx)}
                          className={`min-h-[52px] px-0.5 py-1 rounded-md font-label text-label-sm flex flex-col items-center justify-center transition-colors duration-state-change ${
                            isActive
                              ? 'bg-brand-red text-light-on-primary-container shadow-xs'
                              : isAllClosed
                                ? 'bg-light-error-container/70 text-light-on-error-container'
                                : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          <span className={`leading-tight ${isAllClosed ? 'line-through' : ''}`}>{label}</span>
                          <span className="text-[9px] leading-tight opacity-85 whitespace-nowrap">
                            {dateText}
                          </span>
                          {isAllClosed ? (
                            <span className="text-[9px] leading-tight">หยุด</span>
                          ) : isPartialClosed ? (
                            <span className="text-[9px] leading-tight">เปิด 1 รอบ</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    วัน {formatSaleDayDate(state.weekStartDate, selectedSaleDay)}: รอบเช้าวันนี้ (06:00–15:40) = กะ B คืน{formatShiftProdDate(state.weekStartDate, saleDayInfo.prevBShift.id, 'B', saleDayInfo.prevBShift.shortLabel)} เหลือ + กะ A เช้านี้ − หักช่องทาง • รอบค่ำคืนนี้ (20:00–04:00) = กะ B คืน{formatShiftProdDate(state.weekStartDate, saleDayInfo.currBShift.id, 'B', saleDayInfo.currBShift.shortLabel)}
                  </p>
                </div>

                {/* Legacy Rebalance Banner when old bookings sit on an unproduced prevBShift while morning pool has stock */}
                {!saleDayInfo.isSaleDayClosed &&
                  saleDayInfo.prevBShiftStock.totalReservedKg > 0 &&
                  saleDayInfo.prevBShiftStock.totalSourceKg <= 0 &&
                  saleDayInfo.morningPoolStock.totalRemainingKg > 0 && (
                    <div className="rounded-lg bg-warning-container text-on-warning-container border border-brand-red/60 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-label text-label-sm font-semibold block">
                          พบยอดจองเดิม {saleDayInfo.prevBShiftStock.totalReservedKg.toLocaleString()} กก. ค้างอยู่บนกะ B คืนก่อน (ที่ไม่ได้ผลิต)
                        </span>
                        <span className="font-body text-[12px] block opacity-90">
                          รอบเช้าวันนี้มีของพร้อมขาย {saleDayInfo.morningPoolStock.totalRemainingKg.toLocaleString()} กก. — กดเพื่อรวมยอดจองเข้ากองเช้าวันนี้ได้เลย
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          rebalanceSaleDayToActiveShift(selectedSaleDay, saleDayInfo.currAShift.id)
                        }
                        className="px-3 py-1.5 min-h-[38px] rounded-md bg-brand-red text-light-on-primary-container font-label text-label-sm whitespace-nowrap shrink-0"
                      >
                        รวมยอดเข้ากองเช้าวันนี้
                      </button>
                    </div>
                  )}

                {/* Per-Slot Remaining Stock Cards (Morning Combined Pool A vs Tonight B) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                  {[
                    {
                      code: 'A' as ShiftCode,
                      summary: saleDayInfo.morningPoolStock,
                      title: `รอบเช้าวันนี้ ${formatSaleDayDate(state.weekStartDate, selectedSaleDay)} (06:00–15:40)`,
                      subtitle: `กองรวม: คืนก่อนเหลือ + กะ A เช้า${formatShiftProdDate(state.weekStartDate, saleDayInfo.currAShift.id, 'A', saleDayInfo.currAShift.shortLabel)} − หักช่องทาง`,
                      closedLabel: `รอบเช้านี้งดขาย (กะ B คืนก่อนและกะ A เช้าปิดวันหยุด)`,
                    },
                    {
                      code: 'B' as ShiftCode,
                      summary: saleDayInfo.tonightBShiftStock,
                      title: `รอบค่ำคืนนี้ ${formatSaleDayDate(state.weekStartDate, selectedSaleDay)} (20:00–04:00)`,
                      subtitle: `กะ B ผลิตคืน${formatShiftProdDate(state.weekStartDate, saleDayInfo.currBShift.id, 'B', saleDayInfo.currBShift.shortLabel)} (ส่วนที่เหลือยกไปรวมเช้าวันถัดไป)`,
                      closedLabel: `โรงงานหยุดกะ B คืน${formatShiftProdDate(state.weekStartDate, saleDayInfo.currBShift.id, 'B', saleDayInfo.currBShift.shortLabel)} • ไม่มีของรอบค่ำ`,
                    },
                  ].map((panel) => {
                    const isSelectedShift = effectiveResShiftCode === panel.code;
                    const otherCode: ShiftCode = panel.code === 'A' ? 'B' : 'A';
                    const otherOpen =
                      otherCode === 'A' ? !saleDayInfo.isSaleDayClosed : !saleDayInfo.isCurrBClosed;
                    const otherStock =
                      otherCode === 'A' ? saleDayInfo.morningPoolStock : saleDayInfo.tonightBShiftStock;
                    const isZeroSource =
                      !panel.summary.isClosed && panel.summary.totalSourceKg <= 0;
                    return (
                      <div
                        key={panel.code}
                        className={`rounded-lg border p-gutter-sm flex flex-col gap-2 transition-colors ${
                          panel.summary.isClosed
                            ? 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant opacity-80'
                            : isSelectedShift
                              ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-brand-red shadow-xs'
                              : isZeroSource
                                ? 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant opacity-85'
                                : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                                {panel.title}
                              </span>
                              {isSelectedShift && !panel.summary.isClosed && (
                                <span className="px-2 py-0.5 rounded-full bg-brand-red text-light-on-primary-container font-label text-[10px]">
                                  กำลังจองรอบนี้
                                </span>
                              )}
                              {isZeroSource && (
                                <span className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant font-label text-[10px]">
                                  ยังไม่มีของ (0 กก.)
                                </span>
                              )}
                            </div>
                            <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {panel.subtitle}
                            </p>
                          </div>
                          {!panel.summary.isClosed && !isSelectedShift && (
                            <button
                              type="button"
                              onClick={() => selectReserveShift(panel.code)}
                              className="px-2.5 py-1 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant font-label text-[11px] hover:border-brand-red shrink-0"
                            >
                              เลือกรอบนี้
                            </button>
                          )}
                        </div>

                        {panel.summary.isClosed ? (
                          <div className="rounded-md bg-light-error-container/70 text-light-on-error-container px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="font-label text-label-sm">{panel.closedLabel}</span>
                            {otherOpen && (
                              <button
                                type="button"
                                onClick={() => selectReserveShift(otherCode)}
                                className="px-2 py-1 rounded-sm bg-brand-red text-light-on-primary-container font-label text-[11px] shrink-0"
                              >
                                ไปจอง{otherCode === 'A' ? 'รอบเช้าวันนี้' : 'รอบค่ำคืนนี้'} (เหลือ{' '}
                                {otherStock.totalRemainingKg.toLocaleString()} กก.)
                              </button>
                            )}
                          </div>
                        ) : (
                          <>
                            {isZeroSource && otherOpen && otherStock.totalRemainingKg > 0 && (
                              <div className="rounded-md bg-light-surface-container dark:bg-dark-surface-container-high px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                                <span className="font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  รอบนี้ไม่มีของ •{' '}
                                  {otherCode === 'B' ? 'รอบค่ำคืนนี้' : 'รอบเช้าวันนี้'}มีของพร้อมขาย
                                </span>
                                {isSelectedShift && (
                                  <button
                                    type="button"
                                    onClick={() => selectReserveShift(otherCode)}
                                    className="px-2 py-0.5 rounded-sm bg-brand-red text-light-on-primary-container font-label text-[11px]"
                                  >
                                    สลับไป{otherCode === 'B' ? 'รอบค่ำคืนนี้' : 'รอบเช้าวันนี้'} (เหลือ{' '}
                                    {otherStock.totalRemainingKg.toLocaleString()})
                                  </button>
                                )}
                              </div>
                            )}
                            <div className="grid grid-cols-2 gap-1.5">
                              {panel.summary.rows.map((sRow) => {
                                const isChosenProd =
                                  isSelectedShift &&
                                  normalizeProductBaseName(sRow.product) ===
                                    normalizeProductBaseName(resProduct);
                                return (
                                  <button
                                    key={sRow.product}
                                    type="button"
                                    onClick={() => {
                                      selectReserveShift(panel.code);
                                      setResProduct(sRow.product);
                                      if (resUseAnnouncedPrice) {
                                        setResPrice(
                                          String(
                                            state.announcedPrices[sRow.product] ||
                                              state.announcedPrices[
                                                normalizeProductBaseName(sRow.product)
                                              ] ||
                                              60
                                          )
                                        );
                                      }
                                    }}
                                    className={`text-left rounded-md px-2 py-1.5 border transition-colors ${
                                      isChosenProd
                                        ? 'border-brand-red bg-brand-red/5 dark:bg-brand-red/15'
                                        : sRow.signedRemainingKg < 0
                                          ? 'border-light-error bg-light-error-container/25'
                                          : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red/60'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-label text-label-sm truncate">
                                        {sRow.product}
                                      </span>
                                      <span
                                        className={`font-mono text-label-sm tabular-nums whitespace-nowrap font-semibold ${
                                          sRow.signedRemainingKg < 0
                                            ? 'text-light-error dark:text-dark-error'
                                            : sRow.remainingKg === 0
                                              ? 'text-light-on-surface-variant'
                                              : sRow.remainingKg <= 45
                                                ? 'text-warning dark:text-warning-container'
                                                : 'text-success dark:text-success-container'
                                        }`}
                                      >
                                        {sRow.signedRemainingKg < 0
                                          ? `ติดลบ ${sRow.signedRemainingKg}`
                                          : `เหลือ ${sRow.remainingKg.toLocaleString()}`}
                                      </span>
                                    </div>
                                    <span className="block font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                                      {panel.code === 'A'
                                        ? `คืนก่อน ${(sRow.carryoverFromPrevNightKg ?? 0).toLocaleString()} + เช้า ${(sRow.currASourceKg ?? 0).toLocaleString()} • หัก ${sRow.deductedShareKg.toLocaleString()} • จอง ${sRow.reservedKg.toLocaleString()}`
                                        : `ผลิตคืนนี้ ${sRow.sourceKg.toLocaleString()} • จองคืนนี้ ${sRow.reservedKg.toLocaleString()}`}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Compact Full-Day Totals Strip */}
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-label-sm tabular-nums">
                  <span>
                    รอบเช้า {formatSaleDayDate(state.weekStartDate, selectedSaleDay)}: กองรวม{' '}
                    {saleDayInfo.morningPoolStock.totalSourceKg.toLocaleString()} • หัก{' '}
                    {saleDayInfo.morningPoolStock.totalDeductedShareKg.toLocaleString()} • จอง{' '}
                    {saleDayInfo.morningPoolStock.totalReservedKg.toLocaleString()} • เหลือ{' '}
                    {saleDayInfo.morningPoolStock.totalSignedRemainingKg.toLocaleString()} กก. |
                    รอบค่ำคืนนี้: ผลิต{' '}
                    {saleDayInfo.tonightBShiftStock.totalSourceKg.toLocaleString()} • จอง{' '}
                    {saleDayInfo.tonightBShiftStock.totalReservedKg.toLocaleString()} • เหลือ{' '}
                    {saleDayInfo.tonightBShiftStock.totalSignedRemainingKg.toLocaleString()} กก.
                  </span>
                  <span className="font-semibold text-light-primary dark:text-dark-primary">
                    ยอดขายรอบเช้า {saleDayInfo.totalReservedBaht.toLocaleString()} บ. (ค้าง{' '}
                    {saleDayInfo.unpaidReservedBaht.toLocaleString()} บ.)
                  </span>
                </div>
              </>
            )}

            {/* Reserve Form (only visible for single/weekly modes) */}
            {reserveMode !== 'queue' && (
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-title text-title-md">
                  {reserveMode === 'single' ? 'เพิ่มรายการจองรายรอบ' : 'กระจายยอดเหมาทั้งสัปดาห์'}
                </h3>
                {editingPendingOrderId && reserveMode === 'weekly' ? (
                  <button
                    type="button"
                    onClick={() => setEditingPendingOrderId(null)}
                    className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm"
                  >
                    ดึงจากคิวรอลง • แตะเพื่อยกเลิกเชื่อม
                  </button>
                ) : (
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ลงตารางและคำนวณยอดทันที
                  </span>
                )}
              </div>

              {reserveMode === 'single' ? (
                <>
                  {isBothPickupSlotsClosed && (
                    <div className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                          event_busy
                        </span>
                        <span className="font-label text-label-sm">
                          วัน{DAYS_FULL[selectedSaleDay]}ปิดวันหยุดทั้งรอบเช้าและรอบค่ำ ไม่สามารถจองได้
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleDayClosed(selectedSaleDay)}
                        className="px-2.5 py-1 rounded-sm bg-success-container text-on-success-container font-label text-label-sm whitespace-nowrap shrink-0"
                      >
                        เปิดขาย
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <input
                      type="text"
                      value={resCustomer}
                      onChange={(e) => setResCustomer(e.target.value)}
                      placeholder="ชื่อลูกค้า"
                      className="col-span-2 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                    />

                    {/* Clean 2-Button Pickup Selector for Chosen Day */}
                    <div className="col-span-2 flex flex-col gap-1.5">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        เลือกรอบรับสินค้า ({formatSaleDayDate(state.weekStartDate, selectedSaleDay)})
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={saleDayInfo.isSaleDayClosed}
                          onClick={() => selectReserveShift('A')}
                          className={`min-h-[60px] px-2.5 py-1.5 rounded-md border text-left flex flex-col justify-center transition-colors duration-state-change ${
                            saleDayInfo.isSaleDayClosed
                              ? 'opacity-50 cursor-not-allowed bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                              : effectiveResShiftCode === 'A'
                                ? 'bg-brand-red text-light-on-primary-container border-brand-red'
                                : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-label text-label-sm sm:text-label-lg">
                              รอบเช้าวันนี้ {formatSaleDayDate(state.weekStartDate, selectedSaleDay)} (06:00–15:40)
                            </span>
                            {saleDayInfo.isSaleDayClosed ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container text-[10px]">
                                หยุด
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-full bg-black/15 text-[10px] font-mono tabular-nums">
                                กะ A
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] opacity-90 truncate">
                            กองรวม: คืนก่อนเหลือ {(saleDayInfo.morningPoolStock.totalCarryoverKg ?? 0).toLocaleString()} + กะ A เช้า {(saleDayInfo.morningPoolStock.totalCurrASourceKg ?? 0).toLocaleString()} − หัก {saleDayInfo.morningPoolStock.totalDeductedShareKg.toLocaleString()} • เหลือ {saleDayInfo.morningPoolStock.totalRemainingKg.toLocaleString()} กก.
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={saleDayInfo.isCurrBClosed}
                          onClick={() => selectReserveShift('B')}
                          className={`min-h-[60px] px-2.5 py-1.5 rounded-md border text-left flex flex-col justify-center transition-colors duration-state-change ${
                            saleDayInfo.isCurrBClosed
                              ? 'opacity-50 cursor-not-allowed bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                              : effectiveResShiftCode === 'B'
                                ? 'bg-brand-red text-light-on-primary-container border-brand-red'
                                : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-label text-label-sm sm:text-label-lg">
                              รอบค่ำคืนนี้ {formatSaleDayDate(state.weekStartDate, selectedSaleDay)} (20:00–04:00)
                            </span>
                            {saleDayInfo.isCurrBClosed ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container text-[10px]">
                                หยุด
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-full bg-black/15 text-[10px] font-mono tabular-nums">
                                กะ B
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] opacity-90 truncate">
                            กะ B ผลิตคืนนี้ • จอง {saleDayInfo.tonightBShiftStock.totalReservedKg.toLocaleString()} • เหลือ {saleDayInfo.tonightBShiftStock.totalRemainingKg.toLocaleString()} กก.
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Clear Single-Product Remaining Stock Bar */}
                    {selectedShiftProdRow && selectedResSaleRow && (
                      <div className="col-span-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] tabular-nums">
                        <span className="font-body">
                          {effectiveResShiftCode === 'A' ? (
                            <>
                              <strong>{selectedShiftProdRow.product}</strong> (รอบเช้า กะ A): คืนก่อน{' '}
                              {(selectedShiftProdRow.carryoverFromPrevNightKg ?? 0).toLocaleString()} + เช้า{' '}
                              {(selectedShiftProdRow.currASourceKg ?? 0).toLocaleString()} − หัก{' '}
                              {selectedShiftProdRow.deductedShareKg.toLocaleString()} − จอง{' '}
                              {selectedShiftProdRow.reservedKg.toLocaleString()}
                            </>
                          ) : (
                            <>
                              <strong>{selectedShiftProdRow.product}</strong> (รอบค่ำคืนนี้ กะ B): ผลิตคืนนี้{' '}
                              {selectedShiftProdRow.sourceKg.toLocaleString()} − จองคืนนี้{' '}
                              {selectedShiftProdRow.reservedKg.toLocaleString()}
                            </>
                          )}
                        </span>
                        <span
                          className={`font-semibold ${
                            selectedShiftProdRow.signedRemainingKg < 0
                              ? 'text-light-error dark:text-dark-error'
                              : 'text-success dark:text-success-container'
                          }`}
                        >
                          {selectedShiftProdRow.signedRemainingKg < 0
                            ? `ขาด ${Math.abs(selectedShiftProdRow.signedRemainingKg).toLocaleString()} กก.`
                            : `เหลือขาย ${selectedShiftProdRow.remainingKg.toLocaleString()} กก.`}
                        </span>
                      </div>
                    )}

                    <select
                      value={resProduct}
                      onChange={(e) => {
                        const p = e.target.value;
                        setResProduct(p);
                        if (resUseAnnouncedPrice) {
                          setResPrice(String(state.announcedPrices[p] || 60));
                        }
                      }}
                      className="col-span-2 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                    >
                      {saleDayInfo.rows.map((row) => {
                        const sRow = activeShiftStock.rows.find(
                          (sr) =>
                            normalizeProductBaseName(sr.product) ===
                            normalizeProductBaseName(row.product)
                        );
                        const shiftText = activeShiftStock.isClosed
                          ? 'รอบนี้ปิด'
                          : (sRow?.signedRemainingKg ?? 0) < 0
                            ? `ติดลบ ${sRow?.signedRemainingKg ?? 0} กก.`
                            : `เหลือ ${(sRow?.remainingKg ?? 0).toLocaleString()} กก.`;
                        const slotWord = effectiveResShiftCode === 'A' ? 'เช้าวันนี้' : 'ค่ำคืนนี้';
                        return (
                          <option key={row.product} value={row.product}>
                            {row.product} (รอบ{slotWord}: {shiftText})
                          </option>
                        );
                      })}
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={resKg}
                      onChange={(e) => setResKg(e.target.value)}
                      placeholder="น้ำหนัก (กก.)"
                      className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                    />
                    <div className="flex flex-col gap-1">
                      <input
                        type="number"
                        min={0}
                        disabled={resUseAnnouncedPrice}
                        value={resUseAnnouncedPrice ? String(currentResAnnounced) : resPrice}
                        onChange={(e) => {
                          setResUseAnnouncedPrice(false);
                          setResPrice(e.target.value);
                        }}
                        placeholder={`ประกาศ ${currentResAnnounced} บ.`}
                        className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums disabled:opacity-75"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = !resUseAnnouncedPrice;
                          setResUseAnnouncedPrice(next);
                          if (next) setResPrice(String(currentResAnnounced));
                        }}
                        className={`px-2 py-0.5 rounded-sm font-label text-[11px] text-left transition-colors ${
                          resUseAnnouncedPrice
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant'
                        }`}
                      >
                        {resUseAnnouncedPrice
                          ? `✓ ใช้ราคาตามประกาศ (${currentResAnnounced} บ.)`
                          : `ใช้ราคาตามประกาศ (${currentResAnnounced} บ.)`}
                      </button>
                    </div>
                  </div>

                  {((!isActiveReserveShiftClosed && isOverbooked) ||
                    (isActiveReserveShiftClosed && !isBothPickupSlotsClosed)) && (
                    <div className="rounded-md bg-warning-container/90 dark:bg-light-error-container text-on-warning-container dark:text-light-on-error-container px-3 py-2.5 flex flex-col gap-2">
                      <div className="flex items-start gap-2">
                        <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
                          swap_horiz
                        </span>
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="font-label text-label-sm font-semibold">
                            {newBookingMoveAdvice.headline}
                          </span>
                          <span className="font-body text-[12px] opacity-95">
                            {newBookingMoveAdvice.detail}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {/* Primary Q2 Choice 1: Move to กะ B คืนนี้ 20:00-04:00 */}
                        {newBookingMoveAdvice.tonightBSlot &&
                          newBookingMoveAdvice.tonightBSlot.remainingKg > 0 && (
                            <button
                              type="button"
                              onClick={() => selectReserveShift('B')}
                              className="px-3 py-1.5 min-h-[36px] rounded-sm bg-brand-red text-light-on-primary-container font-label text-label-sm"
                            >
                              โยกไป กะ B คืนนี้ 20:00–04:00 (เหลือ{' '}
                              {newBookingMoveAdvice.tonightBSlot.remainingKg.toLocaleString()} กก.)
                            </button>
                          )}

                        {/* Primary Q2 Choice 2: Move to เช้าวันถัดไป 06:00-15:40 */}
                        {newBookingMoveAdvice.nextMorningSlot &&
                          newBookingMoveAdvice.nextMorningSlot.remainingKg > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextDay = newBookingMoveAdvice.nextMorningSlot!.shift.dayIndex;
                                setSelectedSaleDay(nextDay);
                                setResShiftCode('A');
                                setUserPinnedShiftKey(`${nextDay}-A`);
                              }}
                              className="px-3 py-1.5 min-h-[36px] rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-brand-red text-brand-red dark:text-dark-primary font-label text-label-sm"
                            >
                              โยกไป เช้าวันถัดไป 06:00–15:40 ({newBookingMoveAdvice.nextMorningSlot.pickupLabel} • เหลือ{' '}
                              {newBookingMoveAdvice.nextMorningSlot.remainingKg.toLocaleString()} กก.)
                            </button>
                          )}

                        {/* Alternate same-day switch when currently viewing night and morning has space */}
                        {newBookingMoveAdvice.canFulfillSameDaySingle &&
                          newBookingMoveAdvice.sameDayOtherSlot &&
                          newBookingMoveAdvice.sameDayOtherSlot.shift.id !==
                            newBookingMoveAdvice.tonightBSlot?.shift.id && (
                            <button
                              type="button"
                              onClick={() =>
                                selectReserveShift(newBookingMoveAdvice.sameDayOtherSlot!.shift.shift)
                              }
                              className="px-3 py-1.5 min-h-[36px] rounded-sm bg-brand-red text-light-on-primary-container font-label text-label-sm"
                            >
                              สลับไป {newBookingMoveAdvice.sameDayOtherSlot.pickupLabel} (เหลือ{' '}
                              {newBookingMoveAdvice.sameDayOtherSlot.remainingKg.toLocaleString()} กก.)
                            </button>
                          )}

                        {/* Same-day split across Morning A + Tonight B */}
                        {newBookingMoveAdvice.sameDaySplitLegs &&
                          (Number(resKg) || 0) > 0 &&
                          newBookingMoveAdvice.sameDayCombinedKg >= (Number(resKg) || 0) && (
                            <button
                              type="button"
                              onClick={() => {
                                addMultiShiftReservation({
                                  customer: resCustomer.trim() || 'ลูกค้าใหม่',
                                  product: resProduct,
                                  price: effectiveResPriceValue,
                                  paid: resPaid,
                                  legs: newBookingMoveAdvice.sameDaySplitLegs!,
                                  note: `แบ่งรับรอบเช้า + รอบค่ำคืนนี้ (${newBookingMoveAdvice.sameDaySplitLegs!.map((l) => `${l.pickupLabel} ${l.kg}`).join(' + ')} กก.)`,
                                });
                                setResCustomer('');
                                setResKg('');
                                setResPaid(false);
                              }}
                              className="px-3 py-1.5 min-h-[36px] rounded-sm bg-emerald-700 text-white font-label text-label-sm"
                            >
                              แบ่งจอง เช้านี้ + ค่ำคืนนี้ (
                              {newBookingMoveAdvice.sameDaySplitLegs
                                .map((l) => `${l.kg.toLocaleString()} กก.`)
                                .join(' + ')}
                              )
                            </button>
                          )}

                        {/* Other single future slot that fits completely */}
                        {newBookingMoveAdvice.singleFitNextSlot &&
                          newBookingMoveAdvice.singleFitNextSlot.shift.id !==
                            newBookingMoveAdvice.tonightBSlot?.shift.id &&
                          newBookingMoveAdvice.singleFitNextSlot.shift.id !==
                            newBookingMoveAdvice.nextMorningSlot?.shift.id && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextDay =
                                  newBookingMoveAdvice.singleFitNextSlot!.shift.dayIndex;
                                const nextShift =
                                  newBookingMoveAdvice.singleFitNextSlot!.shift.shift;
                                setSelectedSaleDay(nextDay);
                                setResShiftCode(nextShift);
                                setUserPinnedShiftKey(`${nextDay}-${nextShift}`);
                              }}
                              className="px-3 py-1.5 min-h-[36px] rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-brand-red text-brand-red dark:text-dark-primary font-label text-label-sm"
                            >
                              โยกทั้งก้อนไป {newBookingMoveAdvice.singleFitNextSlot.pickupLabel} (เหลือ{' '}
                              {newBookingMoveAdvice.singleFitNextSlot.remainingKg.toLocaleString()} กก.)
                            </button>
                          )}

                        {/* Multi-shift split across consecutive days */}
                        {newBookingMoveAdvice.multiShiftSplitLegs.length > 1 &&
                          (Number(resKg) || 0) > newBookingMoveAdvice.sameDayCombinedKg && (
                            <button
                              type="button"
                              onClick={() => {
                                addMultiShiftReservation({
                                  customer: resCustomer.trim() || 'ลูกค้าใหม่',
                                  product: resProduct,
                                  price: effectiveResPriceValue,
                                  paid: resPaid,
                                  legs: newBookingMoveAdvice.multiShiftSplitLegs,
                                  note: `แบ่งส่งข้ามรอบตามสต็อกจริง (${newBookingMoveAdvice.multiShiftSplitLegs.map((l) => `${l.pickupLabel} ${l.kg}`).join(' + ')} กก.)`,
                                });
                                setResCustomer('');
                                setResKg('');
                                setResPaid(false);
                              }}
                              className="px-3 py-1.5 min-h-[36px] rounded-sm bg-emerald-700 text-white font-label text-label-sm text-left"
                            >
                              แบ่งจองข้ามรอบตามของจริง (
                              {newBookingMoveAdvice.multiShiftSplitLegs
                                .map((l) => `${l.pickupLabel} ${l.kg.toLocaleString()}`)
                                .join(' + ')}
                              )
                            </button>
                          )}
                      </div>
                    </div>
                  )}

                  {/* Add-to-bill / Multi-item draft preview & payment toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer select-none min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={resPaid}
                        onChange={(e) => setResPaid(e.target.checked)}
                        className="w-4 h-4 rounded-sm text-brand-red focus:ring-brand-red border-light-outline"
                      />
                      <span className="font-label text-label-sm">รับเงินมัดจำ/ชำระแล้ว</span>
                    </label>
                    <button
                      type="button"
                      disabled={isActiveReserveShiftClosed}
                      onClick={handleAddDraftItem}
                      className="min-h-[36px] px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-primary dark:text-dark-primary flex items-center gap-1 disabled:opacity-45"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        add_shopping_cart
                      </span>
                      <span>+ เพิ่มรายการลงบิล</span>
                    </button>
                  </div>

                  {draftItems.length > 0 && (
                    <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-brand-red/40 p-2.5 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-sm text-brand-red dark:text-dark-primary">
                          รายการในบิลนี้ ({draftItems.length} ชนิด)
                        </span>
                        <button
                          type="button"
                          onClick={() => setDraftItems([])}
                          className="font-label text-label-sm text-light-on-surface-variant hover:underline"
                        >
                          ล้างบิล
                        </button>
                      </div>
                      {draftItems.map((it, idx) => (
                        <div
                          key={`${it.product}-${idx}`}
                          className="flex items-center justify-between gap-2 text-body-md font-mono tabular-nums bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-2.5 py-1 rounded-sm"
                        >
                          <span className="font-body truncate">
                            {idx + 1}. {it.product} ({it.kg} กก. x {it.price} บ.)
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span>{(it.kg * it.price).toLocaleString()} บ.</span>
                            <button
                              type="button"
                              aria-label="ลบรายการ"
                              onClick={() =>
                                setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-light-error dark:text-dark-error"
                            >
                              <span className="material-symbols-outlined text-[16px]">close</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isActiveReserveShiftClosed}
                    onClick={handleSaveReservation}
                    className="min-h-[48px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {isBothPickupSlotsClosed
                      ? `วัน ${formatSaleDayDate(state.weekStartDate, selectedSaleDay)} หยุดขายทั้ง 2 รอบ`
                      : isActiveReserveShiftClosed
                        ? `รอบที่เลือกหยุด กรุณาเลือกอีกรอบ`
                        : draftItems.length > 0
                          ? `บันทึกทั้งบิล (${draftItems.length + ((Number(resKg) || 0) > 0 ? 1 : 0)} รายการ • ${effectiveResShiftCode === 'A' ? 'รอบเช้าวันนี้ 06:00–15:40' : 'รอบค่ำคืนนี้ 20:00–04:00'} ${formatSaleDayDate(state.weekStartDate, selectedSaleDay)})`
                          : `บันทึกการจอง (${effectiveResShiftCode === 'A' ? 'รอบเช้าวันนี้ 06:00–15:40' : 'รอบค่ำคืนนี้ 20:00–04:00'} • ${formatSaleDayDate(state.weekStartDate, selectedSaleDay)})`}
                  </button>
                </>
              ) : (
                <>
                  <div className="rounded-md bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container px-3 py-2 flex items-start gap-2">
                    <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
                      splitscreen
                    </span>
                    <span className="font-body text-label-sm">
                      ลูกค้าสั่งเหมารายสัปดาห์โดยไม่ระบุวัน (เช่น 20 ตัน) ระบบช่วยกระจายลงตาราง 14 กะให้อัตโนมัติ และปรับตัวเลขรายกะเองได้ก่อนบันทึก
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <input
                      type="text"
                      value={resCustomer}
                      onChange={(e) => setResCustomer(e.target.value)}
                      placeholder="ชื่อลูกค้า / บริษัท"
                      className="col-span-2 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                    />
                    <select
                      value={resProduct}
                      onChange={(e) => {
                        const p = e.target.value;
                        setResProduct(p);
                        if (resUseAnnouncedPrice) {
                          setResPrice(String(state.announcedPrices[p] || 60));
                        }
                        setCustomAllocations(null);
                      }}
                      className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                    >
                      {reconciliationRows.map((row) => (
                        <option key={row.product} value={row.product}>
                          {row.product} (สัปดาห์นี้ {row.sourceKg.toLocaleString()} กก.)
                        </option>
                      ))}
                    </select>
                    <div className="flex flex-col gap-1">
                      <input
                        type="number"
                        min={0}
                        disabled={resUseAnnouncedPrice}
                        value={resUseAnnouncedPrice ? String(currentResAnnounced) : resPrice}
                        onChange={(e) => {
                          setResUseAnnouncedPrice(false);
                          setResPrice(e.target.value);
                        }}
                        placeholder={`ประกาศ ${currentResAnnounced} บ.`}
                        className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums disabled:opacity-75"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = !resUseAnnouncedPrice;
                          setResUseAnnouncedPrice(next);
                          if (next) setResPrice(String(currentResAnnounced));
                        }}
                        className={`px-2 py-0.5 rounded-sm font-label text-[11px] text-left transition-colors ${
                          resUseAnnouncedPrice
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant'
                        }`}
                      >
                        {resUseAnnouncedPrice
                          ? `✓ ราคาตามประกาศ (${currentResAnnounced} บ.)`
                          : `ใช้ราคาตามประกาศ (${currentResAnnounced} บ.)`}
                      </button>
                    </div>

                    {/* Quantity + Ton/Kg Switch */}
                    <div className="col-span-2 flex gap-2">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={bulkQtyInput}
                        onChange={(e) => {
                          setBulkQtyInput(e.target.value);
                          setCustomAllocations(null);
                        }}
                        placeholder={bulkUnit === 'ton' ? 'จำนวน (ตัน)' : 'จำนวน (กก.)'}
                        className="flex-1 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                      />
                      <div className="grid grid-cols-2 p-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (bulkUnit === 'kg') {
                              setBulkQtyInput(String((Number(bulkQtyInput) || 0) / 1000));
                              setBulkUnit('ton');
                              setCustomAllocations(null);
                            }
                          }}
                          className={`px-3 min-h-[36px] rounded-sm font-label text-label-sm ${
                            bulkUnit === 'ton'
                              ? 'bg-brand-red text-light-on-primary-container'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          ตัน
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (bulkUnit === 'ton') {
                              setBulkQtyInput(String(Math.round((Number(bulkQtyInput) || 0) * 1000)));
                              setBulkUnit('kg');
                              setCustomAllocations(null);
                            }
                          }}
                          className={`px-3 min-h-[36px] rounded-sm font-label text-label-sm ${
                            bulkUnit === 'kg'
                              ? 'bg-brand-red text-light-on-primary-container'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          กก.
                        </button>
                      </div>
                    </div>

                    {/* Strategy Selector */}
                    <select
                      value={bulkStrategy}
                      onChange={(e) => {
                        setBulkStrategy(e.target.value as WeeklyAllocationStrategy);
                        setCustomAllocations(null);
                      }}
                      className="col-span-2 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                    >
                      <option value="capacity">สูตรกระจาย: ตามสต็อกเหลือจริงของแต่ละกะ</option>
                      <option value="even-14">สูตรกระจาย: เฉลี่ยเท่ากันทั้ง 14 กะ (7 วัน)</option>
                      <option value="even-A">สูตรกระจาย: เฉลี่ยเฉพาะ กะ A (รับรอบเช้า 06:00–15:40)</option>
                      <option value="even-B">สูตรกระจาย: เฉลี่ยเฉพาะ กะ B (รับรอบค่ำ 20:00–04:00)</option>
                    </select>
                  </div>

                  {/* Capacity Check Alert */}
                  <div
                    className={`rounded-md px-3 py-2 flex items-start gap-2 ${
                      openTargetShiftsCount === 0
                        ? 'bg-light-error-container text-light-on-error-container'
                        : allocatedSumKg > weeklyAvailableForProduct
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-success-container text-on-success-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
                      {openTargetShiftsCount === 0
                        ? 'event_busy'
                        : allocatedSumKg > weeklyAvailableForProduct
                          ? 'warning'
                          : 'check_circle'}
                    </span>
                    <div className="font-label text-label-sm tabular-nums">
                      <div>
                        ยอดกระจายรวม {allocatedSumKg.toLocaleString()} กก. (
                        {(allocatedSumKg / 1000).toFixed(2)} ตัน) • สต็อกผลิตเหลือทั้งสัปดาห์{' '}
                        {weeklyAvailableForProduct.toLocaleString()} กก.
                      </div>
                      {closedShiftsCount > 0 && (
                        <div className="mt-0.5">
                          ข้าม {closedShiftsCount} กะที่ปิดวันหยุดอัตโนมัติ (กระจายลง {openTargetShiftsCount}{' '}
                          กะที่เปิดขาย)
                        </div>
                      )}
                      {openTargetShiftsCount > 0 && allocatedSumKg > weeklyAvailableForProduct && (
                        <div className="mt-0.5">
                          เกินกำลังผลิตสัปดาห์นี้ {(allocatedSumKg - weeklyAvailableForProduct).toLocaleString()} กก. — ระบบลงยอดให้ครบและแจ้งขาดในตารางคอมพ์เพื่อเพิ่มรอบเชือด/รับเข้า
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Toggle / Editable 14-Shift Preview */}
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setShowAllocationGrid((v) => !v)}
                      className="font-label text-label-sm text-light-primary dark:text-dark-primary underline"
                    >
                      {showAllocationGrid ? 'ซ่อนตารางปรับยอดรายกะ' : 'แสดง/ปรับยอดรายกะ (14 กะ)'}
                    </button>
                    {customAllocations && (
                      <button
                        type="button"
                        onClick={() => setCustomAllocations(null)}
                        className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                        รีเซ็ตตามสูตร
                      </button>
                    )}
                  </div>

                  {showAllocationGrid && (
                    <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto p-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                      {SHIFTS_14.map((shift) => {
                        const isClosed = !!state.closedShifts?.[shift.id];
                        return (
                          <label
                            key={shift.id}
                            className={`flex items-center justify-between gap-2 px-2 py-1 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high ${
                              isClosed ? 'opacity-50' : ''
                            }`}
                          >
                            <span className="font-label text-label-sm truncate flex flex-col">
                              <span className={isClosed ? 'line-through' : ''}>
                                กะ {shift.shift} {formatShiftProdDate(state.weekStartDate, shift.id, shift.shift, shift.shortLabel)}
                              </span>
                              <span className="text-[10px] opacity-80">
                                {getCustomerPickupWindow(shift.shift).periodLabel} {formatSaleDayDate(state.weekStartDate, shift.saleDayIndex)}
                              </span>
                              {isClosed && (
                                <span className="text-[10px] text-light-error dark:text-dark-error">
                                  ปิด
                                </span>
                              )}
                            </span>
                            <input
                              type="number"
                              min={0}
                              disabled={isClosed}
                              value={isClosed ? 0 : (activeAllocations[shift.id] ?? 0)}
                              onChange={(e) => {
                                const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                                setCustomAllocations({
                                  ...activeAllocations,
                                  [shift.id]: val,
                                });
                              }}
                              className="w-20 text-right rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-1.5 py-0.5 font-mono text-label-sm tabular-nums disabled:cursor-not-allowed"
                            />
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={allocatedSumKg <= 0}
                    onClick={handleSaveWeeklyBulk}
                    className="min-h-[48px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    บันทึกและกระจายยอด ({allocatedSumKg.toLocaleString()} กก.)
                  </button>
                </>
              )}
            </article>
            )}

            {/* Customer Confirmation Summary Quick Bar */}
            {reserveMode !== 'queue' && customerList.length > 0 && (
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-label text-label-sm font-semibold block">
                    สรุปยอดยืนยันส่งลูกค้า ({customerList.length} ราย)
                  </span>
                  <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ดูรวมทั้งสัปดาห์ + แยกรายวัน/เวลารับของ เพื่อส่ง LINE หรือเปิดลิงก์ยืนยัน
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={activeDocsCustomer}
                    onChange={(e) => setSelectedConfirmCustomer(e.target.value)}
                    className="min-h-[38px] px-2.5 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm"
                  >
                    {customerList.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedConfirmCustomer(activeDocsCustomer);
                      setScreen('customer-confirm');
                    }}
                    className="min-h-[38px] px-3 rounded-md bg-brand-red text-light-on-primary-container font-label text-label-sm flex items-center gap-1 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      fact_check
                    </span>
                    <span>ดูใบสรุปคอนเฟิร์ม</span>
                  </button>
                </div>
              </div>
            )}

            {/* Shift Filter Buttons & Scheduled Reservation List */}
            {reserveMode !== 'queue' && (
            <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="กรองตามกะ">
              {[
                { key: 'all' as const, label: 'ทั้งหมด' },
                {
                  key: 'saleday' as const,
                  label: `วัน ${formatSaleDayDate(state.weekStartDate, selectedSaleDay)}`,
                },
                { key: 'unpaid-b' as const, label: 'ค้างชำระ' },
                { key: 'กะ A' as const, label: 'กะ A (รอบเช้า 06:00–15:40)' },
                { key: 'กะ B' as const, label: 'กะ B (รอบค่ำ 20:00–04:00)' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setResFilter(f.key)}
                  className={`px-3 py-1.5 min-h-[38px] rounded-full font-label text-label-sm whitespace-nowrap transition-colors duration-state-change ${
                    resFilter === f.key
                      ? 'bg-brand-red text-light-on-primary-container'
                      : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Reservation List (Grouped Weekly Bulk Orders + Individual Reservations) */}
            <div className="flex flex-col gap-gutter-sm">
              {(() => {
                const seenBatches = new Set<string>();
                const groupedBatches: Record<string, ReservationItem[]> = {};
                filteredReservations.forEach((r) => {
                  if (r.batchId) {
                    if (!groupedBatches[r.batchId]) groupedBatches[r.batchId] = [];
                    groupedBatches[r.batchId].push(r);
                  }
                });

                return filteredReservations.map((item) => {
                  if (item.batchId) {
                    if (seenBatches.has(item.batchId)) return null;
                    seenBatches.add(item.batchId);
                    const batchItems = groupedBatches[item.batchId];
                    const totalBatchKg = batchItems.reduce((s, r) => s + r.kg, 0);
                    const isExpanded = !!expandedBatchIds[item.batchId];
                    const statusBadgeStyle =
                      item.status === 'คอนเฟิร์ม'
                        ? 'bg-success-container text-on-success-container'
                        : item.status === 'ยกเลิก'
                          ? 'bg-light-error-container text-light-on-error-container'
                          : 'bg-warning-container text-on-warning-container';

                    return (
                      <article
                        key={item.batchId}
                        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-light-tertiary-container dark:border-dark-tertiary-container p-gutter-md flex flex-col gap-gutter-sm"
                      >
                        <div className="flex items-start justify-between gap-gutter-sm">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="font-title text-title-md">{item.customer}</h4>
                              <span className="px-2 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-sm whitespace-nowrap">
                                เหมาสัปดาห์ ({batchItems.length} กะ)
                              </span>
                            </div>
                            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              {item.product} รวม {totalBatchKg.toLocaleString()} กก. ({(totalBatchKg / 1000).toFixed(2)} ตัน) @ {item.price} บ.
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${statusBadgeStyle}`}
                          >
                            {item.status}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedBatchIds((prev) => ({
                              ...prev,
                              [item.batchId!]: !prev[item.batchId!],
                            }))
                          }
                          className="text-left font-label text-label-sm text-light-primary dark:text-dark-primary flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            {isExpanded ? 'expand_less' : 'expand_more'}
                          </span>
                          <span>
                            {isExpanded
                              ? 'ซ่อนรายละเอียดที่กระจายรายกะ'
                              : `ดูรายละเอียดที่กระจายลง ${batchItems.length} กะ`}
                          </span>
                        </button>

                        {isExpanded && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 font-mono text-label-sm tabular-nums">
                            {batchItems.map((sub) => (
                              <div
                                key={sub.id}
                                className="flex justify-between gap-2 px-2 py-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container"
                              >
                                <span className="font-body truncate">
                                  {formatTeamShiftBadge(
                                    sub.shiftId,
                                    sub.shiftCode,
                                    sub.shiftLabel,
                                    state.weekStartDate
                                  )}
                                </span>
                                <span className="shrink-0">{sub.kg.toLocaleString()} กก.</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedConfirmCustomer(item.customer.trim());
                              setScreen('customer-confirm');
                            }}
                            className="px-3 py-1.5 min-h-[36px] rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              fact_check
                            </span>
                            <span>ส่งสรุป/คอนเฟิร์ม</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setBatchReservationStatus(item.batchId!, 'คอนเฟิร์ม')}
                            className="px-3 py-1.5 min-h-[36px] rounded-sm bg-success-container text-on-success-container font-label text-label-sm"
                          >
                            คอนเฟิร์มทั้งสัปดาห์
                          </button>
                          <button
                            type="button"
                            onClick={() => setBatchReservationStatus(item.batchId!, 'ยกเลิก')}
                            className="px-3 py-1.5 min-h-[36px] rounded-sm bg-light-error-container text-light-on-error-container font-label text-label-sm"
                          >
                            ยกเลิกคืนยอด
                          </button>
                        </div>
                      </article>
                    );
                  }

                  const statusBadgeStyle =
                    item.status === 'คอนเฟิร์ม'
                      ? 'bg-success-container text-on-success-container'
                      : item.status === 'ยกเลิก'
                        ? 'bg-light-error-container text-light-on-error-container'
                        : 'bg-warning-container text-on-warning-container';

                  const isEditingThis = editingResId === item.id;

                  return (
                    <article
                      key={item.id}
                      className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
                    >
                      <div className="flex items-start justify-between gap-gutter-sm">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="font-title text-title-md">{item.customer}</h4>
                            {item.status !== 'ยกเลิก' && (
                              <span
                                className={`px-2 py-0.5 rounded-full font-label text-[11px] whitespace-nowrap ${
                                  item.paid
                                    ? 'bg-success-container text-on-success-container'
                                    : item.shiftCode === 'A'
                                      ? 'bg-light-error-container text-light-on-error-container'
                                      : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                }`}
                              >
                                {item.paid
                                  ? 'รับเงินแล้ว'
                                  : item.shiftCode === 'A'
                                    ? 'ยังไม่จ่าย • ก่อน 16:00'
                                    : 'ยังไม่จ่าย'}
                              </span>
                            )}
                          </div>
                          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {formatTeamShiftBadge(
                              item.shiftId,
                              item.shiftCode,
                              item.shiftLabel,
                              state.weekStartDate
                            )}{' '}
                            • {item.product} {item.kg.toLocaleString()} กก. @ {item.price} บ. (
                            {(item.kg * item.price).toLocaleString()} บ.)
                          </p>
                          {item.changedNote && (
                            <p className="font-label text-label-sm text-warning dark:text-warning-container mt-0.5">
                              {item.changedNote}
                            </p>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${statusBadgeStyle}`}
                        >
                          {item.status}
                        </span>
                      </div>

                      {isEditingThis && (
                        <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-2.5 flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1 font-label text-label-sm">
                            <span>กก.:</span>
                            <input
                              type="number"
                              min={1}
                              value={editKg}
                              onChange={(e) => setEditKg(e.target.value)}
                              className="w-20 min-h-[36px] px-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-mono tabular-nums text-right"
                            />
                          </label>
                          <label className="flex items-center gap-1 font-label text-label-sm">
                            <span>ราคา:</span>
                            <input
                              type="number"
                              min={1}
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              className="w-20 min-h-[36px] px-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-mono tabular-nums text-right"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const p =
                                state.announcedPrices[item.product] ||
                                state.announcedPrices[normalizeProductBaseName(item.product)] ||
                                60;
                              setEditPrice(String(p));
                            }}
                            className="px-2 min-h-[32px] rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-light-primary dark:text-dark-primary"
                          >
                            ราคาประกาศ (
                            {state.announcedPrices[item.product] ||
                              state.announcedPrices[normalizeProductBaseName(item.product)] ||
                              60}{' '}
                            บ.)
                          </button>
                          <div className="flex items-center gap-1.5 ml-auto">
                            <button
                              type="button"
                              onClick={() => {
                                updateReservationDetails(
                                  item.id,
                                  Number(editKg) || item.kg,
                                  Number(editPrice) || item.price
                                );
                                setEditingResId(null);
                              }}
                              className="px-3 min-h-[36px] rounded-sm bg-brand-red text-light-on-primary-container font-label text-label-sm"
                            >
                              บันทึกแก้ไข
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingResId(null)}
                              className="px-2.5 min-h-[36px] rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        </div>
                      )}

                      {movingResId === item.id && item.status !== 'ยกเลิก' && (() => {
                        const resAdvice = buildShiftMoveRecommendation({
                          slotsChronological: getChronologicalSlotsForProduct(item.product),
                          currentShiftId: item.shiftId || '1-A',
                          neededKg: item.kg,
                          existingReservationKgInCurrentShift: item.kg,
                        });
                        return (
                          <div className="rounded-md bg-warning-container/70 dark:bg-dark-surface-container border border-brand-red/50 p-3 flex flex-col gap-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="font-label text-label-sm font-semibold block">
                                  ตัวช่วยโยก / แบ่งรอบรับของ ({item.product} {item.kg.toLocaleString()} กก.)
                                </span>
                                <span className="font-body text-[12px] block">
                                  {resAdvice.headline}
                                </span>
                                <span className="font-body text-[12px] opacity-85 block">
                                  {resAdvice.detail}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setMovingResId(null)}
                                className="px-2 py-0.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-label text-[11px]"
                              >
                                ปิด
                              </button>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {resAdvice.tonightBSlot &&
                                resAdvice.tonightBSlot.remainingKg > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      moveOrSplitReservation(item.id, [
                                        { shiftId: resAdvice.tonightBSlot!.shift.id, kg: item.kg },
                                      ]);
                                      setMovingResId(null);
                                    }}
                                    className="px-2.5 py-1.5 min-h-[34px] rounded-sm bg-brand-red text-light-on-primary-container font-label text-[11px]"
                                  >
                                    โยกไป กะ B คืนนี้ 20:00–04:00 (เหลือ{' '}
                                    {resAdvice.tonightBSlot.remainingKg.toLocaleString()} กก.)
                                  </button>
                                )}

                              {resAdvice.nextMorningSlot &&
                                resAdvice.nextMorningSlot.remainingKg > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      moveOrSplitReservation(item.id, [
                                        { shiftId: resAdvice.nextMorningSlot!.shift.id, kg: item.kg },
                                      ]);
                                      setMovingResId(null);
                                    }}
                                    className="px-2.5 py-1.5 min-h-[34px] rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-brand-red text-brand-red dark:text-dark-primary font-label text-[11px]"
                                  >
                                    โยกไป เช้าวันถัดไป ({resAdvice.nextMorningSlot.pickupLabel} • เหลือ{' '}
                                    {resAdvice.nextMorningSlot.remainingKg.toLocaleString()} กก.)
                                  </button>
                                )}

                              {resAdvice.canFulfillSameDaySingle &&
                                resAdvice.sameDayOtherSlot &&
                                resAdvice.sameDayOtherSlot.shift.id !==
                                  resAdvice.tonightBSlot?.shift.id && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      moveOrSplitReservation(item.id, [
                                        { shiftId: resAdvice.sameDayOtherSlot!.shift.id, kg: item.kg },
                                      ]);
                                      setMovingResId(null);
                                    }}
                                    className="px-2.5 py-1.5 min-h-[34px] rounded-sm bg-brand-red text-light-on-primary-container font-label text-[11px]"
                                  >
                                    โยกทั้งก้อนไป {resAdvice.sameDayOtherSlot.pickupLabel} (เหลือ{' '}
                                    {resAdvice.sameDayOtherSlot.remainingKg.toLocaleString()} กก.)
                                  </button>
                                )}

                              {resAdvice.sameDaySplitLegs &&
                                resAdvice.sameDayCombinedKg >= item.kg && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      moveOrSplitReservation(item.id, resAdvice.sameDaySplitLegs!);
                                      setMovingResId(null);
                                    }}
                                    className="px-2.5 py-1.5 min-h-[34px] rounded-sm bg-emerald-700 text-white font-label text-[11px]"
                                  >
                                    แบ่ง เช้านี้ + ค่ำคืนนี้ (
                                    {resAdvice.sameDaySplitLegs
                                      .map((l) => `${l.kg.toLocaleString()} กก.`)
                                      .join(' + ')}
                                    )
                                  </button>
                                )}

                              {resAdvice.singleFitNextSlot &&
                                resAdvice.singleFitNextSlot.shift.id !==
                                  resAdvice.tonightBSlot?.shift.id &&
                                resAdvice.singleFitNextSlot.shift.id !==
                                  resAdvice.nextMorningSlot?.shift.id && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      moveOrSplitReservation(item.id, [
                                        {
                                          shiftId: resAdvice.singleFitNextSlot!.shift.id,
                                          kg: item.kg,
                                        },
                                      ]);
                                      setMovingResId(null);
                                    }}
                                    className="px-2.5 py-1.5 min-h-[34px] rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-brand-red text-brand-red dark:text-dark-primary font-label text-[11px]"
                                  >
                                    โยกทั้งก้อนไป {resAdvice.singleFitNextSlot.pickupLabel} (เหลือ{' '}
                                    {resAdvice.singleFitNextSlot.remainingKg.toLocaleString()} กก.)
                                  </button>
                                )}

                              {resAdvice.multiShiftSplitLegs.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    moveOrSplitReservation(item.id, resAdvice.multiShiftSplitLegs);
                                    setMovingResId(null);
                                  }}
                                  className="px-2.5 py-1.5 min-h-[34px] rounded-sm bg-emerald-700 text-white font-label text-[11px] text-left"
                                >
                                  แบ่งส่งอัตโนมัติ (
                                  {resAdvice.multiShiftSplitLegs
                                    .map((l) => `${l.pickupLabel} ${l.kg.toLocaleString()}`)
                                    .join(' + ')}
                                  )
                                </button>
                              )}
                            </div>

                            {resAdvice.openSlotsWithStock.length > 0 && (
                              <div className="pt-1 border-t border-light-outline-variant/40 flex flex-wrap gap-1.5">
                                <span className="font-label text-[11px] opacity-80 w-full">
                                  หรือเลือกโยกทั้งก้อนไปรอบที่มีของเหลือ:
                                </span>
                                {resAdvice.openSlotsWithStock.slice(0, 6).map((slot) => (
                                  <button
                                    key={slot.shift.id}
                                    type="button"
                                    onClick={() => {
                                      moveOrSplitReservation(item.id, [
                                        { shiftId: slot.shift.id, kg: item.kg },
                                      ]);
                                      setMovingResId(null);
                                    }}
                                    className="px-2 py-1 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant font-label text-[11px]"
                                  >
                                    {slot.pickupLabel} (เหลือ {slot.remainingKg.toLocaleString()})
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {item.status !== 'ยกเลิก' && (
                        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                          <button
                            type="button"
                            onClick={() =>
                              setMovingResId((prev) => (prev === item.id ? null : item.id))
                            }
                            className={`px-3 py-1.5 min-h-[36px] rounded-sm font-label text-label-sm flex items-center gap-1 ${
                              movingResId === item.id
                                ? 'bg-brand-red text-light-on-primary-container'
                                : 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              swap_horiz
                            </span>
                            <span>โยก/แบ่งรอบ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedConfirmCustomer(item.customer.trim());
                              setScreen('customer-confirm');
                            }}
                            className="px-3 py-1.5 min-h-[36px] rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              fact_check
                            </span>
                            <span>ส่งสรุป</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleReservationPaid(item.id)}
                            className={`px-3 py-1.5 min-h-[36px] rounded-sm font-label text-label-sm ${
                              item.paid
                                ? 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {item.paid ? 'รับเงินแล้ว ✓' : 'รับเงินแล้ว'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingResId(item.id);
                              setEditKg(String(item.kg));
                              setEditPrice(String(item.price));
                            }}
                            className="px-3 py-1.5 min-h-[36px] rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm"
                          >
                            แก้ไข กก./ราคา
                          </button>
                          {item.status !== 'คอนเฟิร์ม' && (
                            <button
                              type="button"
                              onClick={() => setReservationStatus(item.id, 'คอนเฟิร์ม')}
                              className="px-3 py-1.5 min-h-[36px] rounded-sm bg-success-container text-on-success-container font-label text-label-sm"
                            >
                              คอนเฟิร์ม
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReservationStatus(item.id, 'ยกเลิก')}
                            className="px-3 py-1.5 min-h-[36px] rounded-sm bg-light-error-container text-light-on-error-container font-label text-label-sm"
                          >
                            ยกเลิกคืนยอด
                          </button>
                        </div>
                      )}
                    </article>
                  );
                });
              })()}
            </div>
            </>
            )}
          </section>
        )}

        {/* TAB 4: ตรวจ/ย้าย */}
        {preorderTab === 'audit' && (
          <section aria-labelledby="tab-audit" className="flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              ตรวจยอด &amp; ย้ายข้ามกะ
            </h2>

            {!saleDayInfo.isSaleDayClosed &&
              saleDayInfo.prevBShiftStock.totalReservedKg > 0 &&
              saleDayInfo.prevBShiftStock.totalSourceKg <= 0 &&
              saleDayInfo.morningPoolStock.totalRemainingKg > 0 && (
                <article className="rounded-lg bg-warning-container text-on-warning-container border-2 border-brand-red p-gutter-md flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-title text-title-md">
                      พบยอดจองวัน {formatSaleDayDate(state.weekStartDate, selectedSaleDay)} ค้างอยู่บนกะ B คืนก่อน (ที่ไม่ได้ผลิต)
                    </h3>
                    <p className="font-body text-label-sm opacity-90">
                      รอบเช้าวันนี้มีของเหลือ {saleDayInfo.morningPoolStock.totalRemainingKg.toLocaleString()} กก. — กดเพื่อรวมยอดจองเข้ากองเช้าวันนี้ได้เลย
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      rebalanceSaleDayToActiveShift(selectedSaleDay, saleDayInfo.currAShift.id)
                    }
                    className="px-3 py-2 min-h-[40px] rounded-md bg-brand-red text-light-on-primary-container font-label text-label-sm whitespace-nowrap shrink-0"
                  >
                    รวมยอดเข้ากองเช้าวันนี้
                  </button>
                </article>
              )}

            {weeklyDeficitItems.length > 0 && (
              <article
                role="alert"
                className="rounded-lg bg-light-error-container dark:bg-dark-error-container border-2 border-light-error dark:border-dark-error p-gutter-md flex flex-col gap-2"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-light-error dark:text-dark-error">
                    warning
                  </span>
                  <h3 className="font-title text-title-md text-light-on-error-container dark:text-dark-on-error-container">
                    พบจุดที่ยอดติดลบในสัปดาห์ ({weeklyDeficitItems.length} รายการ)
                  </h3>
                </div>
                <div className="flex flex-col gap-1.5">
                  {weeklyDeficitItems.map((def) => (
                    <div
                      key={def.key}
                      className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container"
                    >
                      <span className="font-mono text-label-sm text-light-error dark:text-dark-error tabular-nums">
                        {def.label}: {def.signedRemainingKg.toLocaleString()} กก.
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSaleDay(def.dayIndex);
                            setResFilter('saleday');
                            setReserveMode('single');
                            setPreorderTab('reserve');
                          }}
                          className="px-2.5 py-1 rounded-sm bg-light-tertiary-container text-light-on-tertiary-container font-label text-[11px]"
                        >
                          โยกยอดจองวันนั้น
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSaleDay(def.dayIndex);
                            setPreorderTab('prod');
                          }}
                          className="px-2.5 py-1 rounded-sm bg-brand-red text-light-on-primary font-label text-[11px]"
                        >
                          เติมยอดผลิต
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setToShiftId(def.suggestedToShiftId);
                            setTransferProd(def.product);
                            setTransferKg(String(Math.abs(def.signedRemainingKg)));
                          }}
                          className="px-2.5 py-1 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px]"
                        >
                          เตรียมย้ายเข้ากะนี้
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            )}

            {/* Full-Day Sales Summary Card for Selected Day */}
            <article className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-title text-title-md">
                  สรุปวันขาย {formatSaleDayDate(state.weekStartDate, selectedSaleDay)} (รอบเช้า 06:00–15:40: กะ B คืน{formatShiftProdDate(state.weekStartDate, saleDayInfo.prevBShift.id, 'B', saleDayInfo.prevBShift.shortLabel)} เหลือ + กะ A เช้า{formatShiftProdDate(state.weekStartDate, saleDayInfo.currAShift.id, 'A', saleDayInfo.currAShift.shortLabel)} • รอบค่ำ 20:00–04:00: กะ B คืนนี้)
                </span>
                <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary tabular-nums">
                  ยอดขายรอบเช้า {saleDayInfo.totalReservedBaht.toLocaleString()} บ. (จ่ายแล้ว {saleDayInfo.paidReservedBaht.toLocaleString()} / ค้าง {saleDayInfo.unpaidReservedBaht.toLocaleString()})
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-label-sm tabular-nums">
                <div>
                  <span className="block opacity-75">กองรวมเช้า</span>
                  {saleDayInfo.morningPoolStock.totalSourceKg.toLocaleString()} กก.
                </div>
                <div>
                  <span className="block opacity-75">หักช่องทาง</span>
                  {saleDayInfo.totalDeductedKg.toLocaleString()} กก.
                </div>
                <div>
                  <span className="block opacity-75">จองรอบเช้า</span>
                  {saleDayInfo.morningPoolStock.totalReservedKg.toLocaleString()} กก.
                </div>
                <div>
                  <span className="block opacity-75">เหลือ/ขาดรอบเช้า</span>
                  <span
                    className={
                      saleDayInfo.morningPoolStock.totalSignedRemainingKg < 0
                        ? 'text-light-error dark:text-dark-error font-semibold'
                        : 'text-success dark:text-success-container'
                    }
                  >
                    {saleDayInfo.morningPoolStock.totalSignedRemainingKg.toLocaleString()} กก.
                  </span>
                </div>
                <div>
                  <span className="block opacity-75">ค่ำคืนนี้ (กะ B)</span>
                  <span
                    className={
                      saleDayInfo.tonightBShiftStock.totalSignedRemainingKg < 0
                        ? 'text-light-error dark:text-dark-error font-semibold'
                        : 'text-light-on-surface dark:text-dark-on-surface'
                    }
                  >
                    {saleDayInfo.tonightBShiftStock.totalSourceKg.toLocaleString()} − {saleDayInfo.tonightBShiftStock.totalReservedKg.toLocaleString()} = {saleDayInfo.tonightBShiftStock.totalSignedRemainingKg.toLocaleString()} กก.
                  </span>
                </div>
              </div>
            </article>

            {/* Reconciliation Table */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-title text-title-md">ต้นทาง = หัก + จอง + เหลือ</h3>
                <div className="grid grid-cols-2 p-0.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high gap-0.5">
                  <button
                    type="button"
                    onClick={() => setAuditScope('saleday')}
                    className={`px-2.5 py-1 rounded-sm font-label text-label-sm ${
                      auditScope === 'saleday'
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    วันขาย {formatSaleDayDate(state.weekStartDate, selectedSaleDay)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuditScope('weekly')}
                    className={`px-2.5 py-1 rounded-sm font-label text-label-sm ${
                      auditScope === 'weekly'
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    ทั้งสัปดาห์ 14 กะ
                  </button>
                </div>
              </div>
              {auditScope === 'saleday' && (
                <div className="grid grid-cols-7 gap-1">
                  {SALE_DAY_ORDER.map((idx) => {
                    const label = DAYS_SHORT[idx];
                    const dateText = formatSaleDayNumMonth(state.weekStartDate, idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedSaleDay(idx)}
                        className={`min-h-[44px] px-0.5 py-1 rounded-sm font-label text-label-sm flex flex-col items-center justify-center ${
                          selectedSaleDay === idx
                            ? 'bg-brand-red text-light-on-primary-container'
                            : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        <span className="leading-tight">{label}</span>
                        <span className="text-[9px] leading-tight opacity-85 whitespace-nowrap">
                          {dateText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <th className="py-2">สินค้า</th>
                      <th className="py-2 text-right">ต้นทาง</th>
                      <th className="py-2 text-right">หัก</th>
                      <th className="py-2 text-right">จอง</th>
                      <th className="py-2 text-right">เหลือ</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-mono-md tabular-nums divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {reconciliationRows.map((row) => {
                      const saleRow = saleDayInfo.rows.find((sr) => sr.product === row.product);
                      const src = auditScope === 'saleday' ? (saleRow?.sourceKg ?? 0) : row.sourceKg;
                      const ded = auditScope === 'saleday' ? (saleRow?.deductedKg ?? 0) : row.deductedKg;
                      const res = auditScope === 'saleday' ? (saleRow?.reservedKg ?? 0) : row.reservedKg;
                      const remSigned = src - ded - res;
                      return (
                        <tr key={row.product}>
                          <td className="py-2 font-body">{row.product}</td>
                          <td className="py-2 text-right">{src.toLocaleString()}</td>
                          <td className="py-2 text-right">{ded.toLocaleString()}</td>
                          <td className="py-2 text-right">{res.toLocaleString()}</td>
                          <td
                            className={`py-2 text-right ${
                              remSigned < 0
                                ? 'text-light-error dark:text-dark-error font-semibold'
                                : remSigned <= 45
                                  ? 'text-warning dark:text-warning-container'
                                  : 'text-success dark:text-success-container'
                            }`}
                          >
                            {remSigned.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </article>

            {/* One-way Shift/Day Transfer */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <h3 className="font-title text-title-md">ย้ายยอดข้ามกะ/ข้ามวัน (ย้ายแล้วไม่คืน)</h3>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <select
                  value={fromShiftId}
                  onChange={(e) => setFromShiftId(e.target.value)}
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                >
                  {SHIFTS_14.map((s) => (
                    <option key={s.id} value={s.id}>
                      จาก: {formatTeamShiftBadge(s.id, s.shift, s.shortLabel, state.weekStartDate)}
                      {state.closedShifts?.[s.id] ? ' (หยุด/ปิด)' : ''}
                    </option>
                  ))}
                </select>
                <select
                  value={toShiftId}
                  onChange={(e) => setToShiftId(e.target.value)}
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                >
                  {SHIFTS_14.map((s) => (
                    <option key={s.id} value={s.id}>
                      ไป: {formatTeamShiftBadge(s.id, s.shift, s.shortLabel, state.weekStartDate)}
                      {state.closedShifts?.[s.id] ? ' (หยุด/ปิด)' : ''}
                    </option>
                  ))}
                </select>
                <select
                  value={transferProd}
                  onChange={(e) => setTransferProd(e.target.value)}
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                >
                  {state.products.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={transferKg}
                  onChange={(e) => setTransferKg(e.target.value)}
                  placeholder="กก. ที่ย้าย"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={handleTransfer}
                className="min-h-[44px] rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-lg border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red transition-colors duration-state-change"
              >
                ยืนยันการย้ายยอด
              </button>
            </article>

            {/* Audit Log + Backup/Restore */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <h3 className="font-title text-title-md">ประวัติย้อนกลับ &amp; สำรองข้อมูล</h3>
              <div className="flex flex-col gap-2 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-h-48 overflow-y-auto">
                {state.auditLogs.map((log) => (
                  <p key={log.id} className="tabular-nums">
                    • {log.time} {log.message}
                  </p>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-gutter-sm pt-2">
                <button
                  type="button"
                  onClick={handleBackupDownload}
                  className="min-h-[44px] rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg"
                >
                  สำรองข้อมูล
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="min-h-[44px] rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg"
                >
                  กู้คืนข้อมูล
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleRestoreFile}
                  className="hidden"
                />
              </div>
            </article>
          </section>
        )}

        {/* TAB 5: เอกสาร */}
        {preorderTab === 'docs' && (
          <section aria-labelledby="tab-docs" className="flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              สรุปส่งลูกค้า &amp; ขออนุมัติ
            </h2>

            {/* 4 Customer Export Formats */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-title text-title-md">สรุปส่งลูกค้า (4 รูปแบบ)</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm whitespace-nowrap shrink-0 tabular-nums">
                  {activeDocsItems.reduce((s, r) => s + r.kg, 0).toLocaleString()} กก. •{' '}
                  {activeDocsItems
                    .reduce((s, r) => s + r.kg * r.price, 0)
                    .toLocaleString()}{' '}
                  บ.
                </span>
              </div>

              {/* Dynamic Customer Selector */}
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  เลือกลูกค้าที่จะส่งใบสรุป / การ์ด LINE
                </label>
                {customerList.length > 0 ? (
                  <select
                    value={activeDocsCustomer}
                    onChange={(e) => {
                      setSelectedConfirmCustomer(e.target.value);
                      setCopiedTextPreview(null);
                    }}
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  >
                    {customerList.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center">
                    ยังไม่มีรายการจองลูกค้าในสัปดาห์นี้
                  </div>
                )}
              </div>

              {/* Dynamic Live Preview of Customer Weekly + Daily Schedule */}
              {activeDocsCustomer && activeDocsItems.length > 0 && (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-label text-label-sm font-semibold">
                      สรุปรวมสัปดาห์นี้ ({activeDocsDailyRows.length} รอบรับของ)
                    </span>
                    <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      อัปเดตอัตโนมัติจากยอดจอง
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeDocsWeeklySummary.map((p) => (
                      <span
                        key={p.product}
                        className="px-2 py-0.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px] tabular-nums"
                      >
                        {p.product}: {p.totalKg.toLocaleString()} กก. ({p.totalBaht.toLocaleString()} บ.)
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  disabled={!activeDocsCustomer}
                  onClick={handleCopySummaryText}
                  className="min-h-[48px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center gap-2 font-label text-label-lg hover:border-brand-red transition-colors duration-state-change disabled:opacity-45"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    content_copy
                  </span>
                  <span>คัดลอกข้อความ</span>
                </button>
                <button
                  type="button"
                  disabled={!activeDocsCustomer}
                  onClick={() => {
                    setSelectedConfirmCustomer(activeDocsCustomer);
                    setScreen('customer-confirm');
                  }}
                  className="min-h-[48px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center gap-2 font-label text-label-lg hover:border-brand-red transition-colors duration-state-change disabled:opacity-45"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    image
                  </span>
                  <span>รูปภาพ (LINE)</span>
                </button>
                <button
                  type="button"
                  disabled={!activeDocsCustomer}
                  onClick={() => {
                    setSelectedConfirmCustomer(activeDocsCustomer);
                    setScreen('customer-confirm');
                  }}
                  className="min-h-[48px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center gap-2 font-label text-label-lg hover:border-brand-red transition-colors duration-state-change disabled:opacity-45"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    link
                  </span>
                  <span>เปิดลิงก์ยืนยัน</span>
                </button>
                <button
                  type="button"
                  disabled={!activeDocsCustomer}
                  onClick={handleCopyConfirmLink}
                  className="min-h-[48px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center gap-2 font-label text-label-lg hover:border-brand-red transition-colors duration-state-change disabled:opacity-45"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    share
                  </span>
                  <span>คัดลอกลิงก์</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!activeDocsCustomer || isDownloadingDocsPdf}
                onClick={() => void handleDownloadDocsCustomerPdf()}
                className="min-h-[44px] px-3 rounded-md bg-brand-red text-light-on-primary-container flex items-center justify-center gap-2 font-label text-label-lg disabled:opacity-45"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {isDownloadingDocsPdf ? 'hourglass_top' : 'picture_as_pdf'}
                </span>
                <span>{isDownloadingDocsPdf ? 'กำลังสร้างไฟล์ PDF...' : 'ดาวน์โหลดไฟล์ PDF'}</span>
              </button>

              {copiedTextPreview && (
                <pre className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-3 font-body text-label-sm whitespace-pre-wrap border border-light-outline-variant dark:border-dark-outline-variant">
                  {copiedTextPreview}
                </pre>
              )}
            </article>

            {/* Official SIAM FEED & FOOD (S&F-SPA) Approval Memo Form */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-sm bg-brand-red text-white font-label text-[11px] font-bold">
                      S&amp;F-SPA
                    </span>
                    <h3 className="font-title text-title-md">
                      บันทึกข้อความขออนุมัติยืนราคา / ราคาขายพิเศษ
                    </h3>
                  </div>
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    เรียน คุณนรินทร์ ยุรยาตร์สัมพันธ์ (หัวหน้าฝ่ายขาย) • พิมพ์เป็น PDF หรือคัดลอกส่ง LINE ได้ทันที
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm whitespace-nowrap shrink-0">
                  รออนุมัติ {state.approvals.filter((a) => a.status === 'รออนุมัติ').length} รายการ
                </span>
              </div>

              {/* File Attachment + AI Auto-Fill */}
              <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label text-label-sm font-semibold">
                    แนบหลักฐานลูกค้า / ใบเสนอราคา (รูปแชท / PDF / Excel / CSV)
                  </span>
                  <button
                    type="button"
                    onClick={() => appFileInputRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-sm flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[16px]">attach_file</span>
                    <span>{appAttachmentFile ? appAttachmentFile.name : 'เลือกไฟล์แนบ'}</span>
                  </button>
                  <input
                    ref={appFileInputRef}
                    type="file"
                    accept="image/*,.pdf,.xlsx,.xls,.csv,.txt"
                    onChange={(e) => void handleSelectApprovalFile(e)}
                    className="hidden"
                  />
                </div>

                {appPreparedAttachment && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high">
                    <span className="font-label text-label-sm truncate">
                      แนบแล้ว: {appPreparedAttachment.fileName}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={appAiLoading}
                        onClick={() => void handleAnalyzeQuoteWithAi()}
                        className="px-2.5 py-1 rounded-sm bg-brand-red text-light-on-primary font-label text-[11px] flex items-center gap-1 disabled:opacity-60"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {appAiLoading ? 'hourglass_top' : 'auto_awesome'}
                        </span>
                        <span>{appAiLoading ? 'กำลังอ่าน...' : 'ให้ AI อ่านกรอกใบ S&F-SPA'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAppAttachmentFile(null);
                          setAppPreparedAttachment(null);
                          setAppAttachmentSummary('');
                        }}
                        className="font-label text-[11px] text-light-error dark:text-dark-error"
                      >
                        ลบ
                      </button>
                    </div>
                  </div>
                )}

                {appAiError && (
                  <p className="font-label text-label-sm text-light-error dark:text-dark-error">
                    {appAiError}
                  </p>
                )}

                <input
                  type="text"
                  value={appAttachmentSummary}
                  onChange={(e) => setAppAttachmentSummary(e.target.value)}
                  placeholder="หรือวางข้อความ/สรุปจากใบเสนอราคา (แล้วกดให้ AI ช่วยกรอกได้)"
                  className="min-h-[40px] px-3 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm"
                />
              </div>

              {/* Section 01: Requester & Customer Info */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-sm bg-brand-red text-white font-mono text-[11px] font-bold">
                    01
                  </span>
                  <span className="font-title text-label-lg">ผู้เสนอเรื่องและข้อมูลลูกค้า</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={appRequesterName}
                    onChange={(e) => setAppRequesterName(e.target.value)}
                    placeholder="ผู้เสนอขออนุมัติ (ชื่อพนักงานขาย)"
                    className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                  <input
                    type="text"
                    value={appSalesZone}
                    onChange={(e) => setAppSalesZone(e.target.value)}
                    placeholder="ศูนย์ / เขตการขาย"
                    className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                  <input
                    type="text"
                    value={appCustomer}
                    onChange={(e) => setAppCustomer(e.target.value)}
                    placeholder="ลูกค้า / ชื่อร้าน *"
                    className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                  <input
                    type="text"
                    value={appCustomerContact}
                    onChange={(e) => setAppCustomerContact(e.target.value)}
                    placeholder="รหัสลูกค้า / เบอร์ติดต่อ"
                    className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                </div>
              </div>

              {/* Section 02: Request Type & Multi-Item Price Table */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-sm bg-brand-red text-white font-mono text-[11px] font-bold">
                      02
                    </span>
                    <span className="font-title text-label-lg">ประเภทคำขอและรายละเอียดราคา</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAppPriceItems((prev) => [
                        ...prev,
                        {
                          product: defaultFirstProd,
                          announcedPrice: defaultFirstAnnounced,
                          customerTargetPrice: defaultFirstAnnounced,
                          requestedPrice: defaultFirstAnnounced,
                        },
                      ])
                    }
                    className="px-2.5 py-1 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-light-primary dark:text-dark-primary flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[14px]">add</span>
                    <span>เพิ่มรายการสินค้า</span>
                  </button>
                </div>

                {/* Request Type Switch matching official S&F-SPA */}
                <div className="grid grid-cols-3 p-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high gap-1">
                  {(['ขอยืนราคาเดิม', 'ขอราคาต่ำกว่าราคาประกาศ', 'อื่น ๆ'] as const).map(
                    (rType) => (
                      <button
                        key={rType}
                        type="button"
                        onClick={() => {
                          setAppRequestType(rType);
                          if (rType === 'ขอยืนราคาเดิม') {
                            setAppPriceItems((prev) =>
                              prev.map((it) => ({
                                ...it,
                                customerTargetPrice: it.announcedPrice,
                                requestedPrice: it.announcedPrice,
                              }))
                            );
                            if (!appDateRange) {
                              setAppDateRange(
                                `${formatThaiWeekRange(state.weekStartDate)} (ทั้งสัปดาห์)`
                              );
                            }
                          }
                        }}
                        className={`min-h-[38px] px-2 rounded-sm font-label text-[11px] sm:text-label-sm transition-colors ${
                          appRequestType === rType
                            ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs font-semibold'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {rType}
                      </button>
                    )
                  )}
                </div>

                {appRequestType === 'อื่น ๆ' && (
                  <input
                    type="text"
                    value={appRequestTypeOther}
                    onChange={(e) => setAppRequestTypeOther(e.target.value)}
                    placeholder="ระบุประเภทคำขออื่น ๆ..."
                    className="min-h-[40px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm"
                  />
                )}

                {/* Multi-row Item Editor */}
                <div className="flex flex-col gap-2">
                  {appPriceItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={
                            state.products.includes(item.product)
                              ? item.product
                              : state.products[0] || item.product
                          }
                          onChange={(e) => {
                            const nextProd = e.target.value;
                            const ann = state.announcedPrices[nextProd] || 60;
                            setAppPriceItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      product: nextProd,
                                      announcedPrice: ann,
                                      ...(appRequestType === 'ขอยืนราคาเดิม'
                                        ? { customerTargetPrice: ann, requestedPrice: ann }
                                        : {}),
                                    }
                                  : row
                              )
                            );
                          }}
                          className="flex-1 min-h-[40px] px-2.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                        >
                          {state.products.map((p) => (
                            <option key={p} value={p}>
                              {p} (ประกาศ {state.announcedPrices[p] || 60} บ.)
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setAppPriceItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      customerTargetPrice: row.announcedPrice,
                                      requestedPrice: row.announcedPrice,
                                    }
                                  : row
                              )
                            )
                          }
                          className="px-2 py-1 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant font-label text-[11px] text-light-primary dark:text-dark-primary whitespace-nowrap"
                        >
                          ใช้ราคาประกาศ
                        </button>
                        {appPriceItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setAppPriceItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="ลบรายการสินค้านี้"
                            className="w-8 h-8 rounded-full flex items-center justify-center text-light-error dark:text-dark-error"
                          >
                            <span className="material-symbols-outlined text-[16px]">close</span>
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <label className="flex flex-col gap-0.5">
                          <span className="font-label text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            ราคาประกาศ S&amp;F
                          </span>
                          <input
                            type="number"
                            step="0.5"
                            value={item.announcedPrice}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              setAppPriceItems((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, announcedPrice: val } : row
                                )
                              );
                            }}
                            className="min-h-[38px] px-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span className="font-label text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            ราคาที่ลูกค้าต้องการ
                          </span>
                          <input
                            type="number"
                            step="0.5"
                            value={item.customerTargetPrice}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              setAppPriceItems((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, customerTargetPrice: val } : row
                                )
                              );
                            }}
                            className="min-h-[38px] px-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span className="font-label text-[10px] text-light-primary dark:text-dark-primary font-semibold">
                            ราคาเสนอขออนุมัติ
                          </span>
                          <input
                            type="number"
                            step="0.5"
                            value={item.requestedPrice}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              setAppPriceItems((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, requestedPrice: val } : row
                                )
                              );
                            }}
                            className="min-h-[38px] px-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-brand-red/60 font-mono text-mono-md font-semibold tabular-nums"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={appExpectedQty}
                    onChange={(e) => setAppExpectedQty(e.target.value)}
                    placeholder="ปริมาณคาดว่าจะซื้อ เช่น 500 กก./สัปดาห์"
                    className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                  <input
                    type="text"
                    value={appDateRange}
                    onChange={(e) => setAppDateRange(e.target.value)}
                    placeholder="ช่วงเวลาที่ขอใช้ราคา"
                    className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                </div>
              </div>

              {/* Section 03: Market / Competitor Reference & Evidence */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-sm bg-brand-red text-white font-mono text-[11px] font-bold">
                    03
                  </span>
                  <span className="font-title text-label-lg">
                    ข้อมูลราคาอ้างอิงจากตลาด / คู่แข่ง (ถ้ามี)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={appMarketSource}
                    onChange={(e) => setAppMarketSource(e.target.value)}
                    placeholder="แหล่งข้อมูล / คู่แข่ง"
                    className="min-h-[40px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm"
                  />
                  <input
                    type="number"
                    step="0.5"
                    value={appMarketRefPrice}
                    onChange={(e) => setAppMarketRefPrice(e.target.value)}
                    placeholder="ราคาอ้างอิง (บาท/กก.)"
                    className="min-h-[40px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-label-sm tabular-nums"
                  />
                  <input
                    type="text"
                    value={appMarketRefProduct}
                    onChange={(e) => setAppMarketRefProduct(e.target.value)}
                    placeholder="สินค้า / สเปกที่เปรียบเทียบ"
                    className="min-h-[40px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm"
                  />
                  <input
                    type="text"
                    value={appMarketRefDate}
                    onChange={(e) => setAppMarketRefDate(e.target.value)}
                    placeholder="วันที่ได้รับข้อมูล"
                    className="min-h-[40px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'verbal', label: 'ลูกค้าแจ้งด้วยวาจา' },
                      { id: 'competitor', label: 'คู่แข่ง / มีหลักฐาน' },
                      { id: 'both', label: 'ทั้งคู่' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() =>
                        setAppMarketSourceFlag((prev) => (prev === f.id ? '' : f.id))
                      }
                      className={`px-2.5 py-1 rounded-sm font-label text-[11px] border ${
                        appMarketSourceFlag === f.id
                          ? 'bg-brand-red text-white border-brand-red'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    หลักฐานประกอบ:
                  </span>
                  {(
                    [
                      { id: 'quotation', label: 'ใบเสนอราคา' },
                      { id: 'chat', label: 'ภาพแชต' },
                      { id: 'other', label: 'เอกสารอื่น ๆ' },
                      { id: 'none', label: 'ไม่มีหลักฐาน' },
                    ] as const
                  ).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setAppEvidenceType(ev.id)}
                      className={`px-2.5 py-1 rounded-sm font-label text-[11px] border ${
                        appEvidenceType === ev.id
                          ? 'bg-light-tertiary dark:bg-dark-tertiary text-white dark:text-dark-on-tertiary border-transparent'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      {ev.label}
                    </button>
                  ))}
                  {appEvidenceType === 'other' && (
                    <input
                      type="text"
                      value={appEvidenceOtherText}
                      onChange={(e) => setAppEvidenceOtherText(e.target.value)}
                      placeholder="ระบุชื่อเอกสาร..."
                      className="min-h-[32px] px-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant text-[11px]"
                    />
                  )}
                </div>
              </div>

              {/* Section 04: Reason */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-sm bg-brand-red text-white font-mono text-[11px] font-bold">
                    04
                  </span>
                  <span className="font-title text-label-lg">
                    เหตุผลและข้อมูลประกอบการขออนุมัติ
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={appReason}
                  onChange={(e) => setAppReason(e.target.value)}
                  placeholder="ระบุเหตุผลโดยย่อ เช่น ลูกค้าขอยืนราคาเดิม / ราคาคู่แข่ง / รักษาฐานลูกค้า / เพิ่มปริมาณซื้อ"
                  className="w-full p-2.5 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
              </div>

              <button
                type="button"
                onClick={handleSubmitApproval}
                className="min-h-[48px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change"
              >
                บันทึกใบขออนุมัติส่งคุณนรินทร์ (สร้างเอกสาร S&amp;F-SPA)
              </button>

              {state.approvals.length > 0 && (
                <div className="flex flex-col gap-2.5 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                  {state.approvals.map((req) => {
                    const localAtt = getLocalApprovalAttachment(req.id);
                    const itemsList =
                      req.priceItems && req.priceItems.length > 0
                        ? req.priceItems
                        : [
                            {
                              product: req.product,
                              announcedPrice: req.announcedPrice,
                              customerTargetPrice: req.requestedPrice,
                              requestedPrice: req.requestedPrice,
                            },
                          ];
                    return (
                      <div
                        key={req.id}
                        className="flex flex-col gap-2 text-body-md bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2.5 rounded-md border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {req.docNumber && (
                                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant/60">
                                  {req.docNumber}
                                </span>
                              )}
                              <span className="font-title text-title-md truncate">
                                {req.customer}
                              </span>
                              {req.requestType && (
                                <span className="px-2 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-[11px] whitespace-nowrap">
                                  {req.requestType}
                                </span>
                              )}
                            </div>
                            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block mt-0.5">
                              {itemsList
                                .map(
                                  (it) =>
                                    `${it.product} (ประกาศ ${it.announcedPrice} → ขอ ${it.requestedPrice} บ.)`
                                )
                                .join(' • ')}
                            </span>
                            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                              ช่วงเวลา: {req.dateRange} • {req.reason}
                            </span>
                            {(req.attachmentName || req.attachmentSummary) && (
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-label-sm">
                                {req.attachmentName && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-label text-[11px]">
                                    <span className="material-symbols-outlined text-[14px]">attach_file</span>
                                    <span>{req.attachmentName}</span>
                                  </span>
                                )}
                                {(localAtt || req.attachmentSummary) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewAttachmentModal({
                                        title: `${req.customer} — ${req.attachmentName || 'สรุปไฟล์แนบ'}`,
                                        attachment: localAtt,
                                        summary: req.attachmentSummary,
                                      })
                                    }
                                    className="font-label text-[11px] text-light-primary dark:text-dark-primary underline"
                                  >
                                    ดูไฟล์แนบ
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${
                              req.status === 'อนุมัติแล้ว'
                                ? 'bg-success-container text-on-success-container'
                                : req.status === 'ไม่อนุมัติ'
                                  ? 'bg-light-error-container text-light-on-error-container'
                                  : req.status === 'อนุมัติโดยมีเงื่อนไข'
                                    ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                                    : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                          <button
                            type="button"
                            onClick={() => setActiveMemoRequestId(req.id)}
                            className="px-3 py-1.5 min-h-[34px] rounded-sm bg-brand-red text-white font-label text-label-sm flex items-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              description
                            </span>
                            <span>ดูบันทึกข้อความ / พิมพ์ PDF ส่งคุณนรินทร์</span>
                          </button>

                          {req.status === 'รออนุมัติ' && (
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => updateApprovalStatus(req.id, 'อนุมัติแล้ว')}
                                className="px-2.5 py-1 min-h-[32px] rounded-sm bg-success-container text-on-success-container font-label text-[11px]"
                              >
                                อนุมัติ
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateApprovalStatus(req.id, 'อนุมัติโดยมีเงื่อนไข')
                                }
                                className="px-2.5 py-1 min-h-[32px] rounded-sm bg-light-tertiary-container text-light-on-tertiary-container font-label text-[11px]"
                              >
                                มีเงื่อนไข
                              </button>
                              <button
                                type="button"
                                onClick={() => updateApprovalStatus(req.id, 'ไม่อนุมัติ')}
                                className="px-2.5 py-1 min-h-[32px] rounded-sm bg-light-error-container text-light-on-error-container font-label text-[11px]"
                              >
                                ไม่อนุมัติ
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>

            {/* Official Printable S&F-SPA Memo Modal */}
            {activeMemoRequest && (
              <PriceApprovalMemoModal
                request={activeMemoRequest}
                onClose={() => setActiveMemoRequestId(null)}
                onSaveDecision={(id, decision) => updateApprovalStatus(id, decision)}
                onCopySuccess={(msg) => showToast(msg)}
              />
            )}

            {/* Attachment Preview Modal */}
            {previewAttachmentModal && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
                onClick={() => setPreviewAttachmentModal(null)}
              >
                <div
                  className="max-w-lg w-full max-h-[85vh] overflow-y-auto rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-title text-title-md truncate">
                      {previewAttachmentModal.title}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setPreviewAttachmentModal(null)}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-light-surface-container"
                      aria-label="ปิดหน้าต่างไฟล์แนบ"
                    >
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                  {previewAttachmentModal.summary && (
                    <p className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-2.5 font-body text-body-md">
                      {previewAttachmentModal.summary}
                    </p>
                  )}
                  {previewAttachmentModal.attachment?.dataUrl &&
                    previewAttachmentModal.attachment.mimeType.startsWith('image/') && (
                      <img
                        src={previewAttachmentModal.attachment.dataUrl}
                        alt={previewAttachmentModal.attachment.name}
                        className="w-full rounded-md border border-light-outline-variant"
                      />
                    )}
                  {previewAttachmentModal.attachment?.textSnippet && (
                    <pre className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-2.5 font-mono text-[11px] whitespace-pre-wrap overflow-x-auto">
                      {previewAttachmentModal.attachment.textSnippet}
                    </pre>
                  )}
                  {!previewAttachmentModal.attachment?.dataUrl &&
                    !previewAttachmentModal.attachment?.textSnippet && (
                      <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        ไฟล์ต้นฉบับถูกเก็บในเครื่องผู้ส่ง (แสดงเฉพาะชื่อไฟล์และสรุปข้อความเมื่อเปิดจากเครื่องอื่น)
                      </p>
                    )}
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Sticky Bottom 5-Tab Navigation */}
      <nav
        aria-label="เมนูโมดูลขายล่วงหน้า"
        className="fixed bottom-0 inset-x-0 z-30 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant no-print"
      >
        <div role="tablist" className="max-w-md md:max-w-3xl mx-auto grid grid-cols-5 py-1.5">
          {tabs.map((tab) => {
            const active = preorderTab === tab.id;
            const showPendingBadge = tab.id === 'reserve' && pendingOrdersCount > 0;
            return (
              <button
                key={tab.id}
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={active}
                onClick={() => setPreorderTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1 min-h-[48px] transition-colors duration-state-change ${
                  active
                    ? 'text-brand-red dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  {tab.icon}
                </span>
                {showPendingBadge && (
                  <span className="absolute top-1 right-1/4 translate-x-2 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-red text-light-on-primary-container font-mono text-[10px] leading-[18px] text-center tabular-nums">
                    {pendingOrdersCount}
                  </span>
                )}
                <span className="font-label text-label-sm whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
