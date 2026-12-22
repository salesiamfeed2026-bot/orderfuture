import React, { useState } from 'react';
import { animate, motion, useMotionTemplate, useMotionValue } from 'motion/react';
import { getWeekdayColor } from '../utils/weekdayColors';
import { CuteIcon, type CuteIconName } from './CuteIcons';

export const EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const PageTransition: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, y: 20, scale: 0.99 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={{ opacity: 0, y: -12, scale: 0.99 }}
    transition={{ duration: 0.32, ease: EASE_SETTLE }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerGroup: React.FC<{
  children: React.ReactNode;
  className?: string;
  delay?: number;
}> = ({ children, className = '', delay = 0.04 }) => (
  <motion.div
    initial="hidden"
    animate="visible"
    variants={{
      hidden: {},
      visible: {
        transition: {
          staggerChildren: 0.065,
          delayChildren: delay,
        },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerItem: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: 22, scale: 0.975 },
      visible: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: { duration: 0.44, ease: EASE_SETTLE },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Smooth spring-animated counter so KPI & summary numbers visibly roll on load and day switch.
 */
export const AnimatedNumber: React.FC<{
  value: number;
  className?: string;
  decimals?: number;
  suffix?: string;
  prefix?: string;
}> = ({ value, className = '', decimals = 0, suffix = '', prefix = '' }) => {
  const prevRef = useRefSafe(value);
  const [display, setDisplay] = useState<string>(() =>
    decimals > 0
      ? value.toLocaleString('th-TH', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : Math.round(value).toLocaleString('th-TH')
  );

  React.useEffect(() => {
    const startVal = prevRef.current;
    const controls = animate(startVal, value, {
      duration: 0.65,
      ease: EASE_SETTLE,
      onUpdate: (latest) => {
        setDisplay(
          decimals > 0
            ? latest.toLocaleString('th-TH', {
                minimumFractionDigits: decimals,
                maximumFractionDigits: decimals,
              })
            : Math.round(latest).toLocaleString('th-TH')
        );
      },
    });
    prevRef.current = value;
    return () => controls.stop();
  }, [value, decimals, prevRef]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {display}
      {suffix}
    </span>
  );
};

function useRefSafe(initial: number) {
  const ref = React.useRef<number>(initial);
  return ref;
}

/**
 * Interactive Glassmorphism Spotlight Card: cursor-reactive luminous sheen + spring lift.
 */
export const SpotlightCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  glowColor?: string;
  onClick?: () => void;
}> = ({ children, className = '', glowColor = 'rgba(225, 29, 72, 0.22)', onClick }) => {
  const mouseX = useMotionValue(-300);
  const mouseY = useMotionValue(-300);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const handleMouseLeave = () => {
    mouseX.set(-300);
    mouseY.set(-300);
  };

  const background = useMotionTemplate`radial-gradient(280px circle at ${mouseX}px ${mouseY}px, ${glowColor}, transparent 75%)`;

  const inner = (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      whileHover={{ y: -4, scale: 1.015 }}
      whileTap={onClick ? { scale: 0.98 } : undefined}
      transition={{ type: 'spring', stiffness: 380, damping: 22 }}
      className={`group relative overflow-hidden ${className}`}
    >
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{ background }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="text-left w-full h-full focus-visible:outline-2 focus-visible:outline-brand-red rounded-2xl"
      >
        {inner}
      </button>
    );
  }

  return inner;
};

/**
 * Glossy Jewel-Glass Thai Weekday Button with specular top highlight, diagonal shine sweep,
 * luminous colored glow on active state, and playful bouncy wiggle (ดุ๊กดิ๊ก) on tap/hover!
 */
export const JewelWeekdayButton: React.FC<{
  dayIndex: number;
  label: string;
  dateText: string;
  subText?: string;
  isSelected: boolean;
  isClosed?: boolean;
  onClick: () => void;
}> = ({ dayIndex, label, dateText, subText, isSelected, isClosed = false, onClick }) => {
  const wc = getWeekdayColor(dayIndex);
  const [tapBurst, setTapBurst] = useState(0);

  return (
    <motion.button
      key={tapBurst > 0 ? `b-${dayIndex}-${tapBurst}` : `i-${dayIndex}`}
      type="button"
      onClick={() => {
        setTapBurst((b) => b + 1);
        onClick();
      }}
      initial={tapBurst > 0 ? { scale: 0.82, rotate: -6 } : false}
      animate={
        isSelected
          ? {
              scale: [1, 1.12, 0.95, 1.04, 1],
              y: -3,
              rotate: [0, -5, 5, -2.5, 0],
              transition: {
                scale: { type: 'tween', duration: 0.46, ease: 'easeInOut' },
                rotate: { type: 'tween', duration: 0.46, ease: 'easeInOut' },
                y: { type: 'spring', stiffness: 460, damping: 16 },
              },
            }
          : {
              scale: 1,
              y: 0,
              rotate: 0,
              transition: { type: 'spring', stiffness: 420, damping: 22 },
            }
      }
      whileHover={{
        y: -6,
        scale: 1.09,
        rotate: isSelected ? [0, -3, 3, 0] : [0, -5, 4, 0],
        transition: {
          y: { type: 'spring', stiffness: 460, damping: 14 },
          scale: { type: 'spring', stiffness: 460, damping: 14 },
          rotate: { type: 'tween', duration: 0.4, ease: 'easeInOut' },
        },
      }}
      whileTap={{
        scale: 0.84,
        rotate: -7,
        transition: { type: 'spring', stiffness: 520, damping: 18 },
      }}
      className={`jewel-day ${isSelected ? 'jewel-selected-shine' : ''} relative overflow-hidden min-h-[70px] px-1.5 py-2 rounded-2xl border text-center flex flex-col items-center justify-center transition-colors min-w-0 ${
        isSelected
          ? wc.pickerActiveClass
          : `${wc.pickerIdleClass} ${isClosed ? 'opacity-50' : ''}`
      }`}
    >
      {/* Top glossy glass reflection curve */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1 top-0.5 h-[42%] rounded-t-xl bg-gradient-to-b from-white/60 to-transparent dark:from-white/28"
      />
      <span
        className={`relative z-10 font-label text-[13.5px] font-bold leading-tight truncate ${
          isClosed ? 'line-through' : ''
        }`}
      >
        {label}
      </span>
      <span className="relative z-10 font-mono text-[10.5px] opacity-90 whitespace-nowrap mt-0.5">
        {dateText}
      </span>
      {subText && (
        <span className="relative z-10 font-mono text-[10.5px] font-bold tabular-nums mt-0.5 truncate max-w-full">
          {subText}
        </span>
      )}
    </motion.button>
  );
};

/**
 * Animated thin progress gauge bar using GPU scaleX.
 */
export const AnimatedProgressBar: React.FC<{
  ratio: number;
  barClassName?: string;
  trackClassName?: string;
}> = ({
  ratio,
  barClassName = 'bg-emerald-500',
  trackClassName = 'bg-slate-200/80 dark:bg-white/10',
}) => {
  const clamped = Math.max(0, Math.min(1, ratio));
  return (
    <div className={`w-full h-2 rounded-full overflow-hidden ${trackClassName}`}>
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: clamped }}
        transition={{ duration: 0.65, ease: EASE_SETTLE }}
        style={{ transformOrigin: '0% 50%' }}
        className={`h-full w-full rounded-full ${barClassName}`}
      />
    </div>
  );
};

/**
 * Playful Global Tap Sparkle Burst — pops cute tiny stars wherever the user clicks/taps!
 */
export const TapSparkleLayer: React.FC = () => {
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number; color: string }[]>([]);

  React.useEffect(() => {
    const colors = ['#fb7185', '#38bdf8', '#fbbf24', '#34d399', '#c084fc'];
    const handlePointerDown = (e: PointerEvent) => {
      const id = Date.now() + Math.random();
      const color = colors[Math.floor(Math.random() * colors.length)];
      setBursts((prev) => [...prev.slice(-2), { id, x: e.clientX, y: e.clientY, color }]);
      window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 540);
    };
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[80] overflow-hidden no-print" aria-hidden="true">
      {bursts.map((b) => (
        <div key={b.id} className="absolute" style={{ left: b.x, top: b.y }}>
          <span
            style={{ borderColor: b.color }}
            className="tap-ring-pop block absolute w-6 h-6 rounded-full border-2"
          />
          {[0, 72, 144, 216, 288].map((deg, idx) => {
            const rad = (deg * Math.PI) / 180;
            const dist = 24 + (idx % 2) * 10;
            return (
              <span
                key={deg}
                style={
                  {
                    backgroundColor: b.color,
                    '--tx': `${Math.round(Math.cos(rad) * dist)}px`,
                    '--ty': `${Math.round(Math.sin(rad) * dist)}px`,
                  } as React.CSSProperties
                }
                className="tap-dot-pop block absolute w-2 h-2 rounded-full"
              />
            );
          })}
        </div>
      ))}
    </div>
  );
};

/**
 * Adorable live cruising poultry delivery truck strip driving smoothly across the screen
 * with smoke clouds! Clicking it makes the truck hop with a cute "ปี๊น ๆ!" bubble.
 */
export const CruisingTruckStrip: React.FC<{ onOpenDaily?: () => void }> = ({ onOpenDaily }) => {
  const [honkCount, setHonkCount] = useState(0);

  return (
    <div className="relative w-full h-11 overflow-hidden rounded-2xl glass-card flex items-center no-print">
      {/* Subtle dashed road lane */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-2 border-b-2 border-dashed border-slate-300/60 dark:border-white/15"
      />
      <div className="truck-cruise flex items-center">
        <button
          type="button"
          onClick={() => {
            setHonkCount((c) => c + 1);
            if (onOpenDaily) onOpenDaily();
          }}
          className="relative flex items-center gap-1.5 px-2 py-0.5 cursor-pointer"
          aria-label="รถส่งไก่กำลังวิ่ง แตะเพื่อเปิดหน้าเทียบแพลน"
        >
          <CuteIcon name="truck" size={34} ambient trigger={honkCount} />
          {honkCount > 0 && (
            <motion.span
              key={honkCount}
              initial={{ opacity: 0, y: 4, scale: 0.6 }}
              animate={{ opacity: [0, 1, 1, 0], y: -14, scale: 1.05 }}
              transition={{ duration: 1.1 }}
              className="absolute -top-3 left-6 px-2 py-0.5 rounded-full bg-brand-red text-white font-label text-[10px] font-bold whitespace-nowrap shadow-md"
            >
              ปี๊น ๆ!
            </motion.span>
          )}
        </button>
      </div>
    </div>
  );
};

export const EmptyStateCard: React.FC<{
  icon: CuteIconName;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => (
  <motion.div
    initial={{ opacity: 0, scale: 0.96 }}
    animate={{ opacity: 1, scale: 1 }}
    transition={{ duration: 0.35, ease: EASE_SETTLE }}
    className="glass-card rounded-2xl border-dashed p-8 text-center flex flex-col items-center gap-3"
  >
    <div className="w-16 h-16 rounded-2xl bg-white/70 dark:bg-white/10 border border-white/60 dark:border-white/15 flex items-center justify-center float-gentle shadow-lg">
      <CuteIcon name={icon} size={36} ambient />
    </div>
    <div className="max-w-sm">
      <h3 className="font-display text-[16.5px] font-bold text-slate-900 dark:text-white">
        {title}
      </h3>
      <p className="font-body text-[13.5px] text-slate-600 dark:text-slate-300 mt-1">
        {description}
      </p>
    </div>
    {actionLabel && onAction && (
      <motion.button
        type="button"
        whileHover={{ y: -2, scale: 1.03 }}
        whileTap={{ scale: 0.96 }}
        onClick={onAction}
        className="mt-1 h-10 px-5 rounded-xl cta-animated-gradient text-white font-label text-[13.5px] font-semibold shadow-lg whitespace-nowrap"
      >
        {actionLabel}
      </motion.button>
    )}
  </motion.div>
);

export const LoadingRows: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="flex flex-col gap-2.5" aria-busy="true" aria-label="กำลังโหลดข้อมูล">
    {Array.from({ length: rows }).map((_, i) => (
      <motion.div
        key={i}
        initial={{ opacity: 0.4 }}
        animate={{ opacity: [0.4, 0.85, 0.4] }}
        transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.12 }}
        className="h-11 rounded-xl bg-slate-200/80 dark:bg-white/10"
      />
    ))}
  </div>
);
