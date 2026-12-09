import React, { useEffect, useState } from 'react';
import { useAppStore } from '../store/useAppStore';

export const DarkLampLogin: React.FC = () => {
  const {
    isDark,
    toggleTheme,
    unlockWithPin,
    user,
    cloudStatus,
    workspaceId,
    authError,
    isSigningInGoogle,
    isSyncingTeamLink,
    clearAuthError,
    signInWithGoogle,
    joinWorkspaceWithPasscode,
    toastMessage,
  } = useAppStore();
  const [lampOn, setLampOn] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [hasError, setHasError] = useState(false);
  const [showTeamJoin, setShowTeamJoin] = useState(false);
  const [teamPassInput, setTeamPassInput] = useState('');
  const [deviceLabelInput, setDeviceLabelInput] = useState('');

  const attemptSubmit = (code: string) => {
    const ok = unlockWithPin(code);
    if (!ok) {
      setHasError(true);
      setPinValue('');
    }
  };

  const pressPin = (digit: string) => {
    if (!lampOn) setLampOn(true);
    if (pinValue.length >= 4) return;
    const next = pinValue + digit;
    setHasError(false);
    setPinValue(next);
    if (next.length === 4) {
      setTimeout(() => attemptSubmit(next), 140);
    }
  };

  const backspacePin = () => {
    setHasError(false);
    setPinValue((prev) => prev.slice(0, -1));
  };

  const clearPin = () => {
    setHasError(false);
    setPinValue('');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!lampOn) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pressPin(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspacePin();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        attemptSubmit(pinValue);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleJoinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      const signedOk = await signInWithGoogle();
      if (!signedOk) return;
    }
    const ok = await joinWorkspaceWithPasscode(teamPassInput, deviceLabelInput);
    if (ok) {
      setTeamPassInput('');
      setShowTeamJoin(false);
      unlockWithPin('');
    }
  };

  return (
    <main className="min-h-screen relative overflow-hidden bg-light-background dark:bg-dark-surface text-light-on-background dark:text-dark-on-surface flex flex-col items-center justify-between px-gutter-lg pb-gutter-xl">
      {/* Theme Toggle in Corner */}
      <div className="fixed top-3 right-3 z-20">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="สลับโหมดสว่างหรือมืด"
          className="w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface flex items-center justify-center shadow-xs hover:border-brand-red transition-colors"
        >
          <span className="material-symbols-outlined text-[20px]">
            {isDark ? 'light_mode' : 'dark_mode'}
          </span>
        </button>
      </div>

      {/* Warm Light Spread Overlay */}
      <div
        className={`pointer-events-none fixed inset-0 transition-opacity duration-surface-enter ease-surface-enter ${
          lampOn ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 18%, rgba(255, 214, 153, 0.16) 0%, rgba(220, 38, 38, 0.06) 45%, rgba(9, 9, 11, 0) 75%)'
            : 'radial-gradient(circle at 50% 18%, rgba(253, 224, 71, 0.22) 0%, rgba(248, 250, 252, 0) 72%)',
        }}
      />

      {/* Hanging Lamp Interactive Trigger */}
      <div className="relative z-10 flex flex-col items-center pt-0 w-full">
        <button
          type="button"
          aria-label="แตะโคมไฟเพื่อเปิดไฟและแสดงช่องรหัส PIN"
          onClick={() => setLampOn((v) => !v)}
          className="group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary rounded-lg cursor-pointer flex flex-col items-center"
        >
          <svg
            width="140"
            height="165"
            viewBox="0 0 140 165"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="overflow-visible"
          >
            <g className="lamp-pendulum">
              <line x1="70" y1="0" x2="70" y2="92" stroke="#AB8985" strokeWidth="2.5" />
              <rect
                x="61"
                y="88"
                width="18"
                height="14"
                rx="3"
                fill="#43302E"
                stroke="#8F6F6C"
                strokeWidth="1.5"
              />
              <path
                d="M36 128 C38 104, 52 98, 70 98 C88 98, 102 104, 104 128 Z"
                fill="#D32F2F"
                stroke="#FFB3AC"
                strokeWidth="1.5"
              />
              <circle
                cx="70"
                cy="131"
                r="10"
                fill={lampOn ? '#FFE8C2' : '#5B403D'}
                className="transition-colors duration-surface-enter"
              />
              <polygon
                points="42,128 98,128 130,165 10,165"
                fill="#FFE8C2"
                opacity={lampOn ? 0.18 : 0}
                className="transition-opacity duration-surface-enter"
              />
            </g>
          </svg>
          <span className="mt-1 px-3 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm border border-light-outline-variant dark:border-dark-outline-variant whitespace-nowrap">
            {lampOn ? 'ไฟเปิดแล้ว • กรอกรหัส PIN' : 'แตะโคมไฟเพื่อเปิดไฟ'}
          </span>
        </button>
      </div>

      {/* Brand Title & PIN Reveal Container */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center gap-gutter-lg my-auto py-4">
        <div className="text-center flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-brand-red dark:text-dark-primary tracking-wide font-semibold">
            ระบบบริหารการขายไก่สด
          </span>
          <h1 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface text-balance">
            จัดการขายล่วงหน้า &amp; ของเหลือ
          </h1>
        </div>

        {/* PIN Card */}
        <section
          aria-hidden={!lampOn}
          className={`w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-sm transition-all duration-surface-enter ease-surface-enter ${
            lampOn
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 translate-y-4 pointer-events-none'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              กรอกรหัส PIN
            </span>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-outline">
              {user
                ? cloudStatus === 'synced'
                  ? `ซิงก์คลาวด์แล้ว (${workspaceId === 'main' ? 'ข้อมูลหลัก' : 'เชื่อมทีม'})`
                  : 'กำลังเชื่อมคลาวด์...'
                : 'โหมดในเครื่อง'}
            </span>
          </div>

          {/* 4 PIN Dots */}
          <div className="flex items-center justify-center gap-gutter-md py-2" aria-label="รหัสผ่าน 4 หลัก">
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < pinValue.length;
              return (
                <span
                  key={idx}
                  className={`w-4 h-4 rounded-full border-2 transition-colors duration-state-change ${
                    filled
                      ? 'bg-brand-red border-brand-red'
                      : 'bg-transparent border-light-outline dark:border-dark-outline'
                  }`}
                />
              );
            })}
          </div>

          {hasError && (
            <p role="alert" className="text-center font-label text-label-sm text-light-error dark:text-dark-error">
              รหัส PIN ไม่ถูกต้อง (ตรวจดูได้ในเมนูตั้งค่า หรือเข้าสู่ระบบ Google ด้านล่าง)
            </p>
          )}

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-gutter-sm">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => pressPin(digit)}
                className="min-h-[48px] rounded-md bg-light-surface-container dark:bg-dark-surface-container-high hover:bg-light-surface-container-high dark:hover:bg-dark-surface-bright text-light-on-surface dark:text-dark-on-surface font-headline text-title-lg tabular-nums active:scale-95 transition-transform duration-state-change"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={clearPin}
              className="min-h-[48px] rounded-md bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-bright font-label text-label-lg active:scale-95 transition-transform duration-state-change"
            >
              ล้าง
            </button>
            <button
              type="button"
              onClick={() => pressPin('0')}
              className="min-h-[48px] rounded-md bg-light-surface-container dark:bg-dark-surface-container-high hover:bg-light-surface-container-high dark:hover:bg-dark-surface-bright text-light-on-surface dark:text-dark-on-surface font-headline text-title-lg tabular-nums active:scale-95 transition-transform duration-state-change"
            >
              0
            </button>
            <button
              type="button"
              onClick={backspacePin}
              aria-label="ลบตัวเลข"
              className="min-h-[48px] rounded-md bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-bright flex items-center justify-center active:scale-95 transition-transform duration-state-change"
            >
              <span className="material-symbols-outlined text-[20px]">backspace</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => attemptSubmit(pinValue)}
            className="inline-flex items-center justify-center min-h-[48px] w-full px-6 py-3 rounded-md bg-brand-red text-white font-label text-label-lg hover:bg-light-primary active:scale-95 transition-transform duration-state-change ease-state-change"
          >
            <span>ปลดล็อกเข้าใช้งาน</span>
          </button>

          <button
            type="button"
            disabled={isSigningInGoogle}
            onClick={async () => {
              if (!user) {
                const ok = await signInWithGoogle();
                if (ok && !showTeamJoin) unlockWithPin('');
              } else {
                unlockWithPin('');
              }
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full px-4 py-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:border-brand-red disabled:opacity-60 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {isSigningInGoogle ? 'hourglass_top' : 'cloud_sync'}
            </span>
            <span>
              {isSigningInGoogle
                ? 'กำลังเปิดหน้าต่าง Google...'
                : user
                  ? `เชื่อม Google แล้ว (${user.email}) • เข้าใช้งาน`
                  : 'เข้าสู่ระบบ Google เพื่อซิงก์ข้ามเครื่อง'}
            </span>
          </button>

          {/* Join Team by Shared Passcode */}
          <div className="border-t border-light-outline-variant dark:border-dark-outline-variant/60 pt-2 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowTeamJoin((v) => !v)}
              className="inline-flex items-center justify-center gap-1.5 text-center font-label text-label-sm text-brand-red dark:text-dark-primary hover:underline"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                group_add
              </span>
              <span>
                {showTeamJoin
                  ? 'ซ่อนช่องใส่รหัสเชื่อมทีม'
                  : 'เชื่อมข้อมูลกับเครื่องอื่นด้วยรหัสผ่านทีมเดียวกัน'}
              </span>
            </button>

            {showTeamJoin && (
              <form
                onSubmit={(e) => void handleJoinTeam(e)}
                className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-2"
              >
                <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  ใส่รหัสเชื่อมทีมเดียวกัน (ที่ตั้งไว้ในหน้าตั้งค่าเครื่องหลัก) ไม่ว่าจะเข้าด้วย Gmail ไหนก็จะเห็นข้อมูลตรงกันทันที
                </p>
                <input
                  type="password"
                  value={teamPassInput}
                  onChange={(e) => setTeamPassInput(e.target.value)}
                  placeholder="รหัสเชื่อมทีม (อย่างน้อย 6 ตัว)"
                  className="min-h-[40px] px-3 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-body-md text-light-on-surface dark:text-dark-on-surface"
                />
                <input
                  type="text"
                  value={deviceLabelInput}
                  onChange={(e) => setDeviceLabelInput(e.target.value)}
                  placeholder="ชื่อเครื่อง/ผู้ใช้งาน (เช่น มือถือคุณนรินทร์)"
                  className="min-h-[40px] px-3 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-label-sm text-light-on-surface dark:text-dark-on-surface"
                />
                <button
                  type="submit"
                  disabled={isSyncingTeamLink || isSigningInGoogle}
                  className="min-h-[40px] px-3 rounded-sm bg-brand-red text-white font-label text-label-sm disabled:opacity-60"
                >
                  {isSyncingTeamLink
                    ? 'กำลังเชื่อมฐานข้อมูล...'
                    : user
                      ? 'ยืนยันเชื่อมข้อมูลทีมนี้'
                      : 'เข้าสู่ระบบ Google & เชื่อมทีมทันที'}
                </button>
              </form>
            )}
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container dark:bg-dark-error-container/30 border border-light-error dark:border-dark-error/60 px-3 py-2.5 flex items-start justify-between gap-2 text-left"
            >
              <p className="font-body text-label-sm text-light-on-error-container dark:text-dark-error break-words">
                {authError}
              </p>
              <button
                type="button"
                onClick={clearAuthError}
                aria-label="ปิดข้อความแจ้งเตือน"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          )}

          {!authError && toastMessage && (
            <p className="text-center font-label text-label-sm text-brand-red dark:text-dark-primary break-words">
              {toastMessage}
            </p>
          )}
        </section>
      </div>

      <footer className="relative z-10 text-center">
        <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-outline">
          รองรับซิงก์ฐานข้อมูล Firebase ข้ามเครื่อง • รหัสเชื่อมทีมเดียวกัน
        </p>
      </footer>
    </main>
  );
};
