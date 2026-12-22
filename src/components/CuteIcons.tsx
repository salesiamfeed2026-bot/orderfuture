import React, { useState } from 'react';
import { motion } from 'motion/react';

export type CuteIconName =
  | 'dashboard'
  | 'truck'
  | 'box'
  | 'calendar'
  | 'table'
  | 'fact-check'
  | 'settings'
  | 'store'
  | 'sun'
  | 'moon'
  | 'lock'
  | 'cloud'
  | 'cloud-done'
  | 'cloud-upload'
  | 'factory'
  | 'check'
  | 'error'
  | 'sell'
  | 'inbox'
  | 'analytics'
  | 'warning'
  | 'upload'
  | 'scissors'
  | 'chevron'
  | 'menu'
  | 'close'
  | 'backspace'
  | 'chicken'
  | 'sparkles'
  | 'plus'
  | 'trash'
  | 'edit'
  | 'eye'
  | 'eye-off'
  | 'reset'
  | 'dispatch'
  | 'remove-cart'
  | 'event'
  | 'tag'
  | 'arrow-back'
  | 'chevron-down'
  | 'chevron-up'
  | 'copy'
  | 'download'
  | 'print'
  | 'share'
  | 'link'
  | 'pdf'
  | 'image'
  | 'camera'
  | 'attach'
  | 'doc'
  | 'swap'
  | 'split'
  | 'hourglass'
  | 'phone'
  | 'key'
  | 'scanner'
  | 'info';

/** Map legacy Material Symbol icon names to cute animated SVG icon names */
export function mapLegacyIcon(name?: string): CuteIconName {
  switch (name) {
    case 'arrow_back':
      return 'arrow-back';
    case 'expand_more':
      return 'chevron-down';
    case 'expand_less':
      return 'chevron-up';
    case 'chevron_right':
      return 'chevron';
    case 'content_copy':
      return 'copy';
    case 'download':
      return 'download';
    case 'print':
      return 'print';
    case 'share':
      return 'share';
    case 'link':
      return 'link';
    case 'picture_as_pdf':
      return 'pdf';
    case 'image':
    case 'add_photo_alternate':
      return 'image';
    case 'photo_camera':
      return 'camera';
    case 'attach_file':
      return 'attach';
    case 'description':
    case 'edit_document':
    case 'article':
    case 'receipt_long':
      return 'doc';
    case 'swap_horiz':
      return 'swap';
    case 'splitscreen':
    case 'view_agenda':
      return 'split';
    case 'hourglass_top':
    case 'schedule':
      return 'hourglass';
    case 'smartphone':
    case 'phone_iphone':
      return 'phone';
    case 'vpn_key':
    case 'key':
      return 'key';
    case 'document_scanner':
      return 'scanner';
    case 'upload_file':
    case 'cloud_upload':
      return 'upload';
    case 'table_view':
    case 'grid_on':
      return 'table';
    case 'auto_awesome':
      return 'sparkles';
    case 'delete':
      return 'trash';
    case 'edit':
      return 'edit';
    case 'add':
      return 'plus';
    case 'close':
      return 'close';
    case 'add_shopping_cart':
      return 'dispatch';
    case 'fact_check':
    case 'check_circle':
    case 'verified':
    case 'task_alt':
    case 'done':
    case 'check':
      return 'check';
    case 'warning':
    case 'event_busy':
      return 'warning';
    case 'error':
      return 'error';
    case 'light_mode':
      return 'sun';
    case 'dark_mode':
      return 'moon';
    case 'info':
      return 'info';
    case 'local_shipping':
      return 'truck';
    case 'inventory_2':
    case 'package_2':
      return 'box';
    case 'calendar_month':
    case 'calendar_today':
      return 'calendar';
    case 'storefront':
    case 'store':
      return 'store';
    case 'sell':
    case 'local_offer':
      return 'sell';
    case 'analytics':
    case 'bar_chart':
    case 'trending_up':
      return 'analytics';
    case 'settings':
    case 'tune':
      return 'settings';
    case 'lock':
      return 'lock';
    case 'refresh':
    case 'restart_alt':
      return 'reset';
    case 'visibility':
      return 'eye';
    case 'visibility_off':
      return 'eye-off';
    case 'menu':
      return 'menu';
    case 'content_cut':
      return 'scissors';
    case 'dashboard':
    case 'home':
      return 'dashboard';
    case 'inbox':
      return 'inbox';
    default:
      return 'sparkles';
  }
}

interface CuteIconProps {
  name: CuteIconName;
  size?: number;
  className?: string;
  /** Increment or change to trigger a playful dance burst externally */
  trigger?: number;
  /** Play subtle continuous idle motion (great for hero badges / active nav) */
  ambient?: boolean;
}

/**
 * Adorable multi-tone animated SVG icons with unique tap/hover dance animations!
 * Clicking or hovering ANY icon plays its own playful micro-animation
 * (e.g., truck drives forward with rotating wheels and 3 puffing smoke clouds!).
 */
export const CuteIcon: React.FC<CuteIconProps> = ({
  name,
  size = 24,
  className = '',
  trigger = 0,
  ambient = false,
}) => {
  const [hovered, setHovered] = useState(false);
  const [burst, setBurst] = useState(0);
  const active = hovered || burst > 0 || ambient;
  const animKey = `${name}-${trigger}-${burst}-${hovered ? 'h' : 'i'}`;

  const handleTap = () => {
    setBurst((b) => b + 1);
  };

  return (
    <motion.span
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      onTapStart={handleTap}
      whileHover={{
        scale: 1.24,
        rotate: [0, -8, 8, -4, 0],
        transition: {
          scale: { type: 'spring', stiffness: 460, damping: 14 },
          rotate: { type: 'tween', duration: 0.45, ease: 'easeInOut' },
        },
      }}
      whileTap={{
        scale: 0.82,
        rotate: -10,
        transition: { type: 'spring', stiffness: 520, damping: 18 },
      }}
      transition={{ type: 'spring', stiffness: 460, damping: 14 }}
      aria-hidden="true"
    >
      {renderCuteSvg(name, size, active, animKey)}
    </motion.span>
  );
};

function renderCuteSvg(
  name: CuteIconName,
  size: number,
  active: boolean,
  animKey: string
): React.ReactNode {
  switch (name) {
    /* 🚚 CUTE DELIVERY TRUCK — drives, bounces, spins wheels & puffs lots of cute smoke clouds! */
    case 'truck':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className="overflow-visible">
          {/* Speed motion lines when active */}
          {active && (
            <motion.g
              key={`spd-${animKey}`}
              initial={{ opacity: 0, x: 4 }}
              animate={{ opacity: [0, 0.9, 0], x: [4, -4, -10] }}
              transition={{ duration: 0.5, repeat: Infinity, ease: 'easeOut' }}
            >
              <line x1="2" y1="12" x2="7" y2="12" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
              <line x1="0" y1="16" x2="5" y2="16" stroke="#fb7185" strokeWidth="1.6" strokeLinecap="round" />
            </motion.g>
          )}

          {/* 4 Cute Smoke puffs drifting backward & rising */}
          {[
            { cx: 5.5, cy: 22, r: 2.5, fill: '#cbd5e1', d: 0, dx: -10, dy: -11 },
            { cx: 4.5, cy: 20, r: 2.1, fill: '#e2e8f0', d: 0.22, dx: -12, dy: -14 },
            { cx: 6.0, cy: 21, r: 1.8, fill: '#f1f5f9', d: 0.44, dx: -8, dy: -17 },
            { cx: 3.5, cy: 22, r: 1.6, fill: '#bae6fd', d: 0.66, dx: -14, dy: -10 },
          ].map((puff, i) => (
            <motion.circle
              key={`s${i}-${animKey}`}
              cx={puff.cx}
              cy={puff.cy}
              r={puff.r}
              fill={puff.fill}
              initial={{ opacity: 0, scale: 0.4, x: 2, y: 1 }}
              animate={
                active
                  ? {
                      opacity: [0, 0.95, 0],
                      scale: [0.4, 1.3, 1.7],
                      x: [2, puff.dx * 0.5, puff.dx],
                      y: [1, puff.dy * 0.5, puff.dy],
                    }
                  : { opacity: i === 0 ? 0.55 : 0.2, scale: 0.8, x: -i * 1.2, y: -i * 1.5 }
              }
              transition={{ duration: 0.85, delay: puff.d, repeat: active ? Infinity : 0, ease: 'easeOut' }}
            />
          ))}

          {/* Expressive bouncing truck body */}
          <motion.g
            key={`body-${animKey}`}
            animate={
              active
                ? { y: [0, -2.4, 0.5, -1.8, 0], x: [0, 2, -0.5, 2, 0], rotate: [0, -4, 2.5, -2, 0] }
                : { y: [0, -0.9, 0] }
            }
            transition={{
              duration: active ? 0.46 : 1.8,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            style={{ originX: '18px', originY: '24px' }}
          >
            {/* Cargo box */}
            <rect x="7" y="9" width="16" height="14" rx="3.5" fill="#fb7185" />
            <rect x="7" y="9" width="16" height="6" rx="3" fill="#fda4af" fillOpacity="0.65" />
            {/* Cute heart/wing badge on cargo */}
            <circle cx="15" cy="16" r="3.6" fill="#fff1f2" />
            <path d="M13.4 16.2c.7-1.6 2.5-1.6 3.2 0-.8 1.6-2.4 1.6-3.2 0Z" fill="#e11d48" />
            {/* Cab */}
            <path
              d="M22.5 13h4.8c1.2 0 2.3.7 2.8 1.8l2 4.1c.2.5.4 1 .4 1.6v1a1.5 1.5 0 0 1-1.5 1.5H22.5V13Z"
              fill="#38bdf8"
            />
            {/* Windshield */}
            <path d="M24.2 14.7h3.2l2 3.8h-5.2v-3.8Z" fill="#e0f2fe" />
            {/* Glowing headlight */}
            <circle cx="31.5" cy="20.4" r="1.6" fill="#fef08a" />
            {/* Exhaust pipe */}
            <rect x="4.8" y="21" width="3" height="2.2" rx="1.1" fill="#64748b" />
          </motion.g>

          {/* Fast spinning cute wheels */}
          {[12.5, 26.5].map((wx) => (
            <motion.g
              key={`w-${wx}-${animKey}`}
              animate={{ rotate: 360 }}
              transition={{ duration: active ? 0.42 : 2.2, repeat: Infinity, ease: 'linear' }}
              style={{ originX: `${wx}px`, originY: '24.5px' }}
            >
              <circle cx={wx} cy="24.5" r="3.8" fill="#1e293b" />
              <circle cx={wx} cy="24.5" r="1.7" fill="#f8fafc" />
              <line x1={wx - 1.7} y1="24.5" x2={wx + 1.7} y2="24.5" stroke="#94a3b8" strokeWidth="1" />
            </motion.g>
          ))}
        </svg>
      );

    /* 🏪 CUTE STOREFRONT */
    case 'store':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: [0, -7, 7, -4, 4, 0], y: [0, -2, 0] } : {}}
            transition={{ duration: 0.55 }}
            style={{ originX: '18px', originY: '28px' }}
          >
            <rect x="7" y="15" width="22" height="14" rx="3" fill="#fff1f2" stroke="#fb7185" strokeWidth="1.8" />
            <rect x="14.5" y="20" width="7" height="9" rx="1.8" fill="#fb7185" />
            <path d="M5 12c0-2 1.6-4 3.5-4h19c1.9 0 3.5 2 3.5 4l-1.5 4H6.5L5 12Z" fill="#e11d48" />
            <circle cx="10.5" cy="14" r="2.6" fill="#fecdd3" />
            <circle cx="18" cy="14" r="2.6" fill="#ffffff" />
            <circle cx="25.5" cy="14" r="2.6" fill="#fecdd3" />
          </motion.g>
        </svg>
      );

    /* 🏠 DASHBOARD TILES */
    case 'dashboard':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          {[
            { x: 4, y: 4, w: 11, h: 12, fill: '#f43f5e', d: 0 },
            { x: 17, y: 4, w: 11, h: 8, fill: '#38bdf8', d: 0.08 },
            { x: 4, y: 18, w: 11, h: 10, fill: '#34d399', d: 0.16 },
            { x: 17, y: 14, w: 11, h: 14, fill: '#fbbf24', d: 0.24 },
          ].map((r, i) => (
            <motion.rect
              key={`${i}-${animKey}`}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              rx="3"
              fill={r.fill}
              animate={active ? { y: [r.y, r.y - 2.2, r.y], scale: [1, 1.07, 1] } : {}}
              transition={{ duration: 0.45, delay: r.d }}
              style={{ originX: `${r.x + r.w / 2}px`, originY: `${r.y + r.h / 2}px` }}
            />
          ))}
        </svg>
      );

    /* 📅 CUTE CALENDAR */
    case 'calendar':
    case 'event':
      return (
        <svg width={size} height={size} viewBox="0 0 34 34" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: [0, -8, 8, -4, 0], y: [0, -2.5, 0] } : {}}
            transition={{ duration: 0.52 }}
            style={{ originX: '17px', originY: '26px' }}
          >
            <rect x="4" y="7" width="26" height="22" rx="5" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.8" />
            <path d="M4 12a5 5 0 0 1 5-5h16a5 5 0 0 1 5 5v3H4v-3Z" fill="#0ea5e9" />
            <rect x="9.5" y="3.5" width="3.5" height="6" rx="1.75" fill="#0284c7" />
            <rect x="21" y="3.5" width="3.5" height="6" rx="1.75" fill="#0284c7" />
            <circle cx="11.5" cy="20.5" r="2" fill="#f43f5e" />
            <circle cx="17" cy="20.5" r="2" fill="#38bdf8" />
            <circle cx="22.5" cy="20.5" r="2" fill="#34d399" />
            <circle cx="11.5" cy="25" r="1.6" fill="#fbbf24" />
            <circle cx="17" cy="25" r="1.6" fill="#a78bfa" />
          </motion.g>
        </svg>
      );

    /* 📦 CUTE PARCEL BOX (lid pops + sparkles!) */
    case 'box':
      return (
        <svg width={size} height={size} viewBox="0 0 34 34" fill="none" className="overflow-visible">
          <motion.path
            key={`lid-${animKey}`}
            d="M4 11.5 17 5l13 6.5L17 18 4 11.5Z"
            fill="#fbbf24"
            animate={active ? { y: [0, -4, 0], rotate: [0, -6, 4, 0] } : {}}
            transition={{ duration: 0.55 }}
            style={{ originX: '17px', originY: '12px' }}
          />
          <path d="M5.5 13 17 18.8V30L5.5 24V13Z" fill="#f59e0b" />
          <path d="M28.5 13 17 18.8V30l11.5-6V13Z" fill="#d97706" />
          <path d="M12.5 7.5 23 13v4l-3 1.5v-4L9.5 9l3-1.5Z" fill="#fef3c7" fillOpacity="0.85" />
          {active && (
            <motion.circle
              key={`sp-${animKey}`}
              cx="27"
              cy="6"
              r="2"
              fill="#fde047"
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: [0, 1, 0], scale: [0, 1.3, 0], y: [2, -5, -8] }}
              transition={{ duration: 0.65 }}
            />
          )}
        </svg>
      );

    /* 📊 TABLE */
    case 'table':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <rect x="4" y="5" width="24" height="22" rx="4" fill="#ede9fe" stroke="#8b5cf6" strokeWidth="1.8" />
          <path d="M4 9a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v3H4V9Z" fill="#8b5cf6" />
          {[15, 20, 24.5].map((y, i) => (
            <motion.rect
              key={`${i}-${animKey}`}
              x="7.5"
              y={y - 1.2}
              width="17"
              height="2.4"
              rx="1.2"
              fill={i === 1 ? '#ec4899' : '#a78bfa'}
              animate={active ? { scaleX: [1, 0.55, 1.05, 1] } : {}}
              transition={{ duration: 0.42, delay: i * 0.08 }}
              style={{ originX: '7.5px' }}
            />
          ))}
        </svg>
      );

    /* ✅ CHECK / FACT CHECK */
    case 'fact-check':
    case 'check':
      return (
        <svg width={size} height={size} viewBox="0 0 34 34" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { scale: [1, 1.15, 0.96, 1.06, 1], rotate: [0, -6, 5, 0] } : {}}
            transition={{ duration: 0.48 }}
            style={{ originX: '17px', originY: '17px' }}
          >
            <circle cx="17" cy="17" r="13" fill="#10b981" />
            <circle cx="17" cy="13" r="9" fill="#34d399" fillOpacity="0.4" />
            <motion.path
              d="M11 17.5l4 4 8.5-8.5"
              stroke="#ffffff"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 1 }}
              animate={active ? { pathLength: [0, 1] } : { pathLength: 1 }}
              transition={{ duration: 0.36 }}
            />
          </motion.g>
        </svg>
      );

    /* 📥 INBOX (card hops up!) */
    case 'inbox':
      return (
        <svg width={size} height={size} viewBox="0 0 34 34" fill="none" className="overflow-visible">
          <motion.rect
            key={`card-${animKey}`}
            x="9"
            y="6"
            width="16"
            height="13"
            rx="2.5"
            fill="#fda4af"
            animate={active ? { y: [0, -5, 0], rotate: [0, 4, -3, 0] } : {}}
            transition={{ duration: 0.5 }}
            style={{ originX: '17px', originY: '14px' }}
          />
          <rect x="4" y="13" width="26" height="16" rx="4.5" fill="#e11d48" />
          <path d="M4 17l13 7 13-7" stroke="#ffe4e6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    /* 🏷️ PRICE TAG (swings playfully) */
    case 'sell':
    case 'tag':
      return (
        <svg width={size} height={size} viewBox="0 0 34 34" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: [0, 18, -14, 9, -4, 0] } : {}}
            transition={{ duration: 0.65 }}
            style={{ originX: '10px', originY: '10px' }}
          >
            <path
              d="M6 10a4 4 0 0 1 4-4h7.2a3 3 0 0 1 2.1.9l9 9a3 3 0 0 1 0 4.2l-6.2 6.2a3 3 0 0 1-4.2 0l-9-9A3 3 0 0 1 6 15.2V10Z"
              fill="#f97316"
            />
            <circle cx="11.5" cy="11.5" r="2.2" fill="#fef3c7" />
            <path d="M16 17.5l4-4M17.5 21.5l5-5" stroke="#ffedd5" strokeWidth="1.8" strokeLinecap="round" />
          </motion.g>
        </svg>
      );

    /* 📈 ANALYTICS BARS */
    case 'analytics':
      return (
        <svg width={size} height={size} viewBox="0 0 34 34" fill="none">
          <rect x="4" y="27" width="26" height="2.6" rx="1.3" fill="#94a3b8" fillOpacity="0.6" />
          {[
            { x: 6, h: 11, fill: '#38bdf8', d: 0 },
            { x: 14, h: 18, fill: '#fb7185', d: 0.08 },
            { x: 22, h: 14, fill: '#34d399', d: 0.16 },
          ].map((b, i) => (
            <motion.rect
              key={`${i}-${animKey}`}
              x={b.x}
              y={26 - b.h}
              width="5.6"
              height={b.h}
              rx="2.4"
              fill={b.fill}
              animate={active ? { scaleY: [1, 0.55, 1.18, 1] } : {}}
              transition={{ duration: 0.5, delay: b.d }}
              style={{ originX: `${b.x + 2.8}px`, originY: '26px' }}
            />
          ))}
        </svg>
      );

    /* 🏭 FACTORY with cute puffs */
    case 'factory':
      return (
        <svg width={size} height={size} viewBox="0 0 34 34" fill="none" className="overflow-visible">
          <motion.circle
            key={`fp1-${animKey}`}
            cx="24"
            cy="7"
            r="2.4"
            fill="#bae6fd"
            animate={active ? { opacity: [0.2, 0.95, 0], y: [2, -5, -10], scale: [0.6, 1.2, 1.5] } : { opacity: 0.5 }}
            transition={{ duration: 0.9, repeat: active ? Infinity : 0 }}
          />
          <motion.circle
            key={`fp2-${animKey}`}
            cx="27"
            cy="5.5"
            r="1.8"
            fill="#e0f2fe"
            animate={active ? { opacity: [0.1, 0.9, 0], y: [2, -4, -9], x: [0, 3, 5] } : { opacity: 0 }}
            transition={{ duration: 0.9, delay: 0.35, repeat: active ? Infinity : 0 }}
          />
          <path d="M5 17l7-4v5l7-4v5l3-2V9h5v20H5V17Z" fill="#0ea5e9" />
          <rect x="9" y="21" width="3.5" height="4" rx="1" fill="#e0f2fe" />
          <rect x="15" y="21" width="3.5" height="4" rx="1" fill="#e0f2fe" />
          <rect x="21" y="21" width="3.5" height="4" rx="1" fill="#fde047" />
        </svg>
      );

    /* ☁️ CLOUD SYNC */
    case 'cloud':
    case 'cloud-done':
    case 'cloud-upload':
      return (
        <svg width={size} height={size} viewBox="0 0 34 34" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { y: [0, -3.5, 0] } : {}}
            transition={{ duration: 0.7, ease: 'easeInOut' }}
          >
            <path
              d="M9.5 25h15a5.5 5.5 0 0 0 1-10.9A7.5 7.5 0 0 0 11 11.7 5.5 5.5 0 0 0 9.5 25Z"
              fill={name === 'cloud-done' ? '#34d399' : '#38bdf8'}
            />
            {name === 'cloud-done' ? (
              <path
                d="M13 18.8l3 3 5.5-5.5"
                stroke="#ffffff"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <path
                d="M17 22v-7m0 0l-3 3m3-3l3 3"
                stroke="#ffffff"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </motion.g>
        </svg>
      );

    /* ☀️ SUN */
    case 'sun':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: 180, scale: [1, 1.15, 1] } : {}}
            transition={{ duration: 0.85, ease: 'easeInOut' }}
            style={{ originX: '16px', originY: '16px' }}
          >
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <rect
                key={deg}
                x="14.7"
                y="2.5"
                width="2.6"
                height="4.5"
                rx="1.3"
                fill="#fbbf24"
                transform={`rotate(${deg} 16 16)`}
              />
            ))}
            <circle cx="16" cy="16" r="6.8" fill="#f59e0b" />
            <circle cx="14.5" cy="14.5" r="2.6" fill="#fef08a" fillOpacity="0.65" />
          </motion.g>
        </svg>
      );

    /* 🌙 MOON */
    case 'moon':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.path
            key={animKey}
            d="M24.2 19.6A9.5 9.5 0 0 1 12.4 7.8a9.5 9.5 0 1 0 11.8 11.8Z"
            fill="#a78bfa"
            animate={active ? { rotate: [0, -18, 12, 0] } : {}}
            transition={{ duration: 0.65 }}
            style={{ originX: '16px', originY: '16px' }}
          />
          <motion.circle
            key={`star-${animKey}`}
            cx="23"
            cy="9"
            r="1.8"
            fill="#fde047"
            animate={active ? { scale: [1, 1.8, 0.9, 1], opacity: [0.7, 1, 0.6, 1] } : {}}
            transition={{ duration: 0.6 }}
          />
        </svg>
      );

    /* 🔒 LOCK */
    case 'lock':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: [0, -10, 10, -6, 6, 0] } : {}}
            transition={{ duration: 0.5 }}
            style={{ originX: '16px', originY: '20px' }}
          >
            <motion.path
              d="M11 14v-3.5a5 5 0 0 1 10 0V14"
              stroke="#fb7185"
              strokeWidth="2.8"
              strokeLinecap="round"
              animate={active ? { y: [0, -2.5, 0] } : {}}
              transition={{ duration: 0.45 }}
            />
            <rect x="7" y="13.5" width="18" height="14" rx="4" fill="#e11d48" />
            <circle cx="16" cy="19.5" r="2.1" fill="#ffe4e6" />
            <rect x="15" y="20.5" width="2" height="3.2" rx="1" fill="#ffe4e6" />
          </motion.g>
        </svg>
      );

    /* ⚙️ SETTINGS / TUNE */
    case 'settings':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: 120 } : {}}
            transition={{ duration: 0.7, ease: 'easeInOut' }}
            style={{ originX: '16px', originY: '16px' }}
          >
            <circle cx="16" cy="16" r="10.5" stroke="#818cf8" strokeWidth="4.2" strokeDasharray="4 3.3" />
            <circle cx="16" cy="16" r="7" fill="#6366f1" />
            <circle cx="16" cy="16" r="3.2" fill="#e0e7ff" />
          </motion.g>
        </svg>
      );

    /* ✂️ SCISSORS (snips open-close!) */
    case 'scissors':
      return (
        <svg width={size} height={size} viewBox="0 0 34 34" fill="none">
          <motion.g
            key={`sc1-${animKey}`}
            animate={active ? { rotate: [0, -18, 0, -14, 0] } : {}}
            transition={{ duration: 0.55 }}
            style={{ originX: '17px', originY: '17px' }}
          >
            <line x1="11" y1="22" x2="26" y2="9" stroke="#94a3b8" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="9.5" cy="23.5" r="4" fill="#fb7185" />
            <circle cx="9.5" cy="23.5" r="1.8" fill="#ffffff" />
          </motion.g>
          <motion.g
            key={`sc2-${animKey}`}
            animate={active ? { rotate: [0, 18, 0, 14, 0] } : {}}
            transition={{ duration: 0.55 }}
            style={{ originX: '17px', originY: '17px' }}
          >
            <line x1="11" y1="12" x2="26" y2="25" stroke="#cbd5e1" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="9.5" cy="10.5" r="4" fill="#f43f5e" />
            <circle cx="9.5" cy="10.5" r="1.8" fill="#ffffff" />
          </motion.g>
          <circle cx="17" cy="17" r="1.8" fill="#f59e0b" />
        </svg>
      );

    /* ⚠️ WARNING / ERROR */
    case 'warning':
    case 'error':
      return (
        <svg width={size} height={size} viewBox="0 0 34 34" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: [0, -12, 12, -8, 8, 0] } : {}}
            transition={{ duration: 0.5 }}
            style={{ originX: '17px', originY: '26px' }}
          >
            <path
              d="M15 5.8a2.3 2.3 0 0 1 4 0l11 19.2a2.3 2.3 0 0 1-2 3.4H6a2.3 2.3 0 0 1-2-3.4L15 5.8Z"
              fill={name === 'error' ? '#f43f5e' : '#f59e0b'}
            />
            <rect x="15.4" y="12" width="3.2" height="8" rx="1.6" fill="#ffffff" />
            <circle cx="17" cy="23.4" r="1.9" fill="#ffffff" />
          </motion.g>
        </svg>
      );

    /* 🐥 CUTE CHICKEN MASCOT */
    case 'chicken':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { y: [0, -4, 0, -2.5, 0], rotate: [0, -6, 6, 0] } : {}}
            transition={{ duration: 0.6 }}
            style={{ originX: '18px', originY: '28px' }}
          >
            {/* Crest */}
            <circle cx="16.5" cy="8" r="2.6" fill="#f43f5e" />
            <circle cx="20" cy="9" r="2.2" fill="#fb7185" />
            {/* Body */}
            <ellipse cx="18" cy="20" rx="10.5" ry="9.5" fill="#fef08a" />
            <ellipse cx="18" cy="22" rx="8" ry="6" fill="#fef9c3" fillOpacity="0.6" />
            {/* Wing */}
            <motion.ellipse
              cx="11.5"
              cy="20.5"
              rx="3.4"
              ry="4.5"
              fill="#facc15"
              animate={active ? { rotate: [0, -25, 10, -18, 0] } : {}}
              transition={{ duration: 0.55 }}
              style={{ originX: '13px', originY: '18px' }}
            />
            {/* Eyes */}
            <circle cx="15" cy="17.5" r="1.6" fill="#1e293b" />
            <circle cx="21" cy="17.5" r="1.6" fill="#1e293b" />
            {/* Blush cheeks */}
            <circle cx="12.5" cy="19.8" r="1.5" fill="#fda4af" fillOpacity="0.8" />
            <circle cx="23.5" cy="19.8" r="1.5" fill="#fda4af" fillOpacity="0.8" />
            {/* Beak */}
            <path d="M16 19.2h4l-2 3-2-3Z" fill="#f97316" />
            {/* Feet */}
            <path d="M14.5 29v2.5M21.5 29v2.5" stroke="#f97316" strokeWidth="2.2" strokeLinecap="round" />
          </motion.g>
        </svg>
      );

    /* ✨ SPARKLES */
    case 'sparkles':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.path
            key={animKey}
            d="M16 3l2.6 8.4L27 14l-8.4 2.6L16 25l-2.6-8.4L5 14l8.4-2.6L16 3Z"
            fill="#fbbf24"
            animate={active ? { rotate: [0, 22, -16, 0], scale: [1, 1.2, 0.95, 1] } : {}}
            transition={{ duration: 0.6 }}
            style={{ originX: '16px', originY: '14px' }}
          />
          <motion.circle
            cx="25"
            cy="24"
            r="2.4"
            fill="#fb7185"
            animate={active ? { scale: [0.8, 1.5, 0.8] } : {}}
            transition={{ duration: 0.55 }}
          />
        </svg>
      );

    /* 📤 UPLOAD */
    case 'upload':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <rect x="5" y="21" width="22" height="6" rx="2.5" fill="#38bdf8" />
          <motion.path
            key={animKey}
            d="M16 20V7m0 0l-5 5m5-5l5 5"
            stroke="#0284c7"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            animate={active ? { y: [0, -4, 0] } : {}}
            transition={{ duration: 0.5 }}
          />
        </svg>
      );

    /* 🛒 REMOVE / DEDUCT */
    case 'remove-cart':
    case 'dispatch':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { x: [0, 3.5, -1, 0] } : {}}
            transition={{ duration: 0.5 }}
          >
            <path d="M5 7h4l3 13h12l2.5-9H10" stroke="#0ea5e9" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="13" cy="24.5" r="2.2" fill="#0284c7" />
            <circle cx="22" cy="24.5" r="2.2" fill="#0284c7" />
          </motion.g>
        </svg>
      );

    /* ➕ PLUS */
    case 'plus':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: 90 } : {}}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            style={{ originX: '14px', originY: '14px' }}
          >
            <circle cx="14" cy="14" r="11" fill="currentColor" fillOpacity="0.16" />
            <path d="M14 8.5v11M8.5 14h11" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </motion.g>
        </svg>
      );

    /* 🗑️ TRASH */
    case 'trash':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <motion.path
            key={animKey}
            d="M7 8.5h14M11 8.5V6.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 17 6.5v2"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            animate={active ? { rotate: -14, y: -1.5 } : {}}
            style={{ originX: '7px', originY: '8.5px' }}
          />
          <rect x="8.5" y="10.5" width="11" height="13" rx="2.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="2" />
        </svg>
      );

    /* ✏️ EDIT */
    case 'edit':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: [0, -12, 8, 0] } : {}}
            transition={{ duration: 0.45 }}
            style={{ originX: '8px', originY: '20px' }}
          >
            <path d="M6 22l1.2-4.8L18.5 6l3.5 3.5L10.8 20.8 6 22Z" fill="#38bdf8" fillOpacity="0.3" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </motion.g>
        </svg>
      );

    /* 👁️ EYE / EYE OFF */
    case 'eye':
    case 'eye-off':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <path d="M3.5 14s3.8-6.5 10.5-6.5S24.5 14 24.5 14s-3.8 6.5-10.5 6.5S3.5 14 3.5 14Z" stroke="currentColor" strokeWidth="2.1" />
          <circle cx="14" cy="14" r="3" fill="currentColor" />
          {name === 'eye-off' && <line x1="5" y1="23" x2="23" y2="5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />}
        </svg>
      );

    /* ↺ RESET */
    case 'reset':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: -360 } : {}}
            transition={{ duration: 0.6, ease: 'easeInOut' }}
            style={{ originX: '14px', originY: '14px' }}
          >
            <path d="M8.5 9.5A8 8 0 1 1 6 15" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M6.5 5.5v4.5H11" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </motion.g>
        </svg>
      );

    /* ➡️ CHEVRON */
    case 'chevron':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <motion.path
            key={animKey}
            d="M9 6l6 6-6 6"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            animate={active ? { x: [0, 3.5, 0] } : {}}
            transition={{ duration: 0.35 }}
          />
        </svg>
      );

    /* ☰ MENU */
    case 'menu':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          {[6, 12, 18].map((y, i) => (
            <motion.line
              key={`${i}-${animKey}`}
              x1="4"
              x2="20"
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              animate={active ? { scaleX: [1, 0.72, 1] } : {}}
              transition={{ duration: 0.3, delay: i * 0.05 }}
              style={{ originX: '12px' }}
            />
          ))}
        </svg>
      );

    /* ✖️ CLOSE */
    case 'close':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: 90 } : {}}
            transition={{ duration: 0.25 }}
            style={{ originX: '12px', originY: '12px' }}
          >
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </motion.g>
        </svg>
      );

    /* ⌫ BACKSPACE */
    case 'backspace':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { x: [0, -3.5, 0] } : {}}
            transition={{ duration: 0.28 }}
          >
            <path d="M10 7h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10l-6-7 6-7Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M13.5 11.5l5 5M18.5 11.5l-5 5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          </motion.g>
        </svg>
      );

    /* ⬅️ ARROW BACK */
    case 'arrow-back':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { x: [0, -4, 1, -2, 0] } : {}}
            transition={{ duration: 0.42 }}
          >
            <path d="M21 14H8M13.5 8.5 8 14l5.5 5.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          </motion.g>
        </svg>
      );

    /* 🔽 CHEVRON DOWN / UP */
    case 'chevron-down':
    case 'chevron-up':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <motion.path
            key={animKey}
            d={name === 'chevron-down' ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'}
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            animate={active ? { y: name === 'chevron-down' ? [0, 3, 0] : [0, -3, 0] } : {}}
            transition={{ duration: 0.35 }}
          />
        </svg>
      );

    /* 📋 COPY */
    case 'copy':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.rect
            key={`c1-${animKey}`}
            x="10"
            y="5"
            width="15"
            height="17"
            rx="3.2"
            fill="#bae6fd"
            stroke="#0284c7"
            strokeWidth="1.8"
            animate={active ? { x: [0, 2.5, 0], y: [0, -2, 0] } : {}}
            transition={{ duration: 0.45 }}
          />
          <motion.rect
            key={`c2-${animKey}`}
            x="6"
            y="10"
            width="15"
            height="17"
            rx="3.2"
            fill="#e0f2fe"
            stroke="#0ea5e9"
            strokeWidth="1.9"
            animate={active ? { x: [0, -1.5, 0], y: [0, 1.5, 0] } : {}}
            transition={{ duration: 0.45 }}
          />
          <path d="M10 16h7M10 20.5h5" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    /* ⬇️ DOWNLOAD */
    case 'download':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <rect x="5" y="21" width="22" height="6" rx="2.5" fill="#34d399" />
          <motion.path
            key={animKey}
            d="M16 6v13m0 0-5-5m5 5 5-5"
            stroke="#059669"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            animate={active ? { y: [0, 4, 0] } : {}}
            transition={{ duration: 0.48 }}
          />
        </svg>
      );

    /* 🖨️ PRINT */
    case 'print':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <rect x="9" y="5" width="14" height="7" rx="2" fill="#e0e7ff" stroke="#6366f1" strokeWidth="1.8" />
          <rect x="4.5" y="11" width="23" height="11" rx="3.5" fill="#6366f1" />
          <circle cx="22.5" cy="15.5" r="1.5" fill="#fef08a" />
          <motion.rect
            key={animKey}
            x="9"
            y="18.5"
            width="14"
            height="9.5"
            rx="2"
            fill="#ffffff"
            stroke="#6366f1"
            strokeWidth="1.8"
            animate={active ? { y: [0, 2.8, 0] } : {}}
            transition={{ duration: 0.5 }}
          />
        </svg>
      );

    /* 📤 SHARE */
    case 'share':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <path d="M10.5 16l10.5-6M10.5 16l10.5 6" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" />
          {[
            { cx: 9, cy: 16, fill: '#f43f5e' },
            { cx: 22.5, cy: 9.5, fill: '#38bdf8' },
            { cx: 22.5, cy: 22.5, fill: '#34d399' },
          ].map((n, i) => (
            <motion.circle
              key={`${i}-${animKey}`}
              cx={n.cx}
              cy={n.cy}
              r="3.8"
              fill={n.fill}
              animate={active ? { scale: [1, 1.32, 1] } : {}}
              transition={{ duration: 0.42, delay: i * 0.08 }}
              style={{ originX: `${n.cx}px`, originY: `${n.cy}px` }}
            />
          ))}
        </svg>
      );

    /* 🔗 LINK */
    case 'link':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: [0, -14, 12, 0] } : {}}
            transition={{ duration: 0.48 }}
            style={{ originX: '16px', originY: '16px' }}
          >
            <rect x="4.5" y="12" width="12" height="8" rx="4" stroke="#8b5cf6" strokeWidth="2.6" transform="rotate(-35 10.5 16)" />
            <rect x="15.5" y="12" width="12" height="8" rx="4" stroke="#ec4899" strokeWidth="2.6" transform="rotate(-35 21.5 16)" />
          </motion.g>
        </svg>
      );

    /* 📄 PDF */
    case 'pdf':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { y: [0, -3, 0], rotate: [0, -5, 5, 0] } : {}}
            transition={{ duration: 0.48 }}
            style={{ originX: '16px', originY: '20px' }}
          >
            <path d="M7 5a3 3 0 0 1 3-3h9l6 6v19a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V5Z" fill="#ffe4e6" stroke="#f43f5e" strokeWidth="1.9" />
            <path d="M19 2v6h6" fill="#fda4af" />
            <rect x="5" y="15.5" width="22" height="9" rx="2.5" fill="#e11d48" />
            <text x="16" y="22.2" textAnchor="middle" fontSize="6.8" fontWeight="800" fill="#ffffff" fontFamily="system-ui">
              PDF
            </text>
          </motion.g>
        </svg>
      );

    /* 🖼️ IMAGE */
    case 'image':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <rect x="4" y="6" width="24" height="20" rx="4" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="2" />
          <motion.circle
            key={`sun-${animKey}`}
            cx="11.5"
            cy="12.5"
            r="2.6"
            fill="#fbbf24"
            animate={active ? { scale: [1, 1.35, 1], y: [0, -1.5, 0] } : {}}
            transition={{ duration: 0.45 }}
            style={{ originX: '11.5px', originY: '12.5px' }}
          />
          <path d="M6 24l7-7.5 5 5 3.5-3.5 5 6H6Z" fill="#34d399" />
        </svg>
      );

    /* 📷 CAMERA */
    case 'camera':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <rect x="4" y="10" width="24" height="16" rx="4" fill="#fb7185" />
          <path d="M11 10l2-3.5h6L21 10H11Z" fill="#e11d48" />
          <motion.circle
            key={`lens-${animKey}`}
            cx="16"
            cy="18"
            r="5"
            fill="#fff1f2"
            stroke="#9f1239"
            strokeWidth="2"
            animate={active ? { scale: [1, 0.72, 1.15, 1] } : {}}
            transition={{ duration: 0.42 }}
            style={{ originX: '16px', originY: '18px' }}
          />
          {active && (
            <motion.circle
              key={`fl-${animKey}`}
              cx="24.5"
              cy="13.5"
              r="2.4"
              fill="#fef08a"
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: [0, 1, 0], scale: [0.5, 2.1, 0.5] }}
              transition={{ duration: 0.45 }}
            />
          )}
        </svg>
      );

    /* 📎 ATTACH */
    case 'attach':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.path
            key={animKey}
            d="M21 9.5l-9.2 9.2a3.2 3.2 0 1 0 4.5 4.5l10-10a5.4 5.4 0 0 0-7.6-7.6l-10 10a7.6 7.6 0 0 0 10.7 10.7l7.5-7.5"
            stroke="#8b5cf6"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            animate={active ? { rotate: [0, -14, 12, 0] } : {}}
            transition={{ duration: 0.48 }}
            style={{ originX: '16px', originY: '16px' }}
          />
        </svg>
      );

    /* 📝 DOC / NOTE */
    case 'doc':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { y: [0, -2.5, 0], rotate: [0, -4, 4, 0] } : {}}
            transition={{ duration: 0.48 }}
            style={{ originX: '16px', originY: '20px' }}
          >
            <path d="M7 5a3 3 0 0 1 3-3h9l6 6v19a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V5Z" fill="#f5f3ff" stroke="#8b5cf6" strokeWidth="1.9" />
            <path d="M19 2v6h6" fill="#c4b5fd" />
            <path d="M11 13h10M11 17.5h10M11 22h6.5" stroke="#7c3aed" strokeWidth="2.2" strokeLinecap="round" />
          </motion.g>
        </svg>
      );

    /* 🔀 SWAP */
    case 'swap':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.path
            key={`s1-${animKey}`}
            d="M6 12h18m0 0-4.5-4.5M24 12l-4.5 4.5"
            stroke="#0ea5e9"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            animate={active ? { x: [0, 3, 0] } : {}}
            transition={{ duration: 0.42 }}
          />
          <motion.path
            key={`s2-${animKey}`}
            d="M26 20H8m0 0 4.5-4.5M8 20l4.5 4.5"
            stroke="#f43f5e"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            animate={active ? { x: [0, -3, 0] } : {}}
            transition={{ duration: 0.42 }}
          />
        </svg>
      );

    /* 🗂️ SPLIT */
    case 'split':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.rect
            key={`sp1-${animKey}`}
            x="5"
            y="5"
            width="22"
            height="9.5"
            rx="3"
            fill="#fbbf24"
            animate={active ? { y: [0, -2, 0] } : {}}
            transition={{ duration: 0.42 }}
          />
          <motion.rect
            key={`sp2-${animKey}`}
            x="5"
            y="17.5"
            width="22"
            height="9.5"
            rx="3"
            fill="#fb7185"
            animate={active ? { y: [0, 2, 0] } : {}}
            transition={{ duration: 0.42 }}
          />
        </svg>
      );

    /* ⏳ HOURGLASS */
    case 'hourglass':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: 180 } : {}}
            transition={{ duration: 0.85, ease: 'easeInOut' }}
            style={{ originX: '16px', originY: '16px' }}
          >
            <rect x="8" y="4" width="16" height="3" rx="1.5" fill="#d97706" />
            <rect x="8" y="25" width="16" height="3" rx="1.5" fill="#d97706" />
            <path d="M10 7l6 9-6 9h12l-6-9 6-9H10Z" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.9" strokeLinejoin="round" />
            <path d="M13 10h6l-3 4.5L13 10Z" fill="#fbbf24" />
            <path d="M12.5 23h7l-3.5-4-3.5 4Z" fill="#f59e0b" />
          </motion.g>
        </svg>
      );

    /* 📱 PHONE */
    case 'phone':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: [0, -10, 10, -6, 0] } : {}}
            transition={{ duration: 0.48 }}
            style={{ originX: '16px', originY: '20px' }}
          >
            <rect x="8.5" y="4" width="15" height="24" rx="3.5" fill="#0ea5e9" />
            <rect x="10.5" y="7" width="11" height="16" rx="1.8" fill="#e0f2fe" />
            <circle cx="16" cy="25.5" r="1.4" fill="#ffffff" />
          </motion.g>
        </svg>
      );

    /* 🔑 KEY */
    case 'key':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { rotate: [0, -24, 18, 0] } : {}}
            transition={{ duration: 0.52 }}
            style={{ originX: '11px', originY: '16px' }}
          >
            <circle cx="11" cy="16" r="5.5" fill="#fde047" stroke="#d97706" strokeWidth="2.2" />
            <circle cx="10.5" cy="16" r="2" fill="#ffffff" />
            <path d="M16.5 16h10.5M23 16v4M26.5 16v3" stroke="#d97706" strokeWidth="2.6" strokeLinecap="round" />
          </motion.g>
        </svg>
      );

    /* 🔍 SCANNER */
    case 'scanner':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <path d="M5 11V7a2 2 0 0 1 2-2h4M21 5h4a2 2 0 0 1 2 2v4M27 21v4a2 2 0 0 1-2 2h-4M11 27H7a2 2 0 0 1-2-2v-4" stroke="#8b5cf6" strokeWidth="2.5" strokeLinecap="round" />
          <motion.line
            key={animKey}
            x1="6"
            x2="26"
            y1="16"
            y2="16"
            stroke="#f43f5e"
            strokeWidth="2.6"
            strokeLinecap="round"
            animate={active ? { y1: [9, 23, 9], y2: [9, 23, 9] } : {}}
            transition={{ duration: 0.75, repeat: active ? Infinity : 0 }}
          />
        </svg>
      );

    /* ℹ️ INFO */
    case 'info':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <motion.g
            key={animKey}
            animate={active ? { scale: [1, 1.16, 0.94, 1] } : {}}
            transition={{ duration: 0.42 }}
            style={{ originX: '16px', originY: '16px' }}
          >
            <circle cx="16" cy="16" r="12" fill="#0ea5e9" />
            <circle cx="16" cy="10.5" r="1.9" fill="#ffffff" />
            <rect x="14.4" y="14.2" width="3.2" height="9" rx="1.6" fill="#ffffff" />
          </motion.g>
        </svg>
      );

    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.25" />
        </svg>
      );
  }
}
