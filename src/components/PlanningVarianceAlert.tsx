import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ChickenType, DailyCutKey, LiveBirdShiftInput, ShiftCode } from '../types';
import { DAILY_CUT_KEYS, DAILY_CUT_LABELS } from '../utils/dailyControlEngine';
import { CuteIcon } from './CuteIcons';

export type VarianceAlertMood = 'waiting' | 'ok' | 'short' | 'surplus' | 'applied';

export interface AvgProjectionRow {
  shift: ShiftCode;
  chickenType: 'ไก่ชำแหละ' | 'ไก่ตอน';
  planBirds: number;
  planAvgKg: number;
  actualTruckCount: number;
  actualBirds: number;
  actualAvgKg: number;
  diffAvgKg: number;
  diffAvgPct: number;
  projectedLiveDeltaKg: number;
}

export interface PlanningBasisGroup {
  shift: ShiftCode;
  chickenType: ChickenType;
  birds: number;
  avgKg: number;
  wholeSaleBirds?: number;
}

export interface ActualTruckChip {
  id: string;
  truckNo: string;
  shift: ShiftCode;
  chickenType: ChickenType;
  birds: number;
  avgWeightKg: number;
  planAvgKg: number;
  diffAvgKg: number;
}

interface PlanningVarianceAlertProps {
  selectedDayKey: string;
  shiftBLabel: string;
  shiftALabel: string;
  planningShiftB: LiveBirdShiftInput;
  planningShiftA: LiveBirdShiftInput;
  basisGroups: PlanningBasisGroup[];
  meatPlanTotalBirds: number;
  meatPlanTotalLiveKg: number;
  actualTruckChips: ActualTruckChip[];
  actualTruckCount: number;
  actualMeatBirds: number;
  actualMeatLiveKg: number;
  remainingToSellKg?: number;
  internalPlanTruckCount: number;
  matchedTruckCount: number;
  planOnlyLabels: string[];
  actualOnlyLabels: string[];
  avgRows: AvgProjectionRow[];
  totalDeltaKg: number;
  cutDeltaB: Record<DailyCutKey, number>;
  cutDeltaA: Record<DailyCutKey, number>;
  totalCutDelta: Record<DailyCutKey, number>;
  getBaseRemaining: (shift: ShiftCode, cut: DailyCutKey) => number;
  hasActualData: boolean;
  hasPlanningBasis: boolean;
  isAppliedExternal?: boolean;
  onUpdatePlanningField: (
    shift: ShiftCode,
    field: keyof LiveBirdShiftInput,
    value: string
  ) => void;
  onApplyAdjustment: () => void;
  onKeepPlan: () => void;
  onPushToPreorder: () => void;
  onGoToTab: (tab: 'trucks' | 'planning' | 'queue') => void;
  onSendToSurplus?: () => void;
  showSurplusButton?: boolean;
  flexibleCustomers?: { name: string; kg: number }[];
  vipCustomers?: { name: string; kg: number }[];
  onGoToConfirm?: () => void;
}

const fmt = (n: number, digits = 0) =>
  Number.isFinite(n)
    ? n.toLocaleString('th-TH', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
    : '0';

const fmtSigned = (n: number, digits = 0) => {
  if (!Number.isFinite(n) || Math.abs(n) < (digits === 0 ? 0.5 : 0.005)) return '0';
  return `${n > 0 ? '+' : ''}${fmt(n, digits)}`;
};

const NongKaiMoodSvg: React.FC<{ mood: VarianceAlertMood }> = ({ mood }) => {
  const isShort = mood === 'short';
  const isSurplus = mood === 'surplus';
  const isApplied = mood === 'applied';

  return (
    <motion.div
      animate={
        isShort
          ? { x: [0, -2, 2, 0], rotate: [0, -2, 2, 0] }
          : isSurplus || isApplied
            ? { y: [0, -4, 0] }
            : { y: [0, -2, 0] }
      }
      transition={{
        duration: 2.2,
        repeat: Infinity,
        ease: 'easeInOut',
        type: 'tween',
      }}
      className="relative w-14 h-14 shrink-0 select-none"
      aria-hidden="true"
    >
      <svg viewBox="0 0 80 80" className="w-full h-full drop-shadow-xs">
        <path
          d="M31 18 C32 10, 39 10, 40 16 C42 9, 49 10, 49 18"
          fill="#fb7185"
          stroke="#e11d48"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <ellipse
          cx="40"
          cy="47"
          rx="25"
          ry="23"
          fill="#fde047"
          stroke={isShort ? '#f43f5e' : '#f59e0b'}
          strokeWidth="2.2"
        />
        <ellipse cx="40" cy="54" rx="15" ry="12" fill="#fef9c3" opacity="0.85" />
        <ellipse cx="26" cy="47" rx="4.5" ry="2.8" fill="#fda4af" opacity="0.75" />
        <ellipse cx="54" cy="47" rx="4.5" ry="2.8" fill="#fda4af" opacity="0.75" />
        {isShort ? (
          <>
            <path d="M27 34 L34 37" stroke="#78350f" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M53 34 L46 37" stroke="#78350f" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="31" cy="40" r="3.2" fill="#1e293b" />
            <circle cx="49" cy="40" r="3.2" fill="#1e293b" />
            <path
              d="M61 24 C64 29, 65 32, 61 34 C57 32, 58 29, 61 24 Z"
              fill="#38bdf8"
            />
          </>
        ) : isSurplus || isApplied ? (
          <>
            <path d="M27 41 Q31 36 35 41" fill="none" stroke="#1e293b" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M45 41 Q49 36 53 41" fill="none" stroke="#1e293b" strokeWidth="2.6" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="31" cy="40" r="3.4" fill="#1e293b" />
            <circle cx="49" cy="40" r="3.4" fill="#1e293b" />
            <circle cx="32.2" cy="38.8" r="1.2" fill="#fff" />
            <circle cx="50.2" cy="38.8" r="1.2" fill="#fff" />
          </>
        )}
        <path
          d={isShort ? 'M35 48 Q40 43 45 48 Q40 53 35 48 Z' : 'M35 46 L45 46 L40 53 Z'}
          fill="#fb923c"
          stroke="#ea580c"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M31 69 L28 74 M31 69 L33 74 M49 69 L47 74 M49 69 L52 74"
          stroke="#ea580c"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    </motion.div>
  );
};

export const PlanningVarianceAlert: React.FC<PlanningVarianceAlertProps> = ({
  selectedDayKey,
  shiftBLabel,
  shiftALabel,
  planningShiftB,
  planningShiftA,
  basisGroups,
  meatPlanTotalBirds,
  meatPlanTotalLiveKg,
  actualTruckChips,
  actualTruckCount,
  actualMeatBirds,
  actualMeatLiveKg,
  remainingToSellKg = 0,
  internalPlanTruckCount,
  matchedTruckCount,
  planOnlyLabels,
  actualOnlyLabels,
  avgRows,
  totalDeltaKg,
  cutDeltaB,
  cutDeltaA,
  totalCutDelta,
  getBaseRemaining,
  hasActualData,
  hasPlanningBasis,
  isAppliedExternal,
  onUpdatePlanningField,
  onApplyAdjustment,
  onKeepPlan,
  onPushToPreorder,
  onGoToTab,
  onSendToSurplus,
  showSurplusButton,
  flexibleCustomers = [],
  vipCustomers = [],
  onGoToConfirm,
}) => {
  const varianceSignature = useMemo(
    () =>
      `${selectedDayKey}|${actualTruckCount}|${Math.round(actualMeatLiveKg)}|${Math.round(
        totalDeltaKg
      )}|${meatPlanTotalBirds}|${Math.round(meatPlanTotalLiveKg)}`,
    [
      selectedDayKey,
      actualTruckCount,
      actualMeatLiveKg,
      totalDeltaKg,
      meatPlanTotalBirds,
      meatPlanTotalLiveKg,
    ]
  );

  const [dismissedSig, setDismissedSig] = useState<string | null>(null);
  const [appliedSig, setAppliedSig] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [showQuickEdit, setShowQuickEdit] = useState(false);

  const isApplied =
    isAppliedExternal !== undefined ? isAppliedExternal : appliedSig === varianceSignature;
  const isDismissed = dismissedSig === varianceSignature;

  const isPartialDay =
    hasActualData && internalPlanTruckCount > 0 && matchedTruckCount < internalPlanTruckCount;

  const meatPlanAvgKg = meatPlanTotalBirds > 0 ? meatPlanTotalLiveKg / meatPlanTotalBirds : 0;
  const actualMeatAvgKg = actualMeatBirds > 0 ? actualMeatLiveKg / actualMeatBirds : 0;

  const diffLiveKg =
    meatPlanTotalLiveKg > 0 && actualMeatLiveKg > 0
      ? actualMeatLiveKg - meatPlanTotalLiveKg
      : 0;
  const diffLivePct =
    meatPlanTotalLiveKg > 0 && actualMeatLiveKg > 0
      ? (diffLiveKg / meatPlanTotalLiveKg) * 100
      : 0;

  const hasSignificantAvgDelta = Math.abs(totalDeltaKg) >= 20;
  const hasSignificantWeightDelta =
    !isPartialDay && hasActualData && hasPlanningBasis && Math.abs(diffLivePct) >= 1;
  const hasVarianceToPrompt =
    hasActualData &&
    hasPlanningBasis &&
    (hasSignificantAvgDelta || hasSignificantWeightDelta);

  const mood: VarianceAlertMood = useMemo(() => {
    if (isApplied) return 'applied';
    if (!hasActualData || !hasPlanningBasis) return 'waiting';
    if (totalDeltaKg <= -20 || (!isPartialDay && diffLivePct <= -1)) return 'short';
    if (totalDeltaKg >= 20 || (!isPartialDay && diffLivePct >= 1)) return 'surplus';
    return 'ok';
  }, [isApplied, hasActualData, hasPlanningBasis, totalDeltaKg, isPartialDay, diffLivePct]);

  const statusMeta = {
    waiting: {
      border: 'border-sky-200 dark:border-sky-800/70',
      badge: 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200',
      label: 'รอข้อมูล',
    },
    ok: {
      border: 'border-emerald-200 dark:border-emerald-800/70',
      badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
      label: 'ตรงแพลน',
    },
    short: {
      border: 'border-rose-300 dark:border-rose-700',
      badge: 'bg-rose-500 text-white',
      label: 'ขาดจากแพลน',
    },
    surplus: {
      border: 'border-emerald-300 dark:border-emerald-700',
      badge: 'bg-emerald-500 text-white',
      label: 'เกินแพลน',
    },
    applied: {
      border: 'border-emerald-300 dark:border-emerald-700',
      badge: 'bg-emerald-600 text-white',
      label: 'ปรับยอดแล้ว',
    },
  }[mood];

  const headline = useMemo(() => {
    if (isApplied) return 'ปรับยอดตามไก่จริงเรียบร้อยแล้ว';
    if (!hasPlanningBasis && !hasActualData) {
      return 'เริ่มจากอัปโหลดไฟล์ Excel แพลนนิ่ง หรือกรอกจำนวนตัวด้านล่าง';
    }
    if (!hasPlanningBasis) return `มีรถจริงแล้ว ${actualTruckCount} คัน — กรอกฐานแพลนเพื่อเริ่มเทียบ`;
    if (!hasActualData) return 'แนบฐานแพลนไว้แล้ว — รอข้อมูลรถจริงจากกลุ่ม LINE';
    if (mood === 'short') {
      return `ไก่เข้าน้อยกว่า/ตัวเล็กกว่าแพลน ประมาณ ${fmt(Math.abs(totalDeltaKg || diffLiveKg))} กก.`;
    }
    if (mood === 'surplus') {
      return `ไก่เข้ามากกว่า/ตัวใหญ่กว่าแพลน ประมาณ +${fmt(Math.abs(totalDeltaKg || diffLiveKg))} กก.`;
    }
    return 'ไก่เข้าตรงตามแพลนนิ่ง — เดินยอดขายปกติได้เลย';
  }, [isApplied, hasPlanningBasis, hasActualData, actualTruckCount, mood, totalDeltaKg, diffLiveKg]);

  const cutPreviewRows = useMemo(() => {
    return DAILY_CUT_KEYS.map((cut) => {
      const baseB = getBaseRemaining('B', cut);
      const baseA = getBaseRemaining('A', cut);
      const deltaB = Math.round(cutDeltaB[cut] || 0);
      const deltaA = Math.round(cutDeltaA[cut] || 0);
      const deltaTotal = Math.round(totalCutDelta[cut] || 0);
      return {
        cut,
        label: DAILY_CUT_LABELS[cut],
        baseTotal: baseB + baseA,
        deltaTotal,
        nextTotal: Math.max(0, baseB + deltaB) + Math.max(0, baseA + deltaA),
      };
    }).filter((r) => r.baseTotal > 0 || r.deltaTotal !== 0);
  }, [getBaseRemaining, cutDeltaB, cutDeltaA, totalCutDelta]);

  const displayDelta = totalDeltaKg !== 0 ? totalDeltaKg : diffLiveKg;
  const pendingSlots = Math.max(0, internalPlanTruckCount - actualTruckChips.length);

  return (
    <section
      className={`rounded-3xl border bg-white/90 dark:bg-slate-900/75 backdrop-blur-xl p-5 shadow-sm flex flex-col gap-5 ${statusMeta.border}`}
    >
      {/* Calm Header: Nong Kai + 1 Clear Sentence */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <NongKaiMoodSvg mood={mood} />
          <div className="min-w-0">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-[11.5px] font-bold mb-1 ${statusMeta.badge}`}
            >
              {statusMeta.label}
              {internalPlanTruckCount > 0 ? ` · รถ ${actualTruckCount}/${internalPlanTruckCount} คัน` : ''}
            </span>
            <h2 className="font-display text-[17px] md:text-[18.5px] font-bold text-slate-900 dark:text-white leading-snug">
              {headline}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowQuickEdit((v) => !v)}
            className={`h-9 px-3.5 rounded-xl border font-label text-[12.5px] font-semibold transition-colors ${
              showQuickEdit
                ? 'bg-sky-600 text-white border-sky-600'
                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
            }`}
          >
            ไก่ประกันเปลี่ยน?
          </button>
          <button
            type="button"
            onClick={() => onGoToTab('trucks')}
            className="h-9 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-label text-[12.5px] font-semibold transition-colors"
          >
            ลงรถจริง LINE
          </button>
        </div>
      </div>

      {/* 4 Clean, Spacious Summary Numbers (Replaces redundant 4 KPI cards + 2 boxes!) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-sky-50/75 dark:bg-sky-950/35 px-4 py-3.5">
          <p className="font-label text-[12px] text-sky-800 dark:text-sky-200">แพลนอ้างอิง</p>
          <p className="font-mono text-[20px] font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {hasPlanningBasis ? `${fmt(meatPlanTotalBirds)} ตัว` : '—'}
          </p>
          <p className="font-label text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {hasPlanningBasis ? `เฉลี่ย ${fmt(meatPlanAvgKg, 2)} กก.` : 'กดแก้ฐานแพลน'}
          </p>
        </div>

        <div className="rounded-2xl bg-amber-50/75 dark:bg-amber-950/35 px-4 py-3.5">
          <p className="font-label text-[12px] text-amber-800 dark:text-amber-200">เข้าจริงตอนนี้</p>
          <p className="font-mono text-[20px] font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {actualMeatBirds > 0 ? `${fmt(actualMeatBirds)} ตัว` : '—'}
          </p>
          <p className="font-label text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {actualMeatBirds > 0 ? `เฉลี่ย ${fmt(actualMeatAvgKg, 2)} กก. (${actualTruckCount} คัน)` : 'รอรถคันที่ 1'}
          </p>
        </div>

        <div
          className={`rounded-2xl px-4 py-3.5 ${
            mood === 'short'
              ? 'bg-rose-50/90 dark:bg-rose-950/40'
              : mood === 'surplus' || mood === 'ok' || mood === 'applied'
                ? 'bg-emerald-50/80 dark:bg-emerald-950/35'
                : 'bg-slate-50 dark:bg-slate-800/50'
          }`}
        >
          <p className="font-label text-[12px] text-slate-600 dark:text-slate-300">ขาด / เกินคาดการณ์</p>
          <p
            className={`font-mono text-[20px] font-bold tabular-nums mt-0.5 ${
              mood === 'short'
                ? 'text-rose-600 dark:text-rose-400'
                : mood === 'surplus'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-white'
            }`}
          >
            {hasActualData && hasPlanningBasis ? `${fmtSigned(displayDelta, 0)} กก.` : '—'}
          </p>
          <p className="font-label text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
            {isPartialDay ? 'ประมาณการทั้งกะ' : hasActualData ? 'เทียบจากคันที่ลงแล้ว' : 'ยังไม่เริ่มเทียบ'}
          </p>
        </div>

        <div className="rounded-2xl bg-emerald-50/65 dark:bg-emerald-950/25 px-4 py-3.5">
          <p className="font-label text-[12px] text-emerald-800 dark:text-emerald-200">คงเหลือขายได้</p>
          <p
            className={`font-mono text-[20px] font-bold tabular-nums mt-0.5 ${
              remainingToSellKg < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-800 dark:text-emerald-200'
            }`}
          >
            {fmt(remainingToSellKg, 0)} กก.
          </p>
          <p className="font-label text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {fmt(remainingToSellKg / 1000, 2)} ตัน
          </p>
        </div>
      </div>

      {/* Inline Quick Editor (Only opens when user clicks "ไก่ประกันเปลี่ยน?") */}
      <AnimatePresence>
        {showQuickEdit && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/25 p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-[14px] font-bold text-sky-900 dark:text-sky-100">
                  แก้จำนวนตัว &amp; น้ำหนักเฉลี่ย (ตามคิวไก่ประกันล่าสุด)
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onGoToTab('queue')}
                    className="font-label text-[12px] font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                  >
                    แนบไฟล์คิวไก่ประกัน →
                  </button>
                  <button
                    type="button"
                    onClick={() => onGoToTab('planning')}
                    className="font-label text-[12px] font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                  >
                    ไฟล์ Excel แพลนนิ่ง →
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl bg-white dark:bg-slate-900 p-3 flex flex-col gap-2 border border-orange-200/70 dark:border-orange-800/60">
                  <span className="font-label text-[12px] font-bold text-orange-800 dark:text-orange-200">
                    กะ B ({shiftBLabel}) · ไก่ตอน
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={planningShiftB.caponBirds || ''}
                      onChange={(e) => onUpdatePlanningField('B', 'caponBirds', e.target.value)}
                      placeholder="จำนวนตัว"
                      className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono text-[14px] font-bold text-right"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={planningShiftB.caponAvgKg || ''}
                      onChange={(e) => onUpdatePlanningField('B', 'caponAvgKg', e.target.value)}
                      placeholder="นน.เฉลี่ย"
                      className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono text-[14px] font-bold text-right"
                    />
                  </div>
                </div>
                <div className="rounded-xl bg-white dark:bg-slate-900 p-3 flex flex-col gap-2 border border-blue-200/70 dark:border-blue-800/60">
                  <span className="font-label text-[12px] font-bold text-blue-800 dark:text-blue-200">
                    กะ A ({shiftALabel}) · ไก่ชำแหละ
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={planningShiftA.broilerBirds || ''}
                      onChange={(e) => onUpdatePlanningField('A', 'broilerBirds', e.target.value)}
                      placeholder="จำนวนตัว"
                      className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono text-[14px] font-bold text-right"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={planningShiftA.broilerAvgKg || ''}
                      onChange={(e) => onUpdatePlanningField('A', 'broilerAvgKg', e.target.value)}
                      placeholder="นน.เฉลี่ย"
                      className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono text-[14px] font-bold text-right"
                    />
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Before Adjust Bar (Only shown when real variance needs confirmation!) */}
      <AnimatePresence>
        {hasVarianceToPrompt && !isDismissed && !isApplied && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30 p-4 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-display text-[14.5px] font-bold text-slate-900 dark:text-white">
                ต้องการปรับยอดขายตามไก่จริงไหม? (ยังไม่ได้แก้เลขให้จนกว่าคุณจะกดยืนยัน)
              </p>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => {
                    onKeepPlan();
                    setDismissedSig(varianceSignature);
                  }}
                  className="h-9 px-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-label text-[12.5px] font-semibold"
                >
                  คงเลขแพลนไว้ก่อน
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplyAdjustment();
                    setAppliedSig(varianceSignature);
                    setDismissedSig(null);
                  }}
                  className="h-9 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-label text-[12.5px] font-bold shadow-xs"
                >
                  ยืนยันปรับยอดตามไก่จริง
                </button>
              </div>
            </div>

            {cutPreviewRows.length > 0 && (
              <div className="overflow-x-auto rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700">
                <table className="w-full text-[13px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 font-label text-[11.5px] text-slate-500">
                      <th className="py-2 pl-4 pr-2 text-left">ชิ้นส่วน</th>
                      <th className="py-2 px-2 text-right">เดิม</th>
                      <th className="py-2 px-2 text-right">ขาด/เกิน</th>
                      <th className="py-2 pl-2 pr-4 text-right text-blue-700 dark:text-blue-300">ยอดใหม่</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cutPreviewRows.map((row) => (
                      <tr key={row.cut} className="border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                        <td className="py-2 pl-4 pr-2 font-semibold">{row.label}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {fmt(row.baseTotal)}
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-mono font-bold tabular-nums ${
                            row.deltaTotal < 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {row.deltaTotal !== 0 ? fmtSigned(row.deltaTotal) : '—'}
                        </td>
                        <td className="py-2 pl-2 pr-4 text-right font-mono font-bold tabular-nums text-blue-700 dark:text-blue-300">
                          {fmt(row.nextTotal)} กก.
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {mood === 'short' && (flexibleCustomers.length > 0 || vipCustomers.length > 0) && (
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-label pt-1">
                {flexibleCustomers.length > 0 && (
                  <span className="text-amber-800 dark:text-amber-200 font-semibold">
                    เลื่อนได้ก่อน: {flexibleCustomers.map((c) => c.name).join(', ')}
                  </span>
                )}
                {vipCustomers.length > 0 && (
                  <span className="text-rose-700 dark:text-rose-300 font-semibold">
                    · ห้ามตัด: {vipCustomers.map((c) => c.name).join(', ')}
                  </span>
                )}
                {onGoToConfirm && (
                  <button
                    type="button"
                    onClick={onGoToConfirm}
                    className="underline text-slate-600 dark:text-slate-300 ml-auto"
                  >
                    จัดการป้ายลูกค้า
                  </button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reopen Chip if Dismissed */}
      {hasVarianceToPrompt && isDismissed && !isApplied && (
        <div className="flex items-center justify-between gap-2 text-[12.5px] font-label text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-3.5 py-2">
          <span>คงเลขแพลนเดิมไว้ก่อน</span>
          <button
            type="button"
            onClick={() => setDismissedSig(null)}
            className="text-amber-700 dark:text-amber-300 font-bold hover:underline"
          >
            เปิดดูผลต่างอีกครั้ง
          </button>
        </div>
      )}

      {/* Quiet Bottom Row: Expand Details Toggle + Next Step Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-700/70">
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="h-9 px-3 rounded-xl font-label text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
        >
          <CuteIcon name={showDetails ? 'chevron-up' : 'chevron-down'} size={16} />
          {showDetails ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียดรายคัน & แยกประเภท'}
        </button>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {showSurplusButton && onSendToSurplus && (
            <button
              type="button"
              onClick={onSendToSurplus}
              className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-label text-[12.5px] font-bold whitespace-nowrap"
            >
              ส่งขายของเหลือ →
            </button>
          )}
          <button
            type="button"
            onClick={onPushToPreorder}
            className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-label text-[12.5px] font-bold whitespace-nowrap"
          >
            ส่งไปหน้าจอง 14 กะ →
          </button>
        </div>
      </div>

      {/* Expandable Calm Details (Truck #1–N, Per-Type, Queue notes) */}
      <AnimatePresence>
        {showDetails && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="pt-2 flex flex-col gap-3">
              {basisGroups.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {basisGroups.map((g) => (
                    <span
                      key={`${g.shift}-${g.chickenType}`}
                      className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-label text-[11.5px] tabular-nums"
                    >
                      กะ {g.shift} · {g.chickenType}: {fmt(g.birds)} ตัว ({fmt(g.avgKg, 2)} กก.)
                    </span>
                  ))}
                </div>
              )}

              {avgRows.some((r) => r.actualTruckCount > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {avgRows
                    .filter((r) => r.actualTruckCount > 0)
                    .map((r) => (
                      <span
                        key={`${r.shift}-${r.chickenType}`}
                        className={`px-2.5 py-1 rounded-xl font-label text-[11.5px] font-semibold tabular-nums ${
                          r.diffAvgKg < -0.02
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-200'
                            : r.diffAvgKg > 0.02
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        จริง กะ {r.shift} · {r.chickenType}: {fmt(r.actualAvgKg, 2)} vs แพลน {fmt(r.planAvgKg, 2)} กก. ({fmtSigned(r.diffAvgKg, 2)})
                      </span>
                    ))}
                </div>
              )}

              {(actualTruckChips.length > 0 || internalPlanTruckCount > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {actualTruckChips.map((chip, idx) => (
                    <span
                      key={chip.id}
                      className={`px-2.5 py-1 rounded-xl font-label text-[11.5px] font-semibold tabular-nums ${
                        chip.planAvgKg > 0 && chip.diffAvgKg < -0.03
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                          : chip.planAvgKg > 0 && chip.diffAvgKg > 0.03
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200'
                      }`}
                    >
                      {chip.truckNo || `คัน ${idx + 1}`}: {fmt(chip.avgWeightKg, 2)} กก.
                    </span>
                  ))}
                  {Array.from({ length: Math.min(pendingSlots, 8) }).map((_, i) => (
                    <span
                      key={`pending-${i}`}
                      className="px-2.5 py-1 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-slate-400 font-label text-[11.5px]"
                    >
                      คัน {actualTruckChips.length + i + 1} · รอ LINE
                    </span>
                  ))}
                </div>
              )}

              {(planOnlyLabels.length > 0 || actualOnlyLabels.length > 0) && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 font-label text-[12px] text-slate-500">
                  {planOnlyLabels.length > 0 && hasActualData && (
                    <span>รอรถจริง: {planOnlyLabels.slice(0, 4).join(', ')}</span>
                  )}
                  {actualOnlyLabels.length > 0 && (
                    <span>เพิ่มนอกคิว: {actualOnlyLabels.slice(0, 4).join(', ')}</span>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
