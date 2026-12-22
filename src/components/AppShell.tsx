import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAppStore } from '../store/useAppStore';
import type { ScreenId } from '../types';
import { CuteIcon, type CuteIconName } from './CuteIcons';
import { EASE_SETTLE, PageTransition, TapSparkleLayer } from './MotionUI';
import { NongKaiCompanion } from './NongKaiCompanion';
import { type ActiveScreenTransition, ScreenTransitionScene } from './ScreenTransitionScene';

interface NavItem {
  id: ScreenId;
  label: string;
  icon: CuteIconName;
  badge?: number;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    screen,
    setScreen,
    isDark,
    toggleTheme,
    lockApp,
    user,
    cloudStatus,
    isSigningInGoogle,
    signInWithGoogle,
    pendingOrdersCount,
    toastMessage,
  } = useAppStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTransition, setActiveTransition] = useState<ActiveScreenTransition | null>(null);
  const prevScreenRef = useRef<ScreenId>(screen);
  const transitionIdRef = useRef(0);
  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (prevScreenRef.current !== screen) {
      prevScreenRef.current = screen;
      transitionIdRef.current += 1;
      setActiveTransition({ id: transitionIdRef.current, target: screen });
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = window.setTimeout(() => {
        setActiveTransition(null);
      }, 780);
    }
  }, [screen]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const navGroups: NavGroup[] = [
    {
      heading: 'หน้าหลัก',
      items: [{ id: 'home', label: 'ภาพรวมงานทั้งหมด', icon: 'dashboard' }],
    },
    {
      heading: 'งานรายวัน',
      items: [
        { id: 'daily-control', label: 'เทียบแพลน & คิวไก่', icon: 'truck' },
        { id: 'daily-surplus', label: 'ขายของเหลือรายวัน', icon: 'box' },
      ],
    },
    {
      heading: 'งานวันเสาร์ & ล่วงหน้า',
      items: [
        {
          id: 'preorder-hub',
          label: 'ขายล่วงหน้า 14 กะ',
          icon: 'calendar',
          badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
        },
        { id: 'preorder-desktop', label: 'ตารางคอมพ์ 14 กะ', icon: 'table' },
      ],
    },
    {
      heading: 'สรุป & ตั้งค่า',
      items: [
        { id: 'customer-confirm', label: 'สรุปคอนเฟิร์มลูกค้า', icon: 'fact-check' },
        { id: 'settings', label: 'สินค้า & ส่วนลด', icon: 'settings' },
      ],
    },
  ];

  const handleNavigate = (id: ScreenId) => {
    setScreen(id);
    setMobileMenuOpen(false);
  };

  const mobilePrimary: { id: ScreenId; label: string; icon: CuteIconName }[] = [
    { id: 'home', label: 'หน้าหลัก', icon: 'dashboard' },
    { id: 'daily-control', label: 'เทียบแพลน', icon: 'truck' },
    { id: 'preorder-hub', label: 'ล่วงหน้า', icon: 'calendar' },
    { id: 'daily-surplus', label: 'ของเหลือ', icon: 'box' },
  ];

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#eef3fb] dark:bg-[#060913] text-slate-900 dark:text-slate-50 flex flex-col lg:flex-row transition-colors duration-300">
      {/* ================================================================
          Luminous Silk Wave Backdrop (Matches Login Screen Beauty Inside!)
          ================================================================ */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0 no-print" aria-hidden="true">
        {/* Vivid Moving Aurora Orbs (pure radial gradients — zero expensive filter:blur!) */}
        <div
          className="aurora-wave-a absolute -top-32 right-[2%] w-[640px] h-[640px] rounded-full opacity-70 dark:opacity-50"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(16,185,129,0.5) 0%, rgba(14,165,233,0.18) 42%, transparent 70%)'
              : 'radial-gradient(circle, rgba(56,189,248,0.38) 0%, rgba(16,185,129,0.16) 44%, transparent 72%)',
          }}
        />
        <div
          className="aurora-wave-b absolute -bottom-36 left-[6%] w-[660px] h-[660px] rounded-full opacity-65 dark:opacity-48"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(225,29,72,0.52) 0%, rgba(249,115,22,0.16) 42%, transparent 70%)'
              : 'radial-gradient(circle, rgba(251,113,133,0.32) 0%, rgba(251,191,36,0.14) 44%, transparent 72%)',
          }}
        />
        <div
          className="aurora-wave-c absolute top-[28%] left-[40%] w-[540px] h-[540px] rounded-full opacity-55 dark:opacity-38"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(139,92,246,0.44) 0%, rgba(236,72,153,0.12) 45%, transparent 72%)'
              : 'radial-gradient(circle, rgba(167,139,250,0.28) 0%, rgba(244,114,182,0.12) 46%, transparent 72%)',
          }}
        />

        <div className="app-ambient-grid absolute inset-0 opacity-55" />

        {/* Flowing Silk Wave Ribbon 1 */}
        <svg
          className="wave-silk-a absolute -inset-x-[12%] bottom-[-4%] w-[124%] h-[58%] opacity-75 dark:opacity-70"
          viewBox="0 0 1600 540"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="appSilkFillA" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={isDark ? '#e11d48' : '#fb7185'} stopOpacity={isDark ? '0.26' : '0.16'} />
              <stop offset="50%" stopColor={isDark ? '#8b5cf6' : '#818cf8'} stopOpacity={isDark ? '0.20' : '0.14'} />
              <stop offset="100%" stopColor={isDark ? '#10b981' : '#34d399'} stopOpacity={isDark ? '0.24' : '0.16'} />
            </linearGradient>
            <linearGradient id="appSilkStrokeA" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fb7185" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#a78bfa" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          <path
            d="M0,330 C280,170 520,440 820,270 C1140,110 1340,360 1600,210 L1600,540 L0,540 Z"
            fill="url(#appSilkFillA)"
          />
          <path
            d="M0,330 C280,170 520,440 820,270 C1140,110 1340,360 1600,210"
            fill="none"
            stroke="url(#appSilkStrokeA)"
            strokeWidth="2.2"
            strokeOpacity={isDark ? '0.52' : '0.42'}
          />
          <path
            d="M0,330 C280,170 520,440 820,270 C1140,110 1340,360 1600,210"
            fill="none"
            stroke={isDark ? '#ffffff' : '#e11d48'}
            strokeWidth="2.6"
            strokeLinecap="round"
            className="ribbon-flow-1"
            opacity={isDark ? '0.6' : '0.45'}
          />
        </svg>

        {/* Flowing Silk Wave Ribbon 2 */}
        <svg
          className="wave-silk-b absolute -inset-x-[12%] top-[-2%] w-[124%] h-[48%] opacity-60 dark:opacity-55"
          viewBox="0 0 1600 460"
          preserveAspectRatio="none"
        >
          <path
            d="M0,150 C310,310 640,30 980,200 C1280,350 1440,100 1600,170"
            fill="none"
            stroke={isDark ? '#6ee7b7' : '#0ea5e9'}
            strokeWidth="2.6"
            strokeLinecap="round"
            className="ribbon-flow-2"
            opacity={isDark ? '0.68' : '0.42'}
          />
          <path
            d="M0,230 C350,100 710,370 1090,180 C1320,70 1460,250 1600,140"
            fill="none"
            stroke={isDark ? '#fda4af' : '#f43f5e'}
            strokeWidth="2.2"
            strokeLinecap="round"
            className="ribbon-flow-3"
            opacity={isDark ? '0.55' : '0.35'}
          />
        </svg>

        {/* Pure CSS GPU ambient sparkles (zero JS main-thread cost!) */}
        {[
          { left: '16%', top: '18%', size: 7, dur: 4.8, delay: 0 },
          { left: '34%', top: '72%', size: 8, dur: 5.4, delay: 0.6 },
          { left: '58%', top: '24%', size: 6, dur: 4.6, delay: 1.1 },
          { left: '78%', top: '66%', size: 7, dur: 5.2, delay: 0.3 },
          { left: '90%', top: '22%', size: 7, dur: 5.8, delay: 0.9 },
          { left: '46%', top: '86%', size: 6, dur: 5.0, delay: 1.4 },
        ].map((p, idx) => (
          <span
            key={idx}
            className={`absolute rounded-full ${
              idx % 2 === 0 ? 'sparkle-drift-a' : 'sparkle-drift-b'
            } ${isDark ? 'bg-white/60' : 'bg-rose-400/50'}`}
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              animationDuration: `${p.dur}s`,
              animationDelay: `${p.delay}s`,
            }}
          />
        ))}
      </div>

      {/* Global Cute Tap Sparkle Burst */}
      <TapSparkleLayer />

      {/* Desktop Frosted Glass Sidebar (264px) */}
      <aside className="relative z-20 hidden lg:flex lg:flex-col lg:w-[264px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white/80 dark:bg-[#0c1222]/80 backdrop-blur-md border-r border-white/80 dark:border-white/12 shadow-[6px_0_28px_-20px_rgba(15,23,42,0.16)] no-print">
        {/* Clean Brand Zone with Cute Bouncing Store & Chick */}
        <div className="px-5 py-5 border-b border-slate-200/70 dark:border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-3 text-left w-full focus-visible:outline-none group"
          >
            <motion.div
              whileHover={{ rotate: -6, scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 400, damping: 16 }}
              className="w-11 h-11 rounded-2xl cta-animated-gradient text-white flex items-center justify-center shrink-0 shadow-[0_10px_24px_-6px_rgba(225,29,72,0.62)]"
            >
              <CuteIcon name="chicken" size={28} ambient />
            </motion.div>
            <span className="font-display text-[17.5px] font-bold bg-gradient-to-r from-slate-900 to-rose-700 dark:from-white dark:to-rose-200 bg-clip-text text-transparent tracking-tight truncate">
              S&amp;F ขายไก่สด
            </span>
          </button>
        </div>

        {/* Navigation Groups with Cute Animated Icons & Spring Active Pill */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 flex flex-col gap-5" aria-label="เมนูหลัก">
          {navGroups.map((group) => (
            <div key={group.heading} className="flex flex-col gap-1">
              <p className="px-3 pb-1 font-label text-[11.5px] font-semibold text-slate-400 dark:text-slate-500">
                {group.heading}
              </p>
              {group.items.map((item) => {
                const active = screen === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileHover={{ x: active ? 0 : 4 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => handleNavigate(item.id)}
                    className={`relative w-full px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2 font-label text-[14px] transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-brand-red dark:text-white font-bold'
                        : 'text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                        className="absolute inset-0 rounded-2xl bg-gradient-to-r from-white via-rose-50/95 to-sky-50/85 dark:from-rose-500/25 dark:via-white/12 dark:to-sky-500/20 border border-rose-200/90 dark:border-rose-300/40 shadow-[0_8px_22px_-8px_rgba(225,29,72,0.4)]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <CuteIcon name={item.icon} size={24} ambient={active} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <motion.span
                        animate={{ scale: [1, 1.12, 1] }}
                        transition={{ duration: 1.8, repeat: Infinity }}
                        className="relative z-10 px-2 py-0.5 rounded-lg cta-animated-gradient text-white font-mono text-[11px] font-bold tabular-nums shrink-0 shadow-sm"
                      >
                        {item.badge}
                      </motion.span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Clean Glass Controls */}
        <div className="p-3.5 border-t border-slate-200/70 dark:border-white/10 flex flex-col gap-2 shrink-0">
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.96 }}
            disabled={isSigningInGoogle}
            onClick={() => {
              if (!user) void signInWithGoogle();
              else handleNavigate('settings');
            }}
            className={`w-full h-11 px-3 rounded-2xl border flex items-center gap-2 font-label text-[12.5px] font-semibold transition-colors disabled:opacity-60 whitespace-nowrap ${
              cloudStatus === 'synced'
                ? 'glass-card-emerald text-emerald-800 dark:text-emerald-200'
                : 'glass-control text-slate-700 dark:text-slate-200'
            }`}
          >
            <CuteIcon
              name={cloudStatus === 'synced' ? 'cloud-done' : 'cloud-upload'}
              size={22}
              ambient={isSigningInGoogle}
            />
            <span className="truncate">
              {isSigningInGoogle
                ? 'กำลังเชื่อม...'
                : cloudStatus === 'synced'
                  ? user?.email || 'ซิงก์แล้ว'
                  : 'ซิงก์บัญชี Google'}
            </span>
          </motion.button>

          <div className="grid grid-cols-2 gap-1.5">
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.94 }}
              onClick={toggleTheme}
              aria-label="สลับโหมดสว่างหรือมืด"
              className="glass-control h-10 px-2 rounded-2xl flex items-center justify-center gap-1.5 font-label text-[12.5px] font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <CuteIcon name={isDark ? 'sun' : 'moon'} size={20} />
              <span>{isDark ? 'สว่าง' : 'มืด'}</span>
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.94 }}
              onClick={lockApp}
              aria-label="ล็อกหน้าจอ"
              className="glass-control h-10 px-2 rounded-2xl flex items-center justify-center gap-1.5 font-label text-[12.5px] font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <CuteIcon name="lock" size={20} />
              <span>ล็อกจอ</span>
            </motion.button>
          </div>
        </div>
      </aside>

      {/* Mobile Frosted Top Header (54px) */}
      <div className="lg:hidden sticky top-0 z-40 h-[54px] px-3.5 bg-white/78 dark:bg-[#0c1222]/78 backdrop-blur-2xl border-b border-white/80 dark:border-white/12 flex items-center justify-between gap-2 no-print">
        <button
          type="button"
          onClick={() => handleNavigate('home')}
          className="flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <span className="w-8 h-8 rounded-xl cta-animated-gradient text-white flex items-center justify-center shadow-sm">
            <CuteIcon name="chicken" size={22} />
          </span>
          <span className="font-display text-[15.5px] font-bold">S&amp;F ขายไก่สด</span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="สลับโหมดสว่างหรือมืด"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/60 dark:hover:bg-white/10"
          >
            <CuteIcon name={isDark ? 'sun' : 'moon'} size={22} />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="เปิดเมนูทั้งหมด"
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/60 dark:hover:bg-white/10"
          >
            <CuteIcon name={mobileMenuOpen ? 'close' : 'menu'} size={22} />
          </button>
        </div>
      </div>

      {/* Animated Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="lg:hidden fixed inset-x-0 top-[54px] bottom-0 z-50 bg-slate-950/50 backdrop-blur-sm no-print"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.nav
              initial={{ y: -24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -16, opacity: 0 }}
              transition={{ duration: 0.26, ease: EASE_SETTLE }}
              className="bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-2xl border-b border-slate-200 dark:border-white/10 p-4 flex flex-col gap-4 max-h-[82vh] overflow-y-auto shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {navGroups.map((group) => (
                <div key={group.heading} className="flex flex-col gap-1">
                  <p className="px-2 font-label text-[11.5px] font-semibold text-slate-400">
                    {group.heading}
                  </p>
                  {group.items.map((item) => {
                    const active = screen === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`w-full px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2 font-label text-[14px] ${
                          active
                            ? 'bg-gradient-to-r from-rose-50 to-sky-50 dark:from-rose-500/25 dark:to-sky-500/20 text-brand-red dark:text-white font-bold border border-rose-200/80 dark:border-rose-400/35'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <CuteIcon name={item.icon} size={24} ambient={active} />
                          <span>{item.label}</span>
                        </span>
                        {item.badge !== undefined && (
                          <span className="px-2 py-0.5 rounded-lg cta-animated-gradient text-white font-mono text-[11px] font-bold">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
              <div className="pt-3 border-t border-slate-200 dark:border-white/10 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (!user) void signInWithGoogle();
                    else handleNavigate('settings');
                  }}
                  className="glass-control h-10 px-3 rounded-2xl font-label text-[13px] font-semibold flex items-center justify-center gap-1.5"
                >
                  <CuteIcon name={cloudStatus === 'synced' ? 'cloud-done' : 'cloud-upload'} size={20} />
                  <span>{cloudStatus === 'synced' ? 'ซิงก์แล้ว' : 'Google'}</span>
                </button>
                <button
                  type="button"
                  onClick={lockApp}
                  className="glass-card-rose h-10 px-3 rounded-2xl text-brand-red dark:text-rose-200 font-label text-[13px] font-semibold flex items-center justify-center gap-1.5"
                >
                  <CuteIcon name="lock" size={20} />
                  <span>ล็อกจอ</span>
                </button>
              </div>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content with Smooth Page Transitions */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col pb-[64px] lg:pb-0">
        <AnimatePresence mode="wait">
          <PageTransition key={screen} className="flex-1 flex flex-col min-w-0">
            {children}
          </PageTransition>
        </AnimatePresence>
      </div>

      {/* Mobile Frosted Bottom Nav with Cute Icons & Spring Active Bar */}
      <nav
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 h-[60px] bg-white/82 dark:bg-[#0c1222]/86 backdrop-blur-2xl border-t border-white/80 dark:border-white/12 grid grid-cols-4 no-print"
        aria-label="เมนูล่าง"
      >
        {mobilePrimary.map((item) => {
          const active = screen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-label whitespace-nowrap transition-colors ${
                active
                  ? 'text-brand-red dark:text-rose-300 font-bold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-active-bar"
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  className="absolute top-0 inset-x-4 h-[3px] rounded-full cta-animated-gradient shadow-[0_2px_12px_rgba(225,29,72,0.7)]"
                  aria-hidden="true"
                />
              )}
              <CuteIcon name={item.icon} size={24} ambient={active} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Floating Nong Kai Mascot Companion on every screen */}
      <NongKaiCompanion screen={screen} />

      {/* Unique Themed Full-Screen Transition Scene when navigating */}
      <ScreenTransitionScene transition={activeTransition} isDark={isDark} />

      {/* Animated Toast */}
      <AnimatePresence>
        {toastMessage && screen !== 'home' && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ duration: 0.25, ease: EASE_SETTLE }}
            className="fixed bottom-[148px] lg:bottom-[104px] right-4 z-50 max-w-sm rounded-2xl bg-slate-900/95 dark:bg-white/95 backdrop-blur-xl text-white dark:text-slate-900 px-4 py-3 text-[13.5px] font-semibold shadow-2xl flex items-center gap-2 no-print"
          >
            <CuteIcon name="sparkles" size={20} ambient />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
