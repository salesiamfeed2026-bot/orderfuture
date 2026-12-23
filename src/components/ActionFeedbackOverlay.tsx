import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CuteIcon } from './CuteIcons';

export type FeedbackTone = 'confirm' | 'record' | 'warning' | 'copy' | 'move';

export function classifyFeedbackTone(message: string): FeedbackTone {
  const msg = message.toLowerCase();

  // High-priority warning / insufficient stock / validation / error messages
  if (
    /ไม่พอ|เกิน|ติดลบ|ขาด|ปิดวันหยุด|ปิดหยุด|ไม่สามารถ|กรุณา|ไม่พบ|ซ้ำ|ผิด|ต้องมี|ล้มเหลว|ไม่มีรายการ|สูงสุด|ไม่มียอด|ยังไม่มี|ไม่ตรง/.test(
      msg
    )
  ) {
    return 'warning';
  }

  // Export / copy / PDF / LINE share
  if (/คัดลอก|ดาวน์โหลด|บันทึกรูป|ส่งออก|ลิงก์/.test(msg)) {
    return 'copy';
  }

  // Confirm / approve / paid / close cycle / cloud sync victory
  if (/คอนเฟิร์ม|อนุมัติ|รับเงิน|มัดจำ|ปิดรอบ|ซิงก์|เชื่อมข้อมูลทีม|ตั้งรหัสเชื่อมทีมสำเร็จ/.test(msg)) {
    return 'confirm';
  }

  // Move / delete / cancel / reset
  if (/ย้าย|ลบ|ยกเลิก|รีเซ็ต|คืนยอด|เปลี่ยนเป็น|ถอดสิทธิ์|ออกจาก/.test(msg)) {
    return 'move';
  }

  // Default: recording / saving / booking / adding amounts
  return 'record';
}

interface ActiveBurst {
  id: number;
  message: string;
  tone: FeedbackTone;
}

const CONFETTI_PARTICLES = [
  { tx: -115, ty: -62, rot: -140, color: '#fbbf24', size: 10 },
  { tx: -82, ty: -88, rot: -90, color: '#fb7185', size: 12 },
  { tx: -46, ty: -96, rot: 80, color: '#34d399', size: 9 },
  { tx: 0, ty: -108, rot: 120, color: '#38bdf8', size: 11 },
  { tx: 48, ty: -94, rot: -110, color: '#fde047', size: 10 },
  { tx: 86, ty: -82, rot: 160, color: '#c084fc', size: 12 },
  { tx: 118, ty: -56, rot: 95, color: '#fb7185', size: 9 },
  { tx: -98, ty: -18, rot: -60, color: '#34d399', size: 8 },
  { tx: 102, ty: -14, rot: 75, color: '#fbbf24', size: 8 },
];

const TONE_STYLES: Record<
  FeedbackTone,
  {
    card: string;
    ring: string;
    iconWrap: string;
    icon: 'check' | 'sparkles' | 'warning' | 'share' | 'swap';
    badgeText: string;
  }
> = {
  confirm: {
    card: 'bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-600 text-white border-emerald-200/80 shadow-[0_16px_40px_-10px_rgba(16,185,129,0.72)]',
    ring: 'border-amber-300',
    iconWrap: 'bg-white/25',
    icon: 'check',
    badgeText: 'ยืนยันสำเร็จ!',
  },
  record: {
    card: 'bg-gradient-to-r from-slate-900 via-rose-700 to-amber-600 text-white border-white/40 shadow-[0_16px_40px_-10px_rgba(225,29,72,0.62)]',
    ring: 'border-rose-300',
    iconWrap: 'bg-white/20',
    icon: 'sparkles',
    badgeText: 'ลงยอดเรียบร้อย!',
  },
  warning: {
    card: 'bg-gradient-to-r from-rose-600 via-red-600 to-orange-500 text-white border-amber-200/90 shadow-[0_16px_42px_-8px_rgba(225,29,72,0.82)]',
    ring: 'border-rose-400',
    iconWrap: 'bg-white/25',
    icon: 'warning',
    badgeText: 'แจ้งเตือนสำคัญ!',
  },
  copy: {
    card: 'bg-gradient-to-r from-sky-600 via-cyan-500 to-blue-600 text-white border-sky-200/85 shadow-[0_16px_38px_-10px_rgba(14,165,233,0.68)]',
    ring: 'border-sky-300',
    iconWrap: 'bg-white/25',
    icon: 'share',
    badgeText: 'ส่งออกเรียบร้อย!',
  },
  move: {
    card: 'bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-600 text-white border-violet-200/80 shadow-[0_16px_38px_-10px_rgba(139,92,246,0.66)]',
    ring: 'border-violet-300',
    iconWrap: 'bg-white/25',
    icon: 'swap',
    badgeText: 'อัปเดตแล้ว!',
  },
};

interface ActionFeedbackOverlayProps {
  message: string | null;
}

export const ActionFeedbackOverlay: React.FC<ActionFeedbackOverlayProps> = ({ message }) => {
  const [burst, setBurst] = useState<ActiveBurst | null>(null);
  const idRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!message) {
      setBurst(null);
      return;
    }
    idRef.current += 1;
    const tone = classifyFeedbackTone(message);
    setBurst({ id: idRef.current, message, tone });

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setBurst(null);
    }, tone === 'warning' ? 2800 : 2100);
  }, [message]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <AnimatePresence>
      {burst && (
        <div
          key={burst.id}
          role={burst.tone === 'warning' ? 'alert' : 'status'}
          aria-live={burst.tone === 'warning' ? 'assertive' : 'polite'}
          className="no-print pointer-events-none fixed inset-x-0 top-[70px] lg:top-6 z-[110] flex flex-col items-center px-4"
        >
          {/* Animated Particle Burst Behind Banner */}
          <div className="relative flex items-center justify-center">
            {(burst.tone === 'confirm' || burst.tone === 'record') &&
              CONFETTI_PARTICLES.map((p, idx) => (
                <motion.span
                  key={idx}
                  initial={{ x: 0, y: 12, scale: 0.4, opacity: 1, rotate: 0 }}
                  animate={{
                    x: p.tx,
                    y: p.ty + 36,
                    scale: [0.4, 1.25, 0.3],
                    opacity: [1, 1, 0],
                    rotate: p.rot,
                  }}
                  transition={{
                    type: 'tween',
                    duration: burst.tone === 'confirm' ? 0.92 : 0.72,
                    delay: idx * 0.02,
                    ease: 'easeOut',
                  }}
                  style={{
                    width: p.size,
                    height: p.size,
                    backgroundColor: p.color,
                  }}
                  className="absolute rounded-[3px] shadow-sm"
                />
              ))}

            {/* Ripple Ring for Confirm / Warning */}
            {(burst.tone === 'confirm' || burst.tone === 'warning' || burst.tone === 'record') && (
              <motion.span
                initial={{ scale: 0.6, opacity: 0.9 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ type: 'tween', duration: 0.65, ease: 'easeOut' }}
                className={`absolute inset-0 rounded-3xl border-[3px] ${TONE_STYLES[burst.tone].ring}`}
              />
            )}

            {/* Flying Paper Plane on Copy / Download */}
            {burst.tone === 'copy' && (
              <motion.span
                initial={{ x: -160, y: 18, rotate: -18, opacity: 0, scale: 0.7 }}
                animate={{ x: 160, y: -32, rotate: 12, opacity: [0, 1, 0], scale: 1.1 }}
                transition={{ type: 'tween', duration: 0.78, ease: 'easeInOut' }}
                className="absolute text-[24px]"
                aria-hidden="true"
              >
                ✈️
              </motion.span>
            )}

            {/* Main Animated Toast Card */}
            <motion.div
              initial={
                burst.tone === 'warning'
                  ? { opacity: 0, y: -22, scale: 0.88 }
                  : { opacity: 0, y: -28, scale: 0.78 }
              }
              animate={
                burst.tone === 'warning'
                  ? { opacity: 1, y: 0, scale: 1, x: [0, -10, 10, -8, 8, -4, 4, 0] }
                  : { opacity: 1, y: 0, scale: [0.78, 1.07, 1] }
              }
              exit={{ opacity: 0, y: -18, scale: 0.88 }}
              transition={
                burst.tone === 'warning'
                  ? { type: 'tween', duration: 0.48, ease: 'easeOut' }
                  : { type: 'tween', duration: 0.36, ease: 'easeOut' }
              }
              className={`relative flex items-center gap-3 px-4 py-3 rounded-2xl border max-w-md backdrop-blur-md ${
                TONE_STYLES[burst.tone].card
              }`}
            >
              {/* Cute Expressive Icon Badge */}
              <motion.span
                animate={
                  burst.tone === 'warning'
                    ? { rotate: [0, -14, 14, -10, 10, 0] }
                    : { scale: [1, 1.24, 1] }
                }
                transition={{ type: 'tween', duration: 0.55, ease: 'easeInOut' }}
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  TONE_STYLES[burst.tone].iconWrap
                }`}
              >
                <CuteIcon name={TONE_STYLES[burst.tone].icon} size={26} ambient />
              </motion.span>

              <div className="min-w-0">
                <p className="font-label text-[11px] font-bold uppercase tracking-wide text-white/90 leading-tight">
                  {TONE_STYLES[burst.tone].badgeText}
                </p>
                <p className="font-body text-[13.5px] font-semibold text-white leading-snug">
                  {burst.message}
                </p>
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};
