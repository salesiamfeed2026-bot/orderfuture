import React from 'react';
import { motion } from 'motion/react';

export type ChickenVariant =
  | 'home'
  | 'planning'
  | 'queue'
  | 'truck'
  | 'preorder'
  | 'table'
  | 'surplus'
  | 'confirm'
  | 'settings'
  | 'extra';

interface CuteChickenSpriteProps {
  variant: ChickenVariant;
  size?: number;
  active?: boolean;
  className?: string;
}

const idleMotionByVariant: Record<
  ChickenVariant,
  {
    animate: { y?: number[]; rotate?: number[]; scale?: number[] };
    duration: number;
  }
> = {
  home: { animate: { y: [0, -3, 0], rotate: [0, 3, -3, 0] }, duration: 2.4 },
  planning: { animate: { rotate: [0, -4, 4, 0], y: [0, -2, 0] }, duration: 2.8 },
  queue: { animate: { y: [0, -2.5, 0], rotate: [0, 5, 0] }, duration: 2.1 },
  truck: { animate: { y: [0, -2, 0, -1.5, 0], rotate: [-2, 2, -2] }, duration: 1.5 },
  preorder: { animate: { y: [0, -3, 0], rotate: [0, -5, 2, 0] }, duration: 2.6 },
  table: { animate: { y: [0, -2, 0], scale: [1, 1.04, 1] }, duration: 2.9 },
  surplus: { animate: { y: [0, -4, 0], rotate: [-4, 4, -4] }, duration: 1.8 },
  confirm: { animate: { y: [0, -3, 0], rotate: [0, 6, -4, 0] }, duration: 2.2 },
  settings: { animate: { rotate: [0, -6, 6, 0] }, duration: 3.1 },
  extra: { animate: { y: [0, -2.5, 0], scale: [1, 1.05, 1] }, duration: 2.5 },
};

const bodyFillByVariant: Record<ChickenVariant, { body: string; stroke: string; badge: string }> = {
  home: { body: '#fde047', stroke: '#f59e0b', badge: '#fb7185' },
  planning: { body: '#fef08a', stroke: '#eab308', badge: '#38bdf8' },
  queue: { body: '#fde047', stroke: '#d97706', badge: '#f59e0b' },
  truck: { body: '#fde68a', stroke: '#f59e0b', badge: '#e11d48' },
  preorder: { body: '#fef08a', stroke: '#eab308', badge: '#10b981' },
  table: { body: '#fde047', stroke: '#d97706', badge: '#6366f1' },
  surplus: { body: '#fde047', stroke: '#f59e0b', badge: '#f97316' },
  confirm: { body: '#fef08a', stroke: '#eab308', badge: '#22c55e' },
  settings: { body: '#fde68a', stroke: '#ca8a04', badge: '#64748b' },
  extra: { body: '#fef08a', stroke: '#eab308', badge: '#8b5cf6' },
};

/**
 * Reusable adorable animated Nong Kai mascot for every nav item, workflow card, tab & button.
 * Always uses type: 'tween' for multi-keyframe arrays to stay 100% crash-free in motion/react v12.
 */
export const CuteChickenSprite: React.FC<CuteChickenSpriteProps> = ({
  variant,
  size = 34,
  active = false,
  className = '',
}) => {
  const palette = bodyFillByVariant[variant];
  const idle = idleMotionByVariant[variant];

  return (
    <motion.span
      animate={
        active
          ? {
              y: [0, -4.5, 0],
              rotate: [0, -7, 7, 0],
              scale: [1, 1.1, 1],
            }
          : idle.animate
      }
      transition={{
        type: 'tween',
        duration: active ? 1.15 : idle.duration,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
      whileHover={{
        scale: 1.22,
        rotate: [0, -10, 10, 0],
        transition: { type: 'tween', duration: 0.4 },
      }}
      whileTap={{ scale: 0.9 }}
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full overflow-visible drop-shadow-2xs">
        {/* Little Feet */}
        <path
          d="M25 53 L22 58 M25 53 L27 58 M39 53 L37 58 M39 53 L42 58"
          stroke="#ea580c"
          strokeWidth="2.6"
          strokeLinecap="round"
        />

        {/* Cute Red Comb */}
        <path
          d="M25 18 C25 11, 31 11, 32 16 C33 10, 39 11, 39 18"
          fill="#fb7185"
          stroke="#e11d48"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Left & Right Flapping Tiny Wings */}
        <motion.path
          d="M14 35 C7 33, 7 44, 15 44 Z"
          fill={palette.body}
          stroke={palette.stroke}
          strokeWidth="1.8"
          style={{ transformOrigin: '14px 39px' }}
          animate={{ rotate: active ? [0, -24, 0, -20, 0] : [0, -12, 0] }}
          transition={{ type: 'tween', duration: active ? 0.9 : 1.9, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.path
          d="M50 35 C57 33, 57 44, 49 44 Z"
          fill={palette.body}
          stroke={palette.stroke}
          strokeWidth="1.8"
          style={{ transformOrigin: '50px 39px' }}
          animate={{ rotate: active ? [0, 24, 0, 20, 0] : [0, 12, 0] }}
          transition={{ type: 'tween', duration: active ? 0.9 : 1.9, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* Chubby Chick Body */}
        <ellipse
          cx="32"
          cy="37"
          rx="20"
          ry="18"
          fill={palette.body}
          stroke={palette.stroke}
          strokeWidth="2.2"
        />
        {/* Soft Tummy */}
        <ellipse cx="32" cy="43" rx="11.5" ry="9" fill="#fefce8" opacity="0.88" />

        {/* Rosy Cheeks */}
        <ellipse cx="21" cy="36" rx="3.8" ry="2.3" fill="#fda4af" opacity="0.8" />
        <ellipse cx="43" cy="36" rx="3.8" ry="2.3" fill="#fda4af" opacity="0.8" />

        {/* Sparkling Eyes (Gentle periodic blink) */}
        <motion.g
          style={{ transformOrigin: '32px 30px' }}
          animate={{ scaleY: [1, 1, 0.15, 1, 1] }}
          transition={{
            type: 'tween',
            duration: 3.8,
            times: [0, 0.45, 0.49, 0.53, 1],
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          <circle cx="25" cy="30.5" r="2.8" fill="#1e293b" />
          <circle cx="39" cy="30.5" r="2.8" fill="#1e293b" />
          <circle cx="26" cy="29.4" r="1" fill="#ffffff" />
          <circle cx="40" cy="29.4" r="1" fill="#ffffff" />
        </motion.g>

        {/* Happy Orange Beak */}
        <path
          d="M28 35 L36 35 L32 40.5 Z"
          fill="#fb923c"
          stroke="#ea580c"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Unique Tiny Prop per Workflow Action */}
        {variant === 'home' && (
          <motion.path
            d="M47 13 C47 10, 51 10, 52 13 C53 10, 57 10, 57 13 C57 17, 52 20, 52 20 C52 20, 47 17, 47 13 Z"
            fill="#fb7185"
            stroke="#fff"
            strokeWidth="1"
            animate={{ scale: [0.9, 1.25, 0.9], y: [0, -2, 0] }}
            transition={{ type: 'tween', duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '52px 15px' }}
          />
        )}

        {variant === 'planning' && (
          <g transform="translate(42 36)">
            <rect x="0" y="0" width="14" height="17" rx="3" fill="#fff" stroke="#0284c7" strokeWidth="1.8" />
            <rect x="4" y="-2.5" width="6" height="4" rx="1.2" fill="#38bdf8" />
            <path d="M3 6 H11 M3 9.5 H11 M3 13 H8" stroke="#0ea5e9" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}

        {variant === 'queue' && (
          <g transform="translate(43 32)">
            <motion.g
              animate={{ rotate: [-6, 8, -6] }}
              transition={{ type: 'tween', duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '8px 10px' }}
            >
              <circle cx="8" cy="10" r="8" fill="#fff" stroke="#d97706" strokeWidth="1.8" />
              <path d="M8 6 V10 L11 12" stroke="#b45309" strokeWidth="1.8" strokeLinecap="round" />
            </motion.g>
          </g>
        )}

        {variant === 'truck' && (
          <g transform="translate(3 41)">
            <rect x="0" y="2" width="15" height="11" rx="2.5" fill="#e11d48" stroke="#fff" strokeWidth="1.2" />
            <rect x="13" y="5" width="7" height="8" rx="2" fill="#fb7185" stroke="#fff" strokeWidth="1" />
            <circle cx="5" cy="14" r="3" fill="#1e293b" />
            <circle cx="16" cy="14" r="3" fill="#1e293b" />
          </g>
        )}

        {variant === 'preorder' && (
          <g transform="translate(44 18)">
            <motion.g
              animate={{ scale: [0.95, 1.15, 0.95], y: [0, -2, 0] }}
              transition={{ type: 'tween', duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '7px 14px' }}
            >
              <path d="M7 18 V8" stroke="#16a34a" strokeWidth="2.2" strokeLinecap="round" />
              <ellipse cx="3.5" cy="9" rx="4" ry="2.5" transform="rotate(-25 3.5 9)" fill="#4ade80" />
              <ellipse cx="10.5" cy="8" rx="4" ry="2.5" transform="rotate(25 10.5 8)" fill="#22c55e" />
            </motion.g>
          </g>
        )}

        {variant === 'table' && (
          <g>
            <circle cx="25" cy="30.5" r="5.6" fill="none" stroke="#4f46e5" strokeWidth="1.8" />
            <circle cx="39" cy="30.5" r="5.6" fill="none" stroke="#4f46e5" strokeWidth="1.8" />
            <path d="M30.6 30.5 H33.4" stroke="#4f46e5" strokeWidth="1.8" />
          </g>
        )}

        {variant === 'surplus' && (
          <g transform="translate(43 16)">
            <motion.g
              animate={{ rotate: [-10, 10, -10] }}
              transition={{ type: 'tween', duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '8px 12px' }}
            >
              <rect x="0" y="0" width="16" height="12" rx="3" fill="#f97316" stroke="#fff" strokeWidth="1.4" />
              <circle cx="4" cy="6" r="1.4" fill="#fff" />
              <path d="M7.5 6 H12.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
            </motion.g>
          </g>
        )}

        {variant === 'confirm' && (
          <g transform="translate(42 15)">
            <motion.g
              animate={{ y: [0, -3, 0], rotate: [0, 8, 0] }}
              transition={{ type: 'tween', duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '8px 6px' }}
            >
              <rect x="0" y="0" width="16" height="12" rx="4" fill="#22c55e" stroke="#fff" strokeWidth="1.4" />
              <path d="M4.5 6 L7 8.5 L11.5 4" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </motion.g>
          </g>
        )}

        {variant === 'settings' && (
          <g transform="translate(49 20)">
            <motion.g
              animate={{ rotate: [0, 360] }}
              transition={{ type: 'tween', duration: 6, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '0px 0px' }}
            >
              <circle cx="0" cy="0" r="6" fill="#64748b" stroke="#fff" strokeWidth="1.4" />
              <circle cx="0" cy="0" r="2.2" fill="#fde047" />
            </motion.g>
          </g>
        )}

        {variant === 'extra' && (
          <g transform="translate(22 2)">
            <ellipse cx="10" cy="11" rx="9" ry="4" fill="#fff" stroke="#8b5cf6" strokeWidth="1.5" />
            <circle cx="5" cy="7" r="4.5" fill="#fff" stroke="#8b5cf6" strokeWidth="1.3" />
            <circle cx="10" cy="5.5" r="5" fill="#fff" stroke="#8b5cf6" strokeWidth="1.3" />
            <circle cx="15" cy="7" r="4.5" fill="#fff" stroke="#8b5cf6" strokeWidth="1.3" />
          </g>
        )}
      </svg>
    </motion.span>
  );
};
