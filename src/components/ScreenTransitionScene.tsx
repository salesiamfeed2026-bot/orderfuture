import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ScreenId } from '../types';

export interface ActiveScreenTransition {
  id: number;
  target: ScreenId;
}

interface ScreenTransitionSceneProps {
  transition: ActiveScreenTransition | null;
  isDark: boolean;
}

// ===========================================================
// 1. Watering Can & Blooming Garden (preorder-hub / preorder-desktop)
// ===========================================================
const GardenBloomTransition: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const sprouts = [
    { left: '8%', h: 150, delay: 0.08, flower: '#fb7185' },
    { left: '20%', h: 210, delay: 0.14, flower: '#fde047' },
    { left: '34%', h: 175, delay: 0.06, flower: '#c084fc' },
    { left: '48%', h: 245, delay: 0.12, flower: '#34d399' },
    { left: '62%', h: 190, delay: 0.1, flower: '#fb923c' },
    { left: '76%', h: 225, delay: 0.16, flower: '#f472b6' },
    { left: '89%', h: 165, delay: 0.09, flower: '#fde047' },
  ];

  const droplets = [
    { left: '40%', delay: 0.02 },
    { left: '44%', delay: 0.08 },
    { left: '48%', delay: 0.04 },
    { left: '52%', delay: 0.1 },
    { left: '56%', delay: 0.06 },
  ];

  return (
    <div
      className="fixed inset-0 z-[115] overflow-hidden pointer-events-none flex flex-col items-center justify-center"
      style={{
        background: isDark
          ? 'radial-gradient(circle at 50% 60%, rgba(6,78,59,0.92), rgba(6,15,24,0.94))'
          : 'radial-gradient(circle at 50% 60%, rgba(209,250,229,0.94), rgba(224,242,254,0.92))',
      }}
    >
      {/* Cute Watering Can tilting & pouring */}
      <motion.div
        initial={{ y: -90, opacity: 0, rotate: 0 }}
        animate={{ y: [-90, 0, -6], opacity: [0, 1, 1], rotate: [0, -32, -38] }}
        transition={{ type: 'tween', duration: 0.55, times: [0, 0.45, 1], ease: 'easeOut' }}
        className="absolute top-[16%] left-1/2 -translate-x-1/2 w-[132px] h-[98px]"
      >
        <svg viewBox="0 0 140 100" className="w-full h-full drop-shadow-xl" fill="none">
          {/* Handle */}
          <path d="M98 34 C126 30, 128 74, 96 76" stroke="#0284c7" strokeWidth="9" strokeLinecap="round" />
          {/* Spout */}
          <path d="M46 58 L14 34 L20 26 L54 48 Z" fill="#38bdf8" stroke="#ffffff" strokeWidth="2.5" />
          {/* Rose head */}
          <ellipse cx="15" cy="30" rx="6" ry="11" transform="rotate(-38 15 30)" fill="#fde047" stroke="#f59e0b" strokeWidth="2" />
          {/* Can body */}
          <rect x="44" y="34" width="58" height="48" rx="14" fill="#38bdf8" stroke="#ffffff" strokeWidth="3" />
          <path d="M54 44 L90 44" stroke="#bae6fd" strokeWidth="4" strokeLinecap="round" />
          {/* Cute chick sticker */}
          <circle cx="73" cy="60" r="10" fill="#fde047" />
          <circle cx="70" cy="58" r="1.7" fill="#1e293b" />
          <circle cx="76" cy="58" r="1.7" fill="#1e293b" />
          <path d="M71 62 L75 62 L73 65 Z" fill="#f97316" />
        </svg>
      </motion.div>

      {/* Water droplets falling */}
      {droplets.map((d, idx) => (
        <motion.span
          key={idx}
          initial={{ y: '-22vh', opacity: 0, scale: 0.6 }}
          animate={{ y: '38vh', opacity: [0, 1, 0], scale: [0.6, 1.1, 0.8] }}
          transition={{ type: 'tween', duration: 0.56, delay: d.delay, ease: 'easeIn' }}
          style={{ left: d.left }}
          className="absolute top-[28%] w-3.5 h-5 rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.75)]"
        />
      ))}

      {/* Sprouts & Flowers Growing Across the Entire Bottom */}
      <div className="absolute inset-x-0 bottom-[-12px] h-[52vh] flex items-end">
        {sprouts.map((s, idx) => (
          <motion.div
            key={idx}
            initial={{ scaleY: 0, opacity: 0 }}
            animate={{ scaleY: [0, 1.08, 1], opacity: 1 }}
            transition={{ type: 'tween', duration: 0.52, delay: s.delay, ease: 'easeOut' }}
            style={{ left: s.left, transformOrigin: 'bottom center' }}
            className="absolute bottom-0 flex flex-col items-center"
          >
            {/* Flower head */}
            <svg viewBox="0 0 64 64" className="w-16 h-16 -mb-3 drop-shadow-md">
              <circle cx="32" cy="18" r="11" fill={s.flower} />
              <circle cx="46" cy="30" r="11" fill={s.flower} />
              <circle cx="40" cy="46" r="11" fill={s.flower} />
              <circle cx="24" cy="46" r="11" fill={s.flower} />
              <circle cx="18" cy="30" r="11" fill={s.flower} />
              <circle cx="32" cy="32" r="10" fill="#fef08a" />
              <circle cx="29" cy="31" r="1.6" fill="#1e293b" />
              <circle cx="35" cy="31" r="1.6" fill="#1e293b" />
              <path d="M29 35 Q32 38 35 35" stroke="#1e293b" strokeWidth="1.6" strokeLinecap="round" fill="none" />
            </svg>
            {/* Stem & Leaves */}
            <div className="relative flex justify-center">
              <div
                style={{ height: `${s.h}px` }}
                className="w-3.5 rounded-t-full bg-gradient-to-t from-emerald-600 via-emerald-500 to-lime-400"
              />
              <span className="absolute top-[38%] -left-6 w-7 h-4 rounded-full bg-emerald-400 -rotate-30" />
              <span className="absolute top-[52%] -right-6 w-7 h-4 rounded-full bg-lime-400 rotate-30" />
            </div>
          </motion.div>
        ))}
      </div>

      {/* Grassy Meadow Bottom Wave */}
      <motion.div
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'tween', duration: 0.36, ease: 'easeOut' }}
        className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-emerald-600 to-lime-500 rounded-t-[50%]"
      />

      <motion.p
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: [0, 1, 1], scale: 1 }}
        transition={{ type: 'tween', duration: 0.42 }}
        className="relative z-10 mt-6 font-display text-[22px] sm:text-[26px] font-bold text-emerald-800 dark:text-emerald-200 drop-shadow-sm"
      >
        รดน้ำออเดอร์ให้งอกงาม!
      </motion.p>
    </div>
  );
};

// ===========================================================
// 2. Bubble Bath Overflow (daily-surplus)
// ===========================================================
const BUBBLES = [
  { left: '6%', size: 96, delay: 0.02, dy: '-88vh' },
  { left: '16%', size: 120, delay: 0.06, dy: '-96vh' },
  { left: '28%', size: 84, delay: 0.04, dy: '-82vh' },
  { left: '38%', size: 138, delay: 0.01, dy: '-102vh' },
  { left: '50%', size: 112, delay: 0.08, dy: '-94vh' },
  { left: '61%', size: 146, delay: 0.03, dy: '-104vh' },
  { left: '72%', size: 92, delay: 0.07, dy: '-86vh' },
  { left: '82%', size: 128, delay: 0.05, dy: '-98vh' },
  { left: '91%', size: 88, delay: 0.09, dy: '-84vh' },
  { left: '22%', size: 108, delay: 0.14, dy: '-76vh' },
  { left: '44%', size: 98, delay: 0.12, dy: '-78vh' },
  { left: '66%', size: 118, delay: 0.15, dy: '-80vh' },
  { left: '80%', size: 104, delay: 0.16, dy: '-72vh' },
];

const BubbleBathTransition: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <div
    className="fixed inset-0 z-[115] overflow-hidden pointer-events-none flex items-center justify-center"
    style={{
      background: isDark
        ? 'radial-gradient(circle at 50% 65%, rgba(12,74,110,0.92), rgba(8,15,32,0.94))'
        : 'radial-gradient(circle at 50% 65%, rgba(224,242,254,0.95), rgba(240,249,255,0.92))',
    }}
  >
    {/* Cute rubber-ducky-style Chick bathing in the middle */}
    <motion.div
      initial={{ y: 80, opacity: 0, scale: 0.7 }}
      animate={{ y: [80, -8, 4], opacity: 1, scale: [0.7, 1.08, 1] }}
      transition={{ type: 'tween', duration: 0.55, ease: 'easeOut' }}
      className="relative z-20 flex flex-col items-center gap-2"
    >
      <svg viewBox="0 0 130 108" className="w-32 h-28 drop-shadow-xl">
        {/* Cute foam hat */}
        <circle cx="54" cy="24" r="10" fill="#ffffff" />
        <circle cx="66" cy="20" r="12" fill="#ffffff" />
        <circle cx="78" cy="25" r="9" fill="#ffffff" />
        {/* Chick head */}
        <circle cx="65" cy="52" r="24" fill="#fde047" stroke="#f59e0b" strokeWidth="2.4" />
        <path d="M51 50 Q55 44 59 50" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M71 50 Q75 44 79 50" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" fill="none" />
        <ellipse cx="48" cy="57" rx="5" ry="3.2" fill="#fb7185" opacity="0.65" />
        <ellipse cx="82" cy="57" rx="5" ry="3.2" fill="#fb7185" opacity="0.65" />
        <path d="M59 56 L71 56 Q65 65 59 56 Z" fill="#f97316" />
        {/* Bath foam mound covering lower half */}
        <circle cx="30" cy="80" r="20" fill="#ffffff" />
        <circle cx="52" cy="76" r="22" fill="#f0f9ff" />
        <circle cx="78" cy="76" r="22" fill="#ffffff" />
        <circle cx="100" cy="80" r="19" fill="#f0f9ff" />
      </svg>
      <p className="font-display text-[22px] sm:text-[26px] font-bold text-sky-800 dark:text-sky-200 drop-shadow-sm">
        ฟองสบู่ล้นจอ ล้างของเหลือสดใส!
      </p>
    </motion.div>

    {/* Overflowing Glossy Soap Bubbles Rising Full Screen */}
    {BUBBLES.map((b, idx) => (
      <motion.span
        key={idx}
        initial={{ y: '40vh', opacity: 0, scale: 0.35 }}
        animate={{ y: b.dy, opacity: [0, 0.95, 0.9], scale: [0.35, 1.08, 1.24] }}
        transition={{ type: 'tween', duration: 0.72, delay: b.delay, ease: 'easeOut' }}
        style={{
          left: b.left,
          width: b.size,
          height: b.size,
          background:
            'radial-gradient(circle at 30% 28%, rgba(255,255,255,0.95) 0%, rgba(186,230,253,0.48) 42%, rgba(244,114,182,0.34) 76%, rgba(167,139,250,0.42) 100%)',
          border: '2px solid rgba(255,255,255,0.85)',
        }}
        className="absolute bottom-[-90px] rounded-full shadow-[inset_-6px_-8px_16px_rgba(56,189,248,0.28)]"
      />
    ))}
  </div>
);

// ===========================================================
// 3. Cute Chicken Delivery Truck Zooming Across (daily-control)
// ===========================================================
const TruckZoomTransition: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <div
    className="fixed inset-0 z-[115] overflow-hidden pointer-events-none flex flex-col items-center justify-center"
    style={{
      background: isDark
        ? 'radial-gradient(circle at 50% 55%, rgba(120,53,15,0.92), rgba(15,23,42,0.95))'
        : 'radial-gradient(circle at 50% 55%, rgba(254,243,199,0.95), rgba(255,237,213,0.92))',
    }}
  >
    {/* Speed lines */}
    {[22, 34, 48, 62, 74].map((top, i) => (
      <motion.span
        key={i}
        initial={{ x: '110vw', opacity: 0.7 }}
        animate={{ x: '-40vw', opacity: [0, 0.85, 0] }}
        transition={{ type: 'tween', duration: 0.56, delay: i * 0.05, ease: 'linear' }}
        style={{ top: `${top}%` }}
        className="absolute left-0 h-[4px] w-44 rounded-full bg-gradient-to-r from-transparent via-amber-400 to-rose-400"
      />
    ))}

    {/* Zooming Cute Truck with Puffing Smoke */}
    <motion.div
      initial={{ x: '-55vw', rotate: -1 }}
      animate={{ x: '62vw', rotate: 0 }}
      transition={{ type: 'tween', duration: 0.74, ease: [0.32, 0.02, 0.25, 1] }}
      className="relative flex items-center"
    >
      {/* Cute puff clouds behind truck */}
      <span className="absolute -left-16 bottom-6 w-12 h-12 rounded-full bg-white/90 shadow-md" />
      <span className="absolute -left-28 bottom-9 w-9 h-9 rounded-full bg-white/80" />
      <span className="absolute -left-36 bottom-12 w-6 h-6 rounded-full bg-amber-100/80" />

      <svg viewBox="0 0 220 120" className="w-[210px] sm:w-[250px] drop-shadow-2xl">
        {/* Cargo Box */}
        <rect x="18" y="24" width="112" height="62" rx="14" fill="#fb7185" stroke="#ffffff" strokeWidth="4" />
        <text x="74" y="62" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="800" fontFamily="sans-serif">
          S&amp;F
        </text>
        {/* Cab */}
        <path d="M130 44 L168 44 C180 44, 192 56, 196 70 L198 86 L130 86 Z" fill="#facc15" stroke="#ffffff" strokeWidth="4" />
        {/* Window with Chick driver */}
        <path d="M140 52 L166 52 C174 52, 180 58, 184 68 L140 68 Z" fill="#e0f2fe" />
        <circle cx="160" cy="62" r="7" fill="#fef08a" />
        <circle cx="162" cy="61" r="1.4" fill="#1e293b" />
        <path d="M165 62 L170 64 L165 65 Z" fill="#f97316" />
        {/* Wheels */}
        <circle cx="56" cy="90" r="16" fill="#1e293b" stroke="#e2e8f0" strokeWidth="4" />
        <circle cx="56" cy="90" r="6" fill="#fde047" />
        <circle cx="162" cy="90" r="16" fill="#1e293b" stroke="#e2e8f0" strokeWidth="4" />
        <circle cx="162" cy="90" r="6" fill="#fde047" />
      </svg>
    </motion.div>

    <motion.p
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="mt-8 font-display text-[22px] sm:text-[26px] font-bold text-amber-800 dark:text-amber-200"
    >
      ปู๊นๆ! ขับไปเช็กคิวไก่กันเลย!
    </motion.p>
  </div>
);

// ===========================================================
// 4. Flying Confirm Envelope & Stars (customer-confirm)
// ===========================================================
const EnvelopeConfirmTransition: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <div
    className="fixed inset-0 z-[115] overflow-hidden pointer-events-none flex flex-col items-center justify-center gap-4"
    style={{
      background: isDark
        ? 'radial-gradient(circle at 50% 50%, rgba(136,19,55,0.92), rgba(15,23,42,0.95))'
        : 'radial-gradient(circle at 50% 50%, rgba(255,228,230,0.95), rgba(252,231,243,0.92))',
    }}
  >
    <motion.div
      initial={{ scale: 0.5, y: 50, rotate: -14, opacity: 0 }}
      animate={{ scale: [0.5, 1.15, 1], y: [50, -10, -24], rotate: [-14, 6, 0], opacity: 1 }}
      transition={{ type: 'tween', duration: 0.62, ease: 'easeOut' }}
    >
      <svg viewBox="0 0 160 120" className="w-40 h-32 drop-shadow-2xl">
        <rect x="14" y="24" width="132" height="82" rx="14" fill="#ffffff" stroke="#fb7185" strokeWidth="4" />
        <path d="M18 30 L80 76 L142 30" fill="none" stroke="#f43f5e" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="80" cy="68" r="16" fill="#e11d48" />
        <path d="M72 68 L78 74 L90 62" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    </motion.div>
    <p className="font-display text-[22px] sm:text-[26px] font-bold text-rose-700 dark:text-rose-200">
      ส่งใบคอนเฟิร์มวิ้งวับ!
    </p>
  </div>
);

// ===========================================================
// 5. Spinning Golden Gear & Wrench (settings)
// ===========================================================
const SettingsGearTransition: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <div
    className="fixed inset-0 z-[115] overflow-hidden pointer-events-none flex flex-col items-center justify-center gap-4"
    style={{
      background: isDark
        ? 'radial-gradient(circle at 50% 50%, rgba(76,29,149,0.92), rgba(15,23,42,0.95))'
        : 'radial-gradient(circle at 50% 50%, rgba(237,233,254,0.95), rgba(224,231,255,0.92))',
    }}
  >
    <motion.div
      initial={{ rotate: 0, scale: 0.6 }}
      animate={{ rotate: 240, scale: [0.6, 1.18, 1] }}
      transition={{ type: 'tween', duration: 0.68, ease: 'easeInOut' }}
    >
      <svg viewBox="0 0 120 120" className="w-32 h-32 drop-shadow-xl">
        <path
          d="M60 12 L68 24 L82 20 L84 34 L98 38 L92 52 L102 62 L92 72 L98 86 L84 90 L82 104 L68 100 L60 112 L52 100 L38 104 L36 90 L22 86 L28 72 L18 62 L28 52 L22 38 L36 34 L38 20 L52 24 Z"
          fill="#fbbf24"
          stroke="#ffffff"
          strokeWidth="3.5"
        />
        <circle cx="60" cy="62" r="22" fill="#8b5cf6" stroke="#ffffff" strokeWidth="4" />
        <circle cx="60" cy="62" r="9" fill="#fef08a" />
      </svg>
    </motion.div>
    <p className="font-display text-[22px] sm:text-[26px] font-bold text-violet-800 dark:text-violet-200">
      ช่างไก่กำลังหมุนตั้งค่าให้!
    </p>
  </div>
);

// ===========================================================
// 6. Rainbow Cloud Glide (home)
// ===========================================================
const RainbowCloudTransition: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <div
    className="fixed inset-0 z-[115] overflow-hidden pointer-events-none flex flex-col items-center justify-center gap-4"
    style={{
      background: isDark
        ? 'radial-gradient(circle at 50% 50%, rgba(30,41,59,0.94), rgba(6,9,19,0.96))'
        : 'radial-gradient(circle at 50% 50%, rgba(254,249,195,0.94), rgba(224,242,254,0.94))',
    }}
  >
    <motion.div
      initial={{ scale: 0.55, opacity: 0 }}
      animate={{ scale: [0.55, 1.15, 1.05], opacity: [0, 1, 1] }}
      transition={{ type: 'tween', duration: 0.62, ease: 'easeOut' }}
    >
      <svg viewBox="0 0 220 120" className="w-56 h-32 drop-shadow-xl" fill="none">
        <path d="M24 98 A86 86 0 0 1 196 98" stroke="#f43f5e" strokeWidth="12" strokeLinecap="round" />
        <path d="M38 98 A72 72 0 0 1 182 98" stroke="#fbbf24" strokeWidth="12" strokeLinecap="round" />
        <path d="M52 98 A58 58 0 0 1 168 98" stroke="#34d399" strokeWidth="12" strokeLinecap="round" />
        <path d="M66 98 A44 44 0 0 1 154 98" stroke="#38bdf8" strokeWidth="12" strokeLinecap="round" />
        {/* Clouds at feet */}
        <circle cx="30" cy="96" r="18" fill="#ffffff" />
        <circle cx="50" cy="98" r="14" fill="#ffffff" />
        <circle cx="190" cy="96" r="18" fill="#ffffff" />
        <circle cx="170" cy="98" r="14" fill="#ffffff" />
      </svg>
    </motion.div>
    <p className="font-display text-[22px] sm:text-[26px] font-bold text-slate-800 dark:text-amber-200">
      กลับสู่หน้าหลักสายรุ้ง!
    </p>
  </div>
);

export const ScreenTransitionScene: React.FC<ScreenTransitionSceneProps> = ({
  transition,
  isDark,
}) => {
  const renderScene = (target: ScreenId) => {
    switch (target) {
      case 'preorder-hub':
      case 'preorder-desktop':
        return <GardenBloomTransition isDark={isDark} />;
      case 'daily-surplus':
        return <BubbleBathTransition isDark={isDark} />;
      case 'daily-control':
        return <TruckZoomTransition isDark={isDark} />;
      case 'customer-confirm':
      case 'invoice':
        return <EnvelopeConfirmTransition isDark={isDark} />;
      case 'settings':
        return <SettingsGearTransition isDark={isDark} />;
      case 'home':
      default:
        return <RainbowCloudTransition isDark={isDark} />;
    }
  };

  return (
    <AnimatePresence>
      {transition && (
        <motion.div
          key={transition.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="fixed inset-0 z-[115] pointer-events-none"
        >
          {renderScene(transition.target)}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
