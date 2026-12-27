import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export type LoginMascotMood = 'idle' | 'typing' | 'ready' | 'error' | 'launching';

interface PilotChickMascotProps {
  mood: LoginMascotMood;
  pinLength: number;
  tapCount: number;
  onTap: () => void;
}

const MOOD_CAPTIONS: Record<LoginMascotMood, string | null> = {
  idle: null,
  typing: 'ฮึบๆ!',
  ready: 'พร้อมทะยานแล้ว!',
  error: 'อุ๊ย! ผิดจ้า',
  launching: 'ไปลุยเลย!',
};

export const PilotChickMascot: React.FC<PilotChickMascotProps> = ({
  mood,
  pinLength,
  tapCount,
  onTap,
}) => {
  const caption = useMemo(() => {
    if (mood === 'typing') {
      if (pinLength === 1) return 'ดีจัง 1 แล้ว!';
      if (pinLength === 2) return 'อีกครึ่งทาง!';
      if (pinLength === 3) return 'อีกตัวเดียว!';
    }
    return MOOD_CAPTIONS[mood];
  }, [mood, pinLength]);

  const isExcited = mood === 'typing' || mood === 'ready' || mood === 'launching';
  const isError = mood === 'error';

  return (
    <div className="relative z-20 flex flex-col items-center -mb-7 pointer-events-none select-none">
      {/* Cute floating speech bubble */}
      <div className="h-7 flex items-end justify-center mb-1">
        <AnimatePresence mode="wait">
          {caption && (
            <motion.span
              key={`${mood}-${pinLength}`}
              initial={{ opacity: 0, y: 6, scale: 0.85 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.88 }}
              transition={{ type: 'spring', stiffness: 460, damping: 24 }}
              className={`px-3 py-0.5 rounded-full font-label text-[12px] font-bold shadow-md border backdrop-blur-sm whitespace-nowrap ${
                isError
                  ? 'bg-rose-500 text-white border-rose-300'
                  : mood === 'ready' || mood === 'launching'
                    ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 text-white border-white/70'
                    : 'bg-white/95 dark:bg-slate-800/95 text-slate-800 dark:text-amber-200 border-slate-200/80 dark:border-white/20'
              }`}
            >
              {caption}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* Interactive Tappable Astronaut Chick */}
      <motion.button
        type="button"
        onClick={onTap}
        aria-label="แตะน้องไก่นักบิน"
        className="pointer-events-auto relative w-[86px] h-[78px] flex items-center justify-center focus-visible:outline-2 focus-visible:outline-brand-red rounded-full cursor-pointer"
        whileHover={{ scale: 1.08, y: -3 }}
        whileTap={{ scale: 0.9, y: 2 }}
        animate={
          mood === 'launching'
            ? { y: -14, scale: 1.12 }
            : isError
              ? { x: [0, -7, 7, -5, 5, 0], rotate: [0, -7, 7, -4, 0] }
              : mood === 'ready'
                ? { y: [0, -4, 0], rotate: [0, -3, 3, 0] }
                : isExcited
                  ? { y: [0, -6, 0] }
                  : { y: [0, -3, 0] }
        }
        transition={
          mood === 'launching'
            ? { type: 'spring', stiffness: 320, damping: 18 }
            : isError
              ? { type: 'tween', duration: 0.42, ease: 'easeInOut' }
              : mood === 'ready'
                ? { type: 'tween', duration: 0.5, repeat: Infinity, ease: 'easeInOut' }
                : isExcited
                  ? { type: 'tween', duration: 0.34, ease: 'easeOut' }
                  : { type: 'tween', duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
        }
      >
        {/* Tiny burst stars when tapped or ready */}
        <AnimatePresence>
          {(tapCount > 0 || mood === 'ready') && (
            <motion.span
              key={`burst-${tapCount}-${mood}`}
              aria-hidden="true"
              initial={{ opacity: 0.95, scale: 0.5 }}
              animate={{ opacity: 0, scale: 1.65 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'tween', duration: 0.55, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-1 rounded-full border-2 border-amber-400/80"
            />
          )}
        </AnimatePresence>

        {/* Soft glow aura under helmet */}
        <span
          aria-hidden="true"
          className={`absolute inset-x-3 bottom-1 h-5 rounded-full blur-md transition-colors duration-300 ${
            isError
              ? 'bg-rose-500/45'
              : mood === 'ready' || mood === 'launching'
                ? 'bg-amber-400/60'
                : 'bg-sky-400/35 dark:bg-emerald-400/35'
          }`}
        />

        <svg
          key={`chick-svg-${tapCount}`}
          viewBox="0 0 100 92"
          className="relative w-full h-full drop-shadow-[0_8px_14px_rgba(15,23,42,0.28)]"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="helmetGlass" x1="20" y1="8" x2="82" y2="76" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.92" />
              <stop offset="48%" stopColor="#bae6fd" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id="chickBody" x1="50" y1="22" x2="50" y2="82" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="65%" stopColor="#fde68a" />
              <stop offset="100%" stopColor="#fbbf24" />
            </linearGradient>
            <linearGradient id="suitCollar" x1="20" y1="70" x2="80" y2="86" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
            <linearGradient id="combGrad" x1="50" y1="12" x2="50" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
          </defs>

          {/* Left little wing waving */}
          <g className={isExcited ? 'mascot-wing-wave' : ''}>
            <ellipse
              cx="23"
              cy="60"
              rx="10"
              ry="7"
              transform="rotate(-24 23 60)"
              fill="#fde68a"
              stroke="#f59e0b"
              strokeWidth="2"
            />
          </g>
          {/* Right little wing */}
          <g className={isExcited ? 'mascot-wing-wave-r' : ''}>
            <ellipse
              cx="77"
              cy="60"
              rx="10"
              ry="7"
              transform="rotate(24 77 60)"
              fill="#fde68a"
              stroke="#f59e0b"
              strokeWidth="2"
            />
          </g>

          {/* Little chicken comb sticking out under top bubble */}
          <path
            d="M42 29 C40 20, 47 19, 49 25 C50 16, 58 17, 56 26 C60 22, 65 26, 59 31 Z"
            fill="url(#combGrad)"
          />

          {/* Fluffy chick head */}
          <circle cx="50" cy="51" r="25" fill="url(#chickBody)" stroke="#f59e0b" strokeWidth="2.2" />

          {/* Cute rosy cheeks */}
          <ellipse cx="35.5" cy="56" rx="5" ry="3.2" fill="#fb7185" opacity={isError ? '0.25' : '0.62'} />
          <ellipse cx="64.5" cy="56" rx="5" ry="3.2" fill="#fb7185" opacity={isError ? '0.25' : '0.62'} />

          {/* Eyes based on mood */}
          {mood === 'launching' || mood === 'ready' ? (
            <>
              <path d="M36 49 Q40 43 44 49" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" fill="none" />
              <path d="M56 49 Q60 43 64 49" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            </>
          ) : isError ? (
            <>
              <path d="M36 45 L43 52 M43 45 L36 52" stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M57 45 L64 52 M64 45 L57 52" stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" />
              {/* Sweat drop */}
              <path
                d="M68 38 C68 38 72 44 72 47 A4 4 0 1 1 64 47 C64 44 68 38 68 38 Z"
                fill="#38bdf8"
              />
            </>
          ) : (
            <g className="mascot-blink">
              <circle cx="40" cy="48" r={isExcited ? '4.4' : '3.8'} fill="#1e293b" />
              <circle cx="60" cy="48" r={isExcited ? '4.4' : '3.8'} fill="#1e293b" />
              <circle cx="41.4" cy="46.4" r="1.5" fill="#ffffff" />
              <circle cx="61.4" cy="46.4" r="1.5" fill="#ffffff" />
            </g>
          )}

          {/* Little smiling beak */}
          <path
            d={
              isError
                ? 'M45 57 Q50 53 55 57 Q50 59 45 57 Z'
                : 'M44.5 53.5 L55.5 53.5 Q50 61.5 44.5 53.5 Z'
            }
            fill="#f97316"
            stroke="#ea580c"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Space suit collar */}
          <rect x="24" y="70" width="52" height="12" rx="6" fill="url(#suitCollar)" stroke="#ffffff" strokeWidth="2" />
          <circle cx="50" cy="76" r="2.6" fill="#fde047" />
          <circle cx="40" cy="76" r="1.8" fill="#ffffff" opacity="0.85" />
          <circle cx="60" cy="76" r="1.8" fill="#ffffff" opacity="0.85" />

          {/* Clear glossy space helmet dome */}
          <circle
            cx="50"
            cy="46"
            r="32"
            fill="url(#helmetGlass)"
            stroke={mood === 'ready' || mood === 'launching' ? '#fbbf24' : 'rgba(255,255,255,0.92)'}
            strokeWidth="2.8"
          />
          {/* Specular helmet highlight arc */}
          <path
            d="M31 28 C37 21, 46 18, 55 20"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.85"
          />
          <circle cx="26" cy="36" r="2.4" fill="#ffffff" opacity="0.75" />

          {/* Little side antenna */}
          <line x1="77" y1="36" x2="86" y2="27" stroke="#94a3b8" strokeWidth="2.6" strokeLinecap="round" />
          <circle
            cx="87"
            cy="26"
            r="4"
            fill={isError ? '#f43f5e' : mood === 'ready' || mood === 'launching' ? '#fde047' : '#34d399'}
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>
      </motion.button>
    </div>
  );
};

interface RocketLaunchOverlayProps {
  active: boolean;
  isDark: boolean;
}

const WARP_STARS = [
  { left: '8%', delay: 0, dur: 0.55, h: 48, color: '#fde047' },
  { left: '16%', delay: 0.12, dur: 0.48, h: 68, color: '#ffffff' },
  { left: '24%', delay: 0.05, dur: 0.62, h: 42, color: '#7dd3fc' },
  { left: '34%', delay: 0.18, dur: 0.5, h: 74, color: '#fda4af' },
  { left: '46%', delay: 0.08, dur: 0.56, h: 52, color: '#ffffff' },
  { left: '55%', delay: 0.16, dur: 0.46, h: 70, color: '#6ee7b7' },
  { left: '66%', delay: 0.04, dur: 0.58, h: 56, color: '#fde047' },
  { left: '75%', delay: 0.14, dur: 0.52, h: 64, color: '#ffffff' },
  { left: '84%', delay: 0.09, dur: 0.6, h: 46, color: '#c4b5fd' },
  { left: '92%', delay: 0.19, dur: 0.48, h: 72, color: '#fda4af' },
];

const SMOKE_PUFFS = [
  { x: -115, size: 96, delay: 0.06, dx: -45 },
  { x: -62, size: 112, delay: 0.02, dx: -26 },
  { x: 0, size: 128, delay: 0, dx: 0 },
  { x: 64, size: 110, delay: 0.03, dx: 28 },
  { x: 118, size: 94, delay: 0.07, dx: 48 },
];

export const RocketLaunchOverlay: React.FC<RocketLaunchOverlayProps> = ({ active, isDark }) => {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="rocket-launch-overlay"
          role="status"
          aria-live="polite"
          aria-label="กำลังพาบินเข้าสู่ระบบ"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="fixed inset-0 z-[120] overflow-hidden pointer-events-auto flex items-center justify-center"
        >
          {/* Sky Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.28 }}
            className="absolute inset-0"
            style={{
              background: isDark
                ? 'radial-gradient(circle at 50% 62%, #1e293b 0%, #0b1120 48%, #040712 100%)'
                : 'radial-gradient(circle at 50% 62%, #fef3c7 0%, #e0f2fe 46%, #fce7f3 100%)',
            }}
          />

          {/* Radial Launch Portal Glow */}
          <motion.div
            initial={{ scale: 0.35, opacity: 0 }}
            animate={{ scale: [0.35, 1.15, 2.3], opacity: [0, 0.78, 0] }}
            transition={{ type: 'tween', duration: 1.18, times: [0, 0.42, 1], ease: 'easeInOut' }}
            className="absolute w-[340px] h-[340px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(251,191,36,0.75) 0%, rgba(244,63,94,0.48) 38%, rgba(56,189,248,0.22) 68%, transparent 78%)',
            }}
          />

          {/* Warp Speed Star Streaks (pure CSS GPU keyframes) */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {WARP_STARS.map((star, idx) => (
              <span
                key={idx}
                className="rocket-star-streak absolute -top-24 w-[3px] rounded-full"
                style={{
                  left: star.left,
                  height: `${star.h}px`,
                  background: `linear-gradient(to bottom, transparent, ${star.color}, transparent)`,
                  animationDuration: `${star.dur}s`,
                  animationDelay: `${star.delay}s`,
                  opacity: isDark ? 0.92 : 0.75,
                }}
              />
            ))}
          </div>

          {/* Cute Billowy Launch Pad Smoke Clouds */}
          <div
            className="pointer-events-none absolute bottom-[-26px] left-1/2 -translate-x-1/2 flex items-end justify-center"
            aria-hidden="true"
          >
            {SMOKE_PUFFS.map((puff, idx) => (
              <motion.span
                key={idx}
                initial={{ opacity: 0, scale: 0.2, x: puff.x, y: 20 }}
                animate={{
                  opacity: [0, 0.95, 0],
                  scale: [0.2, 1.18, 1.8],
                  x: puff.x + puff.dx,
                  y: -18 - (idx % 2) * 18,
                }}
                transition={{
                  type: 'tween',
                  duration: 1.05,
                  delay: puff.delay,
                  times: [0, 0.36, 1],
                  ease: 'easeOut',
                }}
                style={{ width: puff.size, height: puff.size }}
                className={`absolute rounded-full ${
                  isDark
                    ? 'bg-gradient-to-t from-slate-200/80 via-white/95 to-amber-100/90'
                    : 'bg-gradient-to-t from-rose-100 via-white to-amber-50'
                } shadow-[0_0_24px_rgba(255,255,255,0.5)]`}
              />
            ))}
          </div>

          {/* Exhaust Light Contrail Ribbon following the Rocket */}
          <motion.div
            initial={{ scaleY: 0, opacity: 0, y: 120 }}
            animate={{ scaleY: [0, 1.25, 2.2], opacity: [0, 0.95, 0], y: [120, -20, -340] }}
            transition={{ type: 'tween', duration: 1.12, times: [0, 0.4, 1], ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: 'bottom center' }}
            className="pointer-events-none absolute bottom-[12%] left-1/2 -translate-x-1/2 w-[56px] h-[52vh] rounded-full"
          >
            <div className="w-full h-full rounded-full bg-gradient-to-t from-transparent via-amber-400/70 to-rose-500/85" />
          </motion.div>

          {/* The Star of the Show: Cute Glossy S&F Space Chicken Rocket */}
          <motion.div
            initial={{ y: '48vh', scale: 0.72, opacity: 0, rotate: 0 }}
            animate={{
              y: ['48vh', '10vh', '12vh', '-86vh'],
              scale: [0.72, 1.08, 1.12, 0.96],
              opacity: [0, 1, 1, 0.92],
              rotate: [0, -2, 2, 0],
            }}
            transition={{
              type: 'tween',
              duration: 1.18,
              times: [0, 0.24, 0.36, 1],
              ease: [0.55, 0.04, 0.75, 0.12],
            }}
            className="relative z-10 w-[160px] sm:w-[184px] flex flex-col items-center rocket-gpu-layer"
          >
            <svg
              viewBox="0 0 180 260"
              className="w-full h-auto drop-shadow-[0_18px_36px_rgba(225,29,72,0.5)]"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="rocketBodyGrad" x1="48" y1="20" x2="132" y2="180" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="55%" stopColor="#f1f5f9" />
                  <stop offset="100%" stopColor="#cbd5e1" />
                </linearGradient>
                <linearGradient id="rocketNoseGrad" x1="90" y1="12" x2="90" y2="76" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fb7185" />
                  <stop offset="100%" stopColor="#e11d48" />
                </linearGradient>
                <linearGradient id="rocketFinGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fb7185" />
                  <stop offset="100%" stopColor="#be123c" />
                </linearGradient>
                <linearGradient id="rocketFlameOuter" x1="90" y1="176" x2="90" y2="256" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#f43f5e" />
                  <stop offset="50%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="rocketFlameInner" x1="90" y1="176" x2="90" y2="232" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="55%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="portholeBg" x1="72" y1="84" x2="108" y2="130" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#1e3a8a" />
                </linearGradient>
              </defs>

              {/* Flickering Twin Thruster Flame (pure CSS GPU scale) */}
              <g className="rocket-flame-flicker" style={{ transformOrigin: '90px 176px' }}>
                <path
                  d="M66 176 Q90 258 90 258 Q90 258 114 176 Z"
                  fill="url(#rocketFlameOuter)"
                />
                <path
                  d="M77 176 Q90 232 90 232 Q90 232 103 176 Z"
                  fill="url(#rocketFlameInner)"
                />
              </g>

              {/* Rocket Side Fins */}
              <path
                d="M52 128 C28 142, 22 168, 28 184 L58 166 Z"
                fill="url(#rocketFinGrad)"
                stroke="#ffffff"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path
                d="M128 128 C152 142, 158 168, 152 184 L122 166 Z"
                fill="url(#rocketFinGrad)"
                stroke="#ffffff"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              {/* Center Fin */}
              <path d="M84 138 L96 138 L93 184 L87 184 Z" fill="#e11d48" />

              {/* Rocket Main Body */}
              <path
                d="M90 14 C124 44, 134 94, 128 164 L116 176 L64 176 L52 164 C46 94, 56 44, 90 14 Z"
                fill="url(#rocketBodyGrad)"
                stroke="#ffffff"
                strokeWidth="3"
              />

              {/* Red Nose Cone */}
              <path
                d="M90 14 C109 32, 118 50, 122 66 Q90 78 58 66 C62 50, 71 32, 90 14 Z"
                fill="url(#rocketNoseGrad)"
              />
              {/* Nose shine */}
              <path
                d="M79 30 C74 39, 71 48, 69 56"
                stroke="#ffffff"
                strokeWidth="3.5"
                strokeLinecap="round"
                opacity="0.72"
              />

              {/* Gold accent stripe */}
              <path d="M55 152 Q90 162 125 152 L123 160 Q90 170 57 160 Z" fill="#fbbf24" />

              {/* Round Cockpit Porthole with Happy Pilot Chick! */}
              <circle cx="90" cy="108" r="26" fill="#0ea5e9" stroke="#e2e8f0" strokeWidth="5.5" />
              <circle cx="90" cy="108" r="22.5" fill="url(#portholeBg)" />
              {/* Cute chick inside */}
              <circle cx="90" cy="113" r="14" fill="#fde047" />
              <path d="M85 99 C84 93, 90 93, 90 98 C91 92, 97 93, 95 99 Z" fill="#f43f5e" />
              <path d="M82 110 Q85 106 88 110" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              <path d="M92 110 Q95 106 98 110" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              <path d="M87 114 L93 114 L90 119 Z" fill="#f97316" />
              <ellipse cx="81" cy="116" rx="2.8" ry="1.8" fill="#fb7185" opacity="0.7" />
              <ellipse cx="99" cy="116" rx="2.8" ry="1.8" fill="#fb7185" opacity="0.7" />
              {/* Window gloss */}
              <path d="M76 96 C80 91, 86 89, 92 90" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" opacity="0.75" />

              {/* Exhaust Nozzle */}
              <path d="M68 176 L112 176 L106 186 L74 186 Z" fill="#475569" stroke="#cbd5e1" strokeWidth="2" />
            </svg>
          </motion.div>

          {/* Clean Thai Launch Caption */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: [0, 1, 1, 0], y: [18, 0, 0, -14] }}
            transition={{ type: 'tween', duration: 1.05, times: [0, 0.25, 0.72, 1], ease: 'easeOut' }}
            className="absolute bottom-[18%] inset-x-0 flex flex-col items-center gap-1.5 text-center px-6"
          >
            <p className="font-display text-[24px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white drop-shadow-[0_2px_12px_rgba(255,255,255,0.45)] dark:drop-shadow-[0_2px_18px_rgba(0,0,0,0.65)]">
              เข้าสู่ระบบสำเร็จ!
            </p>
            <p className="font-label text-[14px] font-semibold text-rose-600 dark:text-amber-300">
              กำลังพาน้องไก่พุ่งเข้าหน้าวันนี้...
            </p>
          </motion.div>

          {/* Soft Final Flash Curtain into Home */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0, 0.88] }}
            transition={{ type: 'tween', duration: 1.18, times: [0, 0.78, 1], ease: 'easeIn' }}
            className={`pointer-events-none absolute inset-0 ${
              isDark ? 'bg-[#070b14]' : 'bg-[#f4f7fc]'
            }`}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
};
