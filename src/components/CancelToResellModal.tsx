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
  const [reason, setReason] = useState(REASON_PRESETS[2]);
  const [goToSurplusAfter, setGoToSurplusAfter] = useState(false);

  useEffect(() => {
    if (!reservation) return;
    setMode('reduce');
    const half = Math.max(0, Math.round(reservation.kg / 2));
    setNewKgInput(String(half));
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

  const applyDestination = (destination: 'resell' | 'surplus') => {
    if (mode === 'reduce' && reducedToKg >= originalKg) {
      showToast('กรุณาใส่น้ำหนักใหม่ที่น้อยกว่ายอดเดิม หรือเลือกยกเลิกทั้งหมด');
      return;
    }
    if (freedKg <= 0) {
      showToast('ไม่มียอดที่คืนออกมา กรุณาตรวจสอบน้ำหนักใหม่');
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

    if (destination === 'surplus') {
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
        `${mode === 'cancel' ? 'ยกเลิกบิล' : 'ลดยอด'} ${reservation.customer} แล้ว · ส่ง ${freedKg.toLocaleString()} กก. เข้าหน้าขายของเหลือประจำวันแล้ว`
      );
      if (goToSurplusAfter) {
        onClose();
        setScreen('daily-surplus');
        return;
      }
    } else {
      showToast(
        mode === 'cancel'
          ? `ยกเลิกบิล ${reservation.customer} · คืน ${freedKg.toLocaleString()} กก. เป็นยอดรอหาลูกค้าใหม่ (ราคาปกติ)`
          : `ลดยอด ${reservation.customer} เหลือ ${reducedToKg.toLocaleString()} กก. · คืน ${freedKg.toLocaleString()} กก. รอหาลูกค้าใหม่`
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
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
      >
        {/* Clean Header */}
        <div className="px-5 py-4 bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-[17px] font-bold truncate">
              ลูกค้าลดยอด / ยกเลิกออร์เดอร์
            </h2>
            <p className="font-body text-[12px] text-slate-300 truncate mt-0.5">
              {reservation.customer} · {reservation.product} ({originalKg.toLocaleString()} กก.)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <CuteIcon name="close" size={16} />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          {/* Mode toggle */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('reduce');
                setReason(REASON_PRESETS[2]);
              }}
              className={`h-10 rounded-lg font-label text-[13px] font-bold transition-all cursor-pointer ${
                mode === 'reduce'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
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
              className={`h-10 rounded-lg font-label text-[13px] font-bold transition-all cursor-pointer ${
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
                ยอดใหม่ที่ลูกค้ารับ (กก.) — จากเดิม {originalKg.toLocaleString()} กก.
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
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-4 py-3 flex items-center justify-between gap-2">
            <span className="font-label text-[13px] font-semibold text-slate-700 dark:text-slate-200">
              ยอดที่ว่างคืนออกมา
            </span>
            <span className="font-mono text-[20px] font-bold text-slate-900 dark:text-white tabular-nums">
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
                  className={`px-2.5 py-1 rounded-lg font-label text-[11.5px] font-semibold border transition-colors cursor-pointer ${
                    reason === preset
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* THE 2 EXPLICIT CHOICES (No auto-dump to surplus!) */}
          <div className="flex flex-col gap-2 pt-1">
            <p className="font-label text-[12.5px] font-bold text-slate-700 dark:text-slate-200">
              เลือกปลายทางสำหรับ {freedKg.toLocaleString()} กก. นี้:
            </p>

            <button
              type="button"
              disabled={freedKg <= 0}
              onClick={() => applyDestination('resell')}
              className="w-full p-3.5 rounded-2xl border border-sky-300 dark:border-sky-700 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-950/65 text-left flex flex-col gap-0.5 transition-colors disabled:opacity-45 cursor-pointer"
            >
              <span className="font-display text-[14.5px] font-bold text-sky-900 dark:text-sky-100">
                1. คืนเป็นยอดรอหาลูกค้าใหม่ (ราคาปกติ)
              </span>
              <span className="font-body text-[12px] text-sky-800/80 dark:text-sky-200/80">
                เหมาะสำหรับช่วงเช้าที่ยังหาคนซื้อราคาเต็มแทนได้ — ไม่โยนเข้าของเหลือ
              </span>
            </button>

            <button
              type="button"
              disabled={freedKg <= 0}
              onClick={() => applyDestination('surplus')}
              className="w-full p-3.5 rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/65 text-left flex flex-col gap-0.5 transition-colors disabled:opacity-45 cursor-pointer"
            >
              <span className="font-display text-[14.5px] font-bold text-amber-900 dark:text-amber-100">
                2. ส่งเข้าของเหลือประจำวัน (ควรรีบขาย)
              </span>
              <span className="font-body text-[12px] text-amber-800/80 dark:text-amber-200/80">
                เหมาะสำหรับใกล้ปิดรอบ ต้องรีบระบายพร้อมส่วนลดและทำสรุปส่งลูกค้า
              </span>
            </button>

            <label className="flex items-center gap-2 px-1 pt-0.5 cursor-pointer">
              <input
                type="checkbox"
                checked={goToSurplusAfter}
                onChange={(e) => setGoToSurplusAfter(e.target.checked)}
                className="w-4 h-4 accent-amber-600"
              />
              <span className="font-label text-[12px] text-slate-600 dark:text-slate-300">
                ถ้าเลือกข้อ 2 ให้เปิดหน้าขายของเหลือประจำวันต่อทันที
              </span>
            </label>
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-slate-300 dark:border-slate-600 font-label text-[12.5px] font-semibold cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </motion.div>
    </div>,
    document.body
  );
};
