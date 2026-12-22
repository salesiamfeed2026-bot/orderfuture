import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionTemplate, useMotionValue } from 'motion/react';
import { useAppStore } from '../store/useAppStore';
import { CuteIcon } from './CuteIcons';
import { LoginMascotMood, PilotChickMascot, RocketLaunchOverlay } from './LoginRocketScene';
import { EASE_SETTLE } from './MotionUI';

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
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const [mascotTapCount, setMascotTapCount] = useState(0);
  const [isLaunching, setIsLaunching] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [showTeamJoin, setShowTeamJoin] = useState(false);
  const [teamPassInput, setTeamPassInput] = useState('');
  const [deviceLabelInput, setDeviceLabelInput] = useState('');
  const launchTimerRef = useRef<number | null>(null);
  const autoSubmitTimerRef = useRef<number | null>(null);
  const keyFlashTimerRef = useRef<number | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    // Ensure keyboard focus sits inside the login screen (helpful inside iframe)
    mainRef.current?.focus({ preventScroll: true });
    return () => {
      if (launchTimerRef.current !== null) window.clearTimeout(launchTimerRef.current);
      if (autoSubmitTimerRef.current !== null) window.clearTimeout(autoSubmitTimerRef.current);
      if (keyFlashTimerRef.current !== null) window.clearTimeout(keyFlashTimerRef.current);
    };
  }, []);

  // Interactive cursor spotlight across the glass card
  const spotX = useMotionValue(-300);
  const spotY = useMotionValue(-300);
  const cardSpotlight = useMotionTemplate`radial-gradient(360px circle at ${spotX}px ${spotY}px, ${
    isDark ? 'rgba(255,255,255,0.14)' : 'rgba(225,29,72,0.10)'
  }, transparent 72%)`;

  const mascotMood: LoginMascotMood = isLaunching
    ? 'launching'
    : hasError
      ? 'error'
      : pinValue.length >= 4
        ? 'ready'
        : pinValue.length > 0
          ? 'typing'
          : 'idle';

  const triggerRocketLaunch = (code: string) => {
    if (isLaunching) return;
    setHasError(false);
    setIsLaunching(true);
    launchTimerRef.current = window.setTimeout(() => {
      unlockWithPin(code);
    }, 1160);
  };

  const attemptSubmit = (code: string) => {
    if (isLaunching) return;
    if (code === state.pin || code === '') {
      triggerRocketLaunch(code);
      return;
    }
    setHasError(true);
    setErrorShakeKey((k) => k + 1);
    setPinValue('');
  };

  const pressPin = (digit: string) => {
    if (isLaunching || pinValue.length >= 4) return;
    const next = pinValue + digit;
    setHasError(false);
    setPinValue(next);
    if (next.length === 4) {
      if (autoSubmitTimerRef.current !== null) window.clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = window.setTimeout(() => attemptSubmit(next), 220);
    }
  };

  const backspacePin = () => {
    if (isLaunching) return;
    setHasError(false);
    setPinValue((prev) => prev.slice(0, -1));
  };

  const clearPin = () => {
    if (isLaunching) return;
    setHasError(false);
    setPinValue('');
  };

  const flashKey = (k: string) => {
    setActiveKey(k);
    if (keyFlashTimerRef.current !== null) window.clearTimeout(keyFlashTimerRef.current);
    keyFlashTimerRef.current = window.setTimeout(() => setActiveKey(null), 160);
  };

  useEffect(() => {
    const thaiDigits = '๐๑๒๓๔๕๖๗๘๙';
    const resolveDigit = (e: KeyboardEvent): string | null => {
      if (/^[0-9]$/.test(e.key)) return e.key;
      const thIdx = thaiDigits.indexOf(e.key);
      if (thIdx >= 0) return String(thIdx);
      if (/^Digit[0-9]$/.test(e.code)) return e.code.slice(5);
      if (/^Numpad[0-9]$/.test(e.code)) return e.code.slice(6);
      return null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isLaunching || e.ctrlKey || e.metaKey || e.altKey) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      const digit = resolveDigit(e);
      if (digit !== null) {
        e.preventDefault();
        flashKey(digit);
        pressPin(digit);
      } else if (e.key === 'Backspace' || e.code === 'Backspace') {
        e.preventDefault();
        flashKey('backspace');
        backspacePin();
      } else if (e.key === 'Escape' || e.key === 'Delete') {
        e.preventDefault();
        flashKey('clear');
        clearPin();
      } else if (e.key === 'Enter' || e.code === 'NumpadEnter') {
        if (pinValue.length > 0) {
          e.preventDefault();
          attemptSubmit(pinValue);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  });

  const handleJoinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLaunching) return;
    if (!user) {
      const signedOk = await signInWithGoogle();
      if (!signedOk) return;
    }
    const ok = await joinWorkspaceWithPasscode(teamPassInput, deviceLabelInput);
    if (ok) {
      setTeamPassInput('');
      setShowTeamJoin(false);
      triggerRocketLaunch('');
    }
  };

  return (
    <main
      ref={mainRef}
      tabIndex={-1}
      className="relative min-h-screen w-full overflow-hidden bg-[#edf2fa] dark:bg-[#050811] text-slate-900 dark:text-white flex flex-col justify-between px-4 py-6 sm:px-8 transition-colors duration-300 outline-none"
    >
      {/* =======================================================
          Animated Glassmorphism Silk Wave & Aurora Canvas
          (Matches reference luminous flowing waves on dark glass)
          ======================================================= */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {/* Soft moving luminous orbs behind glass (smooth radial gradients without heavy blur filter) */}
        <div
          className="aurora-wave-a absolute -top-28 -right-20 w-[620px] h-[620px] rounded-full"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(16,185,129,0.46) 0%, rgba(6,182,212,0.18) 40%, transparent 70%)'
              : 'radial-gradient(circle, rgba(16,185,129,0.28) 0%, rgba(14,165,233,0.16) 42%, transparent 72%)',
          }}
        />
        <div
          className="aurora-wave-b absolute -bottom-32 -left-24 w-[660px] h-[660px] rounded-full"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(225,29,72,0.48) 0%, rgba(249,115,22,0.18) 40%, transparent 70%)'
              : 'radial-gradient(circle, rgba(244,63,94,0.26) 0%, rgba(251,146,60,0.14) 42%, transparent 72%)',
          }}
        />
        <div
          className="aurora-wave-c absolute top-[24%] left-[34%] w-[520px] h-[520px] rounded-full"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(139,92,246,0.34) 0%, rgba(56,189,248,0.12) 44%, transparent 72%)'
              : 'radial-gradient(circle, rgba(59,130,246,0.20) 0%, rgba(168,85,247,0.12) 44%, transparent 72%)',
          }}
        />

        {/* Subtle technical glass grid */}
        <div className="app-ambient-grid absolute inset-0 opacity-70" />

        {/* Flowing Undulating Silk Wave Layer 1 */}
        <svg
          className="wave-silk-a absolute -inset-x-[12%] bottom-[-4%] w-[124%] h-[68%]"
          viewBox="0 0 1600 600"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="silkFillA" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={isDark ? '#e11d48' : '#fb7185'} stopOpacity={isDark ? '0.36' : '0.18'} />
              <stop offset="50%" stopColor={isDark ? '#a855f7' : '#818cf8'} stopOpacity={isDark ? '0.26' : '0.16'} />
              <stop offset="100%" stopColor={isDark ? '#10b981' : '#34d399'} stopOpacity={isDark ? '0.32' : '0.18'} />
            </linearGradient>
            <linearGradient id="silkStrokeA" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fb7185" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#c084fc" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.9" />
            </linearGradient>
          </defs>
          <path
            d="M0,340 C260,180 480,460 800,300 C1120,140 1320,380 1600,220 L1600,600 L0,600 Z"
            fill="url(#silkFillA)"
          />
          <path
            d="M0,340 C260,180 480,460 800,300 C1120,140 1320,380 1600,220"
            fill="none"
            stroke="url(#silkStrokeA)"
            strokeWidth={isDark ? '2.5' : '2'}
            strokeOpacity={isDark ? '0.55' : '0.45'}
          />
          {/* Animated luminous traveling light streak */}
          <path
            d="M0,340 C260,180 480,460 800,300 C1120,140 1320,380 1600,220"
            fill="none"
            stroke={isDark ? '#ffffff' : '#e11d48'}
            strokeWidth="3"
            strokeLinecap="round"
            className="ribbon-flow-1"
            opacity={isDark ? '0.75' : '0.55'}
          />
        </svg>

        {/* Flowing Undulating Silk Wave Layer 2 */}
        <svg
          className="wave-silk-b absolute -inset-x-[12%] top-[-2%] w-[124%] h-[62%]"
          viewBox="0 0 1600 540"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="silkStrokeB" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          <path
            d="M0,180 C300,340 600,40 940,220 C1240,380 1420,120 1600,190"
            fill="none"
            stroke="url(#silkStrokeB)"
            strokeWidth="2"
            opacity={isDark ? '0.42' : '0.32'}
          />
          <path
            d="M0,180 C300,340 600,40 940,220 C1240,380 1420,120 1600,190"
            fill="none"
            stroke={isDark ? '#6ee7b7' : '#0ea5e9'}
            strokeWidth="3"
            strokeLinecap="round"
            className="ribbon-flow-2"
            opacity={isDark ? '0.8' : '0.5'}
          />
          <path
            d="M0,260 C340,120 680,410 1060,210 C1300,90 1440,270 1600,150"
            fill="none"
            stroke={isDark ? '#fda4af' : '#f43f5e'}
            strokeWidth="2.5"
            strokeLinecap="round"
            className="ribbon-flow-3"
            opacity={isDark ? '0.68' : '0.42'}
          />
        </svg>

        {/* Pure-CSS GPU drifting sparkles (zero main-thread JS overhead) */}
        {[
          { left: '12%', top: '24%', size: 6, delay: '0s', cls: 'sparkle-drift-a' },
          { left: '28%', top: '68%', size: 8, delay: '0.8s', cls: 'sparkle-drift-b' },
          { left: '54%', top: '18%', size: 5, delay: '1.4s', cls: 'sparkle-drift-a' },
          { left: '72%', top: '76%', size: 7, delay: '0.5s', cls: 'sparkle-drift-b' },
          { left: '86%', top: '34%', size: 6, delay: '1.1s', cls: 'sparkle-drift-a' },
          { left: '42%', top: '82%', size: 5, delay: '1.8s', cls: 'sparkle-drift-b' },
        ].map((dot, idx) => (
          <span
            key={idx}
            className={`absolute rounded-full ${dot.cls} ${
              isDark ? 'bg-white/55' : 'bg-rose-400/45'
            }`}
            style={{
              left: dot.left,
              top: dot.top,
              width: dot.size,
              height: dot.size,
              animationDelay: dot.delay,
            }}
          />
        ))}
      </div>

      {/* Top Bar (Minimal & Crisp) */}
      <header className="relative z-10 w-full max-w-[1160px] mx-auto flex items-center justify-between gap-4">
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE_SETTLE }}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <motion.div
            whileHover={{ rotate: -8, scale: 1.08 }}
            transition={{ type: 'spring', stiffness: 360, damping: 18 }}
            className="w-11 h-11 rounded-2xl cta-animated-gradient text-white flex items-center justify-center shadow-[0_8px_24px_-6px_rgba(225,29,72,0.6)]"
          >
            <CuteIcon name="chicken" size={28} ambient />
          </motion.div>
          <span className="font-display text-[18px] font-bold tracking-tight">
            S&amp;F ขายไก่สด
          </span>
        </motion.div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.05, y: -1 }}
          whileTap={{ scale: 0.94 }}
          onClick={toggleTheme}
          aria-label="สลับโหมดสว่างหรือมืด"
          className="glass-control h-10 px-4 rounded-xl flex items-center gap-2 font-label text-[13px] font-semibold backdrop-blur-md transition-colors whitespace-nowrap shrink-0"
        >
          <CuteIcon name={isDark ? 'sun' : 'moon'} size={20} />
          <span>{isDark ? 'โหมดสว่าง' : 'โหมดมืด'}</span>
        </motion.button>
      </header>

      {/* Center Glassmorphism Split Layout */}
      <section className="relative z-10 flex-1 w-full max-w-[1060px] mx-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left Editorial Hero (Desktop) */}
        <motion.div
          initial={{ opacity: 0, x: -28 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.55, ease: EASE_SETTLE }}
          className="hidden lg:flex lg:col-span-6 flex-col gap-6"
        >
          <h1 className="font-display text-[42px] xl:text-[46px] font-bold leading-[1.16] text-balance text-slate-900 dark:text-white">
            เทียบแพลน เช็กคิวรถ{' '}
            <span className="bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 dark:from-emerald-300 dark:via-cyan-300 dark:to-rose-300 bg-clip-text text-transparent">
              ปิดยอดขายแม่นยำทุกวัน
            </span>
          </h1>
          <p className="font-body text-[15.5px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-md">
            รวมงานวันเสาร์และงานรายวันไว้ในหน้าเดียว ดึงยอด Remaining Meat และน้ำหนักเฉลี่ยจริงจาก LINE เพื่อกันยอดขายพลาด
          </p>

          <div className="flex flex-col gap-3 pt-1 max-w-md">
            {[
              { icon: 'truck' as const, text: 'เช็กคิวไก่ & เทียบน้ำหนักจริงจากกลุ่ม LINE' },
              { icon: 'analytics' as const, text: 'ดูยอดหักศูนย์แล้ว พร้อมปรับตาม นน.เฉลี่ยทันที' },
              { icon: 'box' as const, text: 'บริหารขายล่วงหน้า 14 กะ & ของเหลือรายวัน' },
            ].map((item, idx) => (
              <motion.div
                key={item.text}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.18 + idx * 0.1, duration: 0.42, ease: EASE_SETTLE }}
                whileHover={{ x: 6 }}
                className="flex items-center gap-3.5 text-[14.5px] text-slate-700 dark:text-slate-200 cursor-default"
              >
                <span className="glass-control w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 backdrop-blur-lg">
                  <CuteIcon name={item.icon} size={26} />
                </span>
                <span>{item.text}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Right Floating Glassmorphism Card with Interactive Pilot Chick Mascot */}
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.94 }}
          animate={
            isLaunching
              ? { opacity: 0.2, y: 40, scale: 0.88 }
              : { opacity: 1, y: 0, scale: 1 }
          }
          transition={{ duration: isLaunching ? 0.32 : 0.52, ease: EASE_SETTLE }}
          className="lg:col-span-6 flex justify-center lg:justify-end"
        >
          <div className="float-gentle w-full max-w-[396px] flex flex-col items-center">
            {/* Cute Interactive Pilot Chick sitting playfully on the card */}
            <PilotChickMascot
              mood={mascotMood}
              pinLength={pinValue.length}
              tapCount={mascotTapCount}
              onTap={() => setMascotTapCount((c) => c + 1)}
            />

            <div
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                spotX.set(e.clientX - rect.left);
                spotY.set(e.clientY - rect.top);
              }}
              onMouseLeave={() => {
                spotX.set(-300);
                spotY.set(-300);
              }}
              className="glass-panel glass-shimmer relative w-full rounded-[30px] pt-9 px-6 pb-6 sm:px-7 sm:pb-7 flex flex-col gap-5"
            >
              {/* Cursor-reactive glass reflection */}
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[30px]"
                style={{ background: cardSpotlight }}
              />

              <div className="relative z-10 flex flex-col gap-5">
                <div className="text-center flex flex-col gap-1.5">
                  <h2 className="font-display text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
                    เข้าสู่ระบบ
                  </h2>
                  <p className="font-body text-[13.5px] text-slate-600 dark:text-slate-300">
                    กรอกรหัส PIN 4 หลัก แล้วน้องไก่จะพาบินเข้าไป!
                  </p>
                </div>

                {/* Animated PIN Dots with Glow Pop Ring & Shake */}
                <motion.div
                  key={errorShakeKey}
                  animate={hasError ? { x: [0, -12, 12, -9, 9, -5, 5, 0] } : { x: 0 }}
                  transition={{ type: 'tween', duration: 0.4 }}
                  className="flex items-center justify-center gap-4 py-1"
                  aria-label="รหัสผ่าน 4 หลัก"
                >
                  {[0, 1, 2, 3].map((idx) => {
                    const filled = idx < pinValue.length;
                    return (
                      <div key={idx} className="relative w-5 h-5 flex items-center justify-center">
                        {filled && (
                          <span
                            key={`ring-${idx}-${pinValue.length}`}
                            aria-hidden="true"
                            className="tap-ring-pop pointer-events-none absolute left-1/2 top-1/2 w-5 h-5 rounded-full border-2 border-amber-400"
                          />
                        )}
                        <motion.span
                          animate={{
                            scale: filled ? 1.32 : 1,
                          }}
                          transition={{ type: 'spring', stiffness: 460, damping: 18 }}
                          className={`w-4 h-4 rounded-full border-2 transition-colors ${
                            filled
                              ? 'bg-gradient-to-br from-amber-300 via-rose-500 to-brand-red border-white shadow-[0_0_16px_rgba(244,63,94,0.8)]'
                              : hasError
                                ? 'bg-rose-300/60 dark:bg-rose-900/70 border-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.5)]'
                                : 'bg-white/50 dark:bg-white/10 border-slate-400/50 dark:border-white/35'
                          }`}
                        />
                      </div>
                    );
                  })}
                </motion.div>

                <AnimatePresence>
                  {hasError && (
                    <motion.p
                      role="alert"
                      initial={{ opacity: 0, y: -6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="text-center font-label text-[13px] font-semibold text-rose-600 dark:text-rose-400"
                    >
                      รหัส PIN ไม่ถูกต้อง กรุณาลองอีกครั้ง
                    </motion.p>
                  )}
                </AnimatePresence>

                {/* Tactile Glass Keypad (clickable & flashes when typed on physical keyboard!) */}
                <div className="grid grid-cols-3 gap-2.5">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit, i) => {
                    const isPressed = activeKey === digit;
                    return (
                      <motion.button
                        key={digit}
                        type="button"
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: isPressed ? 0.92 : 1 }}
                        transition={{ delay: isPressed ? 0 : 0.12 + i * 0.025, duration: isPressed ? 0.08 : 0.28, ease: EASE_SETTLE }}
                        whileHover={{ scale: 1.05, y: -1 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => pressPin(digit)}
                        className={`h-12 rounded-2xl font-mono text-[19px] font-semibold tabular-nums backdrop-blur-md transition-colors focus-visible:outline-2 focus-visible:outline-brand-red ${
                          isPressed
                            ? 'bg-gradient-to-br from-rose-500 to-amber-400 text-white border border-white shadow-[0_0_20px_rgba(244,63,94,0.65)]'
                            : 'glass-control'
                        }`}
                      >
                        {digit}
                      </motion.button>
                    );
                  })}
                  <motion.button
                    type="button"
                    animate={{ scale: activeKey === 'clear' ? 0.92 : 1 }}
                    transition={{ duration: 0.08 }}
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={clearPin}
                    className={`h-12 rounded-2xl font-label text-[13.5px] font-semibold backdrop-blur-md transition-colors ${
                      activeKey === 'clear'
                        ? 'bg-rose-500 text-white'
                        : 'glass-control text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    ล้าง
                  </motion.button>
                  <motion.button
                    type="button"
                    animate={{ scale: activeKey === '0' ? 0.92 : 1 }}
                    transition={{ duration: 0.08 }}
                    whileHover={{ scale: 1.05, y: -1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => pressPin('0')}
                    className={`h-12 rounded-2xl font-mono text-[19px] font-semibold tabular-nums backdrop-blur-md transition-colors ${
                      activeKey === '0'
                        ? 'bg-gradient-to-br from-rose-500 to-amber-400 text-white border border-white shadow-[0_0_20px_rgba(244,63,94,0.65)]'
                        : 'glass-control'
                    }`}
                  >
                    0
                  </motion.button>
                  <motion.button
                    type="button"
                    animate={{ scale: activeKey === 'backspace' ? 0.92 : 1 }}
                    transition={{ duration: 0.08 }}
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={backspacePin}
                    aria-label="ลบตัวเลข"
                    className={`h-12 rounded-2xl flex items-center justify-center backdrop-blur-md transition-colors ${
                      activeKey === 'backspace'
                        ? 'bg-rose-500 text-white'
                        : 'glass-control'
                    }`}
                  >
                    <CuteIcon name="backspace" size={22} />
                  </motion.button>
                </div>

                {/* Single Primary Animated Gradient CTA */}
                <motion.button
                  type="button"
                  whileHover={{ y: -2, scale: 1.015 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => attemptSubmit(pinValue)}
                  className="cta-animated-gradient h-12 w-full rounded-2xl text-white font-label text-[15px] font-bold shadow-[0_12px_32px_-8px_rgba(225,29,72,0.72)] transition-shadow hover:shadow-[0_16px_40px_-8px_rgba(225,29,72,0.85)]"
                >
                  เข้าใช้งานระบบ
                </motion.button>

                {/* Secondary Google Sign-In */}
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  disabled={isSigningInGoogle || isLaunching}
                  onClick={async () => {
                    if (!user) {
                      const ok = await signInWithGoogle();
                      if (ok && !showTeamJoin) triggerRocketLaunch('');
                    } else {
                      triggerRocketLaunch('');
                    }
                  }}
                  className="glass-control h-11 w-full px-4 rounded-2xl font-label text-[13.5px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60 backdrop-blur-md transition-colors"
                >
                  <CuteIcon
                    name={cloudStatus === 'synced' ? 'cloud-done' : 'cloud-upload'}
                    size={22}
                    ambient={isSigningInGoogle}
                  />
                  <span className="truncate">
                    {isSigningInGoogle
                      ? 'กำลังเปิด Google...'
                      : user
                        ? `เข้าใช้งานต่อ (${user.email})`
                        : 'เข้าสู่ระบบด้วย Google'}
                  </span>
                </motion.button>

                <button
                  type="button"
                  onClick={() => setShowTeamJoin((v) => !v)}
                  className="text-center font-label text-[12.5px] text-slate-600 dark:text-slate-300 hover:text-brand-red dark:hover:text-rose-300 transition-colors"
                >
                  {showTeamJoin ? 'ซ่อนช่องใส่รหัสเชื่อมทีม' : 'เชื่อมข้อมูลกับทีมด้วยรหัสเชื่อม'}
                </button>

                <AnimatePresence initial={false}>
                  {showTeamJoin && (
                    <motion.form
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25, ease: EASE_SETTLE }}
                      onSubmit={(e) => void handleJoinTeam(e)}
                      className="overflow-hidden"
                    >
                      <div className="glass-control rounded-2xl p-3.5 flex flex-col gap-2">
                        <input
                          type="password"
                          value={teamPassInput}
                          onChange={(e) => setTeamPassInput(e.target.value)}
                          placeholder="รหัสเชื่อมทีม (อย่างน้อย 6 ตัว)"
                          className="h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-300/70 dark:border-white/15 font-mono text-[13.5px]"
                        />
                        <input
                          type="text"
                          value={deviceLabelInput}
                          onChange={(e) => setDeviceLabelInput(e.target.value)}
                          placeholder="ชื่อเครื่อง/ผู้ใช้งาน"
                          className="h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-300/70 dark:border-white/15 text-[13.5px]"
                        />
                        <button
                          type="submit"
                          disabled={isSyncingTeamLink || isSigningInGoogle}
                          className="h-10 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-label text-[13px] font-semibold disabled:opacity-60"
                        >
                          {isSyncingTeamLink ? 'กำลังเชื่อม...' : 'ยืนยันเชื่อมทีม'}
                        </button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>

                {authError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 flex items-start justify-between gap-2"
                  >
                    <p className="font-body text-[12.5px] text-rose-700 dark:text-rose-200">{authError}</p>
                    <button type="button" onClick={clearAuthError} className="shrink-0">
                      <CuteIcon name="close" size={18} />
                    </button>
                  </div>
                )}

                {!authError && toastMessage && (
                  <p className="text-center font-label text-[12.5px] font-semibold text-rose-600 dark:text-rose-400">
                    {toastMessage}
                  </p>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      <footer className="relative z-10 w-full max-w-[1160px] mx-auto text-center lg:text-left font-label text-[12px] text-slate-500 dark:text-slate-400">
        SIAM FEED &amp; FOOD · ระบบบริหารการขายไก่สด
      </footer>

      {/* Full-screen Rocket Launch Transition on Login Success */}
      <RocketLaunchOverlay active={isLaunching} isDark={isDark} />
    </main>
  );
};
