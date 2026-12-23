import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { DailyCutKey, ShiftCode } from '../types';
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
  chickenType: 'ไก่ชำแหละ' | 'ไก่ตอน' | 'ไก่ย่าง';
  birds: number;
  avgKg: number;
  wholeSaleBirds?: number;
}

interface PlanningVarianceAlertProps {
  selectedDayKey: string;
  shiftBLabel: string;
  shiftALabel: string;
  basisGroups: PlanningBasisGroup[];
  planTotalBirds: number;
  planAvgKg: number;
  planTotalLiveKg: number;
  actualTruckCount: number;
  actualTotalBirds: number;
  actualAvgKg: number;
  actualTotalLiveKg: number;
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
  onApplyAdjustment: () => void;
  onKeepPlan: () => void;
  onPushToPreorder: () => void;
  onGoToTab: (tab: 'trucks' | 'planning') => void;
  onSendToSurplus?: () => void;
  showSurplusButton?: boolean;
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

/** Cute inline mascot for variance alert (always uses tween for multi-keyframe animations) */
const NongKaiMoodSvg: React.FC<{ mood: VarianceAlertMood }> = ({ mood }) => {
  const isShort = mood === 'short';
  const isSurplus = mood === 'surplus';
  const isApplied = mood === 'applied';
  const isOk = mood === 'ok';

  return (
    <motion.div
      animate={
        isShort
          ? { x: [0, -3, 3, -2, 0], rotate: [0, -3, 3, -1, 0] }
          : isSurplus || isApplied
            ? { y: [0, -6, 0], rotate: [0, -4, 4, 0] }
            : { y: [0, -3, 0] }
      }
      transition={{
        duration: isShort ? 1.8 : isSurplus || isApplied ? 1.6 : 2.6,
        repeat: Infinity,
        ease: 'easeInOut',
        type: 'tween',
      }}
      className="relative w-16 h-16 shrink-0 select-none"
      aria-hidden="true"
    >
      {/* Glow halo */}
      <div
        className={`absolute inset-1 rounded-full blur-md opacity-60 ${
          isShort
            ? 'bg-rose-400'
            : isSurplus
              ? 'bg-amber-300'
              : isApplied
                ? 'bg-emerald-400'
                : isOk
                  ? 'bg-emerald-300'
                  : 'bg-sky-300'
        }`}
      />
      <svg viewBox="0 0 80 80" className="relative w-full h-full drop-shadow-sm">
        {/* Comb */}
        <path
          d="M31 18 C32 10, 39 10, 40 16 C42 9, 49 10, 49 18"
          fill="#fb7185"
          stroke="#e11d48"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Body */}
        <ellipse
          cx="40"
          cy="47"
          rx="25"
          ry="23"
          fill={isShort ? '#fef08a' : '#fde047'}
          stroke={isShort ? '#f43f5e' : '#f59e0b'}
          strokeWidth="2.2"
        />
        {/* Belly highlight */}
        <ellipse cx="40" cy="54" rx="15" ry="12" fill="#fef9c3" opacity="0.85" />
        {/* Wings */}
        <ellipse
          cx="15"
          cy="49"
          rx="6"
          ry="10"
          transform={isSurplus || isApplied ? 'rotate(-28 15 49)' : 'rotate(12 15 49)'}
          fill="#facc15"
          stroke="#f59e0b"
          strokeWidth="1.8"
        />
        <ellipse
          cx="65"
          cy="49"
          rx="6"
          ry="10"
          transform={isSurplus || isApplied ? 'rotate(28 65 49)' : 'rotate(-12 65 49)'}
          fill="#facc15"
          stroke="#f59e0b"
          strokeWidth="1.8"
        />
        {/* Blush cheeks */}
        <ellipse
          cx="26"
          cy="47"
          rx="4.8"
          ry="3"
          fill={isShort ? '#fb7185' : '#fda4af'}
          opacity={isShort ? '0.85' : '0.7'}
        />
        <ellipse
          cx="54"
          cy="47"
          rx="4.8"
          ry="3"
          fill={isShort ? '#fb7185' : '#fda4af'}
          opacity={isShort ? '0.85' : '0.7'}
        />
        {/* Eyes based on mood */}
        {isShort ? (
          <>
            {/* Worried eyebrows */}
            <path d="M27 33 L34 36" stroke="#78350f" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M53 33 L46 36" stroke="#78350f" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="31" cy="40" r="3.4" fill="#1e293b" />
            <circle cx="49" cy="40" r="3.4" fill="#1e293b" />
            <circle cx="32.2" cy="38.8" r="1.2" fill="#fff" />
            <circle cx="50.2" cy="38.8" r="1.2" fill="#fff" />
            {/* Sweat drop */}
            <path
              d="M61 24 C64 29, 65 32, 61 34 C57 32, 58 29, 61 24 Z"
              fill="#38bdf8"
              stroke="#0284c7"
              strokeWidth="1.2"
            />
          </>
        ) : isSurplus || isApplied ? (
          <>
            {/* Happy crescent eyes */}
            <path
              d="M27 41 Q31 36 35 41"
              fill="none"
              stroke="#1e293b"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M45 41 Q49 36 53 41"
              fill="none"
              stroke="#1e293b"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            {/* Sparkles */}
            <path
              d="M62 21 L63.5 25 L67.5 26.5 L63.5 28 L62 32 L60.5 28 L56.5 26.5 L60.5 25 Z"
              fill="#10b981"
            />
            <circle cx="17" cy="24" r="2.2" fill="#f59e0b" />
          </>
        ) : (
          <>
            <circle cx="31" cy="40" r="3.6" fill="#1e293b" />
            <circle cx="49" cy="40" r="3.6" fill="#1e293b" />
            <circle cx="32.3" cy="38.7" r="1.3" fill="#fff" />
            <circle cx="50.3" cy="38.7" r="1.3" fill="#fff" />
          </>
        )}
        {/* Beak */}
        <path
          d={isShort ? 'M35 48 Q40 43 45 48 Q40 53 35 48 Z' : 'M35 46 L45 46 L40 53 Z'}
          fill="#fb923c"
          stroke="#ea580c"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Feet */}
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
  basisGroups,
  planTotalBirds,
  planAvgKg,
  planTotalLiveKg,
  actualTruckCount,
  actualTotalBirds,
  actualAvgKg,
  actualTotalLiveKg,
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
  onApplyAdjustment,
  onKeepPlan,
  onPushToPreorder,
  onGoToTab,
  onSendToSurplus,
  showSurplusButton,
}) => {
  // Unique snapshot key so if new LINE trucks arrive later, the alert pops back up automatically!
  const varianceSignature = useMemo(() => {
    return `${selectedDayKey}|${actualTruckCount}|${Math.round(actualTotalLiveKg)}|${Math.round(
      totalDeltaKg
    )}|${planTotalBirds}|${planAvgKg.toFixed(2)}`;
  }, [selectedDayKey, actualTruckCount, actualTotalLiveKg, totalDeltaKg, planTotalBirds, planAvgKg]);

  const [dismissedSig, setDismissedSig] = useState<string | null>(null);
  const [appliedSig, setAppliedSig] = useState<string | null>(null);
  const [showPreviewTable, setShowPreviewTable] = useState(true);

  const isApplied =
    isAppliedExternal !== undefined ? isAppliedExternal : appliedSig === varianceSignature;
  const isDismissed = dismissedSig === varianceSignature;

  const isPartialDay =
    hasActualData && internalPlanTruckCount > 0 && matchedTruckCount < internalPlanTruckCount;

  const diffAvgKg =
    planAvgKg > 0 && actualAvgKg > 0 ? actualAvgKg - planAvgKg : 0;
  const diffBirds = actualTotalBirds - planTotalBirds;
  const diffLiveKg =
    planTotalLiveKg > 0 && actualTotalLiveKg > 0
      ? actualTotalLiveKg - planTotalLiveKg
      : 0;
  const diffLivePct =
    planTotalLiveKg > 0 && actualTotalLiveKg > 0
      ? (diffLiveKg / planTotalLiveKg) * 100
      : 0;

  // Decide if there is a noticeable difference worth asking the user before adjusting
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

  const theme = {
    waiting: {
      card: 'border-sky-200/90 dark:border-sky-800/80 bg-gradient-to-br from-sky-50/95 via-white to-indigo-50/80 dark:from-sky-950/55 dark:via-slate-900/90 dark:to-indigo-950/45',
      badge: 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200',
      badgeText: 'รอเทียบรถจริง',
      accentText: 'text-sky-900 dark:text-sky-100',
    },
    ok: {
      card: 'border-emerald-200/90 dark:border-emerald-800/80 bg-gradient-to-br from-emerald-50/95 via-white to-teal-50/80 dark:from-emerald-950/55 dark:via-slate-900/90 dark:to-teal-950/45',
      badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
      badgeText: 'ใกล้เคียงแพลน',
      accentText: 'text-emerald-900 dark:text-emerald-100',
    },
    short: {
      card: 'border-rose-300 dark:border-rose-700/90 bg-gradient-to-br from-rose-50/95 via-white to-amber-50/85 dark:from-rose-950/60 dark:via-slate-900/90 dark:to-amber-950/40',
      badge: 'bg-rose-500 text-white',
      badgeText: 'ไก่ขาด / ตัวเล็กกว่าแพลน',
      accentText: 'text-rose-900 dark:text-rose-100',
    },
    surplus: {
      card: 'border-emerald-300 dark:border-emerald-700/90 bg-gradient-to-br from-emerald-50/95 via-white to-amber-50/80 dark:from-emerald-950/55 dark:via-slate-900/90 dark:to-amber-950/40',
      badge: 'bg-emerald-500 text-white',
      badgeText: 'ไก่เกิน / ตัวใหญ่กว่าแพลน',
      accentText: 'text-emerald-900 dark:text-emerald-100',
    },
    applied: {
      card: 'border-emerald-300 dark:border-emerald-700 bg-gradient-to-br from-emerald-50 via-white to-lime-50/80 dark:from-emerald-950/55 dark:via-slate-900/90 dark:to-lime-950/40',
      badge: 'bg-emerald-600 text-white',
      badgeText: 'ยืนยันปรับยอดแล้ว',
      accentText: 'text-emerald-900 dark:text-emerald-100',
    },
  }[mood];

  const headline = useMemo(() => {
    if (isApplied) {
      return `น้องไก่ปรับยอดขายตามไก่จริงให้เรียบร้อยแล้ว! (${fmtSigned(totalDeltaKg, 0)} กก.)`;
    }
    if (!hasPlanningBasis && !hasActualData) {
      return 'มาเริ่มหยอดเลขแพลนนิ่ง พร้อมฐานจำนวนตัวและนน.เฉลี่ยกันนะ';
    }
    if (!hasPlanningBasis && hasActualData) {
      return `รับรถจริงแล้ว ${actualTruckCount} คัน · ยังไม่ได้แนบฐานจำนวนตัวและนน.เฉลี่ยของแพลนนิ่ง`;
    }
    if (hasPlanningBasis && !hasActualData) {
      return `แนบฐานแพลนนิ่งไว้แล้ว ${fmt(planTotalBirds)} ตัว (เฉลี่ย ${fmt(planAvgKg, 2)} กก.) · รอข้อมูลรถจริง LINE มาเทียบ`;
    }
    if (mood === 'short') {
      return isPartialDay
        ? `อุ๊ย! ไก่จริงเข้ามาตัวเล็กกว่าแพลน — คาดเนื้อทั้งกะลดลงประมาณ ${fmt(Math.abs(totalDeltaKg))} กก.`
        : `อุ๊ย! ไก่เข้าจริงน้อยกว่าแพลน ${fmt(Math.abs(diffLiveKg))} กก. (${fmtSigned(diffLivePct, 1)}%)`;
    }
    if (mood === 'surplus') {
      return isPartialDay
        ? `เย้! ไก่จริงตัวใหญ่กว่าแพลน — คาดเนื้อทั้งกะเพิ่มขึ้นประมาณ +${fmt(Math.abs(totalDeltaKg))} กก.`
        : `เย้! ไก่เข้าจริงมากกว่าแพลน +${fmt(Math.abs(diffLiveKg))} กก. (${fmtSigned(diffLivePct, 1)}%)`;
    }
    return `ไก่มาตรงตามแพลนนิ่งใกล้เคียงมาก (${fmtSigned(diffAvgKg, 2)} กก./ตัว) · เดินยอดขายตามแผนได้สบายเลย!`;
  }, [
    isApplied,
    hasPlanningBasis,
    hasActualData,
    actualTruckCount,
    planTotalBirds,
    planAvgKg,
    mood,
    isPartialDay,
    totalDeltaKg,
    diffLiveKg,
    diffLivePct,
    diffAvgKg,
  ]);

  const cutPreviewRows = useMemo(() => {
    return DAILY_CUT_KEYS.map((cut) => {
      const baseB = getBaseRemaining('B', cut);
      const baseA = getBaseRemaining('A', cut);
      const deltaB = Math.round(cutDeltaB[cut] || 0);
      const deltaA = Math.round(cutDeltaA[cut] || 0);
      const deltaTotal = Math.round(totalCutDelta[cut] || 0);
      const nextB = Math.max(0, baseB + deltaB);
      const nextA = Math.max(0, baseA + deltaA);
      return {
        cut,
        label: DAILY_CUT_LABELS[cut],
        baseB,
        baseA,
        baseTotal: baseB + baseA,
        deltaTotal,
        nextB,
        nextA,
        nextTotal: nextB + nextA,
      };
    }).filter((r) => r.baseTotal > 0 || r.deltaTotal !== 0);
  }, [getBaseRemaining, cutDeltaB, cutDeltaA, totalCutDelta]);

  const handleConfirmApply = () => {
    onApplyAdjustment();
    setAppliedSig(varianceSignature);
    setDismissedSig(null);
  };

  const handleDismiss = () => {
    onKeepPlan();
    setDismissedSig(varianceSignature);
  };

  return (
    <motion.section
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className={`rounded-3xl border-2 p-4 md:p-5 shadow-md backdrop-blur-xl flex flex-col gap-4 transition-colors ${theme.card}`}
    >
      {/* Top Row: Mascot + Headline + Quick Navigation */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <NongKaiMoodSvg mood={mood} />
          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-[11.5px] font-bold shadow-2xs ${theme.badge}`}
              >
                <CuteIcon
                  name={
                    mood === 'short'
                      ? 'warning'
                      : mood === 'applied' || mood === 'ok'
                        ? 'check'
                        : mood === 'surplus'
                          ? 'sparkles'
                          : 'calendar'
                  }
                  size={14}
                />
                {theme.badgeText}
              </span>
              {isPartialDay && hasActualData && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-label text-[11px] font-semibold">
                  รถเข้าแล้ว {matchedTruckCount}/{internalPlanTruckCount} คัน · คำนวณคาดการณ์ทั้งกะ
                </span>
              )}
            </div>
            <h2 className={`font-display text-[16px] md:text-[17.5px] font-bold leading-snug ${theme.accentText}`}>
              {headline}
            </h2>
            <p className="font-body text-[12.5px] text-slate-600 dark:text-slate-300 mt-1">
              {hasActualData && hasVarianceToPrompt && !isApplied && !isDismissed
                ? 'ระบบจะยังไม่แก้เลขขายให้อัตโนมัตินะ — เช็กตารางเทียบก่อน แล้วค่อยกดยืนยันได้เลย'
                : `เทียบฐานแพลนนิ่ง (กะ B ${shiftBLabel} + กะ A ${shiftALabel}) กับรถไก่จริงจากกลุ่ม LINE`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onGoToTab('planning')}
            className="h-9 px-3 rounded-xl border border-slate-300/80 dark:border-slate-600 bg-white/85 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-100 font-label text-[12.5px] font-bold whitespace-nowrap transition-colors flex items-center gap-1.5"
          >
            <CuteIcon name="edit" size={15} />
            แก้ฐานแพลน
          </button>
          <button
            type="button"
            onClick={() => onGoToTab('trucks')}
            className="h-9 px-3 rounded-xl border border-amber-300/80 dark:border-amber-700 bg-amber-50/90 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-100 font-label text-[12.5px] font-bold whitespace-nowrap transition-colors flex items-center gap-1.5"
          >
            <CuteIcon name="truck" size={16} />
            ลงรถจริง LINE
          </button>
        </div>
      </div>

      {/* Always-visible Planning Reference Basis vs Actual LINE Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Card 1: Planning Reference Basis */}
        <div className="rounded-2xl border border-sky-200/80 dark:border-sky-800/70 bg-white/85 dark:bg-slate-900/65 p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12.5px] font-bold text-sky-800 dark:text-sky-200 flex items-center gap-1.5">
              <CuteIcon name="doc" size={16} />
              ฐานอ้างอิงที่แพลนนิ่งใช้วางแผน
            </span>
            <span className="font-mono text-[12px] font-bold text-sky-700 dark:text-sky-300 tabular-nums">
              {hasPlanningBasis ? `${fmt(planTotalLiveKg, 0)} กก.` : 'ยังไม่กรอก'}
            </span>
          </div>

          {hasPlanningBasis ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono tabular-nums">
                <span className="text-[19px] font-bold text-slate-900 dark:text-white">
                  {fmt(planTotalBirds)} <span className="text-[12.5px] font-label font-semibold text-slate-500">ตัว</span>
                </span>
                <span className="text-[16px] font-bold text-sky-700 dark:text-sky-300">
                  เฉลี่ย {fmt(planAvgKg, 2)} <span className="text-[12px] font-label font-semibold text-slate-500">กก./ตัว</span>
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {basisGroups.map((g) => (
                  <span
                    key={`${g.shift}-${g.chickenType}`}
                    className={`px-2.5 py-1 rounded-xl font-label text-[11.5px] font-semibold tabular-nums ${
                      g.shift === 'B'
                        ? 'bg-orange-50 text-orange-800 border border-orange-200/80 dark:bg-orange-950/40 dark:text-orange-200 dark:border-orange-800/70'
                        : 'bg-blue-50 text-blue-800 border border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-800/70'
                    }`}
                  >
                    กะ {g.shift} · {g.chickenType}: {fmt(g.birds)} ตัว ({fmt(g.avgKg, 2)} กก.)
                    {g.wholeSaleBirds ? ` · ขายตัว ${fmt(g.wholeSaleBirds)}` : ''}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="font-body text-[12.5px] text-slate-500 dark:text-slate-400">
              กด &ldquo;แก้ฐานแพลน&rdquo; เพื่อแนบจำนวนตัวและน้ำหนักเฉลี่ยที่แพลนนิ่งใช้อ้างอิง หรืออัปโหลดรูปใบแพลนนิ่งให้ AI อ่าน
            </p>
          )}
        </div>

        {/* Card 2: Actual Arriving Trucks from LINE */}
        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/70 bg-white/85 dark:bg-slate-900/65 p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12.5px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
              <CuteIcon name="truck" size={16} />
              รถไก่เข้าจริงจากกลุ่ม LINE ({actualTruckCount} คัน)
            </span>
            <span className="font-mono text-[12px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              {hasActualData ? `${fmt(actualTotalLiveKg, 0)} กก.` : 'รอข้อความ LINE'}
            </span>
          </div>

          {hasActualData ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono tabular-nums">
                <span className="text-[19px] font-bold text-slate-900 dark:text-white">
                  {fmt(actualTotalBirds)} <span className="text-[12.5px] font-label font-semibold text-slate-500">ตัว</span>
                </span>
                <span
                  className={`text-[16px] font-bold ${
                    diffAvgKg < -0.02
                      ? 'text-rose-600 dark:text-rose-400'
                      : diffAvgKg > 0.02
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  เฉลี่ย {fmt(actualAvgKg, 2)} <span className="text-[12px] font-label font-semibold text-slate-500">กก./ตัว</span>
                </span>
                {hasPlanningBasis && planAvgKg > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-lg font-mono text-[11.5px] font-bold ${
                      diffAvgKg < -0.02
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        : diffAvgKg > 0.02
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {fmtSigned(diffAvgKg, 2)} กก./ตัว
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {avgRows
                  .filter((r) => r.actualTruckCount > 0)
                  .map((r) => (
                    <span
                      key={`${r.shift}-${r.chickenType}`}
                      className={`px-2.5 py-1 rounded-xl font-label text-[11.5px] font-semibold tabular-nums border ${
                        r.diffAvgKg < -0.02
                          ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/45 dark:text-rose-200 dark:border-rose-800'
                          : r.diffAvgKg > 0.02
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/45 dark:text-emerald-200 dark:border-emerald-800'
                            : 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-700'
                      }`}
                    >
                      กะ {r.shift} · {r.chickenType}: {r.actualTruckCount} คัน · {fmt(r.actualAvgKg, 2)} vs {fmt(r.planAvgKg, 2)} กก. ({fmtSigned(r.diffAvgKg, 2)})
                    </span>
                  ))}
                {hasPlanningBasis && !isPartialDay && (
                  <span className="px-2.5 py-1 rounded-xl font-label text-[11.5px] font-semibold tabular-nums bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    จำนวนตัวต่างกัน {fmtSigned(diffBirds)} ตัว
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className="font-body text-[12.5px] text-slate-500 dark:text-slate-400">
              อัปโหลดรูปข้อความยอดเชือดจากกลุ่ม LINE ในแท็บ &ldquo;ลงรถจริง LINE&rdquo; น้องไก่จะช่วยเทียบกับฐานแพลนนิ่งให้ทันที
            </p>
          )}
        </div>
      </div>

      {/* Dismissed Reopen Bar */}
      <AnimatePresence>
        {hasVarianceToPrompt && isDismissed && !isApplied && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/75 dark:bg-slate-900/55 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5"
          >
            <span className="font-label text-[12.5px] text-slate-600 dark:text-slate-300">
              ตอนนี้คงเลขแพลนเดิมไว้ก่อน (ยังไม่ได้ปรับตามไก่จริง {fmtSigned(totalDeltaKg, 0)} กก.)
            </span>
            <button
              type="button"
              onClick={() => setDismissedSig(null)}
              className="h-8 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-label text-[12px] font-bold transition-colors"
            >
              ดูแจ้งเตือนผลต่างอีกครั้ง
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cute Confirm-Before-Adjust Variance Preview Table & Actions */}
      <AnimatePresence>
        {hasVarianceToPrompt && !isDismissed && !isApplied && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="rounded-2xl border border-rose-200/90 dark:border-rose-800/70 bg-white/90 dark:bg-slate-900/80 overflow-hidden shadow-xs"
          >
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-amber-50/90 via-rose-50/60 to-sky-50/60 dark:from-amber-950/35 dark:via-rose-950/30 dark:to-sky-950/25 border-b border-slate-200/80 dark:border-slate-700/80">
              <div>
                <p className="font-display text-[14.5px] font-bold text-slate-900 dark:text-white">
                  เปรียบเทียบเลขขายเดิม vs เลขที่แนะนำหลังเทียบไก่จริง
                </p>
                <p className="font-body text-[12px] text-slate-600 dark:text-slate-300">
                  กดยืนยันเมื่อพร้อมปรับเลข Remaining (กะ B + กะ A) ให้ตรงกับไก่จริง
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreviewTable((v) => !v)}
                className="h-8 px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white/80 dark:bg-slate-800 font-label text-[12px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1"
              >
                {showPreviewTable ? 'ซ่อนตาราง' : 'ดูรายชิ้นส่วน'}
                <CuteIcon name={showPreviewTable ? 'chevron-up' : 'chevron-down'} size={14} />
              </button>
            </div>

            {showPreviewTable && cutPreviewRows.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 font-label text-[11.5px] text-slate-600 dark:text-slate-300">
                      <th className="py-2 pl-4 pr-2 text-left">ชิ้นส่วน</th>
                      <th className="py-2 px-2 text-right">เลขเดิม (ตามแพลน)</th>
                      <th className="py-2 px-2 text-right">ผลต่างไก่จริง</th>
                      <th className="py-2 pl-2 pr-4 text-right text-blue-700 dark:text-blue-300">
                        เลขแนะนำใหม่
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {cutPreviewRows.map((row) => (
                      <tr
                        key={row.cut}
                        className="border-b border-slate-100 dark:border-slate-800/80 last:border-b-0"
                      >
                        <td className="py-2 pl-4 pr-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          {fmt(row.baseTotal)}
                          <span className="block text-[10.5px] text-slate-400">
                            B:{fmt(row.baseB)} · A:{fmt(row.baseA)}
                          </span>
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-mono font-bold tabular-nums ${
                            row.deltaTotal < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : row.deltaTotal > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400'
                          }`}
                        >
                          {row.deltaTotal !== 0 ? `${fmtSigned(row.deltaTotal)} กก.` : '—'}
                        </td>
                        <td className="py-2 pl-2 pr-4 text-right font-mono font-bold tabular-nums text-blue-700 dark:text-blue-300 bg-blue-50/40 dark:bg-blue-950/25">
                          {fmt(row.nextTotal)} กก.
                          <span className="block text-[10.5px] font-medium text-blue-600/80 dark:text-blue-300/80">
                            B:{fmt(row.nextB)} · A:{fmt(row.nextA)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="px-4 py-3 bg-slate-50/75 dark:bg-slate-800/40 border-t border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-center justify-end gap-2.5">
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={handleDismiss}
                className="h-10 px-4 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-label text-[13px] font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                คงเลขแพลนไว้ก่อน
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleConfirmApply}
                className={`h-10 px-5 rounded-2xl text-white font-label text-[13px] font-bold shadow-md flex items-center gap-2 transition-all ${
                  mood === 'short'
                    ? 'bg-gradient-to-r from-rose-500 to-orange-500 hover:from-rose-600 hover:to-orange-600'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700'
                }`}
              >
                <CuteIcon name="check" size={16} />
                กดยืนยันปรับยอดตามไก่จริง
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Quick Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-label text-[12px] text-slate-600 dark:text-slate-300">
          {internalPlanTruckCount > 0 && (
            <span>
              คิวโรงงาน {internalPlanTruckCount} คัน · ตรงคิว {matchedTruckCount} คัน
            </span>
          )}
          {planOnlyLabels.length > 0 && hasActualData && (
            <span className="text-amber-700 dark:text-amber-300">
              รอรถจริง: {planOnlyLabels.slice(0, 3).join(', ')}
              {planOnlyLabels.length > 3 ? ` +${planOnlyLabels.length - 3}` : ''}
            </span>
          )}
          {actualOnlyLabels.length > 0 && (
            <span className="text-emerald-700 dark:text-emerald-300">
              เพิ่มนอกคิว: {actualOnlyLabels.slice(0, 3).join(', ')}
              {actualOnlyLabels.length > 3 ? ` +${actualOnlyLabels.length - 3}` : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {showSurplusButton && onSendToSurplus && (
            <button
              type="button"
              onClick={onSendToSurplus}
              className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-label text-[12.5px] font-bold whitespace-nowrap transition-colors"
            >
              ส่งขายของเหลือ →
            </button>
          )}
          <button
            type="button"
            onClick={onPushToPreorder}
            className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-label text-[12.5px] font-bold whitespace-nowrap transition-colors"
          >
            ส่งยอดไปหน้าขายล่วงหน้า 14 กะ →
          </button>
        </div>
      </div>
    </motion.section>
  );
};
