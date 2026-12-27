import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DAYS_FULL,
  DAYS_SHORT,
  SALE_DAY_ORDER,
  SHIFTS_14,
  formatThaiDayNumMonth,
  normalizeProductBaseName,
  useAppStore,
} from '../store/useAppStore';
import type { ReservationItem, ShiftCode } from '../types';
import { isItemAnnouncedPrice } from '../utils/customerExcelSummary';
import { getWeekdayColor } from '../utils/weekdayColors';
import {
  CUSTOMER_PRIORITY_META,
  getCustomerPriority,
  readCustomerPriorityMap,
  readSafetyBufferPct,
  setCustomerPriority,
  type CustomerPriority,
} from '../utils/customerOpsStore';
import { CancelToResellModal } from './CancelToResellModal';
import { CuteIcon } from './CuteIcons';

interface ReservationEditModalProps {
  reservation: ReservationItem | null;
  onClose: () => void;
}

export const ReservationEditModal: React.FC<ReservationEditModalProps> = ({
  reservation,
  onClose,
}) => {
  const {
    state,
    getSaleDayInfo,
    updateReservationDetails,
    setReservationStatus,
    showToast,
  } = useAppStore();

  const initialShift = useMemo(() => {
    if (!reservation) return SHIFTS_14[0];
    return (
      SHIFTS_14.find((s) => s.id === reservation.shiftId) ||
      SHIFTS_14.find((s) => s.dayIndex === 1 && s.shift === reservation.shiftCode) ||
      SHIFTS_14[0]
    );
  }, [reservation]);

  const [customer, setCustomer] = useState('');
  const [product, setProduct] = useState('');
  const [dayIndex, setDayIndex] = useState(1);
  const [shiftCode, setShiftCode] = useState<ShiftCode>('A');
  const [kgInput, setKgInput] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [useAnnouncedPrice, setUseAnnouncedPrice] = useState(false);
  const [paid, setPaid] = useState(false);
  const [priority, setPriority] = useState<CustomerPriority>('normal');
  const [showCancelResell, setShowCancelResell] = useState(false);

  useEffect(() => {
    if (!reservation) return;
    const isAnnounced = isItemAnnouncedPrice(reservation);
    setCustomer(reservation.customer);
    setProduct(
      state.products.includes(reservation.product)
        ? reservation.product
        : state.products[0] || reservation.product
    );
    setDayIndex(initialShift.dayIndex);
    setShiftCode(initialShift.shift);
    setKgInput(String(reservation.kg));
    setUseAnnouncedPrice(isAnnounced);
    setPriceInput(isAnnounced ? '' : String(reservation.price));
    setPaid(!!reservation.paid);
    setPriority(getCustomerPriority(reservation.customer, readCustomerPriorityMap()));
    setShowCancelResell(false);
  }, [reservation, initialShift, state.products]);

  useEffect(() => {
    if (!reservation) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reservation, onClose]);

  const targetShiftId = `${dayIndex}-${shiftCode}`;
  const dayInfo = getSaleDayInfo(dayIndex);
  const baseProd = normalizeProductBaseName(product || reservation?.product || '');
  const resBaseProd = normalizeProductBaseName(reservation?.product || '');
  const ownShiftId = reservation
    ? reservation.shiftId || `${initialShift.dayIndex}-${initialShift.shift}`
    : '';
  const ownShiftChronoIdx = ownShiftId ? SHIFTS_14.findIndex((s) => s.id === ownShiftId) : -1;

  const getShiftAvailableAfterSelf = (code: ShiftCode) => {
    const sId = `${dayIndex}-${code}`;
    const targetChronoIdx = SHIFTS_14.findIndex((s) => s.id === sId);
    const isClosed = code === 'A' ? dayInfo.isCurrAClosed : dayInfo.isCurrBClosed;
    const stock = code === 'A' ? dayInfo.currAShiftStock : dayInfo.tonightBShiftStock;
    const row = stock.rows.find((r) => normalizeProductBaseName(r.product) === baseProd);
    const currentRem = row?.signedRemainingKg ?? 0;
    const isSelfIncludedChrono =
      ownShiftChronoIdx >= 0 && targetChronoIdx >= 0
        ? ownShiftChronoIdx <= targetChronoIdx
        : ownShiftId === sId;
    const selfAllowance =
      reservation &&
      reservation.status !== 'ยกเลิก' &&
      baseProd === resBaseProd &&
      isSelfIncludedChrono
        ? reservation.kg
        : 0;
    return {
      isClosed,
      availableKg: currentRem + selfAllowance,
      provenanceNote: row?.provenanceNote,
    };
  };

  const slotAInfo = getShiftAvailableAfterSelf('A');
  const slotBInfo = getShiftAvailableAfterSelf('B');
  const activeSlotInfo = shiftCode === 'A' ? slotAInfo : slotBInfo;

  const announcedPrice =
    state.announcedPrices[product] ??
    state.announcedPrices[baseProd] ??
    reservation?.price ??
    60;

  const cleanKg = Math.max(0, Math.round(Number(kgInput) || 0));
  const cleanPrice = useAnnouncedPrice ? 0 : Math.max(0, Math.round(Number(priceInput) || 0));
  const lineTotal = cleanKg * cleanPrice;
  const projectedRemaining = activeSlotInfo.availableKg - cleanKg;
  const bufferPct = readSafetyBufferPct();
  const activeShiftStockObj =
    shiftCode === 'A' ? dayInfo.currAShiftStock : dayInfo.tonightBShiftStock;
  const activeRow = activeShiftStockObj.rows.find(
    (r) => normalizeProductBaseName(r.product) === baseProd
  );
  const activeTotalCapacityKg = Math.max(
    0,
    activeRow?.netSupplyKg ?? activeSlotInfo.availableKg
  );
  const safetyBufferKg = Math.round(activeTotalCapacityKg * (bufferPct / 100));
  const safeMaxSellKg = Math.max(0, Math.round(activeSlotInfo.availableKg - safetyBufferKg));
  const isOverStock = projectedRemaining < 0;
  const isEatingBuffer = !isOverStock && safetyBufferKg > 0 && projectedRemaining < safetyBufferKg;

  // Must run unconditionally before any early return to satisfy React Rules of Hooks
  const slotAClosed = slotAInfo.isClosed;
  const slotAAvailableKg = slotAInfo.availableKg;
  const slotBClosed = slotBInfo.isClosed;
  const slotBAvailableKg = slotBInfo.availableKg;

  const altShiftSuggestion = useMemo(() => {
    if (!reservation || (!isOverStock && !isEatingBuffer)) return null;
    const otherCode: ShiftCode = shiftCode === 'A' ? 'B' : 'A';
    const otherClosed = otherCode === 'A' ? slotAClosed : slotBClosed;
    const otherAvail = otherCode === 'A' ? slotAAvailableKg : slotBAvailableKg;
    if (!otherClosed && otherAvail >= cleanKg) {
      return {
        dayIndex,
        shiftCode: otherCode,
        availableKg: otherAvail,
        label: `วัน${DAYS_SHORT[dayIndex]} กะ ${otherCode} (เหลือ ${otherAvail.toLocaleString()} กก.)`,
      };
    }
    for (const d of SALE_DAY_ORDER) {
      for (const sc of ['B', 'A'] as ShiftCode[]) {
        if (d === dayIndex && sc === shiftCode) continue;
        const dInfo = getSaleDayInfo(d);
        const closed = sc === 'A' ? dInfo.isCurrAClosed : dInfo.isCurrBClosed;
        if (closed) continue;
        const st = sc === 'A' ? dInfo.currAShiftStock : dInfo.tonightBShiftStock;
        const r = st.rows.find((row) => normalizeProductBaseName(row.product) === baseProd);
        const avail = r?.signedRemainingKg ?? 0;
        if (avail >= cleanKg) {
          return {
            dayIndex: d,
            shiftCode: sc,
            availableKg: avail,
            label: `วัน${DAYS_SHORT[d]} ${formatThaiDayNumMonth(state.weekStartDate, d)} กะ ${sc} (เหลือ ${avail.toLocaleString()} กก.)`,
          };
        }
      }
    }
    return null;
  }, [
    reservation,
    isOverStock,
    isEatingBuffer,
    shiftCode,
    slotAClosed,
    slotAAvailableKg,
    slotBClosed,
    slotBAvailableKg,
    dayIndex,
    cleanKg,
    getSaleDayInfo,
    baseProd,
    state.weekStartDate,
  ]);

  if (!reservation) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (cleanKg <= 0) {
      showToast('กรุณาระบุน้ำหนัก (กก.) มากกว่า 0');
      return;
    }
    if (activeSlotInfo.isClosed) {
      showToast('รอบที่เลือกปิดวันหยุดอยู่ กรุณาเลือกรอบที่เปิดขาย');
      return;
    }
    if (!useAnnouncedPrice && cleanPrice <= 0) {
      showToast('กรุณาระบุราคา (บ./กก.) หรือเลือกใช้ราคาตามประกาศ');
      return;
    }
    const ok = updateReservationDetails(reservation.id, cleanKg, cleanPrice, {
      customer: customer.trim() || reservation.customer,
      product,
      shiftId: targetShiftId,
      paid,
      useAnnouncedPrice,
    });
    if (ok) {
      onClose();
    }
  };

  const handleCancelOrder = () => {
    const nextStatus = reservation.status === 'ยกเลิก' ? 'จอง' : 'ยกเลิก';
    setReservationStatus(reservation.id, nextStatus);
    onClose();
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="res-edit-modal-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface shadow-xl flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 bg-light-surface-container-low dark:bg-dark-surface-container rounded-t-2xl sm:rounded-t-xl">
          <div className="min-w-0">
            <h2 id="res-edit-modal-title" className="font-title text-title-md truncate">
              แก้ไขยอดจองลูกค้า
            </h2>
            <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              ปรับชื่อลูกค้า · ชิ้นส่วน · วัน/กะ · กก. · ราคา · สถานะชำระเงิน
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-2 py-0.5 rounded-full font-label text-[11px] ${
                reservation.status === 'คอนเฟิร์ม'
                  ? 'bg-success-container text-on-success-container'
                  : reservation.status === 'ยกเลิก'
                    ? 'bg-light-error-container text-light-on-error-container'
                    : 'bg-warning-container text-on-warning-container'
              }`}
            >
              {reservation.status}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างแก้ไข"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
            >
              <CuteIcon name="close" size={19} />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-4 flex flex-col gap-3.5">
          {/* Customer + Product */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ชื่อลูกค้า / บริษัท
              </span>
              <input
                type="text"
                required
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                สินค้า / ชิ้นส่วน
              </span>
              <select
                value={product}
                onChange={(e) => setProduct(e.target.value)}
                className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
              >
                {state.products.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* 7-Day Selector */}
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              วันรับสินค้า (วัน{DAYS_FULL[dayIndex]} {formatThaiDayNumMonth(state.weekStartDate, dayIndex)})
            </span>
            <div className="grid grid-cols-7 gap-1">
              {SALE_DAY_ORDER.map((d) => {
                const isSel = dayIndex === d;
                const dInfo = getSaleDayInfo(d);
                const bothClosed = dInfo.isCurrAClosed && dInfo.isCurrBClosed;
                const dayColor = getWeekdayColor(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDayIndex(d)}
                    className={`py-1.5 px-1 rounded-md border flex flex-col items-center justify-center text-center transition-colors ${
                      isSel
                        ? dayColor.pickerActiveClass
                        : `${dayColor.pickerIdleClass} ${bothClosed ? 'opacity-55' : ''}`
                    }`}
                  >
                    <span className={`font-label text-[11px] ${bothClosed ? 'line-through' : ''}`}>
                      {DAYS_SHORT[d]}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums">
                      {formatThaiDayNumMonth(state.weekStartDate, d).split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shift A / B Selector with live remaining capacity */}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  code: 'A' as ShiftCode,
                  title: 'กะ A เช้า (06:00–15:40)',
                  info: slotAInfo,
                },
                {
                  code: 'B' as ShiftCode,
                  title: 'กะ B ค่ำ (20:00–04:00)',
                  info: slotBInfo,
                },
              ] as const
            ).map((opt) => {
              const isSelected = shiftCode === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  disabled={opt.info.isClosed}
                  onClick={() => setShiftCode(opt.code)}
                  className={`p-2.5 rounded-lg border text-left transition-colors flex flex-col gap-0.5 disabled:opacity-45 ${
                    isSelected
                      ? 'border-2 border-brand-red bg-brand-red/5 dark:bg-brand-red/15'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container'
                  }`}
                >
                  <span className="font-label text-label-sm font-semibold">{opt.title}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      opt.info.isClosed
                        ? 'text-light-error dark:text-dark-error'
                        : opt.info.availableKg < 0
                          ? 'text-light-error dark:text-dark-error'
                          : 'text-success dark:text-success-container'
                    }`}
                  >
                    {opt.info.isClosed
                      ? 'ปิดวันหยุด'
                      : `รองรับได้ ${opt.info.availableKg.toLocaleString()} กก.`}
                  </span>
                  {!opt.info.isClosed && opt.info.provenanceNote && (
                    <span className="font-body text-[10px] text-light-tertiary dark:text-dark-tertiary leading-tight">
                      {opt.info.provenanceNote}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Kg + Price */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                น้ำหนักจอง (กก.)
              </span>
              <input
                type="number"
                min={1}
                required
                value={kgInput}
                onChange={(e) => setKgInput(e.target.value)}
                className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-right tabular-nums"
              />
            </label>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  ราคา (บ./กก.)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (useAnnouncedPrice) {
                      setUseAnnouncedPrice(false);
                      setPriceInput(String(announcedPrice || 60));
                    } else {
                      setUseAnnouncedPrice(true);
                      setPriceInput('');
                    }
                  }}
                  className={`px-2 py-0.5 rounded-sm font-label text-[11px] transition-colors ${
                    useAnnouncedPrice
                      ? 'bg-emerald-700 text-white'
                      : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                  }`}
                >
                  {useAnnouncedPrice ? '✓ ราคาตามประกาศ' : 'ใช้ราคาตามประกาศ'}
                </button>
              </div>
              <input
                type="number"
                min={0}
                value={useAnnouncedPrice ? '' : priceInput}
                onChange={(e) => {
                  setUseAnnouncedPrice(false);
                  setPriceInput(e.target.value);
                }}
                placeholder="ราคาตามประกาศ (พิมพ์ใส่ราคา)"
                className="min-h-[42px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-right tabular-nums"
              />
            </div>
          </div>

          {/* Total + Projected Balance Strip */}
          <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] tabular-nums">
            <span>
              {useAnnouncedPrice ? (
                <>
                  ราคา:{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    ราคาตามประกาศ (ขึ้นตามวันรับ)
                  </strong>
                </>
              ) : (
                <>
                  ยอดเงินใหม่:{' '}
                  <strong className="text-brand-red dark:text-dark-primary">
                    {lineTotal.toLocaleString()} บาท
                  </strong>
                </>
              )}
            </span>
            <span
              className={
                isOverStock
                  ? 'text-rose-600 dark:text-rose-400 font-bold'
                  : isEatingBuffer
                    ? 'text-amber-600 dark:text-amber-400 font-bold'
                    : 'text-success dark:text-success-container font-semibold'
              }
            >
              {isOverStock
                ? `หลังแก้จะขาด ${Math.abs(projectedRemaining).toLocaleString()} กก.`
                : isEatingBuffer
                  ? `เหลือ ${projectedRemaining.toLocaleString()} กก. (ต่ำกว่ากันสำรอง ${bufferPct}%)`
                  : `หลังแก้เหลือ ${projectedRemaining.toLocaleString()} กก.`}
            </span>
          </div>

          {/* 1-Click Shortage / Safety Buffer Helper */}
          {(isOverStock || isEatingBuffer) && (
            <div
              className={`rounded-xl border p-3 flex flex-col gap-2 ${
                isOverStock
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
              }`}
            >
              <div className="flex items-start gap-2">
                <CuteIcon name="warning" size={18} className="mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="font-display text-[13px] font-bold text-slate-900 dark:text-white">
                    {isOverStock
                      ? `ของกะนี้ไม่พอ ${Math.abs(projectedRemaining).toLocaleString()} กก. — เลือกทางแก้ด่วนได้เลย`
                      : `ระวัง! ใกล้เหลือ 0 (แนะนำกันสำรอง ${bufferPct}% ≈ ${safetyBufferKg.toLocaleString()} กก.)`}
                  </p>
                  {altShiftSuggestion && (
                    <p className="font-body text-[11.5px] text-slate-600 dark:text-slate-300 mt-0.5">
                      พบยอดว่างพอทบได้ที่: <strong>{altShiftSuggestion.label}</strong>
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {altShiftSuggestion && (
                  <button
                    type="button"
                    onClick={() => {
                      setDayIndex(altShiftSuggestion.dayIndex);
                      setShiftCode(altShiftSuggestion.shiftCode);
                      showToast(`สลับไปรอบ ${altShiftSuggestion.label} แล้ว`);
                    }}
                    className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-label text-[11.5px] font-bold"
                  >
                    ย้ายไป {DAYS_SHORT[altShiftSuggestion.dayIndex]} กะ {altShiftSuggestion.shiftCode}
                  </button>
                )}
                {safeMaxSellKg > 0 && safeMaxSellKg < cleanKg && (
                  <button
                    type="button"
                    onClick={() => {
                      setKgInput(String(safeMaxSellKg));
                      showToast(`ปรับยอดเป็น ${safeMaxSellKg.toLocaleString()} กก. เหลือกันสำรอง ${bufferPct}%`);
                    }}
                    className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-label text-[11.5px] font-bold"
                  >
                    ปรับเหลือ {safeMaxSellKg.toLocaleString()} กก. (กันสำรองไว้)
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Customer Priority Tag (ห้ามตัด / ปกติ / เลื่อนได้) */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-slate-50/70 dark:bg-slate-800/40">
            <span className="font-label text-[12px] font-semibold text-slate-700 dark:text-slate-200">
              กลุ่มลูกค้า (เวลาไก่ขาด):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(['vip', 'normal', 'flexible'] as CustomerPriority[]).map((pKey) => {
                const meta = CUSTOMER_PRIORITY_META[pKey];
                const isActive = priority === pKey;
                return (
                  <button
                    key={pKey}
                    type="button"
                    onClick={() => {
                      setPriority(pKey);
                      setCustomerPriority(customer.trim() || reservation.customer, pKey);
                      showToast(`ตั้งป้าย "${meta.shortLabel}" ให้ ${customer.trim() || reservation.customer} แล้ว`);
                    }}
                    className={`px-2.5 py-1 rounded-lg border font-label text-[11.5px] font-bold transition-all ${
                      isActive ? meta.activeBtnClass : meta.badgeClass
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Status Toggle */}
          <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant cursor-pointer">
            <span className="font-label text-label-sm">สถานะการชำระเงิน</span>
            <span className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={paid}
                onChange={(e) => setPaid(e.target.checked)}
                className="w-4 h-4 accent-brand-red"
              />
              <span className="font-label text-label-sm font-semibold">
                {paid ? 'รับเงินแล้ว' : 'ยังไม่ชำระเงิน'}
              </span>
            </span>
          </label>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2 bg-light-surface-container-low dark:bg-dark-surface-container rounded-b-xl">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCancelOrder}
              className={`min-h-[40px] px-3 rounded-md font-label text-label-sm ${
                reservation.status === 'ยกเลิก'
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-light-error-container text-light-on-error-container'
              }`}
            >
              {reservation.status === 'ยกเลิก' ? 'กู้คืนรายการนี้' : 'ยกเลิกบิลคืนสต็อก'}
            </button>
            {reservation.status !== 'ยกเลิก' && (
              <button
                type="button"
                onClick={() => setShowCancelResell(true)}
                className="min-h-[40px] px-3 rounded-md bg-amber-500 hover:bg-amber-600 text-white font-label text-label-sm font-semibold"
              >
                ลด/ยกเลิก → หาคนซื้อใหม่
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              ปิด
            </button>
            <button
              type="submit"
              disabled={activeSlotInfo.isClosed}
              className="min-h-[40px] px-4 rounded-md bg-brand-red text-light-on-primary font-label text-label-sm font-semibold hover:bg-light-primary disabled:opacity-45"
            >
              บันทึกการแก้ไข
            </button>
          </div>
        </div>
      </form>
      <CancelToResellModal
        reservation={showCancelResell ? reservation : null}
        onClose={() => {
          setShowCancelResell(false);
          onClose();
        }}
      />
    </div>
  );

  return createPortal(modalContent, document.body);
};
