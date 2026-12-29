import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { useAppStore } from '../store/useAppStore';
import type { DailyControlTabId, ScreenId } from '../types';
import { ActionFeedbackOverlay } from './ActionFeedbackOverlay';
import { CuteChickenSprite, type ChickenVariant } from './CuteChickenSprite';
import { CuteIcon } from './CuteIcons';
import { PageTransition, TapSparkleLayer } from './MotionUI';
import { NongKaiCompanion } from './NongKaiCompanion';
import { QuickSaleModal } from './QuickSaleModal';
import {
  ScreenTransitionScene,
  type ActiveScreenTransition,
} from './ScreenTransitionScene';

interface NavItem {
  key: string;
  id: ScreenId;
  dailyTab?: DailyControlTabId;
  label: string;
  chicken: ChickenVariant;
  badge?: number;
  idleClass: string;
  activeClass: string;
  iconBg: string;
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    screen,
    setScreen,
    openDailyControl,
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
  const [quickSaleOpen, setQuickSaleOpen] = useState(false);
  const [activeTransition, setActiveTransition] =
    useState<ActiveScreenTransition | null>(null);
  const transIdRef = useRef(0);
  const transTimerRef = useRef<number | null>(null);
  const lastScreenRef = useRef<ScreenId>(screen);

  useEffect(() => {
    const onOpenQuickSale = () => setQuickSaleOpen(true);
    window.addEventListener('sf-open-quick-sale', onOpenQuickSale);
    return () => {
      window.removeEventListener('sf-open-quick-sale', onOpenQuickSale);
      if (transTimerRef.current !== null) window.clearTimeout(transTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (lastScreenRef.current === screen) return;
    lastScreenRef.current = screen;
    if (screen === 'login' || screen === 'mode-select') return;
    transIdRef.current += 1;
    const id = transIdRef.current;
    setActiveTransition({ id, target: screen });
    if (transTimerRef.current !== null) window.clearTimeout(transTimerRef.current);
    transTimerRef.current = window.setTimeout(() => {
      setActiveTransition((prev) => (prev && prev.id === id ? null : prev));
    }, 620);
  }, [screen]);

  const overviewNav: NavItem[] = [
    {
      key: 'home',
      id: 'home',
      label: 'วันนี้ (ภาพรวม)',
      chicken: 'home',
      idleClass:
        'bg-gradient-to-r from-rose-100/85 via-pink-50/75 to-amber-100/75 text-rose-900 border border-rose-200/80 hover:border-rose-400 dark:from-rose-950/60 dark:via-pink-950/45 dark:to-amber-950/45 dark:text-rose-100 dark:border-rose-500/35',
      activeClass:
        'cta-animated-gradient jewel-selected-shine text-white border border-white/80',
      iconBg: 'bg-gradient-to-br from-rose-200 to-amber-200 dark:from-rose-500/40 dark:to-amber-500/40',
    },
  ];

  const primaryNav: NavItem[] = [
    {
      key: 'queue-data',
      id: 'daily-control',
      dailyTab: 'planning',
      label: '1. คิวรถ & แพลนนิ่ง',
      chicken: 'truck',
      idleClass:
        'bg-gradient-to-r from-amber-100/85 via-orange-50/75 to-yellow-100/75 text-amber-950 border border-amber-300/80 hover:border-orange-400 dark:from-amber-950/60 dark:via-orange-950/45 dark:to-yellow-950/40 dark:text-amber-100 dark:border-amber-500/35',
      activeClass:
        'cta-amber-gradient jewel-selected-shine text-white border border-white/80',
      iconBg: 'bg-gradient-to-br from-amber-200 to-orange-200 dark:from-amber-500/40 dark:to-orange-500/40',
    },
    {
      key: 'preorder',
      id: 'preorder-hub',
      label: '2. วางยอด & รับจอง',
      chicken: 'preorder',
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
      idleClass:
        'bg-gradient-to-r from-emerald-100/85 via-green-50/75 to-teal-100/75 text-emerald-950 border border-emerald-300/80 hover:border-emerald-400 dark:from-emerald-950/60 dark:via-green-950/45 dark:to-teal-950/45 dark:text-emerald-100 dark:border-emerald-500/35',
      activeClass:
        'cta-emerald-gradient jewel-selected-shine text-white border border-white/80',
      iconBg: 'bg-gradient-to-br from-emerald-200 to-teal-200 dark:from-emerald-500/40 dark:to-teal-500/40',
    },
    {
      key: 'confirm',
      id: 'customer-confirm',
      label: '3. สรุปลูกค้า (LINE)',
      chicken: 'confirm',
      idleClass:
        'bg-gradient-to-r from-sky-100/85 via-cyan-50/75 to-blue-100/75 text-sky-950 border border-sky-300/80 hover:border-sky-400 dark:from-sky-950/60 dark:via-cyan-950/45 dark:to-blue-950/45 dark:text-sky-100 dark:border-sky-500/35',
      activeClass:
        'cta-sky-gradient jewel-selected-shine text-white border border-white/80',
      iconBg: 'bg-gradient-to-br from-sky-200 to-cyan-200 dark:from-sky-500/40 dark:to-cyan-500/40',
    },
    {
      key: 'surplus',
      id: 'daily-surplus',
      label: '4. ขายของเหลือ',
      chicken: 'surplus',
      idleClass:
        'bg-gradient-to-r from-pink-100/85 via-rose-50/75 to-orange-100/75 text-pink-950 border border-pink-300/80 hover:border-pink-400 dark:from-pink-950/60 dark:via-rose-950/45 dark:to-orange-950/40 dark:text-pink-100 dark:border-pink-500/35',
      activeClass:
        'bg-gradient-to-r from-pink-500 via-rose-500 to-orange-400 shadow-[0_10px_26px_-6px_rgba(236,72,153,0.65)] jewel-selected-shine text-white border border-white/80',
      iconBg: 'bg-gradient-to-br from-pink-200 to-orange-200 dark:from-pink-500/40 dark:to-orange-500/40',
    },
  ];

  const secondaryNav: NavItem[] = [
    {
      key: 'invoice',
      id: 'invoice',
      label: 'ใบแจ้งหนี้ (โอนเงิน)',
      chicken: 'confirm',
      idleClass:
        'bg-gradient-to-r from-teal-100/85 via-emerald-50/75 to-amber-100/75 text-teal-950 border border-teal-300/80 hover:border-emerald-400 dark:from-teal-950/60 dark:via-emerald-950/45 dark:to-amber-950/40 dark:text-teal-100 dark:border-teal-500/35',
      activeClass:
        'bg-gradient-to-r from-teal-500 via-emerald-500 to-amber-500 shadow-[0_10px_26px_-6px_rgba(20,184,166,0.65)] jewel-selected-shine text-white border border-white/80',
      iconBg: 'bg-gradient-to-br from-teal-200 to-amber-200 dark:from-teal-500/40 dark:to-amber-500/40',
    },
    {
      key: 'desktop',
      id: 'preorder-desktop',
      label: 'ตารางคอมพ์ 14 กะ',
      chicken: 'table',
      idleClass:
        'bg-gradient-to-r from-indigo-100/80 via-blue-50/70 to-violet-100/75 text-indigo-950 border border-indigo-200/80 hover:border-indigo-400 dark:from-indigo-950/55 dark:via-blue-950/40 dark:to-violet-950/45 dark:text-indigo-100 dark:border-indigo-500/35',
      activeClass:
        'bg-gradient-to-r from-indigo-500 via-blue-500 to-violet-500 shadow-[0_10px_26px_-6px_rgba(99,102,241,0.65)] jewel-selected-shine text-white border border-white/80',
      iconBg: 'bg-gradient-to-br from-indigo-200 to-violet-200 dark:from-indigo-500/40 dark:to-violet-500/40',
    },
    {
      key: 'settings',
      id: 'settings',
      label: 'ตั้งค่า',
      chicken: 'settings',
      idleClass:
        'bg-gradient-to-r from-violet-100/80 via-purple-50/70 to-fuchsia-100/75 text-violet-950 border border-violet-200/80 hover:border-violet-400 dark:from-violet-950/55 dark:via-purple-950/40 dark:to-fuchsia-950/45 dark:text-violet-100 dark:border-violet-500/35',
      activeClass:
        'cta-violet-gradient jewel-selected-shine text-white border border-white/80',
      iconBg: 'bg-gradient-to-br from-violet-200 to-fuchsia-200 dark:from-violet-500/40 dark:to-fuchsia-500/40',
    },
  ];

  const mobilePrimary: NavItem[] = [
    overviewNav[0],
    { ...primaryNav[0], label: '1. คิวรถ' },
    { ...primaryNav[1], label: '2. รับจอง' },
    { ...primaryNav[3], label: '4. ของเหลือ' },
  ];

  const isNavActive = (item: NavItem): boolean => {
    if (item.id === 'home') return screen === 'home' || screen === 'mode-select';
    return screen === item.id;
  };

  const handleNavigate = (item: NavItem) => {
    if (item.dailyTab) openDailyControl(item.dailyTab);
    else setScreen(item.id);
    setMobileMenuOpen(false);
  };

  const renderNavButton = (item: NavItem) => {
    const active = isNavActive(item);
    return (
      <button
        key={item.key}
        type="button"
        onClick={() => handleNavigate(item)}
        className={`relative overflow-hidden w-full h-12 px-2.5 rounded-2xl flex items-center justify-between gap-2 text-[13.5px] font-label transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer hover:scale-[1.02] hover:translate-x-0.5 active:scale-[0.98] ${
          active ? `${item.activeClass} font-bold` : `${item.idleClass} font-semibold shadow-2xs`
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0 relative z-10">
          <span
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
              active
                ? 'bg-white/25 border-white/60 shadow-inner'
                : `${item.iconBg} border-white/80 dark:border-white/20`
            }`}
          >
            <CuteChickenSprite variant={item.chicken} size={26} active={active} />
          </span>
          <span className="truncate">{item.label}</span>
        </span>
        {item.badge !== undefined && (
          <span
            className={`relative z-10 px-2 py-0.5 rounded-full font-mono text-[11px] font-bold tabular-nums shrink-0 ${
              active
                ? 'bg-white text-rose-600 shadow-xs'
                : 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-sm'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-rose-100 via-amber-50 to-sky-100 dark:from-[#0f0a24] dark:via-[#0d1633] dark:to-[#180b2a] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row overflow-x-clip">
      {/* Ultra-Vivid Flowing Aurora + Rainbow Silk Waves Layer (Fixed, GPU-Only) */}
      <div
        aria-hidden="true"
        className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden app-ambient-grid"
      >
        {/* Big Saturated Aurora Orbs */}
        <div className="aurora-wave-a absolute -top-[16%] -left-[10%] w-[64vw] h-[64vw] max-w-[820px] max-h-[820px] rounded-full bg-gradient-to-br from-rose-400/65 via-pink-300/55 to-amber-300/60 dark:from-rose-600/45 dark:via-fuchsia-600/38 dark:to-amber-500/28 blur-[80px]" />
        <div className="aurora-wave-b absolute top-[10%] -right-[14%] w-[60vw] h-[60vw] max-w-[780px] max-h-[780px] rounded-full bg-gradient-to-bl from-sky-400/65 via-cyan-300/55 to-emerald-300/58 dark:from-sky-500/42 dark:via-cyan-500/34 dark:to-emerald-500/32 blur-[85px]" />
        <div className="aurora-wave-c absolute -bottom-[20%] left-[20%] w-[60vw] h-[60vw] max-w-[760px] max-h-[760px] rounded-full bg-gradient-to-tr from-violet-400/60 via-fuchsia-300/50 to-yellow-200/55 dark:from-violet-600/42 dark:via-purple-600/36 dark:to-rose-500/30 blur-[85px]" />
        <div className="aurora-wave-a absolute top-[45%] left-[42%] w-[44vw] h-[44vw] max-w-[540px] max-h-[540px] rounded-full bg-gradient-to-r from-orange-300/45 via-yellow-200/45 to-emerald-300/45 dark:from-orange-500/22 dark:via-pink-500/22 dark:to-cyan-500/24 blur-[90px]" />

        {/* Flowing Silky Rainbow SVG Waves */}
        <svg
          className="wave-silk-a absolute -bottom-8 left-0 w-[125%] h-[280px] opacity-45 dark:opacity-28"
          viewBox="0 0 1440 280"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M0,140 C240,60 480,220 720,140 C960,60 1200,220 1440,140 L1440,280 L0,280 Z"
            fill="url(#silkGrad1)"
          />
          <defs>
            <linearGradient id="silkGrad1" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="25%" stopColor="#fbbf24" />
              <stop offset="50%" stopColor="#34d399" />
              <stop offset="75%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#c084fc" />
            </linearGradient>
          </defs>
        </svg>
        <svg
          className="wave-silk-b absolute -top-10 left-0 w-[125%] h-[220px] opacity-35 dark:opacity-22"
          viewBox="0 0 1440 220"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M0,80 C280,170 560,10 840,95 C1120,180 1280,30 1440,90 L1440,0 L0,0 Z"
            fill="url(#silkGrad2)"
          />
          <defs>
            <linearGradient id="silkGrad2" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#a78bfa" />
              <stop offset="35%" stopColor="#f472b6" />
              <stop offset="68%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
        </svg>

        {/* Sparkling Floating Stars */}
        <span className="sparkle-drift-a absolute top-[12%] left-[24%] text-[18px] text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]">✦</span>
        <span className="sparkle-drift-b absolute top-[28%] right-[12%] text-[16px] text-pink-500 drop-shadow-[0_0_8px_rgba(236,72,153,0.9)]">★</span>
        <span className="sparkle-drift-a absolute bottom-[24%] left-[54%] text-[15px] text-sky-400 drop-shadow-[0_0_8px_rgba(56,189,248,0.9)]">✦</span>
        <span className="sparkle-drift-b absolute bottom-[18%] right-[28%] text-[14px] text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.9)]">✦</span>
        <span className="sparkle-drift-a hidden md:block absolute top-[58%] left-[18%] text-[15px] text-violet-500 drop-shadow-[0_0_8px_rgba(139,92,246,0.85)]">★</span>
      </div>

      {/* Interactive Pointer Tap Sparkles */}
      <TapSparkleLayer />

      {/* Desktop Vibrant Frosted Glass Sidebar (260px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen z-20 glass-panel border-y-0 border-l-0 border-r-2 border-white/80 dark:border-white/20 no-print">
        {/* Top Rainbow Accent Bar */}
        <div className="h-1.5 w-full cta-rainbow-gradient shrink-0" />

        {/* Cute Glowing Brand Lockup with Animated Nong Kai */}
        <div className="h-[72px] px-4 border-b border-white/60 dark:border-white/15 flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setScreen('home')}
            className="text-left flex items-center gap-3 cursor-pointer whitespace-nowrap group"
          >
            <span className="w-11 h-11 rounded-2xl cta-rainbow-gradient p-[2px] shadow-md shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3">
              <span className="w-full h-full rounded-[14px] bg-gradient-to-br from-yellow-200 via-amber-100 to-rose-200 flex items-center justify-center">
                <CuteChickenSprite variant="home" size={32} active />
              </span>
            </span>
            <div className="flex flex-col leading-tight">
              <span className="font-display text-[17px] font-bold tracking-tight bg-gradient-to-r from-rose-600 via-fuchsia-600 to-amber-500 dark:from-amber-200 dark:via-pink-300 dark:to-sky-300 bg-clip-text text-transparent">
                S&amp;F ขายไก่สด
              </span>
              <span className="font-label text-[11px] font-bold text-slate-600 dark:text-slate-300">
                SIAM FEED &amp; FOOD
              </span>
            </div>
          </button>
        </div>

        {/* Colorful Jewel Nav Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-4" aria-label="เมนูหลัก">
          <button
            type="button"
            onClick={() => setQuickSaleOpen(true)}
            className="w-full h-12 px-3 rounded-2xl cta-emerald-gradient text-white font-display text-[14.5px] font-extrabold flex items-center justify-center gap-2 shadow-lg hover:scale-[1.03] active:scale-[0.97] transition-transform cursor-pointer border border-white/70 whitespace-nowrap"
          >
            <CuteIcon name="sparkles" size={18} />
            <span>ขายด่วน &amp; ส่ง LINE</span>
          </button>

          <div className="flex flex-col gap-2">
            <p className="px-2 font-label text-[11.5px] font-bold text-rose-600 dark:text-rose-300">
              ★ ภาพรวม
            </p>
            {overviewNav.map(renderNavButton)}
          </div>

          <div className="flex flex-col gap-2 pt-3 border-t border-white/60 dark:border-white/15">
            <p className="px-2 font-label text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
              ✦ ลำดับงานขาย (1 → 4)
            </p>
            {primaryNav.map(renderNavButton)}
          </div>

          <div className="flex flex-col gap-2 pt-3 border-t border-white/60 dark:border-white/15">
            <p className="px-2 font-label text-[11.5px] font-bold text-violet-700 dark:text-violet-300">
              ◆ เครื่องมือเสริม
            </p>
            {secondaryNav.map(renderNavButton)}
          </div>
        </nav>

        {/* Vibrant Account & Theme Controls */}
        <div className="p-3 border-t border-white/60 dark:border-white/15 flex flex-col gap-2 shrink-0">
          <button
            type="button"
            disabled={isSigningInGoogle}
            onClick={() => {
              if (!user) void signInWithGoogle();
              else setScreen('settings');
            }}
            className={`w-full h-10 px-3 rounded-xl text-[12.5px] font-label font-bold flex items-center gap-2 transition-all whitespace-nowrap disabled:opacity-60 cursor-pointer hover:scale-[1.02] ${
              cloudStatus === 'synced'
                ? 'cta-emerald-gradient text-white'
                : 'cta-sky-gradient text-white'
            }`}
          >
            <CuteIcon
              name={cloudStatus === 'synced' ? 'cloud-done' : 'cloud-upload'}
              size={18}
            />
            <span className="truncate">
              {isSigningInGoogle
                ? 'กำลังเชื่อม...'
                : cloudStatus === 'synced'
                  ? user?.email || 'ซิงก์แล้ว'
                  : 'ซิงก์ Google'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 px-2 rounded-xl cta-amber-gradient text-white text-[12.5px] font-label font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap hover:scale-[1.03] transition-transform"
            >
              <CuteIcon name={isDark ? 'sun' : 'moon'} size={16} />
              <span>{isDark ? 'สว่าง' : 'มืด'}</span>
            </button>
            <button
              type="button"
              onClick={lockApp}
              className="h-9 px-2 rounded-xl cta-violet-gradient text-white text-[12.5px] font-label font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap hover:scale-[1.03] transition-transform"
            >
              <CuteIcon name="lock" size={16} />
              <span>ล็อกจอ</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Vibrant Top Header (54px) */}
      <header className="lg:hidden sticky top-0 z-40 h-[54px] px-3 glass-panel border-x-0 border-t-0 flex items-center justify-between gap-2 no-print overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-1 cta-rainbow-gradient" />
        <button
          type="button"
          onClick={() => setScreen('home')}
          className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="w-8 h-8 rounded-xl cta-rainbow-gradient p-[1.5px] shadow-sm">
            <span className="w-full h-full rounded-[10px] bg-gradient-to-br from-yellow-200 to-rose-200 flex items-center justify-center">
              <CuteChickenSprite variant="home" size={24} active />
            </span>
          </span>
          <span className="font-display text-[15.5px] font-bold bg-gradient-to-r from-rose-600 via-fuchsia-600 to-amber-500 dark:from-amber-200 dark:to-pink-300 bg-clip-text text-transparent">
            S&amp;F ขายไก่สด
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setQuickSaleOpen(true)}
            className="h-9 px-2.5 rounded-xl cta-emerald-gradient text-white font-label text-[12px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <CuteIcon name="sparkles" size={15} />
            <span>ขายด่วน</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="สลับโหมดสว่างหรือมืด"
            className="w-9 h-9 rounded-xl cta-amber-gradient text-white flex items-center justify-center cursor-pointer"
          >
            <CuteIcon name={isDark ? 'sun' : 'moon'} size={17} />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="เปิดเมนูทั้งหมด"
            className="w-9 h-9 rounded-xl cta-violet-gradient text-white flex items-center justify-center cursor-pointer"
          >
            <CuteIcon name={mobileMenuOpen ? 'close' : 'menu'} size={18} />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-x-0 top-[54px] bottom-0 z-50 bg-slate-950/45 backdrop-blur-xs no-print"
          onClick={() => setMobileMenuOpen(false)}
        >
          <nav
            className="glass-panel rounded-b-3xl p-4 flex flex-col gap-4 max-h-[82vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-2">
              <p className="px-2 font-label text-[11.5px] font-bold text-rose-600 dark:text-rose-300">★ ภาพรวม</p>
              {overviewNav.map(renderNavButton)}
            </div>
            <div className="flex flex-col gap-2 pt-3 border-t border-white/60 dark:border-white/15">
              <p className="px-2 font-label text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
                ✦ ลำดับงานขาย (1 → 4)
              </p>
              {primaryNav.map(renderNavButton)}
            </div>
            <div className="flex flex-col gap-2 pt-3 border-t border-white/60 dark:border-white/15">
              <p className="px-2 font-label text-[11.5px] font-bold text-violet-700 dark:text-violet-300">
                ◆ เครื่องมือเสริม
              </p>
              {secondaryNav.map(renderNavButton)}
            </div>
            <div className="pt-3 border-t border-white/60 dark:border-white/15 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (!user) void signInWithGoogle();
                  else setScreen('settings');
                }}
                className="h-10 px-3 rounded-xl cta-sky-gradient text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CuteIcon name={cloudStatus === 'synced' ? 'cloud-done' : 'cloud-upload'} size={16} />
                <span>{cloudStatus === 'synced' ? 'ซิงก์แล้ว' : 'Google'}</span>
              </button>
              <button
                type="button"
                onClick={lockApp}
                className="h-10 px-3 rounded-xl cta-violet-gradient text-white font-label text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CuteIcon name="lock" size={16} />
                <span>ล็อกจอ</span>
              </button>
            </div>
          </nav>
        </div>
      )}

      {/* Main Content with Smooth Page Entrance */}
      <main className="relative z-10 flex-1 min-w-0 flex flex-col pb-[72px] lg:pb-0">
        <AnimatePresence mode="wait">
          <PageTransition key={screen} className="flex-1 flex flex-col">
            {children}
          </PageTransition>
        </AnimatePresence>
      </main>

      {/* Mobile Vibrant Jewel Bottom Nav (Single, Zero Overlap!) */}
      <nav
        className="lg:hidden fixed inset-x-2 bottom-2 z-30 h-[62px] glass-panel rounded-2xl grid grid-cols-4 gap-1 p-1 no-print"
        aria-label="เมนูล่าง"
      >
        {mobilePrimary.map((item) => {
          const active = isNavActive(item);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNavigate(item)}
              className={`relative overflow-hidden flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-label whitespace-nowrap cursor-pointer transition-all ${
                active
                  ? `${item.activeClass} font-bold`
                  : `${item.idleClass} font-semibold`
              }`}
            >
              <CuteChickenSprite variant={item.chicken} size={22} active={active} />
              <span className="leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Cute Animated Screen Transition Scene */}
      <ScreenTransitionScene transition={activeTransition} isDark={isDark} />

      {/* Expressive Confetti / Paper-Plane Action Feedback */}
      <ActionFeedbackOverlay message={toastMessage} />

      {/* Floating Adorable Nong Kai Companion (with minimize button) */}
      <NongKaiCompanion screen={screen} toastMessage={toastMessage} />

      {/* One-Screen Quick Sale & Send LINE Modal */}
      <QuickSaleModal
        open={quickSaleOpen}
        onClose={() => setQuickSaleOpen(false)}
      />
    </div>
  );
};
