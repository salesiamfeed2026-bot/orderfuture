import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAppStore } from '../store/useAppStore';
import { CuteIcon } from './CuteIcons';
import { EASE_SETTLE } from './MotionUI';

type MascotPose = 'idle' | 'weekly' | 'daily' | 'tap' | 'launch-weekly' | 'launch-daily';
type LaunchTarget = 'weekly' | 'daily' | null;

const IDLE_PHRASES = [
  'เย้! เข้ามาแล้ว วันนี้ทำโหมดไหนดี?',
  'ลองชี้ที่ปุ่มใหญ่ๆ ดูสิ น้องมีท่าใหม่ด้วย!',
  'จิ้มตัวน้องไก่ทักทายได้น้า~',
];

const TAP_PHRASES = [
  'กุ๊กๆ! พร้อมลุยไปกับพี่แล้ว!',
  'วันนี้ยอดขายปังแน่นอน!',
  'เลือกปุ่มใหญ่เลย เดี๋ยวน้องพาบินไป!',
];

const WEEKLY_PHRASES = [
  'งานรายสัปดาห์! ไปเริ่มขั้นที่ 1 ไฟล์แพลนนิ่งกันเลย',
  'เสาร์–อาทิตย์นี้ รับจอง 14 กะแบบสบายๆ!',
];

const DAILY_PHRASES = [
  'งานรายวัน! ไปเช็กคิวไก่ประกัน & ลงรถจริงกัน',
  'รถเข้าจริงไม่ตรงแพลน เดี๋ยวน้องช่วยเทียบให้!',
];

// ================================================================
// Giant Expressive Nong Kai Mascot (Centerpiece above the 2 cards)
// Changes outfit, props, lean direction, expression & speech bubble!
// ================================================================
const GiantNongKaiHero: React.FC<{
  pose: MascotPose;
  caption: string;
  tapCount: number;
  onTap: () => void;
}> = ({ pose, caption, tapCount, onTap }) => {
  const isWeekly = pose === 'weekly' || pose === 'launch-weekly';
  const isDaily = pose === 'daily' || pose === 'launch-daily';
  const isLaunching = pose === 'launch-weekly' || pose === 'launch-daily';
  const isTap = pose === 'tap';

  const bodyAnimate =
    pose === 'launch-weekly'
      ? { y: -22, scale: 1.12, rotate: 0 }
      : pose === 'launch-daily'
        ? { x: 18, y: -14, scale: 1.12, rotate: 6 }
        : pose === 'weekly'
          ? { x: -16, y: [0, -10, 0], rotate: [-4, -9, -4], scale: 1.05 }
          : pose === 'daily'
            ? { x: 16, y: [0, -10, 0], rotate: [4, 9, 4], scale: 1.05 }
            : pose === 'tap'
              ? { y: [0, -24, 0, -10, 0], scale: [1, 1.12, 0.96, 1.05, 1], rotate: [0, -6, 6, 0] }
              : { y: [0, -7, 0], rotate: [0, -1.8, 1.8, 0], scale: 1 };

  const bodyTransition =
    isLaunching
      ? { type: 'spring' as const, stiffness: 300, damping: 18 }
      : isTap
        ? { type: 'tween' as const, duration: 0.6, ease: 'easeOut' as const }
        : isWeekly || isDaily
          ? { type: 'tween' as const, duration: 0.8, repeat: Infinity, ease: 'easeInOut' as const }
          : { type: 'tween' as const, duration: 3.2, repeat: Infinity, ease: 'easeInOut' as const };

  return (
    <div className="relative flex flex-col items-center select-none z-20">
      {/* Expressive Speech Bubble (like Login, but BIGGER & clearer!) */}
      <div className="min-h-[48px] flex items-end justify-center mb-1.5 px-2">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${pose}-${caption}`}
            initial={{ opacity: 0, y: 10, scale: 0.86 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className={`relative px-5 py-2 rounded-3xl border shadow-[0_14px_30px_-10px_rgba(15,23,42,0.28)] backdrop-blur-md text-center max-w-[90vw] ${
              isWeekly
                ? 'bg-gradient-to-r from-rose-500 via-pink-500 to-indigo-500 text-white border-white/70'
                : isDaily
                  ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-emerald-500 text-slate-950 border-white/80'
                  : 'bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-amber-100 border-rose-200/80 dark:border-white/25'
            }`}
          >
            <span className="font-display text-[14.5px] sm:text-[16px] font-bold tracking-tight">
              {caption}
            </span>
            <span
              aria-hidden="true"
              className={`absolute left-1/2 -bottom-2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 ${
                isWeekly
                  ? 'bg-pink-500 border-r border-b border-white/60'
                  : isDaily
                    ? 'bg-orange-400 border-r border-b border-white/70'
                    : 'bg-white dark:bg-slate-900 border-r border-b border-rose-200/80 dark:border-white/25'
              }`}
            />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Giant Interactive Chicken Button */}
      <motion.button
        type="button"
        onClick={onTap}
        aria-label="น้องไก่ต้อนรับ กดเพื่อทักทาย"
        animate={bodyAnimate}
        transition={bodyTransition}
        whileHover={{ scale: 1.07 }}
        whileTap={{ scale: 0.92 }}
        className="relative w-[132px] h-[126px] sm:w-[164px] sm:h-[156px] flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-brand-red rounded-full"
      >
        {/* Dynamic Aura Behind Giant Chick */}
        <motion.span
          aria-hidden="true"
          animate={{
            scale: isWeekly || isDaily || isTap ? [1, 1.18, 1] : [1, 1.06, 1],
            opacity: isWeekly || isDaily || isTap ? 0.85 : 0.55,
          }}
          transition={{ type: 'tween', duration: isWeekly || isDaily ? 0.9 : 2.6, repeat: Infinity }}
          className={`absolute inset-2 rounded-full blur-xl transition-colors duration-300 ${
            isWeekly
              ? 'bg-gradient-to-br from-rose-400/75 via-pink-400/65 to-indigo-400/70'
              : isDaily
                ? 'bg-gradient-to-br from-amber-300/80 via-orange-300/65 to-emerald-400/70'
                : 'bg-gradient-to-br from-amber-200/70 via-rose-200/60 to-sky-300/60 dark:from-amber-400/35 dark:via-rose-500/35 dark:to-cyan-400/35'
          }`}
        />

        {/* Tap / Mode Switch Sparkle Ring Burst */}
        <AnimatePresence>
          {(tapCount > 0 || isWeekly || isDaily) && (
            <motion.span
              key={`ring-${tapCount}-${pose}`}
              aria-hidden="true"
              initial={{ opacity: 0.95, scale: 0.6 }}
              animate={{ opacity: 0, scale: 1.55 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'tween', duration: 0.58, ease: 'easeOut' }}
              className={`pointer-events-none absolute inset-1 rounded-full border-[3px] ${
                isWeekly ? 'border-pink-400' : isDaily ? 'border-amber-400' : 'border-rose-400'
              }`}
            />
          )}
        </AnimatePresence>

        {/* Orbiting Cute Sparkles */}
        {(isWeekly || isDaily || isTap) && (
          <>
            <motion.span
              aria-hidden="true"
              animate={{ y: [-4, -14, -4], scale: [0.85, 1.25, 0.85], opacity: [0.6, 1, 0.6] }}
              transition={{ type: 'tween', duration: 1.1, repeat: Infinity }}
              className="absolute -left-2 top-5 w-3.5 h-3.5 rounded-full bg-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.9)]"
            />
            <motion.span
              aria-hidden="true"
              animate={{ y: [-2, -16, -2], scale: [0.8, 1.2, 0.8], opacity: [0.6, 1, 0.6] }}
              transition={{ type: 'tween', duration: 1.3, repeat: Infinity, delay: 0.25 }}
              className={`absolute -right-2 top-7 w-4 h-4 rounded-full shadow-lg ${
                isWeekly ? 'bg-pink-400' : 'bg-emerald-400'
              }`}
            />
            <motion.span
              aria-hidden="true"
              animate={{ y: [0, -10, 0], opacity: [0.5, 1, 0.5] }}
              transition={{ type: 'tween', duration: 0.9, repeat: Infinity, delay: 0.1 }}
              className="absolute right-3 -top-1 w-2.5 h-2.5 rounded-full bg-white shadow-[0_0_10px_#fff]"
            />
          </>
        )}

        {/* Giant Vector Nong Kai with Pose-Driven Outfits & Props */}
        <svg
          viewBox="0 0 180 172"
          className="relative w-full h-full drop-shadow-[0_16px_26px_rgba(15,23,42,0.3)]"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="giantChickBody" x1="90" y1="28" x2="90" y2="152" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fffdf0" />
              <stop offset="56%" stopColor="#fde68a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
            <linearGradient id="giantComb" x1="90" y1="14" x2="90" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
            <linearGradient id="giantScarfDaily" x1="40" y1="112" x2="140" y2="132" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
            <linearGradient id="giantScarfWeekly" x1="40" y1="112" x2="140" y2="132" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ec4899" />
              <stop offset="100%" stopColor="#6366f1" />
            </linearGradient>
          </defs>

          {/* Cute Little Feet */}
          <path d="M70 150 L64 162 M70 150 L70 163 M70 150 L76 161" stroke="#ea580c" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M110 150 L104 161 M110 150 L110 163 M110 150 L116 162" stroke="#ea580c" strokeWidth="5.5" strokeLinecap="round" />

          {/* Left Wing */}
          <motion.g
            style={{ originX: '48px', originY: '104px' }}
            animate={
              isWeekly
                ? { rotate: [-28, 12, -28] }
                : isDaily || isTap
                  ? { rotate: [-18, -36, -18] }
                  : { rotate: [0, -10, 0] }
            }
            transition={{ type: 'tween', duration: isWeekly || isDaily ? 0.36 : 1.6, repeat: Infinity }}
          >
            <ellipse cx="38" cy="108" rx="19" ry="12.5" transform="rotate(-22 38 108)" fill="#fde68a" stroke="#f59e0b" strokeWidth="3" />
          </motion.g>

          {/* Right Wing */}
          <motion.g
            style={{ originX: '132px', originY: '104px' }}
            animate={
              isDaily
                ? { rotate: [26, -14, 26] }
                : isWeekly || isTap
                  ? { rotate: [16, 36, 16] }
                  : { rotate: [0, 10, 0] }
            }
            transition={{ type: 'tween', duration: isWeekly || isDaily ? 0.36 : 1.6, repeat: Infinity }}
          >
            <ellipse cx="142" cy="108" rx="19" ry="12.5" transform="rotate(22 142 108)" fill="#fde68a" stroke="#f59e0b" strokeWidth="3" />
          </motion.g>

          {/* Classic Red Comb */}
          <path
            d="M72 44 C69 24, 83 22, 87 36 C91 16, 106 18, 103 38 C111 28, 121 36, 110 47 Z"
            fill="url(#giantComb)"
            stroke="#be123c"
            strokeWidth="1.8"
          />

          {/* Plump Round Chick Body */}
          <ellipse cx="90" cy="98" rx="54" ry="52" fill="url(#giantChickBody)" stroke="#f59e0b" strokeWidth="3.5" />
          {/* Soft Belly Highlight */}
          <ellipse cx="90" cy="118" rx="34" ry="26" fill="#fffbeb" opacity="0.72" />

          {/* Scarf matching active mode */}
          {isWeekly && (
            <g>
              <path d="M46 112 Q90 128 134 112 L130 126 Q90 142 50 126 Z" fill="url(#giantScarfWeekly)" stroke="#fff" strokeWidth="2" />
              <path d="M62 126 L54 152 L72 148 L74 128 Z" fill="#ec4899" stroke="#fff" strokeWidth="1.8" />
            </g>
          )}
          {isDaily && (
            <g>
              <path d="M46 112 Q90 128 134 112 L130 126 Q90 142 50 126 Z" fill="url(#giantScarfDaily)" stroke="#fff" strokeWidth="2" />
              <path d="M112 126 L128 150 L108 148 L104 128 Z" fill="#10b981" stroke="#fff" strokeWidth="1.8" />
            </g>
          )}

          {/* Rosy Cheeks */}
          <ellipse cx="60" cy="94" rx="10" ry="6.2" fill="#fb7185" opacity={isWeekly || isDaily || isTap ? '0.78' : '0.58'} />
          <ellipse cx="120" cy="94" rx="10" ry="6.2" fill="#fb7185" opacity={isWeekly || isDaily || isTap ? '0.78' : '0.58'} />

          {/* Expressive Eyes */}
          {isLaunching || isTap ? (
            <>
              <path d="M63 82 Q71 71 79 82" stroke="#1e293b" strokeWidth="5.2" strokeLinecap="round" fill="none" />
              <path d="M101 82 Q109 71 117 82" stroke="#1e293b" strokeWidth="5.2" strokeLinecap="round" fill="none" />
            </>
          ) : (
            <g className="mascot-blink" style={{ transformOrigin: '90px 80px' }}>
              <circle cx="71" cy="80" r={isWeekly || isDaily ? '8.2' : '7.4'} fill="#1e293b" />
              <circle cx="109" cy="80" r={isWeekly || isDaily ? '8.2' : '7.4'} fill="#1e293b" />
              <circle cx="73.8" cy="77" r="3" fill="#ffffff" />
              <circle cx="111.8" cy="77" r="3" fill="#ffffff" />
              {(isWeekly || isDaily) && (
                <>
                  <circle cx="68.5" cy="82.5" r="1.4" fill="#ffffff" />
                  <circle cx="106.5" cy="82.5" r="1.4" fill="#ffffff" />
                </>
              )}
            </g>
          )}

          {/* Weekly Mode: Cute Round Planner Glasses */}
          {isWeekly && (
            <g>
              <circle cx="71" cy="80" r="14" stroke="#4f46e5" strokeWidth="3.5" fill="rgba(224,231,255,0.22)" />
              <circle cx="109" cy="80" r="14" stroke="#4f46e5" strokeWidth="3.5" fill="rgba(224,231,255,0.22)" />
              <line x1="85" y1="80" x2="95" y2="80" stroke="#4f46e5" strokeWidth="3.5" />
            </g>
          )}

          {/* Daily Mode: Cool Pilot Cap / Visor */}
          {isDaily && (
            <g>
              <path d="M50 56 Q90 30 130 56 L124 62 Q90 48 56 62 Z" fill="#059669" stroke="#ffffff" strokeWidth="2.5" />
              <path d="M54 60 Q90 50 138 64 L132 70 Q90 59 56 66 Z" fill="#fbbf24" stroke="#fff" strokeWidth="2" />
              <circle cx="90" cy="48" r="6" fill="#fde047" stroke="#ffffff" strokeWidth="2" />
            </g>
          )}

          {/* Happy Beak */}
          <path
            d={isWeekly || isDaily || isTap ? 'M79 90 L101 90 Q90 109 79 90 Z' : 'M80 90 L100 90 Q90 104 80 90 Z'}
            fill="#f97316"
            stroke="#ea580c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Weekly Mode Prop: Mini Clipboard / Calendar held on left */}
          {isWeekly && (
            <g transform="translate(8, 86) rotate(-14)">
              <rect x="0" y="6" width="38" height="44" rx="7" fill="#ffffff" stroke="#e11d48" strokeWidth="3" />
              <rect x="0" y="6" width="38" height="12" rx="4" fill="#e11d48" />
              <rect x="11" y="1" width="16" height="8" rx="3" fill="#fbbf24" />
              <line x1="8" y1="26" x2="29" y2="26" stroke="#818cf8" strokeWidth="3" strokeLinecap="round" />
              <line x1="8" y1="34" x2="24" y2="34" stroke="#fb7185" strokeWidth="3" strokeLinecap="round" />
              <line x1="8" y1="42" x2="28" y2="42" stroke="#10b981" strokeWidth="3" strokeLinecap="round" />
            </g>
          )}

          {/* Daily Mode Prop: Cute Little Flag held on right */}
          {isDaily && (
            <g transform="translate(132, 68) rotate(16)">
              <line x1="4" y1="0" x2="4" y2="56" stroke="#92400e" strokeWidth="4.5" strokeLinecap="round" />
              <path d="M5 4 L40 12 L5 26 Z" fill="#f59e0b" stroke="#ffffff" strokeWidth="2" />
              <circle cx="17" cy="14" r="3.5" fill="#ffffff" />
            </g>
          )}

          {/* Idle Mode: Cute Floating Little Heart */}
          {pose === 'idle' && (
            <g transform="translate(132, 34)">
              <path
                d="M12 22 C12 22 0 14 0 7 C0 2.8 3.2 0 7 0 C9.4 0 11.2 1.2 12 3 C12.8 1.2 14.6 0 17 0 C20.8 0 24 2.8 24 7 C24 14 12 22 12 22 Z"
                fill="#fb7185"
                stroke="#ffffff"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
      </motion.button>
    </div>
  );
};

// ================================================================
// Card Artwork: Weekly Calendar Rocket vs Daily Express Chick Truck
// ================================================================
const WeeklyCardArtwork: React.FC<{ hovered: boolean }> = ({ hovered }) => (
  <motion.div
    animate={hovered ? { y: -8, rotate: -3, scale: 1.07 } : { y: [0, -4, 0], rotate: 0, scale: 1 }}
    transition={
      hovered
        ? { type: 'spring', stiffness: 320, damping: 16 }
        : { type: 'tween', duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
    }
    className="w-[104px] h-[94px] sm:w-[122px] sm:h-[108px] shrink-0"
  >
    <svg viewBox="0 0 140 124" className="w-full h-full drop-shadow-[0_14px_24px_rgba(225,29,72,0.28)]" fill="none">
      {/* Floating Calendar Sheet */}
      <rect x="20" y="24" width="84" height="82" rx="16" fill="#ffffff" stroke="#e11d48" strokeWidth="4" />
      <rect x="20" y="24" width="84" height="24" rx="12" fill="#e11d48" />
      <rect x="38" y="14" width="10" height="20" rx="5" fill="#fbbf24" stroke="#ffffff" strokeWidth="2.5" />
      <rect x="76" y="14" width="10" height="20" rx="5" fill="#fbbf24" stroke="#ffffff" strokeWidth="2.5" />
      {/* Mini Calendar Grid Dots */}
      <rect x="34" y="60" width="14" height="12" rx="4" fill="#ffe4e6" />
      <rect x="55" y="60" width="14" height="12" rx="4" fill="#e0e7ff" />
      <rect x="76" y="60" width="14" height="12" rx="4" fill="#fde68a" />
      <rect x="34" y="80" width="14" height="12" rx="4" fill="#e0e7ff" />
      <rect x="55" y="80" width="35" height="12" rx="4" fill="#fb7185" />
      {/* Cute Mini Rocket peeking right side */}
      <g transform={hovered ? 'translate(88, 6) rotate(18)' : 'translate(86, 18) rotate(18)'}>
        <path d="M18 0 C32 14, 34 34, 30 56 L6 56 C2 34, 4 14, 18 0 Z" fill="#f43f5e" stroke="#ffffff" strokeWidth="3" />
        <circle cx="18" cy="30" r="8" fill="#fef08a" stroke="#ffffff" strokeWidth="2" />
        <path d="M10 56 Q18 78 26 56 Z" fill="#fbbf24" />
      </g>
    </svg>
  </motion.div>
);

const DailyCardArtwork: React.FC<{ hovered: boolean }> = ({ hovered }) => (
  <motion.div
    animate={hovered ? { x: [0, 8, 2], y: -6, scale: 1.07 } : { y: [0, -3, 0], x: 0, scale: 1 }}
    transition={
      hovered
        ? { type: 'tween', duration: 0.45, ease: 'easeOut' }
        : { type: 'tween', duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
    }
    className="w-[116px] h-[94px] sm:w-[134px] sm:h-[108px] shrink-0"
  >
    <svg viewBox="0 0 164 124" className="w-full h-full drop-shadow-[0_14px_24px_rgba(16,185,129,0.28)]" fill="none">
      {/* Puff clouds behind truck */}
      <circle cx="18" cy="84" r={hovered ? '12' : '9'} fill="#fef3c7" opacity="0.95" />
      <circle cx="8" cy="70" r={hovered ? '8' : '6'} fill="#ffffff" opacity="0.85" />
      {/* Cargo Box */}
      <rect x="26" y="30" width="76" height="58" rx="14" fill="#10b981" stroke="#ffffff" strokeWidth="4" />
      <text x="64" y="64" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="800" fontFamily="sans-serif">
        LINE
      </text>
      {/* Cab */}
      <path d="M102 46 L130 46 C140 46, 148 56, 150 68 L152 88 L102 88 Z" fill="#facc15" stroke="#ffffff" strokeWidth="4" />
      <path d="M109 53 L129 53 C135 53, 140 58, 142 68 L109 68 Z" fill="#e0f2fe" />
      {/* Chick Driver */}
      <circle cx="124" cy="61" r="6" fill="#fef08a" stroke="#f59e0b" strokeWidth="1.2" />
      <circle cx="126" cy="60" r="1.4" fill="#1e293b" />
      <path d="M128 61 L133 63 L128 64 Z" fill="#f97316" />
      {/* Wheels */}
      <circle cx="52" cy="92" r="14" fill="#1e293b" stroke="#ffffff" strokeWidth="4" />
      <circle cx="52" cy="92" r="5" fill="#fde047" />
      <circle cx="128" cy="92" r="14" fill="#1e293b" stroke="#ffffff" strokeWidth="4" />
      <circle cx="128" cy="92" r="5" fill="#fde047" />
      {/* Sun badge */}
      <circle cx="136" cy="22" r="11" fill="#fbbf24" opacity="0.9" />
    </svg>
  </motion.div>
);

// ================================================================
// Full-Screen Launch Transition Overlay (Rocket or Turbo Express Truck)
// ================================================================
const LAUNCH_STARS = [
  { left: '10%', delay: 0, dur: 0.5, h: 52, color: '#fde047' },
  { left: '22%', delay: 0.1, dur: 0.45, h: 68, color: '#ffffff' },
  { left: '36%', delay: 0.05, dur: 0.56, h: 48, color: '#f9a8d4' },
  { left: '52%', delay: 0.12, dur: 0.48, h: 74, color: '#7dd3fc' },
  { left: '68%', delay: 0.04, dur: 0.54, h: 56, color: '#6ee7b7' },
  { left: '82%', delay: 0.15, dur: 0.46, h: 66, color: '#fde047' },
  { left: '92%', delay: 0.08, dur: 0.52, h: 46, color: '#ffffff' },
];

const ModeLaunchOverlay: React.FC<{ target: LaunchTarget; isDark: boolean }> = ({
  target,
  isDark,
}) => {
  const isWeekly = target === 'weekly';
  return (
    <AnimatePresence>
      {target && (
        <motion.div
          key={`launch-${target}`}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[130] overflow-hidden flex flex-col items-center justify-center"
        >
          {/* Backdrop Gradient */}
          <div
            className="absolute inset-0"
            style={{
              background: isWeekly
                ? isDark
                  ? 'radial-gradient(circle at 50% 60%, #4c1d95 0%, #1e1b4b 48%, #070b14 100%)'
                  : 'radial-gradient(circle at 50% 60%, #fce7f3 0%, #e0e7ff 52%, #fff1f2 100%)'
                : isDark
                  ? 'radial-gradient(circle at 50% 58%, #065f46 0%, #134e4a 45%, #070b14 100%)'
                  : 'radial-gradient(circle at 50% 58%, #fef3c7 0%, #d1fae5 52%, #e0f2fe 100%)',
            }}
          />

          {/* Warp Streaks for Weekly Rocket */}
          {isWeekly && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {LAUNCH_STARS.map((s, idx) => (
                <span
                  key={idx}
                  className="rocket-star-streak absolute -top-24 w-[3.5px] rounded-full"
                  style={{
                    left: s.left,
                    height: `${s.h}px`,
                    background: `linear-gradient(to bottom, transparent, ${s.color}, transparent)`,
                    animationDuration: `${s.dur}s`,
                    animationDelay: `${s.delay}s`,
                  }}
                />
              ))}
            </div>
          )}

          {/* Horizontal Speed Lines for Daily Express Truck */}
          {!isWeekly && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {[20, 34, 48, 62, 76].map((top, i) => (
                <motion.span
                  key={i}
                  initial={{ x: '110vw', opacity: 0.85 }}
                  animate={{ x: '-45vw', opacity: [0, 0.9, 0] }}
                  transition={{ type: 'tween', duration: 0.56, delay: i * 0.06, ease: 'linear' }}
                  style={{ top: `${top}%` }}
                  className="absolute left-0 h-[5px] w-48 rounded-full bg-gradient-to-r from-transparent via-amber-400 to-emerald-400"
                />
              ))}
            </div>
          )}

          {/* Center Hero Flying Vehicle */}
          {isWeekly ? (
            <motion.div
              initial={{ y: '44vh', scale: 0.72, opacity: 0 }}
              animate={{
                y: ['44vh', '4vh', '6vh', '-86vh'],
                scale: [0.72, 1.1, 1.12, 0.96],
                opacity: [0, 1, 1, 0.9],
              }}
              transition={{
                type: 'tween',
                duration: 1.12,
                times: [0, 0.28, 0.42, 1],
                ease: [0.55, 0.04, 0.75, 0.12],
              }}
              className="relative z-10 w-[166px] sm:w-[188px]"
            >
              <svg viewBox="0 0 180 250" className="w-full h-auto drop-shadow-[0_18px_36px_rgba(236,72,153,0.55)]">
                <g className="rocket-flame-flicker" style={{ transformOrigin: '90px 172px' }}>
                  <path d="M64 172 Q90 252 116 172 Z" fill="#f97316" />
                  <path d="M76 172 Q90 226 104 172 Z" fill="#fef08a" />
                </g>
                <path d="M52 126 C26 140, 22 166, 28 182 L58 164 Z" fill="#6366f1" stroke="#fff" strokeWidth="2.5" />
                <path d="M128 126 C154 140, 158 166, 152 182 L122 164 Z" fill="#6366f1" stroke="#fff" strokeWidth="2.5" />
                <path d="M90 12 C124 42, 134 92, 128 162 L116 172 L64 172 L52 162 C46 92, 56 42, 90 12 Z" fill="#ffffff" stroke="#e0e7ff" strokeWidth="3" />
                <path d="M90 12 C108 30, 118 48, 122 64 Q90 76 58 64 C62 48, 72 30, 90 12 Z" fill="#ec4899" />
                <circle cx="90" cy="108" r="27" fill="#38bdf8" stroke="#e2e8f0" strokeWidth="5.5" />
                <circle cx="90" cy="113" r="14" fill="#fde047" />
                <path d="M84 99 C83 93, 90 93, 90 98 C91 92, 97 93, 96 99 Z" fill="#f43f5e" />
                <path d="M82 110 Q85 106 88 110" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                <path d="M92 110 Q95 106 98 110" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                <path d="M87 114 L93 114 L90 119 Z" fill="#f97316" />
              </svg>
            </motion.div>
          ) : (
            <motion.div
              initial={{ x: '-62vw', scale: 0.92 }}
              animate={{ x: ['-62vw', '0vw', '6vw', '74vw'], scale: [0.92, 1.08, 1.1, 0.98] }}
              transition={{
                type: 'tween',
                duration: 1.08,
                times: [0, 0.34, 0.52, 1],
                ease: [0.22, 0.9, 0.36, 1],
              }}
              className="relative z-10 flex items-center"
            >
              <span className="w-16 h-12 rounded-full bg-amber-300/90 blur-[2px] -mr-6" />
              <svg viewBox="0 0 240 136" className="w-[240px] sm:w-[290px] drop-shadow-[0_18px_32px_rgba(16,185,129,0.48)]">
                <rect x="20" y="24" width="124" height="72" rx="16" fill="#10b981" stroke="#ffffff" strokeWidth="4.5" />
                <text x="82" y="66" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="800" fontFamily="sans-serif">
                  S&amp;F
                </text>
                <path d="M144 46 L186 46 C198 46, 210 60, 214 74 L216 96 L144 96 Z" fill="#facc15" stroke="#ffffff" strokeWidth="4.5" />
                <path d="M154 55 L184 55 C192 55, 198 62, 202 74 L154 74 Z" fill="#e0f2fe" />
                <circle cx="176" cy="66" r="8" fill="#fef08a" />
                <path d="M172 65 Q176 61 180 65" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" fill="none" />
                <path d="M180 67 L186 69 L180 71 Z" fill="#f97316" />
                <circle cx="62" cy="100" r="18" fill="#1e293b" stroke="#ffffff" strokeWidth="4.5" />
                <circle cx="62" cy="100" r="7" fill="#fde047" />
                <circle cx="180" cy="100" r="18" fill="#1e293b" stroke="#ffffff" strokeWidth="4.5" />
                <circle cx="180" cy="100" r="7" fill="#fde047" />
              </svg>
            </motion.div>
          )}

          {/* Caption */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: [0, 1, 1], y: [16, 0, 0] }}
            transition={{ type: 'tween', duration: 0.45 }}
            className="absolute bottom-[16%] inset-x-0 text-center px-6 flex flex-col gap-1"
          >
            <p className="font-display text-[24px] sm:text-[28px] font-bold text-slate-900 dark:text-white">
              {isWeekly ? 'ทะยานเข้าโหมดงานรายสัปดาห์!' : 'ออกรถเข้าโหมดงานรายวัน!'}
            </p>
            <p className="font-label text-[14.5px] font-semibold text-rose-600 dark:text-amber-300">
              {isWeekly
                ? 'เริ่มที่: กรอกยอดหลังหักศูนย์ฯ → หัก 5 ช่องทาง → รับจอง'
                : 'เริ่มที่: เช็กว่าไก่วันนี้มาตามแพลนไหม → ขายของเหลือ'}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// ================================================================
// Main Post-Login Mode Selector Screen
// ================================================================
export const WorkModeSelector: React.FC = () => {
  const { isDark, toggleTheme, lockApp, enterWorkMode, pendingOrdersCount } = useAppStore();

  const [hoveredMode, setHoveredMode] = useState<'weekly' | 'daily' | null>(null);
  const [tapCount, setTapCount] = useState(0);
  const [isTapActive, setIsTapActive] = useState(false);
  const [launchTarget, setLaunchTarget] = useState<LaunchTarget>(null);
  const [idleIdx, setIdleIdx] = useState(0);
  const tapTimerRef = useRef<number | null>(null);
  const launchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIdleIdx((i) => i + 1);
    }, 4200);
    return () => {
      window.clearInterval(id);
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
      if (launchTimerRef.current !== null) window.clearTimeout(launchTimerRef.current);
    };
  }, []);

  const pose: MascotPose =
    launchTarget === 'weekly'
      ? 'launch-weekly'
      : launchTarget === 'daily'
        ? 'launch-daily'
        : isTapActive
          ? 'tap'
          : hoveredMode || 'idle';

  const caption =
    launchTarget === 'weekly'
      ? 'ไปเลย! ลุยงานรายสัปดาห์!'
      : launchTarget === 'daily'
        ? 'ปู๊นๆ! ลุยงานรายวัน!'
        : isTapActive
          ? TAP_PHRASES[tapCount % TAP_PHRASES.length]
          : hoveredMode === 'weekly'
            ? WEEKLY_PHRASES[idleIdx % WEEKLY_PHRASES.length]
            : hoveredMode === 'daily'
              ? DAILY_PHRASES[idleIdx % DAILY_PHRASES.length]
              : IDLE_PHRASES[idleIdx % IDLE_PHRASES.length];

  const handleChickTap = () => {
    if (launchTarget) return;
    setTapCount((c) => c + 1);
    setIsTapActive(true);
    if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => setIsTapActive(false), 950);
  };

  const handleSelectMode = (mode: 'weekly' | 'daily') => {
    if (launchTarget) return;
    setLaunchTarget(mode);
    launchTimerRef.current = window.setTimeout(() => {
      enterWorkMode(mode);
    }, 1060);
  };

  const handleSelectModeRef = useRef(handleSelectMode);
  handleSelectModeRef.current = handleSelectMode;
  const launchTargetRef = useRef(launchTarget);
  launchTargetRef.current = launchTarget;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (launchTargetRef.current) return;
      if (e.key === '1') {
        setHoveredMode('weekly');
        handleSelectModeRef.current('weekly');
      } else if (e.key === '2') {
        setHoveredMode('daily');
        handleSelectModeRef.current('daily');
      } else if (e.key === 'ArrowLeft') {
        setHoveredMode('weekly');
      } else if (e.key === 'ArrowRight') {
        setHoveredMode('daily');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-[#edf2fa] dark:bg-[#050811] text-slate-900 dark:text-white flex flex-col justify-between px-4 py-5 sm:px-8 transition-colors duration-300">
      {/* Ambient Aurora Silk Backdrop (matches Login) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="aurora-wave-a absolute -top-28 -right-24 w-[620px] h-[620px] rounded-full"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(236,72,153,0.42) 0%, rgba(99,102,241,0.18) 44%, transparent 72%)'
              : 'radial-gradient(circle, rgba(244,114,182,0.28) 0%, rgba(129,140,248,0.18) 44%, transparent 72%)',
          }}
        />
        <div
          className="aurora-wave-b absolute -bottom-28 -left-24 w-[640px] h-[640px] rounded-full"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(16,185,129,0.44) 0%, rgba(251,191,36,0.16) 44%, transparent 72%)'
              : 'radial-gradient(circle, rgba(52,211,153,0.28) 0%, rgba(251,191,36,0.16) 44%, transparent 72%)',
          }}
        />
        <div className="app-ambient-grid absolute inset-0 opacity-65" />
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-10 w-full max-w-[1080px] mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl cta-animated-gradient text-white flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(225,29,72,0.55)]">
            <CuteIcon name="chicken" size={26} ambient />
          </div>
          <span className="font-display text-[17.5px] font-bold tracking-tight">S&amp;F ขายไก่สด</span>
        </div>

        <div className="flex items-center gap-2">
          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            onClick={toggleTheme}
            className="glass-control h-9 px-3 rounded-xl flex items-center gap-1.5 font-label text-[12.5px] font-semibold"
          >
            <CuteIcon name={isDark ? 'sun' : 'moon'} size={18} />
            <span className="hidden sm:inline">{isDark ? 'โหมดสว่าง' : 'โหมดมืด'}</span>
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            onClick={lockApp}
            className="glass-control h-9 px-3 rounded-xl flex items-center gap-1.5 font-label text-[12.5px] font-semibold"
          >
            <CuteIcon name="lock" size={18} />
            <span className="hidden sm:inline">ล็อกจอ</span>
          </motion.button>
        </div>
      </header>

      {/* Center Stage: Giant Animated Nong Kai + 2 Giant Choice Buttons */}
      <section className="relative z-10 flex-1 w-full max-w-[1040px] mx-auto flex flex-col items-center justify-center py-4 sm:py-6 gap-4 sm:gap-6">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.48, ease: EASE_SETTLE }}
          className="flex flex-col items-center gap-1 text-center"
        >
          <GiantNongKaiHero
            pose={pose}
            caption={caption}
            tapCount={tapCount}
            onTap={handleChickTap}
          />
          <h1 className="font-display text-[26px] sm:text-[34px] font-bold tracking-tight mt-1">
            เลือกงานที่ต้องการทำตอนนี้
          </h1>
          <p className="font-body text-[14px] sm:text-[15.5px] text-slate-600 dark:text-slate-300">
            กดเลือก 1 โหมด แล้วระบบจะพาเดินทีละขั้นแบบไม่สับสน
          </p>
        </motion.div>

        {/* THE 2 GIANT BUTTONS */}
        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {/* Giant Button 1: Weekly */}
          <motion.button
            type="button"
            initial={{ opacity: 0, x: -30, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: hoveredMode === 'weekly' ? 1.025 : 1 }}
            transition={{ duration: 0.45, ease: EASE_SETTLE }}
            whileTap={{ scale: 0.97 }}
            onMouseEnter={() => setHoveredMode('weekly')}
            onMouseLeave={() => setHoveredMode((m) => (m === 'weekly' ? null : m))}
            onFocus={() => setHoveredMode('weekly')}
            onBlur={() => setHoveredMode((m) => (m === 'weekly' ? null : m))}
            onClick={() => handleSelectMode('weekly')}
            className={`group relative overflow-hidden text-left rounded-[30px] p-6 sm:p-8 border-2 transition-all cursor-pointer flex flex-col justify-between gap-6 min-h-[250px] sm:min-h-[280px] backdrop-blur-xl ${
              hoveredMode === 'weekly'
                ? 'bg-gradient-to-br from-rose-50/95 via-white/95 to-indigo-50/95 dark:from-rose-950/75 dark:via-slate-900/90 dark:to-indigo-950/80 border-rose-400 dark:border-pink-400 shadow-[0_24px_60px_-16px_rgba(225,29,72,0.45)]'
                : 'glass-panel border-rose-200/80 dark:border-rose-400/25 shadow-[0_18px_44px_-18px_rgba(225,29,72,0.22)]'
            }`}
          >
            {/* Top row: Big Title + Animated Illustration */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-2 min-w-0">
                <span className="inline-flex self-start items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-500/12 dark:bg-rose-400/20 text-rose-700 dark:text-rose-200 font-label text-[12px] font-bold">
                  ทำเสาร์–อาทิตย์
                </span>
                <span className="font-display text-[28px] sm:text-[32px] font-bold leading-tight text-slate-900 dark:text-white">
                  งานรายสัปดาห์
                </span>
                <span className="font-body text-[14px] sm:text-[15px] text-slate-600 dark:text-slate-300">
                  กรอกยอดหลังหักศูนย์ฯ · หัก 5 ช่องทาง · รับจอง &amp; สรุปลูกค้า
                </span>
              </div>
              <WeeklyCardArtwork hovered={hoveredMode === 'weekly'} />
            </div>

            {/* Clean 3-Step Roadmap Preview */}
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { n: '1', label: 'ยอดหลังหักศูนย์ฯ' },
                  { n: '2', label: pendingOrdersCount > 0 ? `รับจอง (${pendingOrdersCount})` : 'หัก 5 ช่อง & จอง' },
                  { n: '3', label: 'สรุปลูกค้า LINE' },
                ].map((st) => (
                  <div
                    key={st.n}
                    className="rounded-2xl bg-white/80 dark:bg-white/10 border border-rose-200/70 dark:border-white/12 px-2.5 py-2 text-center"
                  >
                    <p className="font-mono text-[11px] font-bold text-rose-600 dark:text-rose-300">
                      ขั้น {st.n}
                    </p>
                    <p className="font-label text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {st.label}
                    </p>
                  </div>
                ))}
              </div>
              <div className="h-12 w-full rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-indigo-500 text-white font-display text-[16px] font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_-10px_rgba(225,29,72,0.65)] group-hover:shadow-[0_16px_32px_-8px_rgba(225,29,72,0.82)] transition-shadow">
                <span>เข้างานรายสัปดาห์</span>
                <motion.span
                  animate={hoveredMode === 'weekly' ? { x: [0, 6, 0] } : { x: 0 }}
                  transition={{ type: 'tween', duration: 0.7, repeat: hoveredMode === 'weekly' ? Infinity : 0 }}
                >
                  →
                </motion.span>
              </div>
            </div>
          </motion.button>

          {/* Giant Button 2: Daily */}
          <motion.button
            type="button"
            initial={{ opacity: 0, x: 30, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: hoveredMode === 'daily' ? 1.025 : 1 }}
            transition={{ duration: 0.45, ease: EASE_SETTLE }}
            whileTap={{ scale: 0.97 }}
            onMouseEnter={() => setHoveredMode('daily')}
            onMouseLeave={() => setHoveredMode((m) => (m === 'daily' ? null : m))}
            onFocus={() => setHoveredMode('daily')}
            onBlur={() => setHoveredMode((m) => (m === 'daily' ? null : m))}
            onClick={() => handleSelectMode('daily')}
            className={`group relative overflow-hidden text-left rounded-[30px] p-6 sm:p-8 border-2 transition-all cursor-pointer flex flex-col justify-between gap-6 min-h-[250px] sm:min-h-[280px] backdrop-blur-xl ${
              hoveredMode === 'daily'
                ? 'bg-gradient-to-br from-amber-50/95 via-white/95 to-emerald-50/95 dark:from-amber-950/70 dark:via-slate-900/90 dark:to-emerald-950/80 border-emerald-400 dark:border-amber-400 shadow-[0_24px_60px_-16px_rgba(16,185,129,0.42)]'
                : 'glass-panel border-emerald-200/80 dark:border-emerald-400/25 shadow-[0_18px_44px_-18px_rgba(16,185,129,0.2)]'
            }`}
          >
            {/* Top row: Big Title + Animated Illustration */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-2 min-w-0">
                <span className="inline-flex self-start items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/12 dark:bg-emerald-400/20 text-emerald-800 dark:text-emerald-200 font-label text-[12px] font-bold">
                  ทำทุกวัน
                </span>
                <span className="font-display text-[28px] sm:text-[32px] font-bold leading-tight text-slate-900 dark:text-white">
                  งานรายวัน
                </span>
                <span className="font-body text-[14px] sm:text-[15px] text-slate-600 dark:text-slate-300">
                  ดูสถานะไก่ตามแพลนไหม · ขายของเหลือ · สรุปส่งลูกค้า
                </span>
              </div>
              <DailyCardArtwork hovered={hoveredMode === 'daily'} />
            </div>

            {/* Clean 3-Step Roadmap Preview */}
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { n: '1', label: 'เช็กตามแพลนไหม' },
                  { n: '2', label: 'ขายของเหลือ' },
                  { n: '3', label: 'ข้อมูลคิวรถ' },
                ].map((st) => (
                  <div
                    key={st.n}
                    className="rounded-2xl bg-white/80 dark:bg-white/10 border border-emerald-200/70 dark:border-white/12 px-2.5 py-2 text-center"
                  >
                    <p className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      ขั้น {st.n}
                    </p>
                    <p className="font-label text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {st.label}
                    </p>
                  </div>
                ))}
              </div>
              <div className="h-12 w-full rounded-2xl bg-gradient-to-r from-amber-500 via-emerald-500 to-teal-500 text-white font-display text-[16px] font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_-10px_rgba(16,185,129,0.62)] group-hover:shadow-[0_16px_32px_-8px_rgba(16,185,129,0.82)] transition-shadow">
                <span>เข้างานรายวัน</span>
                <motion.span
                  animate={hoveredMode === 'daily' ? { x: [0, 6, 0] } : { x: 0 }}
                  transition={{ type: 'tween', duration: 0.7, repeat: hoveredMode === 'daily' ? Infinity : 0 }}
                >
                  →
                </motion.span>
              </div>
            </div>
          </motion.button>
        </div>

        {/* Subtle link to full overview */}
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => enterWorkMode('all')}
          className="glass-control h-10 px-5 rounded-2xl font-label text-[13.5px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2"
        >
          <CuteIcon name="dashboard" size={18} />
          <span>ดูภาพรวมงานทั้งหมด</span>
        </motion.button>
      </section>

      <footer className="relative z-10 w-full max-w-[1080px] mx-auto text-center font-label text-[12px] text-slate-500 dark:text-slate-400">
        SIAM FEED &amp; FOOD · กดปุ่ม 1 (รายสัปดาห์) หรือ 2 (รายวัน) บนคีย์บอร์ดก็ได้
      </footer>

      {/* Full-Screen Cinematic Launch Transition */}
      <ModeLaunchOverlay target={launchTarget} isDark={isDark} />
    </main>
  );
};
