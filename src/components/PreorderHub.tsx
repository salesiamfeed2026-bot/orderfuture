import React, { useMemo, useRef, useState } from 'react';
import {
  DAYS_FULL,
  DAYS_SHORT,
  SHIFTS_14,
  formatThaiWeekRange,
  normalizeProductBaseName,
  useAppStore,
} from '../store/useAppStore';
import type {
  PendingOrderItem,
  PendingOrderPriority,
  PendingOrderType,
  PreorderTabId,
  ReservationItem,
  ShiftCode,
  WeeklyAllocationStrategy,
} from '../types';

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
    exportBackupJson,
    restoreBackupJson,
    reconciliationRows,
  } = useAppStore();

  // Tab 1 state (ยอดผลิต 14 กะ)
  const [selectedDay, setSelectedDay] = useState(1);
  const [selectedShift, setSelectedShift] = useState<ShiftCode>('A');
  const [showAddProd, setShowAddProd] = useState(false);
  const [newProdName, setNewProdName] = useState('');

  // Shared Sale Day selector for Tab 2 (หักยอด), Tab 3 (จอง), and Tab 4 (ตรวจ)
  const [selectedSaleDay, setSelectedSaleDay] = useState(1); // 0=อา., 1=จ., ... 6=ส.

  // Tab 2 state
  const [deductShift, setDeductShift] = useState<ShiftCode>('A');
  const [deductProd, setDeductProd] = useState<string>(state.products[0] || 'อก');
  const [showAddChan, setShowAddChan] = useState(false);
  const [newChanName, setNewChanName] = useState('');

  // Tab 3 state
  const [resCustomer, setResCustomer] = useState('');
  const [resShiftCode, setResShiftCode] = useState<ShiftCode>('B');
  const [resProduct, setResProduct] = useState(state.products[0] || 'อก');
  const [resKg, setResKg] = useState('');
  const [resPrice, setResPrice] = useState(String(state.announcedPrices[state.products[0] || 'อก'] || 68));
  const [resPaid, setResPaid] = useState(false);
  const [draftItems, setDraftItems] = useState<{ product: string; kg: number; price: number }[]>([]);
  const [resFilter, setResFilter] = useState<'all' | 'saleday' | 'กะ B' | 'กะ A' | 'unpaid-b'>('all');
  const [editingResId, setEditingResId] = useState<string | null>(null);
  const [editKg, setEditKg] = useState('');
  const [editPrice, setEditPrice] = useState('');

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
  const [poShiftCode, setPoShiftCode] = useState<ShiftCode>('B');
  const [poProduct, setPoProduct] = useState(state.products[0] || 'อก');
  const [poQty, setPoQty] = useState('');
  const [poLumpUnit, setPoLumpUnit] = useState<'kg' | 'ton'>('ton');
  const [poPrice, setPoPrice] = useState(String(state.announcedPrices[state.products[0] || 'อก'] || 68));
  const [poItems, setPoItems] = useState<PendingOrderItem[]>([]);

  // Tab 4 state
  const [fromShiftId, setFromShiftId] = useState('1-A');
  const [toShiftId, setToShiftId] = useState('1-B');
  const [transferProd, setTransferProd] = useState(state.products[0] || 'อก');
  const [transferKg, setTransferKg] = useState('');
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 5 state
  const [appCustomer, setAppCustomer] = useState('');
  const [appProduct, setAppProduct] = useState(state.products[0] || 'อก');
  const [appAnnounced, setAppAnnounced] = useState('68');
  const [appRequested, setAppRequested] = useState('65');
  const [appDateRange, setAppDateRange] = useState(() => `${formatThaiWeekRange(state.weekStartDate)} (ทั้งสัปดาห์)`);
  const [appReason, setAppReason] = useState('');
  const [copiedTextPreview, setCopiedTextPreview] = useState<string | null>(null);

  const activeShiftId = `${selectedDay}-${selectedShift}`;
  const isActiveShiftClosed = !!state.closedShifts?.[activeShiftId];
  const isSelectedDayFullyClosed =
    !!state.closedShifts?.[`${selectedDay}-A`] && !!state.closedShifts?.[`${selectedDay}-B`];
  const currentShiftMap = state.shiftProduction[activeShiftId] || {};
  const rawShiftTotal = state.products.reduce((s, p) => s + (currentShiftMap[p] || 0), 0);
  const currentShiftTotal = isActiveShiftClosed ? 0 : rawShiftTotal;

  const saleDayInfo = useMemo(
    () => getSaleDayInfo(selectedSaleDay),
    [getSaleDayInfo, selectedSaleDay]
  );

  // Determine effective reserve shift for selectedSaleDay (auto-fallback if selected shift is closed)
  const effectiveResShiftCode: ShiftCode =
    resShiftCode === 'B'
      ? saleDayInfo.isPrevBClosed && !saleDayInfo.isCurrAClosed
        ? 'A'
        : 'B'
      : saleDayInfo.isCurrAClosed && !saleDayInfo.isPrevBClosed
        ? 'B'
        : 'A';
  const activeReserveShift =
    effectiveResShiftCode === 'B' ? saleDayInfo.prevBShift : saleDayInfo.currAShift;
  const isActiveReserveShiftClosed = !!state.closedShifts?.[activeReserveShift.id];

  const activeDeductProd = state.products.includes(deductProd) ? deductProd : state.products[0];
  const selectedDayDeductMap =
    state.deductionsByDay?.[selectedSaleDay]?.[activeDeductProd] ||
    (selectedSaleDay === 1 ? state.deductions[activeDeductProd] : {}) ||
    {};
  const activeDeductSourceMap =
    selectedSaleDay === 1 && state.deductionMode === 'shift'
      ? state.deductionsByShift[deductShift]?.[activeDeductProd] || {}
      : selectedDayDeductMap;
  const deductSum = state.channels.reduce((s, ch) => s + (activeDeductSourceMap[ch] || 0), 0);
  const activeDeductSaleDaySource =
    saleDayInfo.rows.find((r) => r.product === activeDeductProd)?.sourceKg || 0;

  const selectedResSaleRow =
    saleDayInfo.rows.find(
      (r) => normalizeProductBaseName(r.product) === normalizeProductBaseName(resProduct)
    ) || saleDayInfo.rows[0];
  const isOverbooked = (Number(resKg) || 0) > (selectedResSaleRow?.remainingKg ?? 0);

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

  const handleAddDraftItem = () => {
    const kg = Number(resKg) || 0;
    if (kg <= 0) {
      showToast('กรุณาระบุน้ำหนัก (กก.) ก่อนเพิ่มลงบิล');
      return;
    }
    const price = Number(resPrice) || state.announcedPrices[resProduct] || 68;
    setDraftItems((prev) => [...prev, { product: resProduct, kg, price }]);
    setResKg('');
    showToast(`เพิ่ม ${resProduct} ${kg} กก. ลงบิลแล้ว`);
  };

  const handleSaveReservation = () => {
    if (saleDayInfo.isSaleDayClosed || isActiveReserveShiftClosed) {
      showToast('กะหรือวันนี้ปิดวันหยุด กรุณาเปิดขายก่อนจอง');
      return;
    }
    const customer = resCustomer.trim() || 'ลูกค้าใหม่';
    const currentKg = Number(resKg) || 0;
    const currentPrice = Number(resPrice) || state.announcedPrices[resProduct] || 68;

    if (draftItems.length > 0) {
      const itemsToSave =
        currentKg > 0
          ? [...draftItems, { product: resProduct, kg: currentKg, price: currentPrice }]
          : draftItems;
      addMultiItemReservations({
        customer,
        shiftLabel: activeReserveShift.shortLabel,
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
      shiftLabel: activeReserveShift.shortLabel,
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
    const price = Number(resPrice) || state.announcedPrices[resProduct] || 68;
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
    const price = Number(poPrice) || state.announcedPrices[poProduct] || 60;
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
    const price = Number(poPrice) || state.announcedPrices[poProduct] || 60;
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

  const handleCopySummaryText = async () => {
    const totalKg = activeDocsItems.reduce((s, r) => s + r.kg, 0);
    const totalBaht = activeDocsItems.reduce((s, r) => s + r.kg * r.price, 0);
    const hasShiftBUnpaid = activeDocsItems.some((r) => r.shiftCode === 'B' && !r.paid);
    const hasBatch = activeDocsItems.some((r) => !!r.batchId);
    const shiftsText = hasBatch
      ? `เหมาสัปดาห์ ${formatThaiWeekRange(state.weekStartDate)} (${activeDocsItems.length} กะ)`
      : Array.from(new Set(activeDocsItems.map((r) => r.shiftLabel))).join(', ') || 'ตามนัดหมาย';

    const itemLines =
      activeDocsItems.length > 0
        ? activeDocsItems
            .slice(0, 14)
            .map(
              (r) =>
                `• ${r.product} (${r.shiftLabel}): ${r.kg.toLocaleString()} กก. x ${r.price} บ. = ${(
                  r.kg * r.price
                ).toLocaleString()} บ.`
            )
        : ['• ยังไม่มีรายการจองคงค้าง'];

    const summaryText = [
      `📋 สรุปยอดสั่งซื้อไก่สด (รอบ ${formatThaiWeekRange(state.weekStartDate)})`,
      `ลูกค้า: ${activeDocsCustomer}`,
      `รอบรับของ: ${shiftsText}`,
      ...itemLines,
      `รวมทั้งหมด: ${totalKg.toLocaleString()} กก. | ยอดชำระ ${totalBaht.toLocaleString()} บ.`,
      ...(hasShiftBUnpaid ? ['⚠️ รอบกะ B กรุณาชำระเงินก่อน 16:00 น. ของวันรับสินค้า'] : []),
      `🔗 ยืนยันยอดเอง: ${window.location.origin}?confirm=${encodeURIComponent(activeDocsCustomer)}`,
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
    submitApproval({
      customer: appCustomer.trim() || 'ลูกค้าประจำ',
      product: appProduct.trim() || 'อกไก่',
      announcedPrice: Number(appAnnounced) || 68,
      requestedPrice: Number(appRequested) || 65,
      dateRange: appDateRange.trim() || formatThaiWeekRange(state.weekStartDate),
      reason: appReason.trim() || 'ยืนราคาลูกค้าประจำ',
    });
  };

  const filteredReservations = state.reservations.filter((r) => {
    if (resFilter === 'all') return true;
    if (resFilter === 'saleday') {
      return (
        r.shiftId === saleDayInfo.prevBShift.id ||
        r.shiftId === saleDayInfo.currAShift.id ||
        (!r.shiftId && selectedSaleDay === 1)
      );
    }
    if (resFilter === 'unpaid-b') {
      return r.status !== 'ยกเลิก' && r.shiftCode === 'B' && !r.paid;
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
          <span className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap">
            {toastMessage || (cloudStatus === 'synced' ? 'คลาวด์ซิงก์' : 'บันทึกแล้ว')}
          </span>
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
        {/* TAB 1: ยอดผลิต (14 กะ อาทิตย์-เสาร์ x สินค้า) */}
        {preorderTab === 'prod' && (
          <section aria-labelledby="tab-prod" className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                ยอดผลิต 14 กะ
              </h2>
              <button
                type="button"
                onClick={() => setShowAddProd((v) => !v)}
                className="px-3 py-1.5 min-h-[36px] rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-label text-label-sm flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add
                </span>
                <span>เพิ่มสินค้า</span>
              </button>
            </div>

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

            {/* Day Pills (อา-ส) */}
            <div className="grid grid-cols-7 gap-1" role="group" aria-label="เลือกวัน">
              {DAYS_SHORT.map((label, idx) => {
                const aClosed = !!state.closedShifts?.[`${idx}-A`];
                const bClosed = !!state.closedShifts?.[`${idx}-B`];
                const allClosed = aClosed && bClosed;
                const partialClosed = aClosed !== bClosed;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setSelectedDay(idx)}
                    className={`min-h-[48px] px-1 py-1 rounded-md font-label text-label-sm flex flex-col items-center justify-center transition-colors duration-state-change ${
                      selectedDay === idx
                        ? 'bg-brand-red text-light-on-primary-container'
                        : allClosed
                          ? 'bg-light-error-container/70 text-light-on-error-container'
                          : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    <span className={allClosed ? 'line-through' : ''}>{label}</span>
                    {allClosed && (
                      <span className="text-[10px] leading-none opacity-90">หยุด</span>
                    )}
                    {partialClosed && (
                      <span className="text-[10px] leading-none opacity-80">1 กะ</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Shift Toggle */}
            <div className="grid grid-cols-2 p-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high gap-1">
              {(['A', 'B'] as const).map((shiftCode) => {
                const shiftClosed = !!state.closedShifts?.[`${selectedDay}-${shiftCode}`];
                return (
                  <button
                    key={shiftCode}
                    type="button"
                    onClick={() => setSelectedShift(shiftCode)}
                    className={`min-h-[44px] rounded-sm font-label text-label-sm sm:text-label-lg px-2 flex items-center justify-center gap-1.5 transition-colors duration-state-change ${
                      selectedShift === shiftCode
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    <span>
                      {shiftCode === 'A' ? 'กะ A (06:00-15:40)' : 'กะ B (20:00-04:00)'}
                    </span>
                    {shiftClosed && (
                      <span className="px-1.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container text-[10px] whitespace-nowrap">
                        ปิด
                      </span>
                    )}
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
                  {DAYS_FULL[selectedDay]} กะ {selectedShift}:{' '}
                  {isActiveShiftClosed ? 'ปิดวันหยุด (ยอดพร้อมขาย 0 กก.)' : 'เปิดผลิตและขายปกติ'}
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
                  {isActiveShiftClosed ? `เปิดกะ ${selectedShift}` : `ปิดกะ ${selectedShift}`}
                </button>
                <button
                  type="button"
                  onClick={() => toggleDayClosed(selectedDay)}
                  className="min-h-[36px] px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap"
                >
                  {isSelectedDayFullyClosed ? 'เปิดทั้งวัน' : 'หยุดทั้งวัน'}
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
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {isActiveShiftClosed ? 'กะปิดหยุด (ค่าเดิมเก็บไว้)' : 'น้ำหนักที่ได้มา (กก.)'}
                    </span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    disabled={isActiveShiftClosed}
                    value={currentShiftMap[prod] ?? 0}
                    onChange={(e) => {
                      updateShiftCell(activeShiftId, prod, Number(e.target.value));
                      showToast('บันทึกแล้ว');
                    }}
                    className="w-28 min-h-[44px] px-3 text-right rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums disabled:cursor-not-allowed"
                  />
                </article>
              ))}
            </div>

            {/* Weekly/Shift Total Summary Card */}
            <article className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center justify-between gap-3">
              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  รวมกะนี้ทั้งหมด ({DAYS_SHORT[selectedDay]} กะ {selectedShift})
                </span>
                <p className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {currentShiftTotal.toLocaleString()} กก.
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
                    : 'bg-success-container text-on-success-container'
                }`}
              >
                {isActiveShiftClosed ? 'ปิดหยุดขาย' : 'ซิงก์กับบัญชีแล้ว'}
              </span>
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
              {DAYS_SHORT.map((label, idx) => {
                const info = getSaleDayInfo(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setSelectedSaleDay(idx)}
                    className={`min-h-[44px] px-1 py-1 rounded-md font-label text-label-sm flex flex-col items-center justify-center transition-colors duration-state-change ${
                      selectedSaleDay === idx
                        ? 'bg-brand-red text-light-on-primary-container'
                        : info.isSaleDayClosed
                          ? 'bg-light-error-container/70 text-light-on-error-container'
                          : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    <span className={info.isSaleDayClosed ? 'line-through' : ''}>{label}</span>
                    {info.isSaleDayClosed && <span className="text-[10px] leading-none">หยุด</span>}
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
                  วันขาย{DAYS_FULL[selectedSaleDay]} = {saleDayInfo.prevBShift.shortLabel} + {saleDayInfo.currAShift.shortLabel}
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
                {saleDayInfo.isSaleDayClosed ? 'เปิดวันขายนี้' : 'หยุดวันขายนี้'}
              </button>
            </div>

            {/* Mode Switch (กะ A / B แยกได้เฉพาะวันจันทร์ หรือรวมรายวันทุกวัน) */}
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
                    แยกกะ A / B
                  </button>
                </div>

                {state.deductionMode === 'shift' && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeductShift('A')}
                      className={`min-h-[40px] rounded-md font-label text-label-sm border ${
                        deductShift === 'A'
                          ? 'bg-brand-red text-light-on-primary border-brand-red'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      กำลังแก้ไข: กะ A (06:00-15:40)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeductShift('B')}
                      className={`min-h-[40px] rounded-md font-label text-label-sm border ${
                        deductShift === 'B'
                          ? 'bg-brand-red text-light-on-primary border-brand-red'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      กำลังแก้ไข: กะ B (20:00-04:00)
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
                  หักยอด{DAYS_SHORT[selectedSaleDay]} ({activeDeductProd})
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
                            ? deductShift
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
                    ? `จองยอดลูกค้า (วันขาย${DAYS_FULL[selectedSaleDay]})`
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
                                  {DAYS_SHORT.map((dLabel, idx) => (
                                    <button
                                      key={dLabel}
                                      type="button"
                                      onClick={() => setPoDayIndex(idx)}
                                      className={`min-h-[36px] rounded-sm font-label text-label-sm ${
                                        poDayIndex === idx
                                          ? 'bg-brand-red text-light-on-primary-container'
                                          : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface-variant'
                                      }`}
                                    >
                                      {dLabel}
                                    </button>
                                  ))}
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {(['B', 'A'] as const).map((sc) => (
                                    <button
                                      key={sc}
                                      type="button"
                                      onClick={() => setPoShiftCode(sc)}
                                      className={`min-h-[36px] rounded-sm font-label text-label-sm border ${
                                        poShiftCode === sc
                                          ? 'bg-brand-red text-light-on-primary-container border-brand-red'
                                          : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border-light-outline-variant dark:border-dark-outline-variant'
                                      }`}
                                    >
                                      {sc === 'B' ? 'กะ B (กลางคืน)' : 'กะ A (เช้า)'}
                                    </button>
                                  ))}
                                </div>
                              </>
                            )}

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <select
                                value={poProduct}
                                onChange={(e) => {
                                  const p = e.target.value;
                                  setPoProduct(p);
                                  setPoPrice(String(state.announcedPrices[p] || 60));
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
                              <input
                                type="number"
                                min={0}
                                value={poPrice}
                                onChange={(e) => setPoPrice(e.target.value)}
                                placeholder="ราคา/กก."
                                className="min-h-[42px] px-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-mono tabular-nums"
                              />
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
                                        `${DAYS_SHORT[it.dayIndex ?? 1]} กะ ${it.shiftCode ?? 'B'} • `}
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
                                      const sCode: ShiftCode = it.shiftCode === 'A' ? 'A' : 'B';
                                      const targetShift =
                                        order.orderType === 'daily'
                                          ? sCode === 'B'
                                            ? getSaleDayInfo(dIdx).prevBShift
                                            : getSaleDayInfo(dIdx).currAShift
                                          : null;
                                      const isTargetClosed = targetShift
                                        ? !!state.closedShifts?.[targetShift.id]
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
                                                วันขาย{DAYS_SHORT[dIdx]} ({targetShift.shortLabel})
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
                {/* 7-Day Sale Day Picker (จองได้ทุกวัน อา.–ส.) */}
                <div className="flex flex-col gap-1.5">
                  <div className="grid grid-cols-7 gap-1" role="group" aria-label="เลือกวันขายที่ต้องการจอง">
                    {DAYS_SHORT.map((label, idx) => {
                      const info = getSaleDayInfo(idx);
                      const isActive = selectedSaleDay === idx;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setSelectedSaleDay(idx)}
                          className={`min-h-[48px] px-1 py-1 rounded-md font-label text-label-sm flex flex-col items-center justify-center transition-colors duration-state-change ${
                            isActive
                              ? 'bg-brand-red text-light-on-primary-container shadow-xs'
                              : info.isSaleDayClosed
                                ? 'bg-light-error-container/70 text-light-on-error-container'
                                : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          <span className={info.isSaleDayClosed ? 'line-through' : ''}>{label}</span>
                          {info.isSaleDayClosed && (
                            <span className="text-[10px] leading-none">หยุด</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    รอบรับของวันขาย{DAYS_FULL[selectedSaleDay]}: {saleDayInfo.prevBShift.shortLabel} +{' '}
                    {saleDayInfo.currAShift.shortLabel}
                  </p>
                </div>

                {/* Remaining Stock Chips for Selected Sale Day */}
                <div className="grid grid-cols-2 gap-gutter-sm">
                  {saleDayInfo.rows.map((row) => (
                    <div
                      key={row.product}
                      className={`rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm flex items-center justify-between gap-2 ${
                        saleDayInfo.isSaleDayClosed ? 'opacity-60' : ''
                      }`}
                    >
                      <span className="font-label text-label-lg truncate">{row.product}</span>
                      <span
                        className={`font-mono text-mono-md tabular-nums whitespace-nowrap ${
                          saleDayInfo.isSaleDayClosed
                            ? 'text-light-error dark:text-dark-error'
                            : row.remainingKg <= 45
                              ? 'text-warning dark:text-warning-container'
                              : 'text-success dark:text-success-container'
                        }`}
                      >
                        {saleDayInfo.isSaleDayClosed ? 'หยุดขาย' : `เหลือ ${row.remainingKg} กก.`}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Reserve Form (only visible for single/weekly modes) */}
            {reserveMode !== 'queue' && (
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-title text-title-md">
                  {reserveMode === 'single' ? 'เพิ่มรายการจองรายกะ' : 'กระจายยอดเหมาทั้งสัปดาห์'}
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
                  {saleDayInfo.isSaleDayClosed && (
                    <div className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                          event_busy
                        </span>
                        <span className="font-label text-label-sm">
                          วันขาย{DAYS_FULL[selectedSaleDay]}ปิดวันหยุดทั้ง 2 กะ ไม่สามารถจองได้
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSaleDayClosed(selectedSaleDay)}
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

                    {/* Ergonomic 2-Button Shift Selector for Chosen Sale Day */}
                    <div className="col-span-2 flex flex-col gap-1">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        เลือกรับของรอบไหน (วันขาย{DAYS_FULL[selectedSaleDay]})
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={saleDayInfo.isPrevBClosed}
                          onClick={() => setResShiftCode('B')}
                          className={`min-h-[52px] px-2.5 py-1.5 rounded-md border text-left flex flex-col justify-center transition-colors duration-state-change ${
                            saleDayInfo.isPrevBClosed
                              ? 'opacity-50 cursor-not-allowed bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                              : effectiveResShiftCode === 'B'
                                ? 'bg-brand-red text-light-on-primary-container border-brand-red'
                                : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-label text-label-lg whitespace-nowrap">
                              {saleDayInfo.prevBShift.shortLabel}
                            </span>
                            {saleDayInfo.isPrevBClosed && (
                              <span className="px-1.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container text-[10px]">
                                หยุด
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] opacity-85 truncate">ชำระก่อน 16:00 น.</span>
                        </button>

                        <button
                          type="button"
                          disabled={saleDayInfo.isCurrAClosed}
                          onClick={() => setResShiftCode('A')}
                          className={`min-h-[52px] px-2.5 py-1.5 rounded-md border text-left flex flex-col justify-center transition-colors duration-state-change ${
                            saleDayInfo.isCurrAClosed
                              ? 'opacity-50 cursor-not-allowed bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                              : effectiveResShiftCode === 'A'
                                ? 'bg-brand-red text-light-on-primary-container border-brand-red'
                                : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-label text-label-lg whitespace-nowrap">
                              {saleDayInfo.currAShift.shortLabel}
                            </span>
                            {saleDayInfo.isCurrAClosed && (
                              <span className="px-1.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container text-[10px]">
                                หยุด
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] opacity-85 truncate">06:00–15:40 น.</span>
                        </button>
                      </div>
                    </div>

                    <select
                      value={resProduct}
                      onChange={(e) => {
                        const p = e.target.value;
                        setResProduct(p);
                        setResPrice(String(state.announcedPrices[p] || 60));
                      }}
                      className="col-span-2 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                    >
                      {saleDayInfo.rows.map((row) => (
                        <option key={row.product} value={row.product}>
                          {row.product} (เหลือ {row.remainingKg} กก.)
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={resKg}
                      onChange={(e) => setResKg(e.target.value)}
                      placeholder="น้ำหนัก (กก.)"
                      className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      value={resPrice}
                      onChange={(e) => setResPrice(e.target.value)}
                      placeholder="ราคา/กก."
                      className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                    />
                  </div>

                  {!saleDayInfo.isSaleDayClosed && isOverbooked && (
                    <div className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 flex items-center gap-2">
                      <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                        warning
                      </span>
                      <span className="font-label text-label-sm">
                        เตือน: ยอดจองเกินคงเหลือวันขาย{DAYS_SHORT[selectedSaleDay]}! (เหลือ{' '}
                        {selectedResSaleRow?.remainingKg ?? 0} กก.)
                      </span>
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
                      disabled={saleDayInfo.isSaleDayClosed || isActiveReserveShiftClosed}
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
                    disabled={saleDayInfo.isSaleDayClosed || isActiveReserveShiftClosed}
                    onClick={handleSaveReservation}
                    className="min-h-[48px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {saleDayInfo.isSaleDayClosed
                      ? `วันขาย${DAYS_SHORT[selectedSaleDay]}หยุดขาย`
                      : draftItems.length > 0
                        ? `บันทึกทั้งบิล (${draftItems.length + ((Number(resKg) || 0) > 0 ? 1 : 0)} รายการ • ${activeReserveShift.shortLabel})`
                        : `บันทึกการจอง (${activeReserveShift.shortLabel})`}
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
                        setResPrice(String(state.announcedPrices[p] || 60));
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
                    <input
                      type="number"
                      min={0}
                      value={resPrice}
                      onChange={(e) => setResPrice(e.target.value)}
                      placeholder="ราคา/กก."
                      className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                    />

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
                      <option value="even-A">สูตรกระจาย: เฉลี่ยเฉพาะ กะ A (06:00-15:40)</option>
                      <option value="even-B">สูตรกระจาย: เฉลี่ยเฉพาะ กะ B (20:00-04:00)</option>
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
                            <span className="font-label text-label-sm truncate flex items-center gap-1">
                              <span className={isClosed ? 'line-through' : ''}>{shift.shortLabel}</span>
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

            {/* Shift Filter Buttons & Scheduled Reservation List */}
            {reserveMode !== 'queue' && (
            <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="กรองตามกะ">
              {[
                { key: 'all' as const, label: 'ทั้งหมด' },
                { key: 'saleday' as const, label: `วันขาย${DAYS_SHORT[selectedSaleDay]}` },
                { key: 'unpaid-b' as const, label: 'ค้างจ่าย กะ B (<16:00)' },
                { key: 'กะ B' as const, label: 'กะ B' },
                { key: 'กะ A' as const, label: 'กะ A' },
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
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1 font-mono text-label-sm tabular-nums">
                            {batchItems.map((sub) => (
                              <div
                                key={sub.id}
                                className="flex justify-between px-2 py-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container"
                              >
                                <span className="font-body">{sub.shiftLabel}</span>
                                <span>{sub.kg.toLocaleString()} กก.</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex justify-end gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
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
                                    : item.shiftCode === 'B'
                                      ? 'bg-light-error-container text-light-on-error-container'
                                      : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                }`}
                              >
                                {item.paid
                                  ? 'รับเงินแล้ว'
                                  : item.shiftCode === 'B'
                                    ? 'ยังไม่จ่าย • ก่อน 16:00'
                                    : 'ยังไม่จ่าย'}
                              </span>
                            )}
                          </div>
                          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {item.shiftLabel} • {item.product} {item.kg.toLocaleString()} กก. @ {item.price} บ. (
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

                      {item.status !== 'ยกเลิก' && (
                        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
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
                    วันขาย{DAYS_SHORT[selectedSaleDay]}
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
                  {DAYS_SHORT.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setSelectedSaleDay(idx)}
                      className={`min-h-[34px] rounded-sm font-label text-label-sm ${
                        selectedSaleDay === idx
                          ? 'bg-brand-red text-light-on-primary-container'
                          : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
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
                      จาก: {s.shortLabel}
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
                      ไป: {s.shortLabel}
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
                onClick={() => {
                  showToast('กำลังเตรียมไฟล์ PDF');
                  setTimeout(() => window.print(), 200);
                }}
                className="min-h-[40px] px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center gap-2 font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  picture_as_pdf
                </span>
                <span>พิมพ์ / บันทึกเป็นไฟล์ PDF</span>
              </button>

              {copiedTextPreview && (
                <pre className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-3 font-body text-label-sm whitespace-pre-wrap border border-light-outline-variant dark:border-dark-outline-variant">
                  {copiedTextPreview}
                </pre>
              )}
            </article>

            {/* Supervisor Approval Form */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-md">ฟอร์มขออนุมัติหัวหน้า (ยืนราคา)</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm whitespace-nowrap shrink-0">
                  รออนุมัติ {state.approvals.filter((a) => a.status === 'รออนุมัติ').length} รายการ
                </span>
              </div>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <input
                  type="text"
                  value={appCustomer}
                  onChange={(e) => setAppCustomer(e.target.value)}
                  placeholder="ลูกค้า"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
                <input
                  type="text"
                  value={appProduct}
                  onChange={(e) => setAppProduct(e.target.value)}
                  placeholder="สินค้า"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
                <input
                  type="number"
                  value={appAnnounced}
                  onChange={(e) => setAppAnnounced(e.target.value)}
                  placeholder="ราคาประกาศ"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                />
                <input
                  type="number"
                  value={appRequested}
                  onChange={(e) => setAppRequested(e.target.value)}
                  placeholder="ราคาที่ขอ"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                />
                <input
                  type="text"
                  value={appDateRange}
                  onChange={(e) => setAppDateRange(e.target.value)}
                  placeholder="ช่วงวันที่"
                  className="col-span-2 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
                <input
                  type="text"
                  value={appReason}
                  onChange={(e) => setAppReason(e.target.value)}
                  placeholder="เหตุผล"
                  className="col-span-2 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
              </div>
              <button
                type="button"
                onClick={handleSubmitApproval}
                className="min-h-[48px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change"
              >
                ส่งขออนุมัติหัวหน้า
              </button>

              {state.approvals.length > 0 && (
                <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                  {state.approvals.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-col gap-2 text-body-md bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2.5 rounded-md"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-title text-title-md block truncate">
                            {req.customer} • {req.product} (@{req.requestedPrice} บ.)
                          </span>
                          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                            ประกาศ {req.announcedPrice} บ. • {req.dateRange} • {req.reason}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${
                            req.status === 'อนุมัติแล้ว'
                              ? 'bg-success-container text-on-success-container'
                              : req.status === 'ไม่อนุมัติ'
                                ? 'bg-light-error-container text-light-on-error-container'
                                : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      {req.status === 'รออนุมัติ' && (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => updateApprovalStatus(req.id, 'อนุมัติแล้ว')}
                            className="px-3 py-1 min-h-[34px] rounded-sm bg-success-container text-on-success-container font-label text-label-sm"
                          >
                            อนุมัติ
                          </button>
                          <button
                            type="button"
                            onClick={() => updateApprovalStatus(req.id, 'ไม่อนุมัติ')}
                            className="px-3 py-1 min-h-[34px] rounded-sm bg-light-error-container text-light-on-error-container font-label text-label-sm"
                          >
                            ไม่อนุมัติ
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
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
