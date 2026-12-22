import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ScreenId } from '../types';
import { PilotChickMascot, type LoginMascotMood } from './LoginRocketScene';

interface NongKaiCompanionProps {
  screen: ScreenId;
}

const SCREEN_GREETINGS: Record<ScreenId, string[]> = {
  login: ['กรอกรหัสเลยจ้า!'],
  home: ['วันนี้ลุยยอดไหนดี?', 'สู้ๆ นะครับ!', 'จิ้มน้องได้นะ!'],
  'daily-control': ['เช็กคิวรถกันเลย!', 'นน.เฉลี่ยพร้อมแล้ว', 'ส่งไวทันใจ!'],
  'preorder-hub': ['รดน้ำออเดอร์ให้งอกงาม!', 'จองล่วงหน้าไม่พลาด!', '14 กะพร้อมลุย!'],
  'preorder-desktop': ['ตารางคอมพ์ดูง่ายมาก!', 'เช็กกะสบายตาเลย'],
  'daily-surplus': ['จัดการของเหลือสบาย!', 'อาบฟองสดใสเลย!', 'ใกล้หมดแล้วจ้า!'],
  'customer-confirm': ['ลูกค้าคอนเฟิร์มแล้ว!', 'ส่งใบสรุปได้เลย'],
  settings: ['ปรับตั้งค่าได้ตามใจ!', 'ช่างไก่พร้อมซ่อม!'],
};

export const NongKaiCompanion: React.FC<NongKaiCompanionProps> = ({ screen }) => {
  const [tapCount, setTapCount] = useState(0);
  const [mood, setMood] = useState<LoginMascotMood>('idle');
  const [bubbleOpen, setBubbleOpen] = useState(true);
  const [minimized, setMinimized] = useState(false);
  const [phraseIdx, setPhraseIdx] = useState(0);

  const phrases = SCREEN_GREETINGS[screen] || SCREEN_GREETINGS.home;
  const activePhrase = phrases[phraseIdx % phrases.length];

  // Greet briefly whenever switching screens
  useEffect(() => {
    setPhraseIdx(0);
    setMood('ready');
    setBubbleOpen(true);
    const calmTimer = window.setTimeout(() => setMood('idle'), 900);
    const hideTimer = window.setTimeout(() => setBubbleOpen(false), 3800);
    return () => {
      window.clearTimeout(calmTimer);
      window.clearTimeout(hideTimer);
    };
  }, [screen]);

  const handleTap = () => {
    setTapCount((c) => c + 1);
    setPhraseIdx((i) => (i + 1) % phrases.length);
    setMood('ready');
    setBubbleOpen(true);
    window.setTimeout(() => setMood('idle'), 780);
  };

  if (minimized) {
    return (
      <motion.button
        type="button"
        onClick={() => {
          setMinimized(false);
          setBubbleOpen(true);
        }}
        whileHover={{ scale: 1.12 }}
        whileTap={{ scale: 0.9 }}
        aria-label="เรียกน้องไก่นักบิน"
        className="no-print fixed bottom-[72px] lg:bottom-4 right-3 z-40 w-11 h-11 rounded-full bg-gradient-to-br from-amber-300 via-yellow-300 to-rose-400 border-2 border-white shadow-[0_8px_20px_-4px_rgba(244,63,94,0.55)] flex items-center justify-center"
      >
        <span className="text-[18px] leading-none" role="img" aria-label="ไก่">
          🐥
        </span>
      </motion.button>
    );
  }

  return (
    <div
      className="no-print fixed bottom-[68px] lg:bottom-3.5 right-2.5 lg:right-4 z-40 flex flex-col items-end pointer-events-none select-none"
      aria-live="polite"
    >
      {/* Cute speech bubble */}
      <AnimatePresence mode="wait">
        {bubbleOpen && (
          <motion.div
            key={`${screen}-${phraseIdx}`}
            initial={{ opacity: 0, y: 8, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.88 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className="pointer-events-auto mb-0.5 mr-1 flex items-center gap-1.5 px-3 py-1 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-rose-200/80 dark:border-white/20 shadow-[0_8px_22px_-8px_rgba(15,23,42,0.28)]"
          >
            <span className="font-label text-[11.5px] font-bold text-slate-800 dark:text-amber-200 whitespace-nowrap">
              {activePhrase}
            </span>
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label="ซ่อนน้องไก่ชั่วคราว"
              className="w-4 h-4 rounded-full bg-slate-200/80 dark:bg-white/15 hover:bg-rose-200 text-slate-600 dark:text-slate-300 text-[10px] leading-none flex items-center justify-center"
            >
              ×
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scaled-down Nong Kai Mascot with quick-hide hover button */}
      <div className="relative pointer-events-auto group">
        {!bubbleOpen && (
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="ซ่อนน้องไก่"
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity absolute -top-1 -left-1 z-30 w-5 h-5 rounded-full bg-slate-900/75 text-white text-[11px] flex items-center justify-center"
          >
            ×
          </button>
        )}
        <div className="scale-[0.76] sm:scale-[0.84] origin-bottom-right -mb-2">
          <PilotChickMascot
            mood={mood}
            pinLength={0}
            tapCount={tapCount}
            onTap={handleTap}
          />
        </div>
      </div>
    </div>
  );
};
