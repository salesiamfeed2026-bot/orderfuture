import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useAppStore } from '../store/useAppStore';
import { CuteChickenSprite } from './CuteChickenSprite';
import { CuteIcon } from './CuteIcons';
import {
  PilotChickMascot,
  RocketLaunchOverlay,
  type LoginMascotMood,
} from './LoginRocketScene';
import { TapSparkleLayer } from './MotionUI';

const KEY_COLORS = [
  'bg-gradient-to-br from-rose-200/90 to-pink-100/90 border-rose-300 text-rose-900 dark:from-rose-900/65 dark:to-pink-950/60 dark:border-rose-400/50 dark:text-rose-100',
  'bg-gradient-to-br from-amber-200/90 to-yellow-100/90 border-amber-300 text-amber-950 dark:from-amber-900/65 dark:to-yellow-950/60 dark:border-amber-400/50 dark:text-amber-100',
  'bg-gradient-to-br from-pink-200/90 to-fuchsia-100/90 border-pink-300 text-pink-950 dark:from-pink-900/65 dark:to-fuchsia-950/60 dark:border-pink-400/50 dark:text-pink-100',
  'bg-gradient-to-br from-emerald-200/90 to-teal-100/90 border-emerald-300 text-emerald-950 dark:from-emerald-900/65 dark:to-teal-950/60 dark:border-emerald-400/50 dark:text-emerald-100',
  'bg-gradient-to-br from-orange-200/90 to-amber-100/90 border-orange-300 text-orange-950 dark:from-orange-900/65 dark:to-amber-950/60 dark:border-orange-400/50 dark:text-orange-100',
  'bg-gradient-to-br from-sky-200/90 to-cyan-100/90 border-sky-300 text-sky-950 dark:from-sky-900/65 dark:to-cyan-950/60 dark:border-sky-400/50 dark:text-sky-100',
  'bg-gradient-to-br from-violet-200/90 to-purple-100/90 border-violet-300 text-violet-950 dark:from-violet-900/65 dark:to-purple-950/60 dark:border-violet-400/50 dark:text-violet-100',
  'bg-gradient-to-br from-indigo-200/90 to-blue-100/90 border-indigo-300 text-indigo-950 dark:from-indigo-900/65 dark:to-blue-950/60 dark:border-indigo-400/50 dark:text-indigo-100',
  'bg-gradient-to-br from-fuchsia-200/90 to-rose-100/90 border-fuchsia-300 text-fuchsia-950 dark:from-fuchsia-900/65 dark:to-rose-950/60 dark:border-fuchsia-400/50 dark:text-fuchsia-100',
];

export const DarkLampLogin: React.FC = () => {
  const {
    state,
    isDark,
    toggleTheme,
    unlockWithPin,
    user,
    cloudStatus,
    authError,
    isSigningInGoogle,
    isSyncingTeamLink,
    clearAuthError,
    signInWithGoogle,
    joinWorkspaceWithPasscode,
    toastMessage,
  } = useAppStore();

  const [pinValue, setPinValue] = useState('');
  const [hasError, setHasError] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [chickTapCount, setChickTapCount] = useState(0);
  const [showTeamJoin, setShowTeamJoin] = useState(false);
  const [teamPassInput, setTeamPassInput] = useState('');
  const [deviceLabelInput, setDeviceLabelInput] = useState('');
  const mainRef = useRef<HTMLElement | null>(null);
  const launchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true });
    return () => {
      if (launchTimerRef.current !== null) window.clearTimeout(launchTimerRef.current);
    };
  }, []);

  const mascotMood: LoginMascotMood = launching
    ? 'launching'
    : hasError
      ? 'error'
      : pinValue.length >= 4
        ? 'ready'
        : pinValue.length > 0
          ? 'typing'
          : 'idle';

  const attemptSubmit = (code: string) => {
    if (launching) return;
    if (code === state.pin || !state.pin) {
      setHasError(false);
      setLaunching(true);
      launchTimerRef.current = window.setTimeout(() => {
        const ok = unlockWithPin(code);
        if (!ok) {
          setLaunching(false);
          setHasError(true);
          setPinValue('');
        }
      }, 650);
    } else {
      setHasError(true);
      setPinValue('');
    }
  };

  const pressPin = (digit: string) => {
    if (launching || pinValue.length >= 4) return;
    const next = pinValue + digit;
    setHasError(false);
    setPinValue(next);
    if (next.length === 4) {
      attemptSubmit(next);
    }
  };

  const backspacePin = () => {
    if (launching) return;
    setHasError(false);
    setPinValue((prev) => prev.slice(0, -1));
  };

  const clearPin = () => {
    if (launching) return;
    setHasError(false);
    setPinValue('');
  };

  useEffect(() => {
    const thaiDigits = '๐๑๒๓๔๕๖๗๘๙';
    const resolveDigit = (e: KeyboardEvent): string | null => {
      if (/^[0-9]$/.test(e.key)) return e.key;
      const thIdx = thaiDigits.indexOf(e.key);
      if (thIdx >= 0) return String(thIdx);
      if (/^Numpad[0-9]$/.test(e.code)) return e.code.slice(-1);
      if (/^Digit[0-9]$/.test(e.code)) return e.code.slice(-1);
      return null;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const d = resolveDigit(e);
      if (d !== null) {
        e.preventDefault();
        pressPin(d);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspacePin();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        clearPin();
      } else if (e.key === 'Enter' && pinValue.length > 0) {
        e.preventDefault();
        attemptSubmit(pinValue);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleJoinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await joinWorkspaceWithPasscode(teamPassInput, deviceLabelInput);
    if (ok) {
      setTeamPassInput('');
      setShowTeamJoin(false);
      setLaunching(true);
      launchTimerRef.current = window.setTimeout(() => {
        unlockWithPin('');
      }, 650);
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <main
      ref={mainRef}
      tabIndex={-1}
      className="relative min-h-screen w-full overflow-hidden bg-gradient-to-br from-rose-200 via-amber-100 to-sky-200 dark:from-[#12072b] dark:via-[#0d183b] dark:to-[#1e0832] text-slate-900 dark:text-slate-100 flex flex-col justify-between px-4 py-6 outline-none"
    >
      {/* Ultra-Vivid Flowing Aurora + Rainbow Silk Waves */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden app-ambient-grid">
        <div className="aurora-wave-a absolute -top-[18%] -left-[10%] w-[70vw] h-[70vw] max-w-[820px] max-h-[820px] rounded-full bg-gradient-to-br from-rose-400/75 via-pink-300/65 to-amber-300/65 dark:from-rose-600/52 dark:via-fuchsia-600/42 dark:to-amber-500/30 blur-[85px]" />
        <div className="aurora-wave-b absolute top-[12%] -right-[14%] w-[66vw] h-[66vw] max-w-[780px] max-h-[780px] rounded-full bg-gradient-to-bl from-sky-400/75 via-cyan-300/60 to-violet-400/60 dark:from-sky-500/48 dark:via-indigo-500/42 dark:to-emerald-500/30 blur-[85px]" />
        <div className="aurora-wave-c absolute -bottom-[18%] left-[18%] w-[62vw] h-[62vw] max-w-[740px] max-h-[740px] rounded-full bg-gradient-to-tr from-emerald-300/55 via-yellow-200/55 to-pink-400/55 dark:from-violet-600/42 dark:via-pink-600/36 dark:to-cyan-500/32 blur-[90px]" />

        <svg
          className="wave-silk-a absolute -bottom-8 left-0 w-[125%] h-[260px] opacity-55 dark:opacity-35"
          viewBox="0 0 1440 260"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M0,130 C260,40 500,210 760,120 C1020,30 1240,190 1440,110 L1440,260 L0,260 Z"
            fill="url(#loginSilk)"
          />
          <defs>
            <linearGradient id="loginSilk" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="25%" stopColor="#facc15" />
              <stop offset="50%" stopColor="#34d399" />
              <stop offset="75%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
          </defs>
        </svg>

        <span className="sparkle-drift-a absolute top-[18%] left-[16%] text-[22px] text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.9)]">✦</span>
        <span className="sparkle-drift-b absolute top-[26%] right-[16%] text-[20px] text-pink-500 drop-shadow-[0_0_10px_rgba(236,72,153,0.9)]">★</span>
        <span className="sparkle-drift-a absolute bottom-[22%] left-[22%] text-[18px] text-sky-400 drop-shadow-[0_0_10px_rgba(56,189,248,0.9)]">✦</span>
        <span className="sparkle-drift-b absolute bottom-[28%] right-[24%] text-[18px] text-violet-500 drop-shadow-[0_0_10px_rgba(139,92,246,0.9)]">★</span>
      </div>

      <TapSparkleLayer />

      {/* Top Brand Bar */}
      <header className="relative z-10 w-full max-w-[420px] mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-10 h-10 rounded-2xl cta-rainbow-gradient p-[2px] shadow-md">
            <span className="w-full h-full rounded-[14px] bg-gradient-to-br from-yellow-200 to-rose-200 flex items-center justify-center">
              <CuteChickenSprite variant="home" size={28} active />
            </span>
          </span>
          <div className="leading-tight">
            <p className="font-display text-[16px] font-bold bg-gradient-to-r from-rose-600 via-fuchsia-600 to-amber-500 dark:from-amber-200 dark:via-pink-300 dark:to-sky-300 bg-clip-text text-transparent">
              S&amp;F ขายไก่สด
            </p>
            <p className="font-label text-[11px] font-bold text-slate-600 dark:text-slate-300">
              SIAM FEED &amp; FOOD
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="สลับโหมดสว่างหรือมืด"
          className="h-9 px-3.5 rounded-xl cta-amber-gradient text-white text-[12.5px] font-label font-bold flex items-center gap-1.5 cursor-pointer hover:scale-105 transition-transform"
        >
          <CuteIcon name={isDark ? 'sun' : 'moon'} size={15} />
          <span>{isDark ? 'สว่าง' : 'มืด'}</span>
        </button>
      </header>

      {/* Center Interactive Pilot Chick + Luminous Crystal Glass PIN Card */}
      <div className="relative z-10 w-full max-w-[400px] mx-auto flex flex-col items-center">
        <PilotChickMascot
          mood={mascotMood}
          pinLength={pinValue.length}
          tapCount={chickTapCount}
          onTap={() => setChickTapCount((c) => c + 1)}
        />

        <motion.section
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={
            hasError
              ? { opacity: 1, y: 0, scale: 1, x: [0, -8, 8, -5, 5, 0] }
              : { opacity: 1, y: 0, scale: 1 }
          }
          transition={{ type: 'tween', duration: hasError ? 0.4 : 0.42, ease: 'easeOut' }}
          className="w-full glass-panel glass-shimmer rounded-3xl border-2 border-white/95 dark:border-white/25 overflow-hidden shadow-2xl"
        >
          <div className="h-1.5 w-full cta-rainbow-gradient" />
          <div className="pt-8 px-6 pb-6 sm:px-7 flex flex-col gap-5">
            <div className="text-center">
              <h1 className="font-display text-[25px] font-bold tracking-tight bg-gradient-to-r from-rose-600 via-fuchsia-600 to-sky-600 dark:from-amber-200 dark:via-pink-300 dark:to-sky-300 bg-clip-text text-transparent">
                เข้าสู่ระบบ
              </h1>
              <p className="font-body text-[13px] font-medium text-slate-700 dark:text-slate-200 mt-1">
                กรอกรหัส PIN 4 หลัก แล้วพุ่งเข้าหน้า “วันนี้” เลย!
              </p>
            </div>

            {/* 4 Glowing Candy-Rainbow PIN Dots */}
            <div className="flex flex-col items-center gap-2 py-0.5">
              <div className="flex items-center gap-4" aria-label={`กรอกแล้ว ${pinValue.length} จาก 4 หลัก`}>
                {[0, 1, 2, 3].map((idx) => {
                  const filled = idx < pinValue.length;
                  const dotGrads = [
                    'from-rose-500 to-pink-500 shadow-[0_0_16px_rgba(244,63,94,0.85)]',
                    'from-amber-400 to-orange-500 shadow-[0_0_16px_rgba(245,158,11,0.85)]',
                    'from-emerald-400 to-teal-500 shadow-[0_0_16px_rgba(16,185,129,0.85)]',
                    'from-sky-400 to-violet-500 shadow-[0_0_16px_rgba(139,92,246,0.85)]',
                  ];
                  return (
                    <motion.span
                      key={idx}
                      animate={filled ? { scale: [1, 1.4, 1] } : { scale: 1 }}
                      transition={{ type: 'tween', duration: 0.22 }}
                      className={`w-5 h-5 rounded-full border-2 transition-all ${
                        hasError
                          ? 'border-white bg-rose-600 shadow-[0_0_16px_rgba(225,29,72,0.9)]'
                          : filled
                            ? `border-white bg-gradient-to-br ${dotGrads[idx]}`
                            : 'border-white/90 dark:border-white/30 bg-white/60 dark:bg-slate-900/50 shadow-inner'
                      }`}
                    />
                  );
                })}
              </div>
              {hasError ? (
                <p className="font-label text-[12.5px] text-rose-600 dark:text-rose-300 font-bold">
                  รหัส PIN ไม่ถูกต้อง ลองใหม่อีกครั้งนะครับ
                </p>
              ) : (
                <p className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                  {state.pin ? 'กดตัวเลขบนจอหรือแป้นพิมพ์ได้เลย' : 'กดตกลงเพื่อเข้าใช้งาน'}
                </p>
              )}
            </div>

            {/* Colorful Candy Jewel Keypad */}
            <div className="grid grid-cols-3 gap-2.5">
              {keys.map((d, i) => (
                <motion.button
                  key={d}
                  type="button"
                  whileHover={{ scale: 1.07, y: -2 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => pressPin(d)}
                  className={`h-12 rounded-2xl border-2 font-mono text-[20px] font-bold tabular-nums cursor-pointer shadow-sm ${KEY_COLORS[i]}`}
                >
                  {d}
                </motion.button>
              ))}
              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.9 }}
                onClick={clearPin}
                className="h-12 rounded-2xl cta-animated-gradient text-white border-2 border-white/80 font-label text-[13px] font-bold cursor-pointer"
              >
                ล้าง
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.07, y: -2 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => pressPin('0')}
                className="h-12 rounded-2xl bg-gradient-to-br from-cyan-200/90 to-emerald-100/90 border-2 border-cyan-300 text-cyan-950 dark:from-cyan-900/65 dark:to-emerald-950/60 dark:border-cyan-400/50 dark:text-cyan-100 font-mono text-[20px] font-bold tabular-nums cursor-pointer shadow-sm"
              >
                0
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.9 }}
                onClick={backspacePin}
                aria-label="ลบตัวเลข"
                className="h-12 rounded-2xl cta-amber-gradient text-white border-2 border-white/80 font-label text-[13px] font-bold cursor-pointer"
              >
                ลบ
              </motion.button>
            </div>

            {authError && (
              <div className="rounded-xl glass-card-rose px-3 py-2 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-rose-900 dark:text-rose-100">
                <span>{authError}</span>
                <button type="button" onClick={clearAuthError} className="underline text-[12px] cursor-pointer">
                  ปิด
                </button>
              </div>
            )}

            {/* Google & Team Sync */}
            <div className="pt-4 border-t border-white/60 dark:border-white/15 flex flex-col gap-2">
              <button
                type="button"
                disabled={isSigningInGoogle}
                onClick={() => void signInWithGoogle()}
                className={`h-10 w-full rounded-xl font-label text-[13px] font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-transform hover:scale-[1.02] ${
                  cloudStatus === 'synced' ? 'cta-emerald-gradient' : 'cta-sky-gradient'
                }`}
              >
                <CuteIcon name={cloudStatus === 'synced' ? 'cloud-done' : 'cloud-upload'} size={16} />
                <span>
                  {isSigningInGoogle
                    ? 'กำลังเชื่อมต่อ...'
                    : user
                      ? `ซิงก์แล้ว: ${user.email}`
                      : 'เข้าด้วยบัญชี Google เพื่อซิงก์ทีม'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowTeamJoin((v) => !v)}
                className="h-8 text-[12.5px] font-label font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-pink-300 cursor-pointer"
              >
                {showTeamJoin ? 'ซ่อนการเข้าร่วมทีม' : 'เข้าร่วมข้อมูลทีมด้วยรหัสผ่าน'}
              </button>

              {showTeamJoin && (
                <form onSubmit={handleJoinTeam} className="flex flex-col gap-2 pt-1">
                  <input
                    type="password"
                    value={teamPassInput}
                    onChange={(e) => setTeamPassInput(e.target.value)}
                    placeholder="รหัสผ่านทีม"
                    className="h-9 px-3 rounded-xl glass-control text-[13px]"
                  />
                  <input
                    type="text"
                    value={deviceLabelInput}
                    onChange={(e) => setDeviceLabelInput(e.target.value)}
                    placeholder="ชื่อเครื่อง (เช่น เครื่องหน้าร้าน)"
                    className="h-9 px-3 rounded-xl glass-control text-[13px]"
                  />
                  <button
                    type="submit"
                    disabled={isSyncingTeamLink || !teamPassInput.trim()}
                    className="h-9 rounded-xl cta-violet-gradient text-white font-label text-[13px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isSyncingTeamLink ? 'กำลังเชื่อม...' : 'เชื่อมข้อมูลทีม'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </motion.section>
      </div>

      <footer className="relative z-10 w-full max-w-[420px] mx-auto text-center font-label text-[12px] font-semibold text-slate-700 dark:text-slate-200">
        {toastMessage || 'SIAM FEED & FOOD · ระบบบริหารการขายไก่สด'}
      </footer>

      {/* Dramatic Cute Rocket Launch Straight Into "วันนี้" */}
      <RocketLaunchOverlay active={launching} isDark={isDark} />
    </main>
  );
};
