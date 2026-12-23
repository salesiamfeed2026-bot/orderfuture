import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { normalizeProductBaseName, useAppStore } from '../store/useAppStore';
import type { ReservationItem } from '../types';
import { CuteIcon } from './CuteIcons';

interface CancelToResellModalProps {
  reservation: ReservationItem | null;
  onClose: () => void;
}

const REASON_PRESETS = [
  'ลูกค้ายกเลิกไม่รับของ',
  'ลูกค้าขอเลื่อนวัน',
  'ลูกค้าลดยอดสั่ง',
  'รถลูกค้าไม่พร้อมมารับ',
];

export const CancelToResellModal: React.FC<CancelToResellModalProps> = ({
  reservation,
  onClose,
}) => {
  const {
    state,
    updateReservationDetails,
    setReservationStatus,
    addSurplusLotsBatch,
    setScreen,
    showToast,
  } = useAppStore();

  const [mode, setMode] = useState<'reduce' | 'cancel'>('reduce');
  const [newKgInput, setNewKgInput] = useState('');
  const [sendToSurplus, setSendToSurplus] = useState(true);
  const [reason, setReason] = useState(REASON_PRESETS[2]);
  const [goToSurplusAfter, setGoToSurplusAfter] = useState(false);

  useEffect(() => {
    if (!reservation) return;
    setMode('reduce');
    const half = Math.max(0, Math.round(reservation.kg / 2));
    setNewKgInput(String(half));
    setSendToSurplus(true);
    setReason(REASON_PRESETS[2]);
    setGoToSurplusAfter(false);
  }, [reservation]);

  if (!reservation) return null;

  const originalKg = reservation.kg;
  const reducedToKg = Math.max(0, Math.min(originalKg, Math.round(Number(newKgInput) || 0)));
  const freedKg = mode === 'cancel' ? originalKg : Math.max(0, originalKg - reducedToKg);

  const baseProd = normalizeProductBaseName(reservation.product);
  const announcedPrice =
    state.announcedPrices[reservation.product] ??
    state.announcedPrices[baseProd] ??
    reservation.price ??
    60;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'reduce' && reducedToKg >= originalKg) {
      showToast('กรุณาใส่น้ำหนักใหม่ที่น้อยกว่ายอดเดิม หรือเลือกยกเลิกทั้งหมด');
      return;
    }

    if (mode === 'cancel' || reducedToKg === 0) {
      setReservationStatus(reservation.id, 'ยกเลิก');
    } else {
      updateReservationDetails(reservation.id, reducedToKg, reservation.price, {
        customer: reservation.customer,
        product: reservation.product,
        shiftId: reservation.shiftId,
        paid: reservation.paid,
        useAnnouncedPrice: reservation.useAnnouncedPrice,
      });
    }

    if (sendToSurplus && freedKg > 0) {
      const tag = `คืนจาก ${reservation.customer.trim().slice(0, 12)}`;
      addSurplusLotsBatch(
        [
          {
            product: reservation.product,
            lotCode: `${tag} (${reason})`,
            ageDays: 0,
            condition: 'ควรรีบขาย',
            remainingKg: freedKg,
            announcedPrice: announcedPrice > 0 ? announcedPrice : 60,
          },
        ],
        'append'
      );
      showToast(
        `${mode === 'cancel' ? 'ยกเลิกบิล' : 'ลดยอด'} ${reservation.customer} แล้ว — ส่งคืน ${freedKg.toLocaleString()} กก. เข้าหน้าขายของเหลือเพื่อหาคนซื้อใหม่แล้ว!`
      );
      if (goToSurplusAfter) {
        onClose();
        setScreen('daily-surplus');
        return;
      }
    } else {
      showToast(
        mode === 'cancel'
          ? `ยกเลิกบิล ${reservation.customer} คืนสต็อก ${freedKg.toLocaleString()} กก. แล้ว`
          : `ลดยอด ${reservation.customer} เหลือ ${reducedToKg.toLocaleString()} กก. (คืนสต็อก ${freedKg.toLocaleString()} กก.)`
      );
    }

    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.form
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        onSubmit={handleConfirm}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3.5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-[16px] font-bold truncate">
              ลูกค้าลดยอด / ยกเลิก → หาคนซื้อใหม่
            </h2>
            <p className="font-label text-[11.5px] text-white/90 truncate">
              {reservation.customer} · {reservation.product} ({originalKg.toLocaleString()} กก.)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center shrink-0"
          >
            <CuteIcon name="close" size={16} />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3.5">
          {/* Mode toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('reduce');
                setReason(REASON_PRESETS[2]);
              }}
              className={`h-10 rounded-xl font-label text-[13px] font-bold transition-all ${
                mode === 'reduce'
                  ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ลดยอดบางส่วน
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('cancel');
                setReason(REASON_PRESETS[0]);
              }}
              className={`h-10 rounded-xl font-label text-[13px] font-bold transition-all ${
                mode === 'cancel'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ยกเลิกทั้งหมด
            </button>
          </div>

          {mode === 'reduce' && (
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">
                ลูกค้าขอรับใหม่เหลือ (กก.) — จากเดิม {originalKg.toLocaleString()} กก.
              </span>
              <input
                type="number"
                min={0}
                max={originalKg}
                value={newKgInput}
                onChange={(e) => setNewKgInput(e.target.value)}
                className="h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-[16px] font-bold text-right tabular-nums"
              />
            </label>
          )}

          {/* Freed amount highlight */}
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="font-label text-[12.5px] font-semibold text-amber-900 dark:text-amber-200">
              ยอดที่ว่างคืนออกมา
            </span>
            <span className="font-mono text-[18px] font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
              {freedKg.toLocaleString()} กก.
            </span>
          </div>

          {/* Reason quick chips */}
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
              สาเหตุ (เลือกด่วนได้)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`px-2.5 py-1 rounded-xl font-label text-[11.5px] font-semibold border transition-colors ${
                    reason === preset
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Send to Daily Surplus toggle */}
          <label className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={sendToSurplus}
              onChange={(e) => setSendToSurplus(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-emerald-600"
            />
            <span className="flex flex-col">
              <span className="font-label text-[13px] font-bold text-emerald-900 dark:text-emerald-200">
                ส่ง {freedKg.toLocaleString()} กก. ไปหน้า “ขายของเหลือประจำวัน” ทันที
              </span>
              <span className="font-body text-[11.5px] text-emerald-800/80 dark:text-emerald-300/80">
                ตั้งสถานะเป็น “ควรรีบขาย” เพื่อหาคนใหม่มารับแทนได้เลย
              </span>
            </span>
          </label>

          {sendToSurplus && (
            <label className="flex items-center gap-2 px-1 cursor-pointer">
              <input
                type="checkbox"
                checked={goToSurplusAfter}
                onChange={(e) => setGoToSurplusAfter(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
              <span className="font-label text-[12px] text-slate-600 dark:text-slate-300">
                บันทึกแล้วเปิดหน้า “ขายของเหลือประจำวัน” ต่อทันที
              </span>
            </label>
          )}
        </div>

        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-600 font-label text-[13px] font-semibold"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={freedKg <= 0}
            className="h-10 px-5 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 hover:from-orange-600 hover:to-rose-700 text-white font-label text-[13px] font-bold shadow-md disabled:opacity-45"
          >
            {sendToSurplus ? 'ยืนยัน & ส่งหาคนซื้อใหม่' : 'ยืนยันคืนสต็อก'}
          </button>
        </div>
      </motion.form>
    </div>,
    document.body
  );
};
