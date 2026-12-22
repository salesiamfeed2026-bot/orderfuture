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
  }, [reservation, initialShift, state.products]);

  useEffect(() => {
    if (!reservation) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reservation, onClose]);

  if (!reservation) return null;

  const targetShiftId = `${dayIndex}-${shiftCode}`;
  const dayInfo = getSaleDayInfo(dayIndex);
  const baseProd = normalizeProductBaseName(product || reservation.product);
  const resBaseProd = normalizeProductBaseName(reservation.product);
  const ownShiftId = reservation.shiftId || `${initialShift.dayIndex}-${initialShift.shift}`;

  const ownShiftChronoIdx = SHIFTS_14.findIndex((s) => s.id === ownShiftId);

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
      reservation.status !== 'ยกเลิก' && baseProd === resBaseProd && isSelfIncludedChrono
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
    reservation.price ??
    60;

  const cleanKg = Math.max(0, Math.round(Number(kgInput) || 0));
  const cleanPrice = useAnnouncedPrice ? 0 : Math.max(0, Math.round(Number(priceInput) || 0));
  const lineTotal = cleanKg * cleanPrice;
  const projectedRemaining = activeSlotInfo.availableKg - cleanKg;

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
                projectedRemaining < 0
                  ? 'text-light-error dark:text-dark-error font-semibold'
                  : 'text-success dark:text-success-container font-semibold'
              }
            >
              {projectedRemaining < 0
                ? `หลังแก้จะขาด ${Math.abs(projectedRemaining).toLocaleString()} กก.`
                : `หลังแก้เหลือ ${projectedRemaining.toLocaleString()} กก.`}
            </span>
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
    </div>
  );

  return createPortal(modalContent, document.body);
};
