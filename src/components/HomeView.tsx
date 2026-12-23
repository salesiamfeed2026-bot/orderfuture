import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useDailyControlPlans } from '../hooks/useDailyControlPlans';
import {
  DAYS_SHORT,
  SALE_DAY_ORDER,
  formatActualTodayThaiDate,
  formatSaleDayDate,
  formatSaleDayNumMonth,
  formatThaiDayDate,
  shiftWeekStartDate,
  useAppStore,
} from '../store/useAppStore';
import {
  formatFullThaiDate,
  getDayOfWeekOf,
  getLocalTodayIso,
  getSundayIsoOf,
} from '../utils/dateHelpers';
import { computeTruckComparison } from '../utils/dailyControlEngine';
import { CuteIcon } from './CuteIcons';
import { CuteChickenSprite, type ChickenVariant } from './CuteChickenSprite';
import {
  AnimatedNumber,
  AnimatedProgressBar,
  CruisingTruckStrip,
  EASE_SETTLE,
  JewelWeekdayButton,
  SpotlightCard,
  StaggerGroup,
  StaggerItem,
} from './MotionUI';

const BUFFER_STORAGE_KEY = 'siam_poultry_safety_buffer_pct_v1';
const BUFFER_OPTIONS = [0, 3, 5, 8, 10, 15] as const;

function readBufferPct(): number {
  try {
    const raw = localStorage.getItem(BUFFER_STORAGE_KEY);
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 0 && num <= 30) return num;
  } catch {
    // ignore storage errors
  }
  return 5;
}

function addDaysIso(baseIso: string, delta: number): string {
  const parts = baseIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return baseIso;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + delta));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
}

export const HomeView: React.FC = () => {
  const {
    state,
    setScreen,
    openDailyControl,
    setPreorderTab,
    setPreorderReserveMode,
    user,
    authError,
    isSigningInGoogle,
    clearAuthError,
    setWeekStartDate,
    showToast,
    signInWithGoogle,
    getSaleDayInfo,
    totalWeeklyProductionKg,
    totalRemainingPreorderSignedKg,
    totalSurplusRemainingKg,
    pendingOrdersCount,
    pendingOrdersTotalKg,
    prioritizedPendingOrders,
  } = useAppStore();
  const { getPlan } = useDailyControlPlans();
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const thisWeekSundayIso = useMemo(() => getSundayIsoOf(todayIso), [todayIso]);

  const todayIdx = new Date().getDay();
  const [selectedSummaryDay, setSelectedSummaryDay] = useState<number>(
    todayIdx === 0 || todayIdx === 6 ? 1 : todayIdx
  );
  const [safetyBufferPct, setSafetyBufferPct] = useState<number>(() => readBufferPct());

  const handleSetBuffer = (pct: number) => {
    setSafetyBufferPct(pct);
    try {
      localStorage.setItem(BUFFER_STORAGE_KEY, String(pct));
    } catch {
      // ignore storage errors
    }
  };

  const todayLabel = formatActualTodayThaiDate();
  const topPending = prioritizedPendingOrders[0];

  const daySummary = useMemo(
    () => getSaleDayInfo(selectedSummaryDay),
    [getSaleDayInfo, selectedSummaryDay]
  );

  const selectedDayIso = useMemo(
    () => addDaysIso(state.weekStartDate, selectedSummaryDay),
    [state.weekStartDate, selectedSummaryDay]
  );
  const selectedDailyPlan = useMemo(
    () => getPlan(selectedDayIso),
    [getPlan, selectedDayIso]
  );
  const queueStats = useMemo(() => {
    const comp = computeTruckComparison(
      selectedDailyPlan.plannedTrucks,
      selectedDailyPlan.actualTrucks,
      selectedDailyPlan.yieldConfig
    );
    const internalPlanCount = selectedDailyPlan.plannedTrucks.filter(
      (t) => !t.isExternalContract
    ).length;
    const planOnlyCount = comp.rows.filter(
      (r) => r.status === 'plan-only' && !r.planned?.isExternalContract
    ).length;
    const actualOnlyCount = comp.rows.filter((r) => r.status === 'actual-only').length;
    const matchedCount = comp.rows.filter((r) => r.status === 'matched').length;
    return {
      comp,
      internalPlanCount,
      actualCount: selectedDailyPlan.actualTrucks.length,
      planOnlyCount,
      actualOnlyCount,
      matchedCount,
      liveCatchCount: (selectedDailyPlan.liveCatch || []).length,
    };
  }, [selectedDailyPlan]);

  const deficitDays = useMemo(() => {
    const list: { dayIndex: number; dayShort: string; deficitKg: number }[] = [];
    for (let d = 0; d < 7; d++) {
      const info = getSaleDayInfo(d);
      if (info.hasDeficit || info.totalSignedRemainingKg < 0) {
        const minDeficit = info.rows.reduce(
          (acc, r) => (r.signedRemainingKg < 0 ? acc + r.signedRemainingKg : acc),
          0
        );
        list.push({
          dayIndex: d,
          dayShort: DAYS_SHORT[d],
          deficitKg: minDeficit,
        });
      }
    }
    return list;
  }, [getSaleDayInfo]);

  const handleOpenPendingQueue = () => {
    setPreorderTab('reserve');
    setPreorderReserveMode('queue');
    setScreen('preorder-hub');
  };

  const isWeeklyShortfall = totalRemainingPreorderSignedKg < 0;
  const isTodaySaturday = todayIdx === 6;

  const dailyAdvice = useMemo(() => {
    const { comp, internalPlanCount, actualCount, planOnlyCount, actualOnlyCount } = queueStats;
    if (internalPlanCount === 0 && actualCount === 0) {
      return {
        label: 'ยังไม่ลงข้อมูลคิว/รถวันนี้',
        sub: 'กดเข้าไปอัปโหลดคิวไก่หรือวางข้อความ LINE',
        tone: 'slate' as const,
      };
    }
    if (actualCount === 0) {
      return {
        label: `มีคิว ${internalPlanCount} คัน · รอรถจริง`,
        sub: 'อัปเดตข้อความ LINE เพื่อเช็กว่าไก่มาตรงแพลนไหม',
        tone: 'sky' as const,
      };
    }
    if (comp.diffPct < -5) {
      return {
        label: `ขาดแพลน ${Math.abs(comp.diffPct).toFixed(1)}% · ต้องปรับยอดด่วน`,
        sub: `ขาด ${Math.abs(Math.round(comp.diffWeightKg)).toLocaleString()} กก. · รอรถ ${planOnlyCount} คัน`,
        tone: 'rose' as const,
      };
    }
    if (comp.diffPct < -1) {
      return {
        label: `ขาดเล็กน้อย ${Math.abs(comp.diffPct).toFixed(1)}%`,
        sub: 'ใช้ของเหลือที่กันสำรองไว้ช่วยโปะยอดจอง',
        tone: 'amber' as const,
      };
    }
    if (comp.diffPct > 3) {
      return {
        label: `เกินแพลน +${comp.diffPct.toFixed(1)}% · รีบขายเพิ่ม`,
        sub: `เกิน +${Math.round(comp.diffWeightKg).toLocaleString()} กก. · รถเพิ่ม ${actualOnlyCount} คัน`,
        tone: 'emerald' as const,
      };
    }
    return {
      label: 'ไก่มาตามแพลนปกติ',
      sub: `ตรงคิว ${queueStats.matchedCount}/${internalPlanCount} คัน · ขายได้ตามแผน`,
      tone: 'emerald' as const,
    };
  }, [queueStats]);

  const saturdaySteps: {
    num: string;
    title: string;
    desc: string;
    chicken: ChickenVariant;
    onClick: () => void;
  }[] = [
    {
      num: '1',
      title: 'ไฟล์แพลนนิ่งสัปดาห์',
      desc: 'แนบ Excel หรือรูป 1 ไฟล์ ขึ้นครบทุกวันในชีทให้อัตโนมัติ',
      chicken: 'planning',
      onClick: () => openDailyControl('planning'),
    },
    {
      num: '2',
      title: 'หักศูนย์กระจายสินค้า',
      desc: 'หักยอดศูนย์และช่องทางออก เพื่อดูยอดผลิตสุทธิ',
      chicken: 'table',
      onClick: () => {
        setPreorderTab('deduct');
        setScreen('preorder-hub');
      },
    },
    {
      num: '3',
      title: `หยอดลูกค้าล่วงหน้า (กัน ${safetyBufferPct}%)`,
      desc: 'ลงยอดจอง 14 กะ พร้อมเผื่อของเหลือกันไก่ไม่ตรงแพลน',
      chicken: 'preorder',
      onClick: () => {
        setPreorderTab('reserve');
        setPreorderReserveMode('single');
        setScreen('preorder-hub');
      },
    },
    {
      num: '4',
      title: 'ส่งคอนเฟิร์ม LINE จบวันอาทิตย์',
      desc: 'ไล่ติ๊กเช็กลิสต์และส่งการ์ดสรุปยอดให้ลูกค้าครบทุกคน',
      chicken: 'confirm',
      onClick: () => setScreen('customer-confirm'),
    },
  ];

  const dailySteps: {
    num: string;
    title: string;
    desc: string;
    chicken: ChickenVariant;
    onClick: () => void;
  }[] = [
    {
      num: '1',
      title: 'คิวไก่ประกันวันนี้',
      desc:
        queueStats.internalPlanCount > 0
          ? `ในคิว ${queueStats.internalPlanCount} คัน · แนบไฟล์แก้หรือเปลี่ยนจำนวนตัว/นน.`
          : 'เปิดเมื่อมีไฟล์แก้ไข หรือแจ้งเปลี่ยนจำนวนตัว–นน.เฉลี่ย',
      chicken: 'queue',
      onClick: () => openDailyControl('queue'),
    },
    {
      num: '2',
      title: 'ลงไก่เข้าจริง (LINE) & เทียบแพลน',
      desc: `${dailyAdvice.label} — ${dailyAdvice.sub}`,
      chicken: 'truck',
      onClick: () => openDailyControl('trucks'),
    },
    {
      num: '3',
      title: 'ขายของเหลือรายวัน',
      desc:
        totalSurplusRemainingKg > 0
          ? `เหลือรอขาย ${totalSurplusRemainingKg.toLocaleString()} กก. · กดส่งราคาให้ลูกค้า`
          : 'อัปเดตของเหลือ ส่งราคาลูกค้า และรวมเคสลด/ยกเลิกออเดอร์',
      chicken: 'surplus',
      onClick: () => setScreen('daily-surplus'),
    },
  ];

  const adviceTextClass = {
    slate: 'text-slate-600 dark:text-slate-300',
    sky: 'text-sky-700 dark:text-sky-300',
    rose: 'text-rose-600 dark:text-rose-300',
    amber: 'text-amber-700 dark:text-amber-300',
    emerald: 'text-emerald-700 dark:text-emerald-300',
  }[dailyAdvice.tone];

  return (
    <StaggerGroup className="w-full max-w-[1400px] mx-auto px-4 md:px-8 py-6 md:py-8 flex flex-col gap-6">
      {/* Header with Cute Mascot & Animated Safety Buffer Pill */}
      <StaggerItem>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl glass-card-amber flex items-center justify-center shrink-0">
              <CuteChickenSprite variant="home" size={44} active />
            </div>
            <div>
              <h1 className="font-display text-[25px] md:text-[31px] font-bold bg-gradient-to-r from-slate-900 via-rose-700 to-sky-700 dark:from-white dark:via-rose-200 dark:to-emerald-200 bg-clip-text text-transparent leading-tight text-balance">
                {isTodaySaturday ? 'วันเสาร์ · เตรียมแพลนสัปดาห์ใหม่' : 'ภาพรวมงานขายไก่สด'}
              </h1>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <p className="font-body text-[13.5px] text-slate-600 dark:text-slate-300">
                  วันนี้ {todayLabel} · รอบสัปดาห์ อา. {formatThaiDayDate(state.weekStartDate, 0)} – ส.{' '}
                  {formatSaleDayDate(state.weekStartDate, 6)}
                </p>
                <span
                  className={`px-2 py-0.5 rounded-full font-label text-[11px] font-bold whitespace-nowrap ${
                    state.weekStartDate === thisWeekSundayIso
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  {state.weekStartDate === thisWeekSundayIso
                    ? 'สัปดาห์นี้'
                    : state.weekStartDate === shiftWeekStartDate(thisWeekSundayIso, 1)
                      ? 'สัปดาห์หน้า (ล่วงหน้า)'
                      : 'รอบอื่น'}
                </span>
                {state.weekStartDate !== thisWeekSundayIso ? (
                  <button
                    type="button"
                    onClick={() => {
                      setWeekStartDate(thisWeekSundayIso);
                      setSelectedSummaryDay(getDayOfWeekOf(todayIso));
                      showToast(`สลับมาดูสัปดาห์นี้ (${formatFullThaiDate(todayIso)}) แล้ว`);
                    }}
                    className="h-6 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-label text-[11px] font-bold whitespace-nowrap"
                  >
                    ดูสัปดาห์นี้
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setWeekStartDate(shiftWeekStartDate(thisWeekSundayIso, 1));
                      showToast('สลับไปดูรอบสัปดาห์หน้า (ล่วงหน้า) แล้ว');
                    }}
                    className="h-6 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-label text-[11px] font-bold whitespace-nowrap"
                  >
                    ดูสัปดาห์หน้า →
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Sliding Safety Buffer Glass Pill */}
            <div className="glass-card rounded-2xl px-2.5 py-1.5 flex items-center gap-2">
              <span className="font-label text-[12px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap pl-1">
                เผื่อของเหลือ
              </span>
              <div
                className="flex items-center gap-0.5 p-0.5 rounded-xl bg-white/60 dark:bg-white/8"
                role="group"
                aria-label="เปอร์เซ็นต์กันสำรองเผื่อไก่เข้าไม่ตรงแพลน"
              >
                {BUFFER_OPTIONS.map((pct) => {
                  const active = safetyBufferPct === pct;
                  return (
                    <motion.button
                      key={pct}
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => handleSetBuffer(pct)}
                      className={`relative h-7 px-2.5 rounded-lg font-mono text-[12px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="buffer-active-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                          className="absolute inset-0 rounded-lg cta-animated-gradient shadow-[0_4px_14px_-4px_rgba(225,29,72,0.75)]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10">{pct}%</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {!user && (
              <motion.button
                type="button"
                whileHover={{ y: -2, scale: 1.03 }}
                whileTap={{ scale: 0.95 }}
                disabled={isSigningInGoogle}
                onClick={() => void signInWithGoogle()}
                className="glass-card-sky h-10 px-4 rounded-2xl text-sky-800 dark:text-sky-200 font-label text-[13.5px] font-bold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <CuteIcon name="cloud-upload" size={22} ambient={isSigningInGoogle} />
                <span>ซิงก์บัญชี Google</span>
              </motion.button>
            )}
          </div>
        </header>
      </StaggerItem>

      {/* Adorable Live Cruising Poultry Truck Strip */}
      <StaggerItem>
        <CruisingTruckStrip onOpenDaily={() => openDailyControl('trucks')} />
      </StaggerItem>

      {/* Alerts / Toast */}
      <AnimatePresence>
        {authError && (
          <motion.section
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            role="alert"
            className="glass-card-rose rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <CuteIcon name="warning" size={24} ambient />
              <p className="font-body text-[13.5px] text-rose-800 dark:text-rose-100">{authError}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSigningInGoogle}
                onClick={() => void signInWithGoogle()}
                className="h-8 px-3 rounded-xl bg-brand-red text-white font-label text-[12.5px] font-semibold whitespace-nowrap"
              >
                ลองใหม่
              </button>
              <button
                type="button"
                onClick={clearAuthError}
                className="glass-control h-8 px-3 rounded-xl font-label text-[12.5px] whitespace-nowrap"
              >
                ปิด
              </button>
            </div>
          </motion.section>
        )}

      </AnimatePresence>

      {/* 4 Vivid Jewel Glass KPI Cards with Cute Animated Icons & Rolling Counters */}
      <StaggerItem>
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SpotlightCard
            glowColor="rgba(14, 165, 233, 0.28)"
            className="glass-card-sky rounded-3xl p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[13px] font-semibold text-sky-900 dark:text-sky-200">
                ผลิตสัปดาห์นี้
              </span>
              <CuteChickenSprite variant="planning" size={34} />
            </div>
            <p className="font-mono text-[27px] font-bold text-slate-900 dark:text-white mt-2 leading-none">
              <AnimatedNumber value={totalWeeklyProductionKg} />
              <span className="text-[13px] font-semibold ml-1.5 text-sky-700 dark:text-sky-300">กก.</span>
            </p>
            <p className="font-label text-[12px] text-sky-800/80 dark:text-sky-200/80 mt-2">
              รวม 14 กะ (เช้า + ค่ำ)
            </p>
          </SpotlightCard>

          <SpotlightCard
            glowColor={isWeeklyShortfall ? 'rgba(225, 29, 72, 0.30)' : 'rgba(16, 185, 129, 0.28)'}
            className={`${isWeeklyShortfall ? 'glass-card-rose' : 'glass-card-emerald'} rounded-3xl p-5`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-label text-[13px] font-semibold ${
                  isWeeklyShortfall
                    ? 'text-rose-900 dark:text-rose-200'
                    : 'text-emerald-900 dark:text-emerald-200'
                }`}
              >
                {isWeeklyShortfall ? 'ขาดผลิตสะสม' : 'คงเหลือพร้อมขาย'}
              </span>
              <CuteChickenSprite variant={isWeeklyShortfall ? 'truck' : 'confirm'} size={34} active={isWeeklyShortfall} />
            </div>
            <p
              className={`font-mono text-[27px] font-bold mt-2 leading-none ${
                isWeeklyShortfall
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-emerald-900 dark:text-emerald-200'
              }`}
            >
              <AnimatedNumber value={totalRemainingPreorderSignedKg} />
              <span className="text-[13px] font-semibold ml-1.5 opacity-80">กก.</span>
            </p>
            <p className="font-label text-[12px] text-slate-700/80 dark:text-slate-200/80 mt-2">
              {deficitDays.length > 0 ? `มี ${deficitDays.length} วันยอดติดลบ` : `เผื่อสำรองไว้ ${safetyBufferPct}%`}
            </p>
          </SpotlightCard>

          <SpotlightCard
            onClick={() => setScreen('daily-surplus')}
            glowColor="rgba(245, 158, 11, 0.30)"
            className="glass-card-amber rounded-3xl p-5 h-full"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[13px] font-semibold text-amber-900 dark:text-amber-200">
                ของเหลือรอขาย
              </span>
              <CuteChickenSprite variant="surplus" size={34} />
            </div>
            <p className="font-mono text-[27px] font-bold text-slate-900 dark:text-white mt-2 leading-none">
              <AnimatedNumber value={totalSurplusRemainingKg} />
              <span className="text-[13px] font-semibold ml-1.5 text-amber-700 dark:text-amber-300">กก.</span>
            </p>
            <p className="font-label text-[12px] text-amber-900/80 dark:text-amber-200/80 mt-2">
              {state.surplusBids.length > 0
                ? `มี ${state.surplusBids.length} ข้อเสนอลูกค้า`
                : 'ยังไม่มีข้อเสนอใหม่'}
            </p>
          </SpotlightCard>

          <SpotlightCard
            onClick={handleOpenPendingQueue}
            glowColor="rgba(139, 92, 246, 0.30)"
            className="glass-card-violet rounded-3xl p-5 h-full"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[13px] font-semibold text-violet-900 dark:text-violet-200">
                ออเดอร์รอลงยอด
              </span>
              <CuteChickenSprite variant="queue" size={34} active={pendingOrdersCount > 0} />
            </div>
            <p className="font-mono text-[27px] font-bold text-slate-900 dark:text-white mt-2 leading-none">
              <AnimatedNumber value={pendingOrdersCount} />
              <span className="text-[13px] font-semibold ml-1.5 text-violet-700 dark:text-violet-300">รายการ</span>
            </p>
            <p className="font-label text-[12px] text-violet-900/80 dark:text-violet-200/80 mt-2 tabular-nums">
              รวม <AnimatedNumber value={pendingOrdersTotalKg} /> กก. · กดเปิดคิว
            </p>
          </SpotlightCard>
        </section>
      </StaggerItem>

      {/* TWO VIVID WORKFLOW BOARDS: Saturday (4 Steps) & Daily (3 Steps) */}
      <StaggerItem>
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch" aria-label="ขั้นตอนงานหลักและงานรายวัน">
          {/* LEFT: งานรายสัปดาห์ (เสาร์–อาทิตย์) */}
          <div className="glass-card-sky rounded-3xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-label text-[12px] font-bold text-sky-700 dark:text-sky-300">
                  ทำทุกวันเสาร์–อาทิตย์ · วางแผนทั้งสัปดาห์
                </p>
                <h2 className="font-display text-[21px] font-bold text-slate-900 dark:text-white leading-snug mt-0.5">
                  งานรายสัปดาห์ (4 ขั้นตอน)
                </h2>
              </div>
              <div className="w-13 h-13 rounded-2xl bg-white/75 dark:bg-sky-500/20 border border-sky-200/90 dark:border-sky-400/35 flex items-center justify-center shadow-sm shrink-0">
                <CuteChickenSprite variant="planning" size={40} active />
              </div>
            </div>

            <div className="flex flex-col gap-2 flex-1">
              {saturdaySteps.map((step) => (
                <motion.button
                  key={step.num}
                  type="button"
                  whileHover={{ x: 6, scale: 1.015 }}
                  whileTap={{ scale: 0.975 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  onClick={step.onClick}
                  className="group w-full p-3 rounded-2xl bg-white/70 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/12 border border-white/85 dark:border-white/12 flex items-center gap-3.5 text-left shadow-2xs transition-colors"
                >
                  <div className="w-11 h-11 rounded-2xl bg-sky-500/10 dark:bg-sky-400/15 flex items-center justify-center shrink-0">
                    <CuteChickenSprite variant={step.chicken} size={34} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-label text-[14.5px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                      {step.num}. {step.title}
                    </p>
                    <p className="font-body text-[12.5px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                      {step.desc}
                    </p>
                  </div>
                  <span className="text-sky-600 dark:text-sky-300 shrink-0">
                    <CuteIcon name="chevron" size={20} />
                  </span>
                </motion.button>
              ))}
            </div>
          </div>

          {/* RIGHT: งานรายวัน (ทำทุกวัน) */}
          <div className="glass-card-rose rounded-3xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-label text-[12px] font-bold text-rose-700 dark:text-rose-300">
                  ทำทุกวัน · เช็กคิวและปิดยอดเหลือ
                </p>
                <h2 className="font-display text-[21px] font-bold text-slate-900 dark:text-white leading-snug mt-0.5">
                  งานรายวัน (3 ขั้นตอน)
                </h2>
              </div>
              <div className="w-13 h-13 rounded-2xl bg-white/75 dark:bg-rose-500/20 border border-rose-200/90 dark:border-rose-400/35 flex items-center justify-center shadow-sm shrink-0">
                <CuteChickenSprite variant="truck" size={40} active />
              </div>
            </div>

            <div className="flex flex-col gap-2 flex-1">
              {dailySteps.map((step, idx) => (
                <motion.button
                  key={step.num}
                  type="button"
                  whileHover={{ x: 6, scale: 1.015 }}
                  whileTap={{ scale: 0.975 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  onClick={step.onClick}
                  className="group w-full p-3 rounded-2xl bg-white/70 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/12 border border-white/85 dark:border-white/12 flex items-center gap-3.5 text-left shadow-2xs transition-colors"
                >
                  <div className="w-11 h-11 rounded-2xl bg-rose-500/10 dark:bg-rose-400/15 flex items-center justify-center shrink-0">
                    <CuteChickenSprite variant={step.chicken} size={34} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-label text-[14.5px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                      {step.num}. {step.title}
                    </p>
                    <p
                      className={`font-body text-[12.5px] truncate mt-0.5 ${
                        idx === 1 ? adviceTextClass : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {step.desc}
                    </p>
                  </div>
                  <span className="text-rose-600 dark:text-rose-300 shrink-0">
                    <CuteIcon name="chevron" size={20} />
                  </span>
                </motion.button>
              ))}
            </div>

            <div className="pt-3 border-t border-rose-200/70 dark:border-white/12 text-[12.5px] text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span className="font-label flex items-center gap-1.5">
                <CuteChickenSprite variant="queue" size={22} />
                <span>
                  คิววัน{DAYS_SHORT[selectedSummaryDay]} ({formatSaleDayNumMonth(state.weekStartDate, selectedSummaryDay)}):{' '}
                  <strong className="font-mono tabular-nums">
                    {queueStats.internalPlanCount} คิว · {queueStats.actualCount} จริง
                    {queueStats.liveCatchCount > 0 ? ` · จับขน ${queueStats.liveCatchCount}` : ''}
                  </strong>
                </span>
              </span>
              <button
                type="button"
                onClick={() => openDailyControl('trucks')}
                className="font-label font-bold text-brand-red dark:text-rose-300 hover:underline whitespace-nowrap shrink-0"
              >
                ลงไก่เข้าจริง →
              </button>
            </div>
          </div>
        </section>
      </StaggerItem>

      {/* Alert Banner when any day has deficit */}
      {deficitDays.length > 0 && (
        <StaggerItem>
          <motion.button
            type="button"
            whileHover={{ y: -2, scale: 1.006 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => {
              setPreorderTab('audit');
              setScreen('preorder-hub');
            }}
            className="glass-shimmer glass-card-rose w-full text-left rounded-2xl px-5 py-3.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <CuteIcon name="warning" size={26} ambient />
              <p className="font-label text-[13.5px] font-bold text-rose-900 dark:text-rose-100 truncate">
                แจ้งเตือนยอดติดลบ:{' '}
                {deficitDays
                  .map(
                    (d) =>
                      `${formatSaleDayDate(state.weekStartDate, d.dayIndex)} (${d.deficitKg.toLocaleString()} กก.)`
                  )
                  .join(' · ')}
              </p>
            </div>
            <span className="px-3.5 py-1.5 rounded-xl cta-animated-gradient text-white font-label text-[12.5px] font-bold whitespace-nowrap shrink-0 shadow-sm">
              แก้ยอดเลย
            </span>
          </motion.button>
        </StaggerItem>
      )}

      {/* Main Content Grid */}
      <StaggerItem>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT (8 cols): Luminous Daily Summary + Bouncy Jewel 7-Weekday Selector */}
          <section className="xl:col-span-8 glass-card rounded-3xl overflow-hidden">
            <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/10">
              <div>
                <h2 className="font-display text-[19px] font-bold text-slate-900 dark:text-white">
                  เหลือขายจริง — {formatSaleDayDate(state.weekStartDate, selectedSummaryDay)}
                </h2>
                <p className="font-label text-[12.5px] text-slate-600 dark:text-slate-300">
                  คำนวณหลังหักศูนย์ &amp; ลูกค้าแล้ว · กันสำรองเผื่อไก่เข้าไม่ตรงแพลน {safetyBufferPct}%
                </p>
              </div>
              <motion.button
                type="button"
                whileHover={{ y: -2, scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setPreorderTab('reserve');
                  setPreorderReserveMode('single');
                  setScreen('preorder-hub');
                }}
                className="cta-animated-gradient h-10 px-4 rounded-2xl text-white font-label text-[13px] font-bold whitespace-nowrap shrink-0 shadow-[0_10px_24px_-8px_rgba(225,29,72,0.72)]"
              >
                หยอดลูกค้าวันนี้ →
              </motion.button>
            </div>

            {/* GORGEOUS GLOSSY BOUNCY 7-WEEKDAY BUTTONS */}
            <div
              className="p-3.5 grid grid-cols-7 gap-2 border-b border-slate-200/70 dark:border-white/10 bg-white/35 dark:bg-white/[0.02]"
              role="group"
              aria-label="เลือกวันขาย"
            >
              {SALE_DAY_ORDER.map((idx) => {
                const dInfo = getSaleDayInfo(idx);
                return (
                  <JewelWeekdayButton
                    key={idx}
                    dayIndex={idx}
                    label={DAYS_SHORT[idx]}
                    dateText={formatSaleDayNumMonth(state.weekStartDate, idx)}
                    subText={
                      dInfo.isSaleDayClosed
                        ? 'หยุด'
                        : dInfo.hasDeficit
                          ? 'ขาด!'
                          : dInfo.totalReservedKg.toLocaleString()
                    }
                    isSelected={selectedSummaryDay === idx}
                    isClosed={dInfo.isSaleDayClosed}
                    onClick={() => setSelectedSummaryDay(idx)}
                  />
                );
              })}
            </div>

            {/* Product Cards with Smooth Day Transition & Progress Gauges */}
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedSummaryDay}
                initial={{ opacity: 0, y: 14, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.985 }}
                transition={{ duration: 0.25, ease: EASE_SETTLE }}
                className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"
              >
                {daySummary.rows.map((row, idx) => {
                  const isDeficit = row.currACumulativeKg < 0 || row.currBCumulativeKg < 0;
                  const bufferKg = Math.round(Math.max(0, row.netSupplyKg) * (safetyBufferPct / 100));
                  const endRemainingKg = row.currBCumulativeKg;
                  const safeToSellKg = endRemainingKg - bufferKg;
                  const isTight = !isDeficit && safetyBufferPct > 0 && safeToSellKg < 0;
                  const totalAvail = Math.max(1, row.netSupplyKg + Math.max(0, row.prevCarryoverKg));
                  const ratio = isDeficit ? 1 : Math.max(0, Math.min(1, endRemainingKg / totalAvail));

                  return (
                    <motion.div
                      key={row.product}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.04, duration: 0.3, ease: EASE_SETTLE }}
                      whileHover={{ y: -3, scale: 1.02 }}
                      className={`rounded-2xl p-4 flex flex-col gap-2.5 transition-shadow ${
                        isDeficit
                          ? 'glass-card-rose'
                          : isTight
                            ? 'glass-card-amber'
                            : 'bg-white/75 dark:bg-white/[0.06] border border-white/85 dark:border-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-[15.5px] font-bold text-slate-900 dark:text-white truncate">
                          {row.product}
                        </span>
                        <span
                          className={`font-label text-[12px] font-bold whitespace-nowrap flex items-center gap-1 ${
                            isDeficit
                              ? 'text-rose-600 dark:text-rose-300'
                              : isTight
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          <CuteIcon name={isDeficit ? 'warning' : isTight ? 'sparkles' : 'check'} size={16} />
                          <span>{isDeficit ? 'ขาดแล้ว' : isTight ? 'แตะสำรอง' : 'พอขาย'}</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[12.5px] tabular-nums">
                        <div>
                          <span className="block text-slate-500 dark:text-slate-400">กะ A เหลือ</span>
                          <span
                            className={`font-mono text-[15px] font-bold ${
                              row.currACumulativeKg < 0
                                ? 'text-rose-600 dark:text-rose-300'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            <AnimatedNumber value={row.currACumulativeKg} suffix=" กก." />
                          </span>
                        </div>
                        <div>
                          <span className="block text-slate-500 dark:text-slate-400">กะ B เหลือ</span>
                          <span
                            className={`font-mono text-[15px] font-bold ${
                              row.currBCumulativeKg < 0
                                ? 'text-rose-600 dark:text-rose-300'
                                : 'text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            <AnimatedNumber value={row.currBCumulativeKg} suffix=" กก." />
                          </span>
                        </div>
                      </div>

                      <AnimatedProgressBar
                        ratio={ratio}
                        barClassName={
                          isDeficit
                            ? 'bg-gradient-to-r from-rose-500 to-pink-500'
                            : isTight
                              ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                              : 'bg-gradient-to-r from-emerald-400 to-teal-500'
                        }
                      />

                      {safetyBufferPct > 0 && (
                        <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
                          <span className="text-slate-600 dark:text-slate-300">
                            กันสำรอง {bufferKg.toLocaleString()} กก.
                          </span>
                          <span
                            className={`font-mono font-bold ${
                              safeToSellKg < 0
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            ขายปลอดภัย {Math.max(0, safeToSellKg).toLocaleString()}
                          </span>
                        </div>
                      )}

                      <p className="font-mono text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                        สุทธิ {row.netSupplyKg.toLocaleString()} · จอง {row.reservedKg.toLocaleString()}
                        {row.prevCarryoverKg > 0 ? ` · ทบ +${row.prevCarryoverKg.toLocaleString()}` : ''}
                      </p>
                    </motion.div>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </section>

          {/* RIGHT (4 cols): Pending Alert & Playful Glass Shortcuts */}
          <aside className="xl:col-span-4 flex flex-col gap-4">
            {pendingOrdersCount > 0 && topPending && (
              <motion.button
                type="button"
                whileHover={{ y: -3, scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleOpenPendingQueue}
                className="glass-shimmer cta-animated-gradient text-left rounded-3xl p-5 text-white shadow-[0_16px_38px_-12px_rgba(225,29,72,0.72)] flex items-center justify-between gap-3"
              >
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="font-label text-[12px] font-semibold text-white/90">
                    ออเดอร์ด่วนรอลงยอด ({pendingOrdersCount} รายการ)
                  </span>
                  <p className="font-display text-[19px] font-bold truncate">
                    ลงให้ {topPending.order.customer} ก่อน
                  </p>
                  <p className="font-mono text-[13px] text-white/90 tabular-nums">
                    {topPending.totalKg.toLocaleString()} กก. · กดเปิดคิว →
                  </p>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-white/25 backdrop-blur-sm flex items-center justify-center shrink-0">
                  <CuteIcon name="inbox" size={28} ambient />
                </div>
              </motion.button>
            )}

            <section className="glass-card rounded-3xl p-4 flex flex-col gap-2">
              <h3 className="font-display text-[16.5px] font-bold text-slate-900 dark:text-white px-2 pt-1 pb-1">
                ทางลัดที่ใช้บ่อย
              </h3>
              {[
                {
                  key: 's-table',
                  title: 'ตารางคอมพ์ 14 กะ',
                  desc: 'เปิดดูทั้งสัปดาห์แบบตารางกว้าง',
                  chicken: 'table' as ChickenVariant,
                  onClick: () => setScreen('preorder-desktop'),
                },
                {
                  key: 's-extra',
                  title: '5 ช่องทาง / ตัดแต่งเสริม',
                  desc: 'ตารางจ่ายโรงงาน 13 SKU และสูตรตัดแต่ง',
                  chicken: 'extra' as ChickenVariant,
                  onClick: () => openDailyControl('dispatch'),
                },
                {
                  key: 's-confirm',
                  title: 'สรุปคอนเฟิร์มลูกค้า',
                  desc: 'ส่งข้อความยืนยันยอดและราคา',
                  chicken: 'confirm' as ChickenVariant,
                  onClick: () => setScreen('customer-confirm'),
                },
                {
                  key: 's-settings',
                  title: 'ตั้งค่าสินค้า & ส่วนลด',
                  desc: 'แก้ราคาประกาศ ส่วนลด และเชื่อมทีม',
                  chicken: 'settings' as ChickenVariant,
                  onClick: () => setScreen('settings'),
                },
              ].map((link) => (
                <motion.button
                  key={link.key}
                  type="button"
                  whileHover={{ x: 6, scale: 1.015 }}
                  whileTap={{ scale: 0.975 }}
                  onClick={link.onClick}
                  className="group w-full p-3 rounded-2xl hover:bg-white/80 dark:hover:bg-white/10 flex items-center gap-3 text-left transition-colors"
                >
                  <div className="glass-control w-11 h-11 rounded-2xl flex items-center justify-center shrink-0">
                    <CuteChickenSprite variant={link.chicken} size={32} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-label text-[14px] font-bold text-slate-900 dark:text-white truncate">
                      {link.title}
                    </p>
                    <p className="font-body text-[12px] text-slate-500 dark:text-slate-400 truncate">
                      {link.desc}
                    </p>
                  </div>
                  <span className="text-slate-400 group-hover:text-brand-red dark:group-hover:text-rose-300 shrink-0">
                    <CuteIcon name="chevron" size={20} />
                  </span>
                </motion.button>
              ))}
            </section>
          </aside>
        </div>
      </StaggerItem>
    </StaggerGroup>
  );
};
