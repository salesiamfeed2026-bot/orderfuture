import React, { useMemo, useState } from 'react';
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
import {
  evaluateActualVsPlan,
  evaluatePlanTrust,
  readPlanningTrustRules,
  readProductCategories,
} from '../utils/planningOpsConfig';
import { getLineConfirmStep, readLineChecklistMap } from '../utils/customerOpsStore';
import { getWeekdayColor } from '../utils/weekdayColors';
import { CuteChickenSprite, type ChickenVariant } from './CuteChickenSprite';
import {
  AnimatedNumber,
  AnimatedProgressBar,
  CruisingTruckStrip,
  JewelWeekdayButton,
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

const STEP_ROW_STYLES = [
  {
    card: 'bg-gradient-to-r from-amber-100/90 via-yellow-50/80 to-orange-100/80 border-amber-300/90 dark:from-amber-900/55 dark:via-yellow-900/40 dark:to-orange-950/50 dark:border-amber-400/50',
    iconWrap: 'bg-gradient-to-br from-amber-300 to-orange-300 border-white',
    btn: 'cta-amber-gradient text-white',
    titleColor: 'text-amber-950 dark:text-amber-100',
  },
  {
    card: 'bg-gradient-to-r from-emerald-100/90 via-green-50/80 to-teal-100/80 border-emerald-300/90 dark:from-emerald-900/55 dark:via-green-900/40 dark:to-teal-950/50 dark:border-emerald-400/50',
    iconWrap: 'bg-gradient-to-br from-emerald-300 to-teal-300 border-white',
    btn: 'cta-emerald-gradient text-white',
    titleColor: 'text-emerald-950 dark:text-emerald-100',
  },
  {
    card: 'bg-gradient-to-r from-sky-100/90 via-cyan-50/80 to-blue-100/80 border-sky-300/90 dark:from-sky-900/55 dark:via-cyan-900/40 dark:to-blue-950/50 dark:border-sky-400/50',
    iconWrap: 'bg-gradient-to-br from-sky-300 to-cyan-300 border-white',
    btn: 'cta-sky-gradient text-white',
    titleColor: 'text-sky-950 dark:text-sky-100',
  },
  {
    card: 'bg-gradient-to-r from-pink-100/90 via-rose-50/80 to-orange-100/80 border-pink-300/90 dark:from-pink-900/55 dark:via-rose-900/40 dark:to-orange-950/50 dark:border-pink-400/50',
    iconWrap: 'bg-gradient-to-br from-pink-300 to-rose-300 border-white',
    btn: 'bg-gradient-to-r from-pink-500 via-rose-500 to-orange-400 shadow-[0_10px_24px_-6px_rgba(236,72,153,0.65)] text-white',
    titleColor: 'text-pink-950 dark:text-pink-100',
  },
];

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
    totalChannelsDeductedKg,
    totalReservedKg,
    totalRemainingPreorderSignedKg,
    totalSurplusRemainingKg,
    pendingOrdersCount,
    pendingOrdersTotalKg,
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
  const selectedDayColor = getWeekdayColor(selectedSummaryDay);
  const todayColor = getWeekdayColor(todayIdx);

  const daySummary = useMemo(
    () => getSaleDayInfo(selectedSummaryDay),
    [getSaleDayInfo, selectedSummaryDay]
  );

  const selectedDayIso = useMemo(
    () => addDaysIso(state.weekStartDate, selectedSummaryDay),
    [state.weekStartDate, selectedSummaryDay]
  );
  const selectedDailyPlan = useMemo(() => getPlan(selectedDayIso), [getPlan, selectedDayIso]);

  const chickenStatus = useMemo(() => {
    const internalTrucks = selectedDailyPlan.plannedTrucks.filter((t) => !t.isExternalContract);
    const queueBirds = internalTrucks.reduce((s, t) => s + (Number(t.birds) || 0), 0);
    const queueWeightKg = internalTrucks.reduce(
      (s, t) => s + (Number(t.birds) || 0) * (Number(t.avgWeightKg) || 0),
      0
    );
    const queueAvgKg = queueBirds > 0 ? queueWeightKg / queueBirds : 0;

    const sumBasis = (inp: typeof selectedDailyPlan.planning.A) => {
      const pairs: [number, number][] = [
        [Number(inp.broilerBirds) || 0, Number(inp.broilerAvgKg) || 0],
        [Number(inp.caponBirds) || 0, Number(inp.caponAvgKg) || 0],
        [Number(inp.roastBirds) || 0, Number(inp.roastAvgKg) || 0],
        [Number(inp.inloonBirds) || 0, Number(inp.inloonAvgKg) || 0],
      ];
      const birds = pairs.reduce((s, [b]) => s + b, 0);
      const liveKg = pairs.reduce((s, [b, w]) => s + b * w, 0);
      return { birds, liveKg };
    };
    const bA = sumBasis(selectedDailyPlan.planning.A);
    const bB = sumBasis(selectedDailyPlan.planning.B);
    const basisBirds = bA.birds + bB.birds;
    const basisLiveKg = bA.liveKg + bB.liveKg;
    const basisAvgKg = basisBirds > 0 ? basisLiveKg / basisBirds : 0;

    const actualBirds = selectedDailyPlan.actualTrucks.reduce(
      (s, t) => s + (Number(t.birds) || 0),
      0
    );
    const actualWeightKg = selectedDailyPlan.actualTrucks.reduce(
      (s, t) => s + (Number(t.birds) || 0) * (Number(t.avgWeightKg) || 0),
      0
    );

    const trustRules = readPlanningTrustRules();
    const categories = readProductCategories();
    const planTrust = evaluatePlanTrust(queueBirds, queueAvgKg, basisBirds, basisAvgKg, trustRules);
    const targetBirds = basisBirds > 0 ? basisBirds : queueBirds;
    const targetWeightKg = basisLiveKg > 0 ? basisLiveKg : queueWeightKg;
    const actualVsPlan = evaluateActualVsPlan(
      actualBirds,
      actualWeightKg,
      targetBirds,
      targetWeightKg,
      categories,
      trustRules
    );

    return { planTrust, actualVsPlan };
  }, [selectedDailyPlan]);

  const deficitDays = useMemo(() => {
    const list: { dayIndex: number; deficitKg: number }[] = [];
    for (let d = 0; d < 7; d++) {
      const info = getSaleDayInfo(d);
      if (info.hasDeficit || info.totalSignedRemainingKg < 0) {
        const sumDeficit = info.rows.reduce(
          (acc, r) => (r.signedRemainingKg < 0 ? acc + r.signedRemainingKg : acc),
          0
        );
        list.push({ dayIndex: d, deficitKg: sumDeficit });
      }
    }
    return list;
  }, [getSaleDayInfo]);

  const isWeeklyShortfall = totalRemainingPreorderSignedKg < 0;
  const avp = chickenStatus.actualVsPlan;
  const trust = chickenStatus.planTrust;

  const lineChecklistStats = useMemo(() => {
    const names = new Set<string>();
    state.reservations.forEach((r) => {
      if (r.status === 'ยกเลิก') return;
      const clean = r.customer.trim();
      if (clean) names.add(clean);
    });
    const checklistMap = readLineChecklistMap();
    let done = 0;
    names.forEach((name) => {
      const step = getLineConfirmStep(state.weekStartDate, name, checklistMap);
      if (step === 'sent' || step === 'confirmed') done += 1;
    });
    return { total: names.size, done, pending: Math.max(0, names.size - done) };
  }, [state.reservations, state.weekStartDate]);

  const workflowSteps = useMemo(() => {
    const hasBasis =
      selectedDailyPlan.planning.A.broilerBirds > 0 ||
      selectedDailyPlan.planning.A.caponBirds > 0 ||
      selectedDailyPlan.planning.B.broilerBirds > 0 ||
      selectedDailyPlan.planning.B.caponBirds > 0;
    const hasQueue = selectedDailyPlan.plannedTrucks.length > 0;
    const hasActual = selectedDailyPlan.actualTrucks.length > 0;

    const step1Status: 'done' | 'warning' | 'pending' =
      trust.tone === 'mismatch' || avp.tone === 'short'
        ? 'warning'
        : hasBasis && (hasQueue || hasActual)
          ? 'done'
          : 'pending';
    const step1Summary = !hasBasis
      ? 'ยังไม่กรอกตัวตั้งต้นแพลนนิ่ง'
      : !hasQueue
        ? 'รอลงคิวรถ กะ A/B เทียบแพลน'
        : trust.tone === 'mismatch'
          ? `แพลนนิ่งคลาดเคลื่อน: ${trust.shortLabel}`
          : hasActual
            ? `ลงรถจริง ${selectedDailyPlan.actualTrucks.length} คัน · ${avp.headline}`
            : `แพลนนิ่ง ${trust.shortLabel} · รอลงรถจริง`;

    const hasProd = totalWeeklyProductionKg > 0;
    const hasDeduct = totalChannelsDeductedKg > 0;
    const hasRes = totalReservedKg > 0 || state.reservations.length > 0;
    const step2TargetTab = !hasProd
      ? ('prod' as const)
      : !hasDeduct
        ? ('deduct' as const)
        : deficitDays.length > 0
          ? ('audit' as const)
          : ('reserve' as const);
    const step2Status: 'done' | 'warning' | 'pending' =
      deficitDays.length > 0
        ? 'warning'
        : hasProd && hasRes && pendingOrdersCount === 0
          ? 'done'
          : 'pending';
    const step2Summary = !hasProd
      ? 'ยังไม่กรอกยอดผลิตหลังหักศูนย์ฯ'
      : !hasDeduct
        ? `ลงยอดแล้ว ${totalWeeklyProductionKg.toLocaleString()} กก. · ขั้นต่อไป: หัก 5 ช่องทาง`
        : deficitDays.length > 0
          ? `มียอดขาด ${deficitDays.length} วัน · ต้องตรวจ/ย้ายก่อนปิดรอบ`
          : pendingOrdersCount > 0
            ? `มีออร์เดอร์รอลง ${pendingOrdersCount} รายการ (${pendingOrdersTotalKg.toLocaleString()} กก.)`
            : `จองแล้ว ${totalReservedKg.toLocaleString()} กก. · เหลือรับได้ ${Math.max(0, totalRemainingPreorderSignedKg).toLocaleString()} กก.`;

    const step3Status: 'done' | 'warning' | 'pending' =
      lineChecklistStats.total > 0 && lineChecklistStats.pending === 0 ? 'done' : 'pending';
    const step3Summary =
      lineChecklistStats.total === 0
        ? 'ยังไม่มีรายการจองลูกค้าในสัปดาห์นี้'
        : lineChecklistStats.pending === 0
          ? `ส่งสรุป/ยืนยันครบทั้ง ${lineChecklistStats.total} รายแล้ว`
          : `ส่งแล้ว ${lineChecklistStats.done}/${lineChecklistStats.total} ราย · รอส่งอีก ${lineChecklistStats.pending} ราย`;

    const step4Status: 'done' | 'warning' | 'pending' =
      totalSurplusRemainingKg <= 0 ? 'done' : 'pending';
    const step4Summary =
      totalSurplusRemainingKg <= 0
        ? state.surplusLots.length > 0
          ? 'เคลียร์ของเหลือหมดแล้ว'
          : 'ยังไม่มีของเหลือค้างขาย'
        : `เหลือรอขาย ${totalSurplusRemainingKg.toLocaleString()} กก. · ${state.surplusBids.length} ข้อเสนอลูกค้า`;

    return [
      {
        num: 1,
        title: 'คิวรถ & แพลนนิ่ง',
        chicken: 'truck' as ChickenVariant,
        summary: step1Summary,
        cta: !hasBasis ? 'กรอกแพลนนิ่ง' : !hasQueue ? 'ลงคิวรถ A/B' : 'ดูข้อมูลคิวรถ',
        status: step1Status,
        onClick: () => openDailyControl(!hasBasis ? 'planning' : !hasQueue ? 'queue' : 'trucks'),
      },
      {
        num: 2,
        title: 'วางยอด & รับจอง',
        chicken: 'preorder' as ChickenVariant,
        summary: step2Summary,
        cta: !hasProd
          ? 'กรอกยอดผลิต'
          : !hasDeduct
            ? 'หัก 5 ช่องทาง'
            : deficitDays.length > 0
              ? 'ตรวจยอดขาด'
              : 'ลงยอดจอง',
        status: step2Status,
        onClick: () => {
          setPreorderTab(step2TargetTab);
          if (step2TargetTab === 'reserve' && pendingOrdersCount > 0) {
            setPreorderReserveMode('queue');
          }
          setScreen('preorder-hub');
        },
      },
      {
        num: 3,
        title: 'สรุปลูกค้า (LINE)',
        chicken: 'confirm' as ChickenVariant,
        summary: step3Summary,
        cta: 'เปิดสรุป LINE',
        status: step3Status,
        onClick: () => setScreen('customer-confirm'),
      },
      {
        num: 4,
        title: 'ขายของเหลือ',
        chicken: 'surplus' as ChickenVariant,
        summary: step4Summary,
        cta: totalSurplusRemainingKg > 0 ? 'จัดการของเหลือ' : 'เปิดหน้าของเหลือ',
        status: step4Status,
        onClick: () => setScreen('daily-surplus'),
      },
    ];
  }, [
    selectedDailyPlan,
    trust,
    avp,
    totalWeeklyProductionKg,
    totalChannelsDeductedKg,
    totalReservedKg,
    totalRemainingPreorderSignedKg,
    state.reservations.length,
    state.surplusLots.length,
    state.surplusBids.length,
    deficitDays.length,
    pendingOrdersCount,
    pendingOrdersTotalKg,
    lineChecklistStats,
    totalSurplusRemainingKg,
    openDailyControl,
    setPreorderTab,
    setPreorderReserveMode,
    setScreen,
  ]);

  const doneStepsCount = workflowSteps.filter((s) => s.status === 'done').length;
  const recommendedStepNum = useMemo(() => {
    const firstWarning = workflowSteps.find((s) => s.status === 'warning');
    if (firstWarning) return firstWarning.num;
    const firstPending = workflowSteps.find((s) => s.status === 'pending');
    return firstPending ? firstPending.num : null;
  }, [workflowSteps]);

  const heroChicken: ChickenVariant =
    avp.tone === 'ok'
      ? 'confirm'
      : avp.tone === 'short'
        ? 'truck'
        : avp.tone === 'over'
          ? 'preorder'
          : 'home';

  const statusBadgeClass = {
    waiting: 'bg-white/80 text-slate-800 border-white',
    ok: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white border-emerald-200',
    close: 'bg-gradient-to-r from-amber-400 to-orange-500 text-white border-amber-200',
    short: 'bg-gradient-to-r from-rose-500 to-red-600 text-white border-rose-200',
    over: 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white border-sky-200',
  }[avp.tone];

  const hasCutDiff = avp.diffWeightKg !== 0 && avp.tone !== 'waiting';

  return (
    <StaggerGroup className="w-full max-w-[1320px] mx-auto px-4 md:px-7 py-5 md:py-6 flex flex-col gap-5">
      {/* 1. Super-Vivid Rainbow Glass Header */}
      <StaggerItem>
        <header className="relative overflow-hidden glass-panel rounded-3xl border-2 border-white/90 dark:border-white/25">
          <div className="h-1.5 w-full cta-rainbow-gradient" />
          <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-14 h-14 rounded-2xl cta-rainbow-gradient p-[2.5px] shadow-lg shrink-0">
                <span className="w-full h-full rounded-[13px] bg-gradient-to-br from-yellow-200 via-amber-100 to-rose-200 flex items-center justify-center">
                  <CuteChickenSprite variant="home" size={42} active />
                </span>
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-[26px] md:text-[28px] font-bold tracking-tight bg-gradient-to-r from-rose-600 via-fuchsia-600 to-amber-500 dark:from-amber-200 dark:via-pink-300 dark:to-sky-300 bg-clip-text text-transparent leading-tight">
                    วันนี้
                  </h1>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border font-label text-[12px] font-bold ${todayColor.badgeClass}`}
                  >
                    สีประจำวัน: {todayColor.dayName} ({todayColor.colorNameTh})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1 text-[13px] text-slate-700 dark:text-slate-200 font-body font-medium">
                  <span>{todayLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    สัปดาห์ อา. {formatThaiDayDate(state.weekStartDate, 0)} – ส.{' '}
                    {formatSaleDayDate(state.weekStartDate, 6)}
                  </span>
                  <span aria-hidden="true">·</span>
                  {state.weekStartDate !== thisWeekSundayIso ? (
                    <button
                      type="button"
                      onClick={() => {
                        setWeekStartDate(thisWeekSundayIso);
                        setSelectedSummaryDay(getDayOfWeekOf(todayIso));
                        showToast(`สลับมาดูสัปดาห์นี้ (${formatFullThaiDate(todayIso)}) แล้ว`);
                      }}
                      className="px-2.5 py-0.5 rounded-full bg-rose-500 text-white font-label text-[12px] font-bold shadow-xs cursor-pointer hover:scale-105 transition-transform"
                    >
                      กลับสัปดาห์นี้
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setWeekStartDate(shiftWeekStartDate(thisWeekSundayIso, 1));
                        showToast('สลับไปดูรอบสัปดาห์หน้าแล้ว');
                      }}
                      className="px-2.5 py-0.5 rounded-full cta-sky-gradient text-white font-label text-[12px] font-bold cursor-pointer hover:scale-105 transition-transform"
                    >
                      ดูสัปดาห์หน้า →
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Sale CTA + Jewel Safety Buffer Segmented Control */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event('sf-open-quick-sale'))}
                className="h-10 px-4 rounded-2xl cta-emerald-gradient text-white font-display text-[13.5px] font-extrabold flex items-center gap-1.5 shadow-md hover:scale-[1.04] active:scale-[0.97] transition-transform cursor-pointer whitespace-nowrap border border-white/70"
              >
                <span>ขายด่วน → ส่งรูป LINE</span>
              </button>
              <div className="flex items-center gap-2">
                <span className="font-label text-[12.5px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  กันสำรอง
                </span>
                <div
                  className="flex items-center p-1 rounded-2xl glass-control"
                  role="group"
                  aria-label="เปอร์เซ็นต์กันสำรอง"
                >
                  {BUFFER_OPTIONS.map((pct) => {
                    const active = safetyBufferPct === pct;
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleSetBuffer(pct)}
                        className={`h-7 px-2.5 rounded-xl font-mono text-[12px] font-bold tabular-nums whitespace-nowrap cursor-pointer transition-all ${
                          active
                            ? 'cta-animated-gradient text-white shadow-sm scale-105'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
                        }`}
                      >
                        {pct}%
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </header>
      </StaggerItem>

      {/* Auth Error */}
      {authError && (
        <StaggerItem>
          <section
            role="alert"
            className="rounded-2xl glass-card-rose px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <p className="font-body text-[13px] font-semibold text-rose-900 dark:text-rose-100">
              {authError}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSigningInGoogle}
                onClick={() => void signInWithGoogle()}
                className="h-8 px-3 rounded-xl bg-rose-600 text-white font-label text-[12px] font-bold cursor-pointer"
              >
                ลองใหม่
              </button>
              <button
                type="button"
                onClick={clearAuthError}
                className="h-8 px-3 rounded-xl glass-control font-label text-[12px] font-bold cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </section>
        </StaggerItem>
      )}

      {/* 2. Dynamic Per-Day Color Hero Card (Shifts color with selected Thai weekday!) */}
      <StaggerItem>
        <section
          className={`rounded-3xl glass-shimmer border-2 backdrop-blur-xl p-5 md:p-6 shadow-lg flex flex-col gap-3 transition-all duration-300 ${selectedDayColor.dayHeroClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <span className="hidden sm:flex w-16 h-16 rounded-2xl bg-white/85 dark:bg-white/15 border-2 border-white shadow-md items-center justify-center shrink-0">
                <CuteChickenSprite variant={heroChicken} size={52} active />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-label">
                  <span
                    className={`px-2.5 py-0.5 rounded-full border font-bold ${selectedDayColor.badgeClass}`}
                  >
                    วัน{DAYS_SHORT[selectedSummaryDay]} (
                    {formatSaleDayNumMonth(state.weekStartDate, selectedSummaryDay)}) · สี
                    {selectedDayColor.colorNameTh}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full border font-bold ${statusBadgeClass}`}>
                    {avp.tone === 'waiting' ? 'รอข้อมูลรถจริง' : avp.tone === 'ok' ? 'ตรงแพลน' : avp.tone === 'short' ? 'ขาดจากแพลน' : avp.tone === 'over' ? 'เกินแพลน' : 'ใกล้เคียงแพลน'}
                  </span>
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    แพลนนิ่ง: {trust.shortLabel}
                  </span>
                </div>
                <h2 className="font-display text-[22px] md:text-[25px] font-bold tracking-tight text-slate-900 dark:text-white mt-1.5 leading-snug">
                  {avp.headline}
                </h2>
                <p className="font-body text-[13.5px] text-slate-700 dark:text-slate-200 mt-0.5">
                  {avp.detail}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!user && (
                <button
                  type="button"
                  disabled={isSigningInGoogle}
                  onClick={() => void signInWithGoogle()}
                  className="h-10 px-4 rounded-xl cta-sky-gradient text-white font-label text-[13px] font-bold whitespace-nowrap cursor-pointer transition-transform hover:scale-[1.04]"
                >
                  ซิงก์ Google
                </button>
              )}
              <button
                type="button"
                onClick={() => openDailyControl('queue')}
                className="h-10 px-5 rounded-xl cta-animated-gradient jewel-selected-shine text-white font-label text-[13.5px] font-bold whitespace-nowrap cursor-pointer transition-transform hover:scale-[1.05] active:scale-[0.96]"
              >
                ดูข้อมูลคิวรถ →
              </button>
            </div>
          </div>

          {hasCutDiff && (
            <div className="pt-3 border-t border-black/10 dark:border-white/15 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] font-mono tabular-nums">
              <span className="font-label font-bold">ประมาณการผลกระทบตาม % แพลนนิ่ง:</span>
              {avp.estimatedCutDiffs.map((c) => (
                <span key={c.key}>
                  <span className="font-label font-semibold">{c.name}</span>{' '}
                  <strong
                    className={
                      c.diffKg < 0
                        ? 'text-rose-700 dark:text-rose-300'
                        : c.diffKg > 0
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : ''
                    }
                  >
                    {c.diffKg > 0 ? '+' : ''}
                    {c.diffKg.toLocaleString()} กก.
                  </strong>
                </span>
              ))}
            </div>
          )}
        </section>
      </StaggerItem>

      {/* Cute Live Cruising Poultry Truck Strip */}
      <StaggerItem>
        <CruisingTruckStrip onOpenDaily={() => openDailyControl('trucks')} />
      </StaggerItem>

      {/* 3. Four SUPER-VIVID Saturated Jewel Gradient KPI Cards */}
      <StaggerItem>
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-3xl glass-shimmer p-4 flex flex-col gap-1.5 text-white bg-gradient-to-br from-sky-500 via-cyan-500 to-blue-600 border-2 border-white/80 shadow-[0_16px_34px_-10px_rgba(2,132,199,0.7)] transition-transform hover:-translate-y-1 hover:scale-[1.02]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[12.5px] font-bold text-white/95">
                ยอดหลังหักศูนย์ฯ
              </span>
              <span className="w-9 h-9 rounded-xl bg-white/25 border border-white/50 flex items-center justify-center">
                <CuteChickenSprite variant="planning" size={26} active />
              </span>
            </div>
            <p className="font-mono text-[26px] md:text-[28px] font-bold tabular-nums leading-tight drop-shadow-xs">
              <AnimatedNumber value={totalWeeklyProductionKg} />
              <span className="font-body text-[13px] font-semibold opacity-90 ml-1">กก.</span>
            </p>
          </div>

          <div
            className={`rounded-3xl glass-shimmer p-4 flex flex-col gap-1.5 text-white border-2 border-white/80 transition-transform hover:-translate-y-1 hover:scale-[1.02] ${
              isWeeklyShortfall
                ? 'bg-gradient-to-br from-rose-500 via-red-500 to-pink-600 shadow-[0_16px_34px_-10px_rgba(225,29,72,0.72)]'
                : 'bg-gradient-to-br from-emerald-500 via-green-500 to-teal-600 shadow-[0_16px_34px_-10px_rgba(5,150,105,0.7)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[12.5px] font-bold text-white/95">
                {isWeeklyShortfall ? 'ขาดสะสมทั้งสัปดาห์' : 'คงเหลือพร้อมรับจอง'}
              </span>
              <span className="w-9 h-9 rounded-xl bg-white/25 border border-white/50 flex items-center justify-center">
                <CuteChickenSprite variant={isWeeklyShortfall ? 'truck' : 'confirm'} size={26} active />
              </span>
            </div>
            <p className="font-mono text-[26px] md:text-[28px] font-bold tabular-nums leading-tight drop-shadow-xs">
              <AnimatedNumber value={totalRemainingPreorderSignedKg} />
              <span className="font-body text-[13px] font-semibold opacity-90 ml-1">กก.</span>
            </p>
            {deficitDays.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPreorderTab('audit');
                  setScreen('preorder-hub');
                }}
                className="self-start px-2 py-0.5 rounded-full bg-white/25 hover:bg-white/35 font-label text-[11.5px] font-bold text-white cursor-pointer"
              >
                มี {deficitDays.length} วันติดลบ (กดตรวจ) →
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setScreen('daily-surplus')}
            className="rounded-3xl glass-shimmer p-4 flex flex-col gap-1.5 text-left text-white bg-gradient-to-br from-orange-400 via-amber-500 to-yellow-500 border-2 border-white/80 shadow-[0_16px_34px_-10px_rgba(245,158,11,0.7)] cursor-pointer transition-transform hover:-translate-y-1 hover:scale-[1.02]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[12.5px] font-bold text-white/95">
                ของเหลือรอขาย
              </span>
              <span className="w-9 h-9 rounded-xl bg-white/25 border border-white/50 flex items-center justify-center">
                <CuteChickenSprite variant="surplus" size={26} active />
              </span>
            </div>
            <p className="font-mono text-[26px] md:text-[28px] font-bold tabular-nums leading-tight drop-shadow-xs">
              <AnimatedNumber value={totalSurplusRemainingKg} />
              <span className="font-body text-[13px] font-semibold opacity-90 ml-1">กก.</span>
            </p>
            <span className="font-label text-[12px] font-bold text-white/90">
              {state.surplusBids.length > 0
                ? `มี ${state.surplusBids.length} ข้อเสนอ →`
                : 'เปิดหน้าขายของเหลือ →'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPreorderTab('reserve');
              setPreorderReserveMode('queue');
              setScreen('preorder-hub');
            }}
            className="rounded-3xl glass-shimmer p-4 flex flex-col gap-1.5 text-left text-white bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 border-2 border-white/80 shadow-[0_16px_34px_-10px_rgba(139,92,246,0.72)] cursor-pointer transition-transform hover:-translate-y-1 hover:scale-[1.02]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[12.5px] font-bold text-white/95">
                ออร์เดอร์รอลงยอด
              </span>
              <span className="w-9 h-9 rounded-xl bg-white/25 border border-white/50 flex items-center justify-center">
                <CuteChickenSprite variant="queue" size={26} active />
              </span>
            </div>
            <p className="font-mono text-[26px] md:text-[28px] font-bold tabular-nums leading-tight drop-shadow-xs">
              <AnimatedNumber value={pendingOrdersCount} />
              <span className="font-body text-[13px] font-semibold opacity-90 ml-1">รายการ</span>
            </p>
            <span className="font-mono text-[12px] font-bold tabular-nums text-white/90">
              รวม {pendingOrdersTotalKg.toLocaleString()} กก. →
            </span>
          </button>
        </section>
      </StaggerItem>

      {/* 4. Super-Colorful Guided 1 -> 4 Workflow Checklist */}
      <StaggerItem>
        <section className="rounded-3xl glass-panel border-2 border-white/90 dark:border-white/25 overflow-hidden">
          <div className="px-5 py-4 border-b border-white/60 dark:border-white/15 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-[18px] font-bold bg-gradient-to-r from-rose-600 via-violet-600 to-sky-600 dark:from-amber-200 dark:via-pink-300 dark:to-sky-300 bg-clip-text text-transparent">
                  ลำดับงานวันนี้ (ทำทีละขั้นตอน 1 → 4)
                </h2>
                <p className="font-body text-[12.5px] text-slate-600 dark:text-slate-300">
                  ทำไล่ตามลำดับจากบนลงล่าง สีแยกชัดทุกขั้นตอน ไม่หลง ไม่ข้าม
                </p>
              </div>
              {recommendedStepNum !== null ? (
                <span className="px-3 py-1 rounded-full cta-animated-gradient text-white font-label text-[12px] font-bold shadow-sm">
                  ★ ขั้นแนะนำ: ขั้นที่ {recommendedStepNum}
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full cta-emerald-gradient text-white font-label text-[12px] font-bold shadow-sm">
                  ✓ ครบทุกขั้นตอนแล้ว!
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <AnimatedProgressBar
                ratio={doneStepsCount / 4}
                barClassName="cta-rainbow-gradient"
                trackClassName="bg-white/70 dark:bg-white/15 h-2.5"
              />
              <span className="font-mono text-[12px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap tabular-nums">
                {doneStepsCount}/4
              </span>
            </div>
          </div>

          <ol className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3">
            {workflowSteps.map((step, idx) => {
              const isRecommended = recommendedStepNum === step.num;
              const isDone = step.status === 'done';
              const isWarning = step.status === 'warning';
              const style = STEP_ROW_STYLES[idx % STEP_ROW_STYLES.length];
              return (
                <li
                  key={step.num}
                  className={`rounded-2xl border-2 p-4 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 shadow-sm ${
                    isWarning
                      ? 'bg-gradient-to-br from-rose-200/95 via-red-100/90 to-orange-100/90 border-rose-400 dark:from-rose-900/70 dark:via-red-900/55 dark:to-orange-950/50 dark:border-rose-400/70'
                      : style.card
                  } ${isRecommended ? 'ring-2 ring-rose-500/70 ring-offset-2 ring-offset-white/60 dark:ring-offset-slate-900' : ''}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-12 h-12 rounded-2xl shrink-0 flex items-center justify-center border-2 shadow-sm ${style.iconWrap}`}
                    >
                      <CuteChickenSprite
                        variant={step.chicken}
                        size={34}
                        active={isRecommended || isWarning}
                      />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-display text-[15.5px] font-bold ${style.titleColor}`}>
                          {isDone ? '✓ ' : `${step.num}. `}
                          {step.title}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-[11px] font-bold ${
                            isWarning
                              ? 'bg-rose-600 text-white'
                              : isDone
                                ? 'bg-emerald-600 text-white'
                                : isRecommended
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-white/80 dark:bg-white/15 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {isWarning
                            ? 'ควรตรวจ'
                            : isDone
                              ? 'เรียบร้อย'
                              : isRecommended
                                ? 'แนะนำทำต่อ'
                                : 'รอทำ'}
                        </span>
                      </div>
                      <p className="font-body text-[12.5px] text-slate-700 dark:text-slate-200 mt-0.5">
                        {step.summary}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={step.onClick}
                    className={`self-end h-9 px-4 rounded-xl font-label text-[13px] font-bold whitespace-nowrap cursor-pointer transition-transform hover:scale-[1.05] active:scale-[0.96] ${
                      isWarning ? 'cta-animated-gradient text-white' : style.btn
                    }`}
                  >
                    {step.cta} →
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      </StaggerItem>

      {/* 5. Daily Remaining Stock with AUTHENTIC 7-Day Thai Jewel Color Picker! */}
      <StaggerItem>
        <section className="rounded-3xl glass-panel border-2 border-white/90 dark:border-white/25 overflow-hidden shadow-lg">
          {/* Dynamic Weekday-Colored Header Band */}
          <div
            className={`px-5 py-4 flex flex-wrap items-center justify-between gap-3 transition-colors duration-300 ${selectedDayColor.headerBandClass}`}
          >
            <div>
              <h2 className="font-display text-[18px] font-bold">
                ยอดคงเหลือพร้อมขาย — {formatSaleDayDate(state.weekStartDate, selectedSummaryDay)} (สี
                {selectedDayColor.colorNameTh})
              </h2>
              <p className="font-body text-[12.5px] opacity-90 mt-0.5">
                หัก 5 ช่องทางหลักและยอดจองแล้ว · กันสำรอง {safetyBufferPct}%
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreorderTab('reserve');
                setPreorderReserveMode('single');
                setScreen('preorder-hub');
              }}
              className="h-9 px-4 rounded-xl bg-white/95 text-slate-900 hover:bg-white font-label text-[13px] font-bold whitespace-nowrap cursor-pointer shadow-md transition-transform hover:scale-[1.05]"
            >
              ลงยอดจองวันนี้ →
            </button>
          </div>

          {/* AUTHENTIC 7 THAI WEEKDAY GLOSSY JEWEL BUTTONS (อา. แดง → ส. ม่วง) */}
          <div
            className="px-4 py-3.5 border-b border-white/60 dark:border-white/15 bg-white/40 dark:bg-black/20 grid grid-cols-4 sm:grid-cols-7 gap-2"
            role="group"
            aria-label="เลือกวันขาย"
          >
            {SALE_DAY_ORDER.map((idx) => {
              const dInfo = getSaleDayInfo(idx);
              const subText = dInfo.isSaleDayClosed
                ? 'หยุด'
                : dInfo.hasDeficit
                  ? 'ขาด!'
                  : `จอง ${dInfo.totalReservedKg.toLocaleString()}`;
              return (
                <JewelWeekdayButton
                  key={idx}
                  dayIndex={idx}
                  label={DAYS_SHORT[idx]}
                  dateText={formatSaleDayNumMonth(state.weekStartDate, idx)}
                  subText={subText}
                  isSelected={selectedSummaryDay === idx}
                  isClosed={dInfo.isSaleDayClosed}
                  onClick={() => setSelectedSummaryDay(idx)}
                />
              );
            })}
          </div>

          {/* Crisp Tabular Table with Colored Day Column Strip */}
          <div className="overflow-x-auto bg-white/55 dark:bg-slate-950/35">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className={`font-label text-[12.5px] ${selectedDayColor.tableCellClass}`}>
                  <th className="py-3 px-4 text-left font-bold whitespace-nowrap">สินค้า</th>
                  <th className="py-3 px-4 text-right font-bold whitespace-nowrap">
                    สุทธิหลังหักช่องทาง
                  </th>
                  <th className="py-3 px-4 text-right font-bold whitespace-nowrap">จองแล้ว</th>
                  <th className="py-3 px-4 text-right font-bold whitespace-nowrap">เหลือ กะ A</th>
                  <th className="py-3 px-4 text-right font-bold whitespace-nowrap">เหลือ กะ B</th>
                  <th className="py-3 px-4 text-right font-bold whitespace-nowrap">
                    กันสำรอง ({safetyBufferPct}%)
                  </th>
                  <th className="py-3 px-4 text-right font-bold whitespace-nowrap">
                    รับจองได้อีก
                  </th>
                  <th className="py-3 px-4 text-right font-bold whitespace-nowrap">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                {daySummary.rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 px-4 text-center text-slate-600 dark:text-slate-300 font-body font-medium">
                      ยังไม่มีรายการสินค้า — ไปเพิ่มได้ที่หน้า “ตั้งค่า” หรือ “2. วางยอด &amp; รับจอง”
                    </td>
                  </tr>
                ) : (
                  daySummary.rows.map((row, rIdx) => {
                    const isDeficit = row.currACumulativeKg < 0 || row.currBCumulativeKg < 0;
                    const bufferKg = Math.round(
                      Math.max(0, row.netSupplyKg) * (safetyBufferPct / 100)
                    );
                    const safeToSellKg = row.currBCumulativeKg - bufferKg;
                    const isTight = !isDeficit && safetyBufferPct > 0 && safeToSellKg < 0;

                    return (
                      <tr
                        key={row.product}
                        className={`transition-colors ${
                          rIdx % 2 === 1
                            ? 'bg-white/45 dark:bg-white/[0.04]'
                            : 'bg-transparent'
                        } hover:bg-amber-100/50 dark:hover:bg-white/10`}
                      >
                        <td className="py-3 px-4 font-label font-bold text-slate-900 dark:text-white whitespace-nowrap flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${selectedDayColor.dotClass}`} />
                          <span>{row.product}</span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                          {row.netSupplyKg.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                          {row.reservedKg.toLocaleString()}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                            row.currACumulativeKg < 0
                              ? 'text-rose-600 dark:text-rose-400 font-bold'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {row.currACumulativeKg.toLocaleString()}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                            row.currBCumulativeKg < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {row.currBCumulativeKg.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {bufferKg.toLocaleString()}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                            safeToSellKg < 0
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {Math.max(0, safeToSellKg).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-label text-[12px] font-bold whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full ${
                              isDeficit
                                ? 'bg-rose-500 text-white shadow-xs'
                                : isTight
                                  ? 'bg-amber-400 text-amber-950 shadow-xs'
                                  : 'bg-emerald-500 text-white shadow-xs'
                            }`}
                          >
                            {isDeficit ? 'ขาด' : isTight ? 'ใกล้หมด' : 'ปกติ'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </StaggerItem>
    </StaggerGroup>
  );
};
