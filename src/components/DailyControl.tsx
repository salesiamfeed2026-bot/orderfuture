import React, { useMemo, useRef, useState } from 'react';
import { useDailyControlPlans } from '../hooks/useDailyControlPlans';
import {
  DAYS_SHORT,
  SALE_DAY_ORDER,
  formatSaleDayDate,
  formatThaiDayDate,
  useAppStore,
} from '../store/useAppStore';
import type {
  ActualTruckEntry,
  ChickenType,
  DailyControlTabId,
  DailyCutKey,
  DailySkuKey,
  LiveBirdCatchEntry,
  PlannedTruckEntry,
  ShiftCode,
} from '../types';
import {
  analyzePlanningDocument,
  analyzeQueueSheet,
  analyzeTruckLineMessages,
  listExcelSheetNames,
  type ExtractedPlanningDay,
  type ExtractedTruckItem,
  type QueueExtractionResult,
} from '../utils/aiDocumentClient';
import {
  CHICKEN_TYPES,
  computeDailyControlResult,
  createSample2212Plan,
  DAILY_CUT_KEYS,
  DAILY_CUT_LABELS,
  DAILY_DISPATCH_CHANNELS,
  DAILY_SKU_LIST,
  getPreviousIsoDate,
  round2,
} from '../utils/dailyControlEngine';
import { AnimatePresence, motion } from 'motion/react';
import { exportElementToPdf, exportElementToPng } from '../utils/pdfExport';
import {
  formatFullThaiDate,
  formatShortThaiDayDate,
  getDayOfWeekOf,
  getLocalTodayIso,
  getSundayIsoOf,
} from '../utils/dateHelpers';
import { getWeekdayColor } from '../utils/weekdayColors';
import { CuteIcon, mapLegacyIcon, type CuteIconName } from './CuteIcons';
import { CuteChickenSprite } from './CuteChickenSprite';
import {
  WorkflowStepFooter,
  WorkflowStepper,
  type WorkflowStepItem,
} from './WorkflowStepNav';

import { JewelWeekdayButton } from './MotionUI';
import { ShiftQueueVerificationCard } from './ShiftQueueVerificationCard';
import {
  evaluateActualVsPlan,
  readPlanningTrustRules,
  readProductCategories,
} from '../utils/planningOpsConfig';
import {
  getCustomerPriority,
  readCustomerPriorityMap,
} from '../utils/customerOpsStore';
import {
  PlanningVarianceAlert,
  type ActualTruckChip,
  type PlanningBasisGroup,
} from './PlanningVarianceAlert';

const CUSTOM_CUTS_STORAGE_KEY = 'siam_poultry_custom_cuts_v1';
const HIDDEN_SKUS_STORAGE_KEY = 'siam_poultry_hidden_skus_v1';

interface CustomCutItem {
  id: string;
  name: string;
  sourceCut: DailyCutKey;
  ratioPct: number;
  note?: string;
}

function readCustomCuts(): CustomCutItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_CUTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readHiddenSkus(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_SKUS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function addDaysIso(baseIso: string, delta: number): string {
  const parts = baseIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return baseIso;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + delta));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
}

function parsePlanningDateIso(
  dateLabel: string,
  fallbackWeekStartIso: string,
  dayIndex: number
): string {
  const m = String(dateLabel || '').trim().match(/(\d{1,2})\s*[\/\-]\s*(\d{1,2})(?:\s*[\/\-]\s*(\d{2,4}))?/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = m[3] ? Number(m[3]) : Number(fallbackWeekStartIso.slice(0, 4)) || new Date().getFullYear();
    if (year >= 2400) year -= 543;
    else if (year >= 50 && year < 100) year = 1957 + year; // Thai 2-digit BE e.g. 69 -> 2026
    else if (year < 50) year = 2000 + year;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2020 && year <= 2050) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const safeIdx = ((Math.round(Number(dayIndex) || 0) % 7) + 7) % 7;
  return addDaysIso(fallbackWeekStartIso, safeIdx);
}

interface PlanningPreviewGroup {
  saleDayIso: string;
  B?: ExtractedPlanningDay;
  A?: ExtractedPlanningDay;
  totalRemainingKg: number;
}

function fmt(val: number, decimals = 0): string {
  if (!Number.isFinite(val)) return '0';
  return val.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtSigned(val: number, decimals = 2): string {
  if (Math.abs(val) < 0.005) return '0';
  const sign = val > 0 ? '+' : '−';
  return `${sign}${fmt(Math.abs(val), decimals)}`;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const SALES_REMAINING_KEY = 'siam_poultry_sales_remaining_v1';

type SalesRemainingDay = {
  B: Record<DailyCutKey, number>;
  A: Record<DailyCutKey, number>;
};

const SAMPLE_2212_REMAINING: SalesRemainingDay = {
  B: {
    BB: 10129,
    BIL: 1707,
    FL: 1756,
    Wing: 3151,
    โครง: 8963,
    เครื่องใน: 1797,
    ขาซี: 1382,
  },
  A: {
    BB: 17521,
    BIL: 13507,
    FL: 2877,
    Wing: 4093,
    โครง: 14137,
    เครื่องใน: 2676,
    ขาซี: 1415,
  },
};

function readSalesRemainingMap(): Record<string, SalesRemainingDay> {
  try {
    const raw = localStorage.getItem(SALES_REMAINING_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SalesRemainingDay>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSalesRemainingMap(map: Record<string, SalesRemainingDay>): void {
  try {
    localStorage.setItem(SALES_REMAINING_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

const APPLIED_VARIANCE_KEY = 'siam_poultry_applied_variance_v1';

function readAppliedVarianceMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(APPLIED_VARIANCE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAppliedVarianceMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(APPLIED_VARIANCE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export const DailyControl: React.FC = () => {
  const {
    state,
    isDark,
    toggleTheme,
    setScreen,
    dailyControlTab,
    setDailyControlTab,
    showToast,
    updateShiftCell,
    addSurplusLotsBatch,
  } = useAppStore();
  const { getPlan, savePlan, syncState } = useDailyControlPlans();

  // Real local today by default — user can pick ANY date with the calendar picker or weekday buttons
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const [selectedDayKey, setSelectedDayKey] = useState<string>(() => getLocalTodayIso());
  const selectedDayIdx = useMemo(() => getDayOfWeekOf(selectedDayKey), [selectedDayKey]);
  const activeWeekStartIso = useMemo(() => getSundayIsoOf(selectedDayKey), [selectedDayKey]);

  const activeTab = dailyControlTab;
  const setActiveTab = setDailyControlTab;
  const [showYieldEditor, setShowYieldEditor] = useState(false);
  const [showAdvancedFactory, setShowAdvancedFactory] = useState(false);
  const [salesRemMap, setSalesRemMap] = useState<Record<string, SalesRemainingDay>>(() =>
    readSalesRemainingMap()
  );
  const [appliedVarMap, setAppliedVarMap] = useState<Record<string, string>>(() =>
    readAppliedVarianceMap()
  );

  // AI Truck parser state
  const [aiTruckText, setAiTruckText] = useState('');
  const [aiTruckFile, setAiTruckFile] = useState<File | null>(null);
  const [aiTruckLoading, setAiTruckLoading] = useState(false);
  const [aiTruckError, setAiTruckError] = useState<string | null>(null);
  const [aiTruckPreview, setAiTruckPreview] = useState<ExtractedTruckItem[] | null>(null);
  const [aiTruckSummary, setAiTruckSummary] = useState('');
  const truckFileRef = useRef<HTMLInputElement | null>(null);

  // AI Queue Sheet parser state
  const [aiQueueFile, setAiQueueFile] = useState<File | null>(null);
  const [aiQueueLoading, setAiQueueLoading] = useState(false);
  const [aiQueueError, setAiQueueError] = useState<string | null>(null);
  const [aiQueuePreview, setAiQueuePreview] = useState<QueueExtractionResult | null>(null);
  const queueFileRef = useRef<HTMLInputElement | null>(null);

  // AI Planning parser state (supports Excel sheet picker + multi-day preview before save)
  const [aiPlanFile, setAiPlanFile] = useState<File | null>(null);
  const [aiPlanSheets, setAiPlanSheets] = useState<string[]>([]);
  const [aiPlanSelectedSheet, setAiPlanSelectedSheet] = useState<string>('');
  const [aiPlanText, setAiPlanText] = useState('');
  const [aiPlanLoading, setAiPlanLoading] = useState(false);
  const [aiPlanError, setAiPlanError] = useState<string | null>(null);
  const [aiPlanSummary, setAiPlanSummary] = useState('');
  const [aiPlanPreview, setAiPlanPreview] = useState<PlanningPreviewGroup[] | null>(null);
  const [aiPlanCheckedIsos, setAiPlanCheckedIsos] = useState<string[]>([]);
  const planFileRef = useRef<HTMLInputElement | null>(null);

  // Manual quick-add truck state
  const [newPlanTruck, setNewPlanTruck] = useState<{
    shift: ShiftCode;
    chickenType: ChickenType;
    truckNo: string;
    birds: string;
    avgWeightKg: string;
    note: string;
  }>({
    shift: 'A',
    chickenType: 'ไก่ชำแหละ',
    truckNo: '',
    birds: '',
    avgWeightKg: '',
    note: '',
  });

  const [newActualTruck, setNewActualTruck] = useState<{
    shift: ShiftCode;
    chickenType: ChickenType;
    truckNo: string;
    truckType: string;
    farm: string;
    birds: string;
    boxes: string;
    avgWeightKg: string;
    catchingTeam: string;
  }>({
    shift: 'A',
    chickenType: 'ไก่ชำแหละ',
    truckNo: '',
    truckType: '10 ล้อ',
    farm: '',
    birds: '',
    boxes: '',
    avgWeightKg: '',
    catchingTeam: '',
  });

  // Sub-customer drawer state
  const [expandedSubSku, setExpandedSubSku] = useState<DailySkuKey | null>(null);
  const [newSub, setNewSub] = useState<{
    channel: string;
    customer: string;
    kg: string;
  }>({
    channel: DAILY_DISPATCH_CHANNELS[0],
    customer: '',
    kg: '',
  });

  // Export state
  const [isExporting, setIsExporting] = useState<'png' | 'pdf' | null>(null);
  const reportRef = useRef<HTMLDivElement | null>(null);

  // Sales-friendly Cutting Tab state (stored locally — zero Firestore schema changes)
  const [showFactoryCutting, setShowFactoryCutting] = useState(false);
  const [showFactory13Table, setShowFactory13Table] = useState(false);
  const [customCuts, setCustomCuts] = useState<CustomCutItem[]>(() => readCustomCuts());
  const [hiddenFactorySkus, setHiddenFactorySkus] = useState<string[]>(() => readHiddenSkus());
  const [newCustomCut, setNewCustomCut] = useState<{
    name: string;
    sourceCut: DailyCutKey;
    ratioPct: string;
    note: string;
  }>({
    name: '',
    sourceCut: 'BB',
    ratioPct: '100',
    note: '',
  });

  const saveCustomCuts = (next: CustomCutItem[]) => {
    setCustomCuts(next);
    try {
      localStorage.setItem(CUSTOM_CUTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const toggleHideFactorySku = (key: string) => {
    setHiddenFactorySkus((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      try {
        localStorage.setItem(HIDDEN_SKUS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const plan = getPlan(selectedDayKey);
  const computed = useMemo(() => computeDailyControlResult(plan), [plan]);

  const ts = computed.truckSummary;
  const hasActualData = plan.actualTrucks.length > 0;
  const hasPlanData =
    plan.plannedTrucks.length > 0 ||
    computed.planShiftB.totalMeatKg > 0 ||
    computed.planShiftA.totalMeatKg > 0;

  const shiftBLabel = useMemo(
    () => formatShortThaiDayDate(getPreviousIsoDate(selectedDayKey)),
    [selectedDayKey]
  );

  const shiftALabel = useMemo(
    () => formatShortThaiDayDate(selectedDayKey),
    [selectedDayKey]
  );

  // Live direct Remaining Meat (โซนล่างของไฟล์แพลนนิ่ง — หักศูนย์กระจายสินค้าแล้ว)
  const activeSalesOverride = salesRemMap[selectedDayKey] || null;
  const getBaseRemaining = (shift: ShiftCode, cut: DailyCutKey): number => {
    if (activeSalesOverride) {
      return Number(activeSalesOverride[shift][cut]) || 0;
    }
    return Math.round(
      shift === 'B' ? computed.remainingPlanB[cut] : computed.remainingPlanA[cut]
    );
  };

  const updateSalesRemainingField = (shift: ShiftCode, cut: DailyCutKey, val: string) => {
    const num = Math.max(0, Math.round(Number(val) || 0));
    setSalesRemMap((prev) => {
      const currentDay: SalesRemainingDay = prev[selectedDayKey]
        ? {
            B: { ...prev[selectedDayKey].B },
            A: { ...prev[selectedDayKey].A },
          }
        : {
            B: DAILY_CUT_KEYS.reduce(
              (acc, k) => ({ ...acc, [k]: Math.round(computed.remainingPlanB[k]) }),
              {} as Record<DailyCutKey, number>
            ),
            A: DAILY_CUT_KEYS.reduce(
              (acc, k) => ({ ...acc, [k]: Math.round(computed.remainingPlanA[k]) }),
              {} as Record<DailyCutKey, number>
            ),
          };
      currentDay[shift][cut] = num;
      const next = { ...prev, [selectedDayKey]: currentDay };
      writeSalesRemainingMap(next);
      return next;
    });
  };

  const resetSalesRemainingOverride = () => {
    setSalesRemMap((prev) => {
      const next = { ...prev };
      delete next[selectedDayKey];
      writeSalesRemainingMap(next);
      return next;
    });
    setAppliedVarMap((prev) => {
      const next = { ...prev };
      delete next[selectedDayKey];
      writeAppliedVarianceMap(next);
      return next;
    });
    showToast('รีเซ็ตกลับไปใช้ยอดคำนวณจากสูตรโรงงานแล้ว');
  };

  // Average-Weight Variance Projection:
  // Even when only a few LINE trucks have arrived, project the full-shift meat impact
  // using (Actual LINE Weighted Avg Kg - Plan Avg Kg) * Plan Birds * Yield%!
  const avgWeightProjection = useMemo(() => {
    const rows: {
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
    }[] = [];

    const cutDeltaB: Record<DailyCutKey, number> = {
      BB: 0, BIL: 0, FL: 0, Wing: 0, โครง: 0, เครื่องใน: 0, ขาซี: 0,
    };
    const cutDeltaA: Record<DailyCutKey, number> = {
      BB: 0, BIL: 0, FL: 0, Wing: 0, โครง: 0, เครื่องใน: 0, ขาซี: 0,
    };

    const specs: { shift: ShiftCode; chickenType: 'ไก่ชำแหละ' | 'ไก่ตอน' }[] = [
      { shift: 'A', chickenType: 'ไก่ชำแหละ' },
      { shift: 'B', chickenType: 'ไก่ชำแหละ' },
      { shift: 'B', chickenType: 'ไก่ตอน' },
      { shift: 'A', chickenType: 'ไก่ตอน' },
    ];

    specs.forEach(({ shift, chickenType }) => {
      const inp = plan.planning[shift];
      const planBirds =
        chickenType === 'ไก่ชำแหละ'
          ? inp.broilerBirds
          : Math.max(0, inp.caponBirds - inp.caponWholeSaleBirds);
      const planAvgKg = chickenType === 'ไก่ชำแหละ' ? inp.broilerAvgKg : inp.caponAvgKg;

      const matchingActual = plan.actualTrucks.filter(
        (t) => t.shift === shift && t.chickenType === chickenType && t.birds > 0 && t.avgWeightKg > 0
      );
      const actualBirds = matchingActual.reduce((s, t) => s + t.birds, 0);
      const actualLiveKg = matchingActual.reduce((s, t) => s + t.birds * t.avgWeightKg, 0);
      const actualAvgKg = actualBirds > 0 ? actualLiveKg / actualBirds : 0;

      if (planBirds <= 0 && actualBirds <= 0) return;

      const diffAvgKg = planAvgKg > 0 && actualAvgKg > 0 ? actualAvgKg - planAvgKg : 0;
      const diffAvgPct = planAvgKg > 0 && actualAvgKg > 0 ? (diffAvgKg / planAvgKg) * 100 : 0;
      const projectedLiveDeltaKg =
        planBirds > 0 && planAvgKg > 0 && actualAvgKg > 0 ? planBirds * diffAvgKg : 0;

      rows.push({
        shift,
        chickenType,
        planBirds,
        planAvgKg,
        actualTruckCount: matchingActual.length,
        actualBirds,
        actualAvgKg,
        diffAvgKg,
        diffAvgPct,
        projectedLiveDeltaKg,
      });

      if (projectedLiveDeltaKg !== 0) {
        const yieldSet =
          chickenType === 'ไก่ชำแหละ' ? plan.yieldConfig.broiler : plan.yieldConfig.capon;
        const target = shift === 'B' ? cutDeltaB : cutDeltaA;
        DAILY_CUT_KEYS.forEach((cut) => {
          target[cut] += projectedLiveDeltaKg * ((Number(yieldSet[cut]) || 0) / 100);
        });
      }
    });

    const totalCutDelta: Record<DailyCutKey, number> = {
      BB: Math.round(cutDeltaB.BB + cutDeltaA.BB),
      BIL: Math.round(cutDeltaB.BIL + cutDeltaA.BIL),
      FL: Math.round(cutDeltaB.FL + cutDeltaA.FL),
      Wing: Math.round(cutDeltaB.Wing + cutDeltaA.Wing),
      โครง: Math.round(cutDeltaB.โครง + cutDeltaA.โครง),
      เครื่องใน: Math.round(cutDeltaB.เครื่องใน + cutDeltaA.เครื่องใน),
      ขาซี: Math.round(cutDeltaB.ขาซี + cutDeltaA.ขาซี),
    };

    const totalDeltaKg = DAILY_CUT_KEYS.reduce((s, c) => s + totalCutDelta[c], 0);
    const hasAvgVariance = rows.some((r) => r.actualTruckCount > 0 && r.planAvgKg > 0);
    const primaryBroilerAlert = rows.find(
      (r) => r.chickenType === 'ไก่ชำแหละ' && r.actualTruckCount > 0 && r.planAvgKg > 0
    );

    return {
      rows,
      cutDeltaB,
      cutDeltaA,
      totalCutDelta,
      totalDeltaKg,
      hasAvgVariance,
      primaryBroilerAlert,
    };
  }, [plan.planning, plan.actualTrucks, plan.yieldConfig]);

  // Planning Reference Basis summary (แยกไก่เนื้อ+ตอน ออกจากไก่ย่าง/อินลุน เพื่อไม่ให้นน.เฉลี่ยเพี้ยน)
  const planningBasis = useMemo(() => {
    const groups: PlanningBasisGroup[] = [];
    let meatTotalBirds = 0;
    let meatTotalLiveKg = 0;

    (['B', 'A'] as ShiftCode[]).forEach((shift) => {
      const inp = plan.planning[shift];
      if (inp.caponBirds > 0) {
        groups.push({
          shift,
          chickenType: 'ไก่ตอน',
          birds: inp.caponBirds,
          avgKg: inp.caponAvgKg,
          wholeSaleBirds: inp.caponWholeSaleBirds || undefined,
        });
        meatTotalBirds += inp.caponBirds;
        meatTotalLiveKg += inp.caponBirds * (inp.caponAvgKg || 0);
      }
      if (inp.broilerBirds > 0) {
        groups.push({
          shift,
          chickenType: 'ไก่ชำแหละ',
          birds: inp.broilerBirds,
          avgKg: inp.broilerAvgKg,
        });
        meatTotalBirds += inp.broilerBirds;
        meatTotalLiveKg += inp.broilerBirds * (inp.broilerAvgKg || 0);
      }
      if (inp.roastBirds > 0) {
        groups.push({
          shift,
          chickenType: 'ไก่ย่าง',
          birds: inp.roastBirds,
          avgKg: inp.roastAvgKg,
        });
      }
      if (inp.inloonBirds > 0) {
        groups.push({
          shift,
          chickenType: 'ไก่ย่างอินลุน',
          birds: inp.inloonBirds,
          avgKg: inp.inloonAvgKg,
        });
      }
    });

    const isMeatType = (t: ChickenType) => t === 'ไก่ชำแหละ' || t === 'ไก่ตอน';
    const actualMeatTrucks = plan.actualTrucks.filter((t) => isMeatType(t.chickenType));
    const actualMeatBirds = actualMeatTrucks.reduce((s, t) => s + (t.birds || 0), 0);
    const actualMeatLiveKg = actualMeatTrucks.reduce(
      (s, t) => s + (t.birds || 0) * (t.avgWeightKg || 0),
      0
    );

    const actualTruckChips: ActualTruckChip[] = plan.actualTrucks.map((t, idx) => {
      const inp = plan.planning[t.shift];
      let planAvgKg = 0;
      if (t.chickenType === 'ไก่ชำแหละ') planAvgKg = inp.broilerAvgKg || 0;
      else if (t.chickenType === 'ไก่ตอน') planAvgKg = inp.caponAvgKg || 0;
      else if (t.chickenType === 'ไก่ย่าง') planAvgKg = inp.roastAvgKg || 0;
      else if (t.chickenType === 'ไก่ย่างอินลุน') planAvgKg = inp.inloonAvgKg || 0;

      const avgWeightKg = t.avgWeightKg || 0;
      const diffAvgKg = planAvgKg > 0 && avgWeightKg > 0 ? avgWeightKg - planAvgKg : 0;

      return {
        id: t.id || `truck-${idx}`,
        truckNo: t.truckNo || `คัน ${idx + 1}`,
        shift: t.shift,
        chickenType: t.chickenType,
        birds: t.birds || 0,
        avgWeightKg,
        planAvgKg,
        diffAvgKg,
      };
    });

    return {
      groups,
      meatTotalBirds,
      meatTotalLiveKg,
      actualMeatBirds,
      actualMeatLiveKg,
      actualTruckChips,
      hasBasis: meatTotalBirds > 0 && meatTotalLiveKg > 0,
    };
  }, [plan.planning, plan.actualTrucks]);

  const varianceSignature = useMemo(() => {
    return `${selectedDayKey}|${plan.actualTrucks.length}|${Math.round(
      planningBasis.actualMeatLiveKg
    )}|${Math.round(avgWeightProjection.totalDeltaKg)}|${
      planningBasis.meatTotalBirds
    }|${Math.round(planningBasis.meatTotalLiveKg)}`;
  }, [
    selectedDayKey,
    plan.actualTrucks.length,
    planningBasis.actualMeatLiveKg,
    planningBasis.meatTotalBirds,
    planningBasis.meatTotalLiveKg,
    avgWeightProjection.totalDeltaKg,
  ]);

  const isCurrentVarianceApplied = appliedVarMap[selectedDayKey] === varianceSignature;

  const handleApplyActualAdjustment = () => {
    setSalesRemMap((prev) => {
      const nextDay: SalesRemainingDay = {
        B: {} as Record<DailyCutKey, number>,
        A: {} as Record<DailyCutKey, number>,
      };
      DAILY_CUT_KEYS.forEach((cut) => {
        nextDay.B[cut] = Math.max(
          0,
          Math.round(getBaseRemaining('B', cut) + (avgWeightProjection.cutDeltaB[cut] || 0))
        );
        nextDay.A[cut] = Math.max(
          0,
          Math.round(getBaseRemaining('A', cut) + (avgWeightProjection.cutDeltaA[cut] || 0))
        );
      });
      const next = { ...prev, [selectedDayKey]: nextDay };
      writeSalesRemainingMap(next);
      return next;
    });
    setAppliedVarMap((prev) => {
      const next = { ...prev, [selectedDayKey]: varianceSignature };
      writeAppliedVarianceMap(next);
      return next;
    });
    showToast(
      `ยืนยันปรับยอดตามไก่จริงเรียบร้อยแล้ว! (${fmtSigned(avgWeightProjection.totalDeltaKg, 0)} กก.)`
    );
  };

  const handlePushAdjustedToPreorder = () => {
    const prevIdx = (selectedDayIdx + 6) % 7;
    const shiftBId = `${prevIdx}-B`;
    const shiftAId = `${selectedDayIdx}-A`;
    const map: { cut: DailyCutKey; match: string }[] = [
      { cut: 'BB', match: 'อก' },
      { cut: 'BIL', match: 'น่องติดสะโพก' },
      { cut: 'FL', match: 'สันใน' },
      { cut: 'โครง', match: 'โครง' },
    ];
    let updated = 0;
    map.forEach(({ cut, match }) => {
      const targetProd = state.products.find(
        (p) => p === match || p.includes(match) || (match === 'น่องติดสะโพก' && p === 'นส')
      );
      if (!targetProd) return;
      const dB = isCurrentVarianceApplied ? 0 : avgWeightProjection.cutDeltaB[cut] || 0;
      const dA = isCurrentVarianceApplied ? 0 : avgWeightProjection.cutDeltaA[cut] || 0;
      const valB = Math.max(0, Math.round(getBaseRemaining('B', cut) + dB));
      const valA = Math.max(0, Math.round(getBaseRemaining('A', cut) + dA));
      updateShiftCell(shiftBId, targetProd, valB);
      updateShiftCell(shiftAId, targetProd, valA);
      updated += 1;
    });
    if (updated > 0) {
      showToast(
        isCurrentVarianceApplied
          ? `ยืนยันส่งยอดที่ปรับตามไก่จริงแล้ว ${updated} สินค้า ไปหน้าขายล่วงหน้า 14 กะแล้ว!`
          : `ยืนยันส่งยอด ${updated} สินค้า ไปหน้าขายล่วงหน้า 14 กะแล้ว!`
      );
      setScreen('preorder-hub');
    } else {
      showToast('ไม่พบชื่อสินค้าที่ตรงกันในหน้าขายล่วงหน้า');
    }
  };

  // Handlers
  const handleLoadSample2212 = () => {
    savePlan(selectedDayKey, createSample2212Plan(selectedDayKey));
    setSalesRemMap((prev) => {
      const next = {
        ...prev,
        [selectedDayKey]: {
          B: { ...SAMPLE_2212_REMAINING.B },
          A: { ...SAMPLE_2212_REMAINING.A },
        },
      };
      writeSalesRemainingMap(next);
      return next;
    });
    showToast('โหลดตัวอย่าง 22/12 (ยอด Remaining Meat หักศูนย์แล้ว + นน.เฉลี่ย + รถจริงคันที่ 7–9) แล้ว');
  };

  const handleAnalyzeTrucks = async () => {
    setAiTruckError(null);
    setAiTruckLoading(true);
    try {
      const { result } = await analyzeTruckLineMessages({
        file: aiTruckFile,
        pastedText: aiTruckText,
      });
      if (!result.trucks || result.trucks.length === 0) {
        setAiTruckError('ไม่พบรายการรถไก่ในข้อความหรือรูปภาพนี้ กรุณาตรวจสอบข้อมูลแล้วลองใหม่');
      } else {
        setAiTruckPreview(result.trucks);
        setAiTruckSummary(result.summary);
        showToast(`AI อ่านพบรถไก่ ${result.trucks.length} คัน`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถอ่านข้อความได้';
      setAiTruckError(msg);
      showToast(msg);
    } finally {
      setAiTruckLoading(false);
    }
  };

  const handleImportPreviewTrucks = () => {
    if (!aiTruckPreview || aiTruckPreview.length === 0) return;
    const mapped: ActualTruckEntry[] = aiTruckPreview.map((t) => ({
      id: uid('at'),
      shift: t.shift,
      chickenType: t.chickenType,
      truckNo: t.truckNo,
      truckType: t.truckType || '10 ล้อ',
      farm: t.farm,
      birds: Math.max(0, Math.round(Number(t.birds) || 0)),
      boxes: Math.max(0, Math.round(Number(t.boxes) || 0)),
      avgWeightKg: round2(Math.max(0, Number(t.avgWeightKg) || 0)),
      catchingTeam: t.catchingTeam,
      note: t.note,
    }));
    savePlan(selectedDayKey, (prev) => ({
      ...prev,
      actualTrucks: [...prev.actualTrucks, ...mapped].slice(0, 80),
      supplyMode: 'actual',
    }));
    setAiTruckPreview(null);
    setAiTruckText('');
    setAiTruckFile(null);
    setAiTruckSummary('');
    showToast(`นำเข้ารถไก่จริง ${mapped.length} คัน และสลับเป็นโหมดยอดจริงแล้ว`);
  };

  const handleAnalyzeQueue = async () => {
    setAiQueueError(null);
    setAiQueueLoading(true);
    try {
      const { result } = await analyzeQueueSheet({ file: aiQueueFile });
      if (!result.trucks || result.trucks.length === 0) {
        setAiQueueError('ไม่พบรายการคิวไก่เข้าเชือดในไฟล์นี้ กรุณาตรวจสอบความคมชัดของรูปหรือไฟล์');
      } else {
        setAiQueuePreview(result);
        showToast(result.summary || `AI อ่านตารางคิวไก่ได้ ${result.trucks.length} คัน`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถอ่านตารางคิวไก่ได้';
      setAiQueueError(msg);
      showToast(msg);
    } finally {
      setAiQueueLoading(false);
    }
  };

  const handleImportQueue = (mode: 'replace' | 'append') => {
    if (!aiQueuePreview || aiQueuePreview.trucks.length === 0) return;
    const mappedTrucks: PlannedTruckEntry[] = aiQueuePreview.trucks.map((t, i) => ({
      id: uid('pt'),
      shift: t.shift,
      chickenType: t.chickenType,
      truckNo: String(i + 1),
      birds: Math.max(0, Math.round(Number(t.birds) || 0)),
      avgWeightKg: round2(Math.max(0, Number(t.avgWeightKg) || 0)),
      ...(t.queueTime ? { queueTime: t.queueTime } : {}),
      ...(t.weighTime ? { weighTime: t.weighTime } : {}),
      ...(t.slaughterTime ? { slaughterTime: t.slaughterTime } : {}),
      ...(t.truckPlate ? { truckPlate: t.truckPlate } : {}),
      ...(t.truckType ? { truckType: t.truckType } : {}),
      ...(t.lotNo ? { lotNo: t.lotNo } : {}),
      ...(t.farm ? { farm: t.farm } : {}),
      ...(t.batchCode ? { batchCode: t.batchCode } : {}),
      ...(t.ageDays > 0 ? { ageDays: t.ageDays } : {}),
      ...(t.sex ? { sex: t.sex } : {}),
      ...(t.isExternalContract ? { isExternalContract: true } : {}),
      ...(t.note ? { note: t.note } : {}),
    }));
    const mappedCatch: LiveBirdCatchEntry[] = (aiQueuePreview.liveCatch || []).map((c) => ({
      id: uid('lc'),
      chickenType: c.chickenType || 'ไก่เนื้อ',
      birds: Math.max(0, Math.round(Number(c.birds) || 0)),
      avgWeightKg: Math.max(0, Number(c.avgWeightKg) || 0),
      farm: c.farm,
      ...(c.sex ? { sex: c.sex } : {}),
      customer: c.customer,
      ...(c.note ? { note: c.note } : {}),
    }));
    savePlan(selectedDayKey, (prev) => ({
      ...prev,
      plannedTrucks:
        mode === 'replace'
          ? mappedTrucks.slice(0, 80)
          : [...prev.plannedTrucks, ...mappedTrucks].slice(0, 80),
      liveCatch:
        mode === 'replace'
          ? mappedCatch.slice(0, 40)
          : [...(prev.liveCatch || []), ...mappedCatch].slice(0, 40),
    }));
    setAiQueuePreview(null);
    setAiQueueFile(null);
    showToast(
      `นำเข้าคิวไก่ ${mappedTrucks.length} คัน${mappedCatch.length > 0 ? ` และจับไก่ขน ${mappedCatch.length} รายการ` : ''} แล้ว`
    );
  };

  const handleApplyQueueToPlanningBasis = () => {
    const internal = plan.plannedTrucks.filter((t) => !t.isExternalContract && t.birds > 0);
    if (internal.length === 0) {
      showToast('ยังไม่มีคิวไก่โรงงานในตารางให้ดึงยอด');
      return;
    }
    const calcGroup = (shift: ShiftCode, type: ChickenType) => {
      const rows = internal.filter((t) => t.shift === shift && t.chickenType === type);
      const birds = rows.reduce((s, r) => s + (r.birds || 0), 0);
      const liveKg = rows.reduce((s, r) => s + (r.birds || 0) * (r.avgWeightKg || 0), 0);
      return {
        count: rows.length,
        birds: Math.round(birds),
        avgKg: birds > 0 ? round2(liveKg / birds) : 0,
      };
    };

    const updatedShifts: string[] = [];
    savePlan(selectedDayKey, (prev) => {
      const nextB = { ...prev.planning.B };
      const nextA = { ...prev.planning.A };
      (['B', 'A'] as ShiftCode[]).forEach((shift) => {
        const target = shift === 'B' ? nextB : nextA;
        const broiler = calcGroup(shift, 'ไก่ชำแหละ');
        const capon = calcGroup(shift, 'ไก่ตอน');
        const roast = calcGroup(shift, 'ไก่ย่าง');
        const inloon = calcGroup(shift, 'ไก่ย่างอินลุน');
        if (broiler.count > 0) {
          target.broilerBirds = broiler.birds;
          if (broiler.avgKg > 0) target.broilerAvgKg = broiler.avgKg;
          updatedShifts.push(`กะ ${shift} ชำแหละ`);
        }
        if (capon.count > 0) {
          target.caponBirds = capon.birds;
          if (capon.avgKg > 0) target.caponAvgKg = capon.avgKg;
          updatedShifts.push(`กะ ${shift} ตอน`);
        }
        if (roast.count > 0) {
          target.roastBirds = roast.birds;
          if (roast.avgKg > 0) target.roastAvgKg = roast.avgKg;
          updatedShifts.push(`กะ ${shift} ย่าง`);
        }
        if (inloon.count > 0) {
          target.inloonBirds = inloon.birds;
          if (inloon.avgKg > 0) target.inloonAvgKg = inloon.avgKg;
          updatedShifts.push(`กะ ${shift} อินลุน`);
        }
      });
      return {
        ...prev,
        planning: { B: nextB, A: nextA },
      };
    });
    showToast(
      updatedShifts.length > 0
        ? `อัปเดตฐานแพลนจากคิวไก่ประกันแล้ว (${updatedShifts.join(', ')})`
        : 'ไม่พบข้อมูลจำนวนตัวที่อัปเดตได้'
    );
  };

  const handleSelectPlanningFile = async (file: File | null) => {
    setAiPlanFile(file);
    setAiPlanError(null);
    setAiPlanPreview(null);
    setAiPlanCheckedIsos([]);
    if (!file) {
      setAiPlanSheets([]);
      setAiPlanSelectedSheet('');
      return;
    }
    try {
      const sheets = await listExcelSheetNames(file);
      setAiPlanSheets(sheets);
      setAiPlanSelectedSheet(sheets[0] || '');
    } catch {
      setAiPlanSheets([]);
      setAiPlanSelectedSheet('');
    }
  };

  const hasExtractedRem = (d?: ExtractedPlanningDay) =>
    Boolean(
      d &&
        ((d.remBB || 0) > 0 ||
          (d.remBIL || 0) > 0 ||
          (d.remFL || 0) > 0 ||
          (d.remWing || 0) > 0 ||
          (d.remFrame || 0) > 0 ||
          (d.remOffal || 0) > 0 ||
          (d.remFeet || 0) > 0)
    );

  const sumExtractedRem = (d?: ExtractedPlanningDay) =>
    d
      ? Math.round(
          (d.remBB || 0) +
            (d.remBIL || 0) +
            (d.remFL || 0) +
            (d.remWing || 0) +
            (d.remFrame || 0) +
            (d.remOffal || 0) +
            (d.remFeet || 0)
        )
      : 0;

  const handleAnalyzePlanning = async () => {
    setAiPlanError(null);
    setAiPlanLoading(true);
    try {
      const { result } = await analyzePlanningDocument({
        weekStartDate: state.weekStartDate,
        file: aiPlanFile,
        pastedText: aiPlanText,
        preferredSheetName: aiPlanSelectedSheet || undefined,
      });
      if (!result.days || result.days.length === 0) {
        setAiPlanError('ไม่พบข้อมูลแผนเชือดในไฟล์นี้ กรุณาตรวจสอบไฟล์หรือลองเลือกชีทอื่น');
        return;
      }

      // Group every extracted shift into Sale Day pairs: shift B (D-1) + shift A (D) -> saleDayIso D
      const groupMap = new Map<string, PlanningPreviewGroup>();
      result.days.forEach((entry) => {
        const entryIso = parsePlanningDateIso(entry.dateLabel, activeWeekStartIso, entry.dayIndex);
        const saleDayIso = entry.shift === 'B' ? addDaysIso(entryIso, 1) : entryIso;
        const existing = groupMap.get(saleDayIso) || {
          saleDayIso,
          totalRemainingKg: 0,
        };
        if (entry.shift === 'B') existing.B = entry;
        else existing.A = entry;
        existing.totalRemainingKg = sumExtractedRem(existing.B) + sumExtractedRem(existing.A);
        groupMap.set(saleDayIso, existing);
      });

      const groups = Array.from(groupMap.values()).sort((a, b) =>
        a.saleDayIso.localeCompare(b.saleDayIso)
      );
      setAiPlanPreview(groups);
      setAiPlanCheckedIsos(groups.map((g) => g.saleDayIso));
      setAiPlanSummary(result.summary || `อ่านได้ทั้งหมด ${groups.length} วันขาย`);
      showToast(`AI อ่านไฟล์สำเร็จ! พบ ${groups.length} วัน — ตรวจตารางแล้วกดยืนยันลงทั้งหมดได้เลย`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ Planning ได้';
      setAiPlanError(msg);
      showToast(msg);
    } finally {
      setAiPlanLoading(false);
    }
  };

  const handleApplyPlanningPreview = () => {
    if (!aiPlanPreview || aiPlanCheckedIsos.length === 0) return;
    const chosen = aiPlanPreview.filter((g) => aiPlanCheckedIsos.includes(g.saleDayIso));
    if (chosen.length === 0) return;

    const remUpdates: Record<string, SalesRemainingDay> = {};

    chosen.forEach((g) => {
      const matchB = g.B;
      const matchA = g.A;
      savePlan(g.saleDayIso, (prev) => ({
        ...prev,
        planning: {
          B: matchB
            ? {
                broilerBirds: matchB.broilerBirds,
                broilerAvgKg: matchB.broilerAvgKg,
                gradeCKg: matchB.gradeCKg,
                caponBirds: matchB.caponBirds,
                caponAvgKg: matchB.caponAvgKg,
                caponWholeSaleBirds: matchB.caponWholeSaleBirds,
                roastBirds: matchB.roastBirds,
                roastAvgKg: matchB.roastAvgKg,
                roastWholeSaleBirds: matchB.roastWholeSaleBirds,
                inloonBirds: matchB.inloonBirds,
                inloonAvgKg: matchB.inloonAvgKg,
                inloonWholeSaleBirds: matchB.inloonWholeSaleBirds,
              }
            : prev.planning.B,
          A: matchA
            ? {
                broilerBirds: matchA.broilerBirds,
                broilerAvgKg: matchA.broilerAvgKg,
                gradeCKg: matchA.gradeCKg,
                caponBirds: matchA.caponBirds,
                caponAvgKg: matchA.caponAvgKg,
                caponWholeSaleBirds: matchA.caponWholeSaleBirds,
                roastBirds: matchA.roastBirds,
                roastAvgKg: matchA.roastAvgKg,
                roastWholeSaleBirds: matchA.roastWholeSaleBirds,
                inloonBirds: matchA.inloonBirds,
                inloonAvgKg: matchA.inloonAvgKg,
                inloonWholeSaleBirds: matchA.inloonWholeSaleBirds,
              }
            : prev.planning.A,
        },
        usageMeat: {
          B: matchB
            ? {
                BB: matchB.usageBB,
                BIL: matchB.usageBIL,
                FL: matchB.usageFL,
                Wing: matchB.usageWing,
                โครง: matchB.usageFrame,
                เครื่องใน: matchB.usageOffal,
                ขาซี: matchB.usageFeet,
              }
            : prev.usageMeat.B,
          A: matchA
            ? {
                BB: matchA.usageBB,
                BIL: matchA.usageBIL,
                FL: matchA.usageFL,
                Wing: matchA.usageWing,
                โครง: matchA.usageFrame,
                เครื่องใน: matchA.usageOffal,
                ขาซี: matchA.usageFeet,
              }
            : prev.usageMeat.A,
        },
      }));

      if (hasExtractedRem(matchB) || hasExtractedRem(matchA)) {
        remUpdates[g.saleDayIso] = {
          B: hasExtractedRem(matchB)
            ? {
                BB: Math.round(matchB?.remBB || 0),
                BIL: Math.round(matchB?.remBIL || 0),
                FL: Math.round(matchB?.remFL || 0),
                Wing: Math.round(matchB?.remWing || 0),
                โครง: Math.round(matchB?.remFrame || 0),
                เครื่องใน: Math.round(matchB?.remOffal || 0),
                ขาซี: Math.round(matchB?.remFeet || 0),
              }
            : salesRemMap[g.saleDayIso]?.B || {
                BB: 0, BIL: 0, FL: 0, Wing: 0, โครง: 0, เครื่องใน: 0, ขาซี: 0,
              },
          A: hasExtractedRem(matchA)
            ? {
                BB: Math.round(matchA?.remBB || 0),
                BIL: Math.round(matchA?.remBIL || 0),
                FL: Math.round(matchA?.remFL || 0),
                Wing: Math.round(matchA?.remWing || 0),
                โครง: Math.round(matchA?.remFrame || 0),
                เครื่องใน: Math.round(matchA?.remOffal || 0),
                ขาซี: Math.round(matchA?.remFeet || 0),
              }
            : salesRemMap[g.saleDayIso]?.A || {
                BB: 0, BIL: 0, FL: 0, Wing: 0, โครง: 0, เครื่องใน: 0, ขาซี: 0,
              },
        };
      }
    });

    if (Object.keys(remUpdates).length > 0) {
      setSalesRemMap((prev) => {
        const next = { ...prev, ...remUpdates };
        writeSalesRemainingMap(next);
        return next;
      });
    }

    if (!chosen.some((g) => g.saleDayIso === selectedDayKey)) {
      setSelectedDayKey(chosen[0].saleDayIso);
    }

    setAiPlanPreview(null);
    setAiPlanCheckedIsos([]);
    setAiPlanFile(null);
    setAiPlanSheets([]);
    setAiPlanSelectedSheet('');
    setAiPlanText('');
    showToast(`นำเข้าแผนแพลนนิ่งครบ ${chosen.length} วันเรียบร้อยแล้ว!`);
  };

  const handleAddPlannedTruck = () => {
    const birds = Math.round(Number(newPlanTruck.birds) || 0);
    const avg = round2(Number(newPlanTruck.avgWeightKg) || 0);
    if (birds <= 0 || avg <= 0) {
      showToast('กรุณากรอกจำนวนตัวและน้ำหนักเฉลี่ยแพลน');
      return;
    }
    const entry: PlannedTruckEntry = {
      id: uid('pt'),
      shift: newPlanTruck.shift,
      chickenType: newPlanTruck.chickenType,
      truckNo: newPlanTruck.truckNo.trim(),
      birds,
      avgWeightKg: avg,
      ...(newPlanTruck.note.trim() ? { note: newPlanTruck.note.trim() } : {}),
    };
    savePlan(selectedDayKey, (prev) => ({
      ...prev,
      plannedTrucks: [...prev.plannedTrucks, entry].slice(0, 80),
    }));
    setNewPlanTruck((p) => ({ ...p, truckNo: '', birds: '', avgWeightKg: '', note: '' }));
  };

  const handleAddActualTruck = () => {
    const birds = Math.round(Number(newActualTruck.birds) || 0);
    const avg = round2(Number(newActualTruck.avgWeightKg) || 0);
    if (birds <= 0 || avg <= 0) {
      showToast('กรุณากรอกจำนวนตัวและน้ำหนักเฉลี่ยจริง');
      return;
    }
    const entry: ActualTruckEntry = {
      id: uid('at'),
      shift: newActualTruck.shift,
      chickenType: newActualTruck.chickenType,
      truckNo: newActualTruck.truckNo.trim(),
      truckType: newActualTruck.truckType.trim() || '10 ล้อ',
      farm: newActualTruck.farm.trim(),
      birds,
      boxes: Math.max(0, Math.round(Number(newActualTruck.boxes) || 0)),
      avgWeightKg: avg,
      catchingTeam: newActualTruck.catchingTeam.trim(),
    };
    savePlan(selectedDayKey, (prev) => ({
      ...prev,
      actualTrucks: [...prev.actualTrucks, entry].slice(0, 80),
    }));
    setNewActualTruck((p) => ({
      ...p,
      truckNo: '',
      farm: '',
      birds: '',
      boxes: '',
      avgWeightKg: '',
      catchingTeam: '',
    }));
  };

  const handleSyncToPreorder = () => {
    const prevIdx = (selectedDayIdx + 6) % 7;
    const shiftBId = `${prevIdx}-B`;
    const shiftAId = `${selectedDayIdx}-A`;
    let updatedCount = 0;

    computed.skuRows.forEach((row) => {
      if (!row.meta.preorderProductName) return;
      // Find matching product name in workspace state
      const targetProd = state.products.find(
        (p) =>
          p === row.meta.preorderProductName ||
          p.includes(row.meta.preorderProductName || '') ||
          (row.meta.preorderProductName === 'น่องติดสะโพก' && (p === 'นส' || p.includes('น่อง')))
      );
      if (!targetProd) return;
      updateShiftCell(shiftBId, targetProd, Math.round(row.prodB));
      updateShiftCell(shiftAId, targetProd, Math.round(row.prodA));
      updatedCount += 1;
    });

    if (updatedCount > 0) {
      showToast(`ส่งยอดผลิต ${updatedCount} สินค้าหลัก (${plan.supplyMode === 'actual' ? 'ยอดจริง' : 'ยอดแพลน'}) ไปหน้าขายล่วงหน้าแล้ว`);
    } else {
      showToast('ไม่พบชื่อสินค้าหลักที่ตรงกับหน้าขายล่วงหน้า (อก/โครง/น่องติดสะโพก/สันใน)');
    }
  };

  const handleSendToSurplus = () => {
    const items = computed.skuRows
      .filter((r) => r.remainingToSell > 0)
      .map((r) => ({
        product: r.meta.shortName,
        remainingKg: round2(r.remainingToSell),
        ageDays: 0,
        condition: 'ปกติ' as const,
        announcedPrice:
          state.surplusPrices?.[r.meta.shortName] ||
          state.announcedPrices?.[r.meta.preorderProductName || ''] ||
          0,
        lotCode: selectedDayKey.slice(5).replace('-', ''),
      }));

    if (items.length === 0) {
      showToast('ไม่มีรายการคงเหลือที่ต้องขายเพิ่ม');
      return;
    }
    addSurplusLotsBatch(items);
    showToast(`ส่งยอดคงเหลือ ${items.length} SKU เข้าหน้าขายของเหลือรายวันแล้ว`);
    setScreen('daily-surplus');
  };

  const handleAddSubCustomer = () => {
    if (!expandedSubSku) return;
    const kg = round2(Number(newSub.kg) || 0);
    if (!newSub.customer.trim() || kg <= 0) {
      showToast('กรุณากรอกชื่อลูกค้าและจำนวนกก.');
      return;
    }
    savePlan(selectedDayKey, (prev) => ({
      ...prev,
      subCustomers: [
        ...prev.subCustomers,
        {
          id: uid('sc'),
          channel: newSub.channel,
          skuKey: expandedSubSku,
          customer: newSub.customer.trim(),
          kg,
        },
      ].slice(0, 200),
    }));
    setNewSub((p) => ({ ...p, customer: '', kg: '' }));
  };

  const summaryText = useMemo(() => {
    const lines = [
      `📊 สรุปเทียบแพลน & รถไก่จริง (${shiftALabel})`,
      `แหล่งยอด: ${plan.supplyMode === 'actual' ? 'ยอดรถจริง (Actual)' : 'ยอดแพลน (Planning)'}`,
      '',
      `🚛 รถไก่: แพลน ${fmt(ts.totalPlanBirds)} ตัว (${fmt(ts.totalPlanWeightKg, 2)} กก.)`,
      `   จริง ${fmt(ts.totalActualBirds)} ตัว (${fmt(ts.totalActualWeightKg, 2)} กก.)`,
      `   ส่วนต่าง: ${fmtSigned(ts.diffWeightKg, 2)} กก. (${fmtSigned(ts.diffPct, 1)}%)`,
      '',
      `🍗 คงเหลือที่ต้องขายเพิ่ม (${DAILY_SKU_LIST.length} SKU):`,
      ...computed.skuRows
        .filter((r) => r.availableTotal !== 0 || r.remainingToSell !== 0)
        .map(
          (r) =>
            `• ${r.meta.shortName}: รวม ${fmt(r.availableTotal)} | จ่าย ${fmt(r.dispatchATotal)} | เหลือ ${fmt(r.remainingToSell)} กก.`
        ),
      '',
      `รวมเหลือขาย: ${fmt(computed.totalRemainingToSell)} กก. (${fmt(computed.totalRemainingToSellMt, 2)} ตัน)`,
    ];
    return lines.join('\n');
  }, [shiftALabel, plan.supplyMode, ts, computed]);

  const handleCopyLine = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      showToast('คัดลอกสรุปส่ง LINE แล้ว');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = summaryText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('คัดลอกสรุปส่ง LINE แล้ว');
    }
  };

  const handleExportReport = async (type: 'png' | 'pdf') => {
    if (!reportRef.current) return;
    setIsExporting(type);
    try {
      const baseName = `เทียบแพลนรถไก่-${selectedDayKey}`;
      if (type === 'png') {
        await exportElementToPng(reportRef.current, `${baseName}.png`);
        showToast('บันทึกรูป PNG เรียบร้อยแล้ว');
      } else {
        await exportElementToPdf(reportRef.current, `${baseName}.pdf`, {
          orientation: 'landscape',
        });
        showToast('ดาวน์โหลดไฟล์ PDF เรียบร้อยแล้ว');
      }
    } catch {
      showToast('ไม่สามารถส่งออกไฟล์ได้ กรุณาลองอีกครั้ง');
    } finally {
      setIsExporting(null);
    }
  };

  const tabs: WorkflowStepItem<DailyControlTabId>[] = [
    {
      id: 'planning',
      number: 1,
      label: 'ข้อมูลแพลนนิ่ง',
      sub: planningBasis.hasBasis
        ? `${fmt(planningBasis.meatTotalBirds)} ตัว`
        : 'กรอก/แนบไฟล์อ้างอิง',
      status: planningBasis.hasBasis ? 'done' : 'pending',
    },
    {
      id: 'queue',
      number: 2,
      label: 'คิวรถ กะ A/B',
      sub:
        plan.plannedTrucks.length > 0
          ? `${plan.plannedTrucks.length} คัน · เทียบแพลน`
          : 'รวมตัว·นน.เฉลี่ย เทียบแพลน',
      status: plan.plannedTrucks.length > 0 ? 'done' : 'pending',
    },
    {
      id: 'trucks',
      number: 3,
      label: 'รถเข้าจริง',
      sub:
        plan.actualTrucks.length > 0
          ? `${plan.actualTrucks.length} คัน · ลง LINE แล้ว`
          : 'ลงจาก LINE · ประเมิน % เนื้อ',
      status: plan.actualTrucks.length > 0 ? 'done' : 'pending',
    },
    {
      id: 'dispatch',
      number: 4,
      label: 'เสริม: ตัดแต่ง/ช่องทาง',
      sub: 'ตารางโรงงาน (ข้ามได้)',
      status: 'pending',
    },
  ];
  const normalizedDailyTab: DailyControlTabId =
    activeTab === 'cutting' ? 'dispatch' : activeTab;
  const dailyStepIdx = tabs.findIndex((t) => t.id === normalizedDailyTab);
  const currentDailyStep = tabs[Math.max(0, dailyStepIdx)];
  const prevDailyStep = dailyStepIdx > 0 ? tabs[dailyStepIdx - 1] : null;
  const nextDailyStep =
    dailyStepIdx >= 0 && dailyStepIdx < tabs.length - 1 ? tabs[dailyStepIdx + 1] : null;

  const updatePlanningField = (
    shift: ShiftCode,
    field: keyof typeof plan.planning.A,
    val: string
  ) => {
    const num = Math.max(0, Number(val) || 0);
    savePlan(selectedDayKey, (prev) => ({
      ...prev,
      planning: {
        ...prev.planning,
        [shift]: {
          ...prev.planning[shift],
          [field]: num,
        },
      },
    }));
  };

  const updateUsageField = (shift: ShiftCode, cut: DailyCutKey, val: string) => {
    const num = Math.max(0, Number(val) || 0);
    savePlan(selectedDayKey, (prev) => ({
      ...prev,
      usageMeat: {
        ...prev.usageMeat,
        [shift]: {
          ...prev.usageMeat[shift],
          [cut]: num,
        },
      },
    }));
  };

  const updateYieldPct = (group: 'broiler' | 'capon', cut: DailyCutKey, val: string) => {
    const num = Math.max(0, Math.min(100, Number(val) || 0));
    savePlan(selectedDayKey, (prev) => ({
      ...prev,
      yieldConfig: {
        ...prev.yieldConfig,
        [group]: {
          ...prev.yieldConfig[group],
          [cut]: num,
        },
      },
    }));
  };

  const stepColors: Record<string, { active: string; idle: string; badge: string; stepNum: string }> = {
    planning: {
      active: 'bg-blue-600 text-white border-blue-600 shadow-sm',
      idle: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 hover:border-blue-400',
      badge: 'bg-white/25 text-white',
      stepNum: '1',
    },
    queue: {
      active: 'bg-amber-500 text-white border-amber-500 shadow-sm',
      idle: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800 hover:border-amber-400',
      badge: 'bg-white/25 text-white',
      stepNum: '2',
    },
    trucks: {
      active: 'bg-rose-600 text-white border-rose-600 shadow-sm',
      idle: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:border-rose-400',
      badge: 'bg-white/25 text-white',
      stepNum: '3',
    },
    dispatch: {
      active: 'bg-violet-600 text-white border-violet-600 shadow-sm',
      idle: 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800 hover:border-violet-400',
      badge: 'bg-white/25 text-white',
      stepNum: '4',
    },
    cutting: {
      active: 'bg-violet-600 text-white border-violet-600 shadow-sm',
      idle: 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800 hover:border-violet-400',
      badge: 'bg-white/25 text-white',
      stepNum: '4',
    },
  };

  return (
    <div className="min-h-screen text-slate-900 dark:text-slate-50 flex flex-col">
      {/* Candy-Jewel Amber/Orange Header */}
      <header className="sticky top-[52px] lg:top-0 z-20 mx-3 md:mx-6 mt-2 md:mt-3 rounded-3xl glass-panel overflow-hidden border-2 border-amber-300/80 dark:border-amber-500/40 shadow-[0_12px_32px_-8px_rgba(245,158,11,0.32)] no-print">
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-orange-500 to-yellow-400" />
        <div className="px-4 md:px-5 py-3 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-amber-500/12 via-orange-400/8 to-yellow-300/12">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setScreen('home')}
              aria-label="กลับหน้าวันนี้"
              className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30 flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 active:scale-95 transition-transform"
            >
              <CuteIcon name="arrow-back" size={18} />
            </button>
            <span className="hidden sm:inline-flex w-10 h-10 rounded-2xl bg-white/85 dark:bg-slate-900/70 border border-amber-200 dark:border-amber-500/30 shadow-sm items-center justify-center shrink-0">
              <CuteChickenSprite variant="truck" size={30} active />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-[19px] md:text-[21px] font-extrabold bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 dark:from-amber-200 dark:via-orange-200 dark:to-yellow-200 bg-clip-text text-transparent leading-tight truncate">
                1. คิวรถ &amp; แพลนนิ่ง
              </h1>
              <p className="font-label text-[12px] font-semibold text-amber-900/80 dark:text-amber-100/80 truncate">
                วันขาย {shiftALabel} · ขั้นที่ {currentDailyStep.number} จาก {tabs.length} · กะ B ({shiftBLabel}) + กะ A ({shiftALabel})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-amber-200/80 dark:border-amber-500/30 shadow-inner">
              <button
                type="button"
                onClick={() => savePlan(selectedDayKey, (p) => ({ ...p, supplyMode: 'plan' }))}
                className={`px-3 py-1.5 rounded-xl font-label text-[12.5px] font-bold whitespace-nowrap cursor-pointer transition-all ${
                  plan.supplyMode === 'plan'
                    ? 'cta-amber-gradient text-white shadow-sm'
                    : 'text-amber-900/75 dark:text-amber-200/80 hover:bg-amber-50 dark:hover:bg-slate-800'
                }`}
              >
                ใช้ยอดแพลน
              </button>
              <button
                type="button"
                onClick={() => savePlan(selectedDayKey, (p) => ({ ...p, supplyMode: 'actual' }))}
                className={`px-3 py-1.5 rounded-xl font-label text-[12.5px] font-bold whitespace-nowrap cursor-pointer transition-all ${
                  plan.supplyMode === 'actual'
                    ? 'cta-emerald-gradient text-white shadow-sm'
                    : 'text-amber-900/75 dark:text-amber-200/80 hover:bg-amber-50 dark:hover:bg-slate-800'
                }`}
              >
                ใช้ยอดรถจริง
              </button>
            </div>

            <button
              type="button"
              onClick={handleLoadSample2212}
              className="h-9 px-3.5 rounded-xl bg-white/90 dark:bg-slate-900/80 hover:bg-amber-50 dark:hover:bg-slate-800 border border-amber-300/80 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 font-label text-[12.5px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer shadow-sm transition-transform hover:scale-[1.02]"
            >
              <span>โหลดตัวอย่าง 22/12</span>
            </button>

            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/40 font-label text-[12px] text-emerald-800 dark:text-emerald-200 font-bold whitespace-nowrap">
              <CuteIcon name={syncState === 'synced' ? 'cloud-done' : 'cloud'} size={16} />
              <span>{syncState === 'synced' ? 'ซิงก์แล้ว' : syncState === 'saving' ? 'กำลังบันทึก...' : 'ในเครื่อง'}</span>
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1400px] mx-auto px-3 md:px-6 py-4 pb-24 lg:pb-8 flex flex-col gap-4">
        {/* ACCURATE DATE PICKER BAR (Pick ANY date directly or jump to Today!) */}
        <section className="glass-card rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl glass-card-sky flex items-center justify-center shrink-0">
              <CuteIcon name="calendar" size={22} />
            </span>
            <div className="min-w-0">
              <p className="font-label text-[11.5px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span>วันที่กำลังลงข้อมูล</span>
                {selectedDayKey === todayIso ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[11px]">
                    วันนี้จริง
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[11px]">
                    วันนี้: {formatShortThaiDayDate(todayIso)}
                  </span>
                )}
              </p>
              <p className="font-display text-[16px] sm:text-[18px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                {formatFullThaiDate(selectedDayKey)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setSelectedDayKey((prev) => addDaysIso(prev, -1))}
              className="glass-control h-9 px-2.5 rounded-xl font-label text-[12.5px] font-semibold whitespace-nowrap"
            >
              ← วันก่อน
            </motion.button>

            <label className="relative flex items-center gap-1.5 h-9 px-3 rounded-xl glass-control font-mono text-[12.5px] font-semibold cursor-pointer hover:border-brand-red">
              <input
                type="date"
                value={selectedDayKey}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedDayKey(e.target.value);
                    showToast(`เลือกวัน ${formatFullThaiDate(e.target.value)} แล้ว`);
                  }
                }}
                aria-label="เลือกวันที่จะลงข้อมูล"
                className="bg-transparent text-slate-900 dark:text-white outline-none cursor-pointer font-mono text-[12.5px]"
              />
            </label>

            {selectedDayKey !== todayIso && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDayKey(todayIso);
                  showToast(`กลับมาวันนี้ (${formatFullThaiDate(todayIso)}) แล้ว`);
                }}
                className="h-9 px-3 rounded-md bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 font-label text-[12.5px] font-semibold whitespace-nowrap cursor-pointer"
              >
                วันนี้
              </button>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setSelectedDayKey((prev) => addDaysIso(prev, 1))}
              className="glass-control h-9 px-2.5 rounded-xl font-label text-[12.5px] font-semibold whitespace-nowrap"
            >
              วันถัดไป →
            </motion.button>
          </div>
        </section>

        {/* GLOSSY BOUNCY 7-WEEKDAY SELECTOR */}
        <section className="grid grid-cols-7 gap-2">
          {SALE_DAY_ORDER.map((dayIdx) => {
            const dayIso = addDaysIso(activeWeekStartIso, dayIdx);
            const dateLabel = formatShortThaiDayDate(dayIso);
            const dPlan = getPlan(dayIso);
            const count = dPlan.actualTrucks.length;
            const isToday = dayIso === todayIso;
            return (
              <JewelWeekdayButton
                key={dayIdx}
                dayIndex={dayIdx}
                label={DAYS_SHORT[dayIdx]}
                dateText={dateLabel}
                subText={count > 0 ? `${count} คัน` : isToday ? 'วันนี้' : undefined}
                isSelected={selectedDayKey === dayIso}
                onClick={() => setSelectedDayKey(dayIso)}
              />
            );
          })}
        </section>

        {/* LINEAR 4-STEP WORKFLOW BAR */}
        <WorkflowStepper
          steps={tabs}
          activeId={normalizedDailyTab}
          onSelect={setActiveTab}
          ariaLabel="ขั้นตอนตรวจคิวรถและแพลนนิ่ง"
        />

        {/* SLIM 1-LINE SUMMARY STRIP (Keeps tab content RIGHT above the fold!) */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/60 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-label">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="text-slate-600 dark:text-slate-300 tabular-nums">
              แพลน:{' '}
              <strong className="text-slate-900 dark:text-white font-mono">
                {planningBasis.hasBasis
                  ? `${fmt(planningBasis.meatTotalBirds)} ตัว (${fmt(
                      planningBasis.meatTotalLiveKg / planningBasis.meatTotalBirds,
                      2
                    )} กก.)`
                  : 'ยังไม่กรอก'}
              </strong>
            </span>
            <span className="text-slate-600 dark:text-slate-300 tabular-nums">
              ไก่เข้าจริง:{' '}
              <strong className="text-slate-900 dark:text-white font-mono">
                {plan.actualTrucks.length > 0 ? `${plan.actualTrucks.length} คัน` : 'รอลง LINE'}
              </strong>
            </span>
            <span className="text-slate-600 dark:text-slate-300 tabular-nums">
              คงเหลือขาย:{' '}
              <strong
                className={`font-mono ${
                  computed.totalRemainingToSell < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {fmt(computed.totalRemainingToSell, 0)} กก.
              </strong>
            </span>
          </div>

          {hasActualData &&
            hasPlanData &&
            !isCurrentVarianceApplied &&
            Math.abs(avgWeightProjection.totalDeltaKg) >= 20 &&
            activeTab !== 'trucks' && (
              <button
                type="button"
                onClick={() => setActiveTab('trucks')}
                className={`px-3 py-1 rounded-xl text-[12px] font-bold text-white transition-colors ${
                  avgWeightProjection.totalDeltaKg < 0
                    ? 'bg-rose-500 hover:bg-rose-600'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                พบผลต่าง {fmtSigned(avgWeightProjection.totalDeltaKg, 0)} กก. → กดตรวจเทียบ
              </button>
            )}
        </div>

        {/* ACTIVE TAB CONTENT (Visibly switches RIGHT below tabs!) */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab === 'cutting' ? 'dispatch' : activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="flex flex-col gap-4"
          >

        {/* TAB 2: CONTRACT CHICKEN QUEUE (ไก่ประกัน — upload revisions / edit birds & avg weight) */}
        {activeTab === 'queue' && (
          <div className="flex flex-col gap-4">
            <ShiftQueueVerificationCard
              shiftALabel={shiftALabel}
              shiftBLabel={shiftBLabel}
              plannedTrucks={plan.plannedTrucks}
              planningShiftA={plan.planning.A}
              planningShiftB={plan.planning.B}
              onAddTruck={(entry) => {
                savePlan(selectedDayKey, (prev) => ({
                  ...prev,
                  plannedTrucks: [...prev.plannedTrucks, entry].slice(0, 80),
                }));
                showToast(`เพิ่ม ${entry.truckNo} (${entry.birds.toLocaleString()} ตัว) เข้ากะ ${entry.shift} แล้ว`);
              }}
              onRemoveTruck={(id) => {
                savePlan(selectedDayKey, (prev) => ({
                  ...prev,
                  plannedTrucks: prev.plannedTrucks.filter((x) => x.id !== id),
                }));
              }}
              onApplyQueueToPlanning={handleApplyQueueToPlanningBasis}
            />

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* AI Slaughter Queue Importer */}
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 flex flex-col gap-3">
                <div>
                  <h2 className="font-display text-[16px] font-bold text-slate-900 dark:text-white">
                    แนบไฟล์คิวไก่ประกัน (Excel / รูป / PDF)
                  </h2>
                  <p className="font-body text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    เวลาไก่ประกันส่งไฟล์คิวมาใหม่หรือแจ้งแก้ไข แนบตรงนี้เพื่อดึงจำนวนตัว นน.เฉลี่ย และเวลาเชือดอัตโนมัติ
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => queueFileRef.current?.click()}
                    className="flex-1 min-w-[200px] h-11 px-3 rounded-xl border border-dashed border-amber-400 dark:border-amber-700 hover:border-amber-600 font-label text-[13px] font-semibold flex items-center justify-center gap-2 bg-white dark:bg-slate-900"
                  >
                    <CuteIcon name="upload" size={18} />
                    <span className="truncate">
                      {aiQueueFile ? aiQueueFile.name : 'เลือกรูป / Excel คิวไก่ประกัน'}
                    </span>
                  </button>
                  <input
                    ref={queueFileRef}
                    type="file"
                    accept="image/*,.pdf,.xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => setAiQueueFile(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    disabled={aiQueueLoading || !aiQueueFile}
                    onClick={() => void handleAnalyzeQueue()}
                    className="h-11 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-label text-[13px] font-bold disabled:opacity-50 whitespace-nowrap shrink-0 flex items-center gap-1.5"
                  >
                    <CuteIcon name="table" size={18} />
                    <span>{aiQueueLoading ? 'กำลังอ่านคิว...' : 'ให้ AI อ่านคิวไก่'}</span>
                  </button>
                </div>

                {aiQueueError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 px-3 py-2 font-body text-[13px]"
                  >
                    {aiQueueError}
                  </div>
                )}

                {aiQueuePreview && (
                  <div className="pt-3 border-t border-amber-200 dark:border-amber-800 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display text-[13.5px] font-bold">
                        {aiQueuePreview.dateLabel ? `วันที่ ${aiQueuePreview.dateLabel} · ` : ''}
                        {aiQueuePreview.trucks.length} คัน
                        {aiQueuePreview.liveCatch.length > 0
                          ? ` · จับไก่ขน ${aiQueuePreview.liveCatch.length}`
                          : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAiQueuePreview(null)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-label text-[12px] font-semibold whitespace-nowrap"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={() => handleImportQueue('append')}
                          className="px-2.5 py-1.5 rounded-lg border border-amber-400 bg-white dark:bg-slate-800 font-label text-[12px] font-semibold whitespace-nowrap"
                        >
                          เพิ่มต่อท้าย
                        </button>
                        <button
                          type="button"
                          onClick={() => handleImportQueue('replace')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-label text-[12px] font-bold whitespace-nowrap"
                        >
                          แทนที่คิวแพลนเดิม
                        </button>
                      </div>
                    </div>
                    <div className="max-h-56 overflow-auto rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800">
                      <table className="w-full text-left border-collapse text-[12.5px]">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                            <th className="py-1.5 pl-3 pr-2">กะ/เวลา</th>
                            <th className="py-1.5 pr-2">ทะเบียน</th>
                            <th className="py-1.5 pr-2">ฟาร์ม / Lot</th>
                            <th className="py-1.5 pr-2 text-right">ตัว</th>
                            <th className="py-1.5 pr-3 text-right">เฉลี่ย</th>
                          </tr>
                        </thead>
                        <tbody>
                          {aiQueuePreview.trucks.map((t, idx) => (
                            <tr
                              key={idx}
                              className="border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                            >
                              <td className="py-1.5 pl-3 pr-2 font-mono whitespace-nowrap">
                                {t.shift} {t.slaughterTime || t.queueTime}
                              </td>
                              <td className="py-1.5 pr-2 font-mono whitespace-nowrap">
                                {t.truckPlate || '-'}
                              </td>
                              <td className="py-1.5 pr-2 truncate max-w-[180px]">
                                {t.isExternalContract ? '[รับจ้าง] ' : ''}
                                {t.farm} {t.lotNo ? `(${t.lotNo})` : ''}
                              </td>
                              <td className="py-1.5 pr-2 text-right font-mono tabular-nums">
                                {fmt(t.birds)}
                              </td>
                              <td className="py-1.5 pr-3 text-right font-mono tabular-nums">
                                {fmt(t.avgWeightKg, t.avgWeightKg < 1.2 ? 3 : 2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <p className="font-label text-[12px] text-amber-900/75 dark:text-amber-200/75 mt-auto">
                  แถวรับจ้างเชือด (เช่น เบทาโกร) จะแยกออกจากไก่โรงงานอัตโนมัติ เพื่อให้ยอดตรงกับไฟล์แพลนนิ่ง
                </p>
              </section>

              {/* Quick Inline Revision Card: ไก่ประกันแจ้งเปลี่ยนจำนวนตัว/นน.เฉลี่ย? */}
              <section className="rounded-2xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-dark-surface-container-low p-4 flex flex-col gap-3 shadow-xs">
                <div>
                  <h2 className="font-display text-[17px] font-bold text-slate-900 dark:text-white">
                    แก้ด่วน · ไก่ประกันแจ้งเปลี่ยนจำนวนตัว / นน.เฉลี่ย
                  </h2>
                  <p className="font-body text-[13px] text-slate-600 dark:text-slate-300">
                    ถ้าแจ้งมาทางแชท/โทรศัพท์ พิมพ์แก้ตัวเลขตรงนี้ได้เลย ระบบจะใช้เป็นฐานเทียบกับไก่เข้าจริงทันที
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-orange-200/80 dark:border-orange-800/60 bg-orange-50/45 dark:bg-orange-950/25 p-3 flex flex-col gap-2">
                    <span className="font-label text-[12px] font-bold text-orange-800 dark:text-orange-200">
                      กะ B ({shiftBLabel}) · ไก่ตอน
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        value={plan.planning.B.caponBirds || ''}
                        onChange={(e) => updatePlanningField('B', 'caponBirds', e.target.value)}
                        placeholder="จำนวนตัว"
                        className="h-10 rounded-lg border border-orange-200 dark:border-orange-800 bg-white dark:bg-slate-900 px-2.5 font-mono text-[13.5px] font-bold text-right"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={plan.planning.B.caponAvgKg || ''}
                        onChange={(e) => updatePlanningField('B', 'caponAvgKg', e.target.value)}
                        placeholder="นน.เฉลี่ย"
                        className="h-10 rounded-lg border border-orange-200 dark:border-orange-800 bg-white dark:bg-slate-900 px-2.5 font-mono text-[13.5px] font-bold text-right"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/45 dark:bg-blue-950/25 p-3 flex flex-col gap-2">
                    <span className="font-label text-[12px] font-bold text-blue-800 dark:text-blue-200">
                      กะ A ({shiftALabel}) · ไก่ชำแหละ
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        value={plan.planning.A.broilerBirds || ''}
                        onChange={(e) => updatePlanningField('A', 'broilerBirds', e.target.value)}
                        placeholder="จำนวนตัว"
                        className="h-10 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 px-2.5 font-mono text-[13.5px] font-bold text-right"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={plan.planning.A.broilerAvgKg || ''}
                        onChange={(e) => updatePlanningField('A', 'broilerAvgKg', e.target.value)}
                        placeholder="นน.เฉลี่ย"
                        className="h-10 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 px-2.5 font-mono text-[13.5px] font-bold text-right"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex flex-col gap-2">
                    <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                      กะ B ({shiftBLabel}) · ไก่ย่าง
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        value={plan.planning.B.roastBirds || ''}
                        onChange={(e) => updatePlanningField('B', 'roastBirds', e.target.value)}
                        placeholder="จำนวนตัว"
                        className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-mono text-[13.5px] font-bold text-right"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={plan.planning.B.roastAvgKg || ''}
                        onChange={(e) => updatePlanningField('B', 'roastAvgKg', e.target.value)}
                        placeholder="นน.เฉลี่ย"
                        className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-mono text-[13.5px] font-bold text-right"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex flex-col gap-2">
                    <span className="font-label text-[12px] font-bold text-slate-700 dark:text-slate-200">
                      กะ A ({shiftALabel}) · ไก่ย่างอินลุน
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        value={plan.planning.A.inloonBirds || ''}
                        onChange={(e) => updatePlanningField('A', 'inloonBirds', e.target.value)}
                        placeholder="จำนวนตัว"
                        className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-mono text-[13.5px] font-bold text-right"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={plan.planning.A.inloonAvgKg || ''}
                        onChange={(e) => updatePlanningField('A', 'inloonAvgKg', e.target.value)}
                        placeholder="นน.เฉลี่ย"
                        className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-mono text-[13.5px] font-bold text-right"
                      />
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Add & Manage Planned Trucks */}
            <section className="rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-white dark:bg-dark-surface-container-low p-4 flex flex-col gap-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-[16px] font-bold text-slate-900 dark:text-white">
                    รายการรถคิวไก่ประกัน ({plan.plannedTrucks.length} คัน)
                  </h3>
                  <p className="font-label text-[12px] text-slate-500 dark:text-slate-400">
                    เพิ่ม/ลบรถในคิวทีละคัน หรือกดดึงยอดรวมไปอัปเดตฐานแพลนวันนี้ได้เลย
                  </p>
                </div>
                {plan.plannedTrucks.some((t) => !t.isExternalContract && t.birds > 0) && (
                  <button
                    type="button"
                    onClick={handleApplyQueueToPlanningBasis}
                    className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-label text-[12.5px] font-bold whitespace-nowrap"
                  >
                    ดึงยอดรวมจากคิวไปอัปเดตฐานแพลน
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                <select
                  value={newPlanTruck.shift}
                  onChange={(e) =>
                    setNewPlanTruck((p) => ({ ...p, shift: e.target.value as ShiftCode }))
                  }
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-[13.5px]"
                >
                  <option value="A">กะ A (เช้า)</option>
                  <option value="B">กะ B (ค่ำ)</option>
                </select>
                <select
                  value={newPlanTruck.chickenType}
                  onChange={(e) =>
                    setNewPlanTruck((p) => ({
                      ...p,
                      chickenType: e.target.value as ChickenType,
                    }))
                  }
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-[13.5px]"
                >
                  {CHICKEN_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
                <input
                  value={newPlanTruck.truckNo}
                  onChange={(e) => setNewPlanTruck((p) => ({ ...p, truckNo: e.target.value }))}
                  placeholder="คันที่ (เช่น 7)"
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-[13.5px]"
                />
                <input
                  type="number"
                  value={newPlanTruck.birds}
                  onChange={(e) => setNewPlanTruck((p) => ({ ...p, birds: e.target.value }))}
                  placeholder="จำนวนตัว"
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono tabular-nums text-[13.5px]"
                />
                <input
                  type="number"
                  step="0.01"
                  value={newPlanTruck.avgWeightKg}
                  onChange={(e) =>
                    setNewPlanTruck((p) => ({ ...p, avgWeightKg: e.target.value }))
                  }
                  placeholder="นน.เฉลี่ย (กก.)"
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono tabular-nums text-[13.5px]"
                />
                <button
                  type="button"
                  onClick={handleAddPlannedTruck}
                  className="h-10 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-label text-[13px] font-bold whitespace-nowrap"
                >
                  + เพิ่มรถในคิว
                </button>
              </div>

              {plan.plannedTrucks.length === 0 ? (
                <p className="py-6 text-center font-body text-[13px] text-slate-500 dark:text-slate-400">
                  ยังไม่มีรายการคิวไก่ประกันในวันนี้ — แนบไฟล์ด้านบนหรือเพิ่มคันแรกได้เลย
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {plan.plannedTrucks.map((t) => (
                    <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-[13.5px]">
                      <span className="truncate font-mono tabular-nums">
                        {t.isExternalContract ? '[รับจ้าง] ' : ''}
                        #{t.truckNo || '-'} · กะ {t.shift} · {t.chickenType}
                        {t.farm ? ` · ${t.farm}` : ''} · {fmt(t.birds)} ตัว ×{' '}
                        {fmt(t.avgWeightKg, 2)} = {fmt(t.birds * t.avgWeightKg, 2)} กก.
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          savePlan(selectedDayKey, (p) => ({
                            ...p,
                            plannedTrucks: p.plannedTrucks.filter((x) => x.id !== t.id),
                          }))
                        }
                        className="text-slate-400 hover:text-rose-600 shrink-0 p-1"
                        aria-label="ลบรถแพลน"
                      >
                        <CuteIcon name="trash" size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: DAILY ACTUAL TRUCKS (ไก่เข้าจริงทุกวัน — Nong Kai variance card + % Yield cut estimate + LINE & manual entry) */}
        {activeTab === 'trucks' && (
          <div className="flex flex-col gap-4">
            {/* Compact % Yield Shortage/Surplus Estimator based on Planning % */}
            {(() => {
              const cats = readProductCategories();
              const rules = readPlanningTrustRules();
              const targetBirds =
                planningBasis.meatTotalBirds > 0
                  ? planningBasis.meatTotalBirds
                  : plan.plannedTrucks.filter((t) => !t.isExternalContract).reduce((s, t) => s + (Number(t.birds) || 0), 0);
              const targetWeightKg =
                planningBasis.meatTotalLiveKg > 0
                  ? planningBasis.meatTotalLiveKg
                  : plan.plannedTrucks
                      .filter((t) => !t.isExternalContract)
                      .reduce((s, t) => s + (Number(t.birds) || 0) * (Number(t.avgWeightKg) || 0), 0);
              const avp = evaluateActualVsPlan(
                planningBasis.actualMeatBirds,
                planningBasis.actualMeatLiveKg,
                targetBirds,
                targetWeightKg,
                cats,
                rules
              );
              if (avp.tone === 'waiting' || avp.diffWeightKg === 0) return null;
              return (
                <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/85 dark:bg-slate-900/70 p-4 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-[15px] font-bold text-slate-900 dark:text-white">
                        {avp.headline} · ประมาณการขาด/เกินชิ้นส่วนจาก % แพลนนิ่ง
                      </h3>
                      <p className="font-body text-[12px] text-slate-500 dark:text-slate-400">
                        ใช้เตือนล่วงหน้าคร่าว ๆ — เมื่อฝ่ายผลิตส่งยอดจริงแล้ว ให้ยึดยอดจริงจากฝ่ายผลิตเป็นหลัก (ปรับ % ได้ในหน้าตั้งค่า)
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {avp.estimatedCutDiffs.map((c) => (
                      <div
                        key={c.key}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2"
                      >
                        <p className="font-label text-[11.5px] text-slate-600 dark:text-slate-300 truncate">
                          {c.name} <span className="font-mono opacity-70">({c.yieldPct}%)</span>
                        </p>
                        <p
                          className={`font-mono text-[15px] font-bold tabular-nums mt-0.5 ${
                            c.diffKg < 0
                              ? 'text-rose-600 dark:text-rose-300'
                              : c.diffKg > 0
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {c.diffKg > 0 ? '+' : ''}
                          {c.diffKg.toLocaleString()} กก.
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })()}
            {/* Nong Kai Real-Time Comparison Card right where Actual Trucks are entered! */}
            {(() => {
              const internalPlanRows = plan.plannedTrucks.filter((t) => !t.isExternalContract);
              const matchedRows = ts.rows.filter((r) => r.status === 'matched');
              const planOnlyRows = ts.rows.filter(
                (r) => r.status === 'plan-only' && !r.planned?.isExternalContract
              );
              const actualOnlyRows = ts.rows.filter((r) => r.status === 'actual-only');

              return (
                <PlanningVarianceAlert
                  selectedDayKey={selectedDayKey}
                  shiftBLabel={shiftBLabel}
                  shiftALabel={shiftALabel}
                  planningShiftB={plan.planning.B}
                  planningShiftA={plan.planning.A}
                  basisGroups={planningBasis.groups}
                  meatPlanTotalBirds={planningBasis.meatTotalBirds}
                  meatPlanTotalLiveKg={planningBasis.meatTotalLiveKg}
                  actualTruckChips={planningBasis.actualTruckChips}
                  actualTruckCount={plan.actualTrucks.length}
                  actualMeatBirds={planningBasis.actualMeatBirds}
                  actualMeatLiveKg={planningBasis.actualMeatLiveKg}
                  remainingToSellKg={computed.totalRemainingToSell}
                  internalPlanTruckCount={internalPlanRows.length}
                  matchedTruckCount={matchedRows.length}
                  planOnlyLabels={planOnlyRows.map(
                    (r) => r.planned?.truckPlate || r.truckNo || r.planned?.farm || `${fmt(r.planBirds)} ตัว`
                  )}
                  actualOnlyLabels={actualOnlyRows.map(
                    (r) => r.actual?.truckNo || r.actual?.farm || `${fmt(r.actualBirds)} ตัว`
                  )}
                  avgRows={avgWeightProjection.rows}
                  totalDeltaKg={avgWeightProjection.totalDeltaKg}
                  cutDeltaB={avgWeightProjection.cutDeltaB}
                  cutDeltaA={avgWeightProjection.cutDeltaA}
                  totalCutDelta={avgWeightProjection.totalCutDelta}
                  getBaseRemaining={getBaseRemaining}
                  hasActualData={hasActualData}
                  hasPlanningBasis={planningBasis.hasBasis}
                  isAppliedExternal={isCurrentVarianceApplied}
                  onUpdatePlanningField={updatePlanningField}
                  onApplyAdjustment={handleApplyActualAdjustment}
                  onKeepPlan={() =>
                    showToast('คงเลขแพลนเดิมไว้ก่อน — กดดูแจ้งเตือนผลต่างกลับมาปรับได้ทุกเมื่อ')
                  }
                  onPushToPreorder={handlePushAdjustedToPreorder}
                  onGoToTab={(tab) => setActiveTab(tab)}
                  onSendToSurplus={handleSendToSurplus}
                  showSurplusButton={computed.totalRemainingToSell > 0}
                  {...(() => {
                    const prMap = readCustomerPriorityMap();
                    const flexMap = new Map<string, number>();
                    const vipMap = new Map<string, number>();
                    const prevIdx = (selectedDayIdx + 6) % 7;
                    const shiftBId = `${prevIdx}-B`;
                    const shiftAId = `${selectedDayIdx}-A`;
                    state.reservations.forEach((r) => {
                      if (r.status === 'ยกเลิก') return;
                      if (r.shiftId !== shiftBId && r.shiftId !== shiftAId) return;
                      const name = r.customer.trim();
                      if (!name) return;
                      const pr = getCustomerPriority(name, prMap);
                      if (pr === 'flexible') flexMap.set(name, (flexMap.get(name) || 0) + r.kg);
                      else if (pr === 'vip') vipMap.set(name, (vipMap.get(name) || 0) + r.kg);
                    });
                    return {
                      flexibleCustomers: Array.from(flexMap.entries()).map(([name, kg]) => ({ name, kg })),
                      vipCustomers: Array.from(vipMap.entries()).map(([name, kg]) => ({ name, kg })),
                      onGoToConfirm: () => setScreen('customer-confirm'),
                    };
                  })()}
                />
              );
            })()}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* AI LINE Reader */}
              <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-title text-title-md">
                      AI อ่านข้อความ / รูปภาพ LINE ยอดรถไก่จริง
                    </h2>
                    <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      วางข้อความจากกลุ่ม S &amp; F ยอดไก่เชือด ได้หลายคันพร้อมกัน หรือแนบภาพแคปหน้าจอแชท
                    </p>
                  </div>
                <button
                  type="button"
                  onClick={() => truckFileRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <CuteIcon name="image" size={18} />
                  <span>{aiTruckFile ? aiTruckFile.name : 'แนบรูปแคปแชท LINE'}</span>
                </button>
                <input
                  ref={truckFileRef}
                  type="file"
                  accept="image/*,.pdf,.txt,.csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => setAiTruckFile(e.target.files?.[0] || null)}
                />
              </div>

              <textarea
                value={aiTruckText}
                onChange={(e) => setAiTruckText(e.target.value)}
                rows={4}
                placeholder={'วางข้อความ LINE เช่น:\nเชือดไก่ชำแหละ 22/12/69\nกะ A คันที่ 7 (10 ล้อ)\nฟาร์ม ฐิติรัตน์\nจำนวน 3,596 ตัว\n449 กล่อง\nน้ำหนัก 2.65\nทีมจับ เหว่า ค่ะ'}
                className="w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3 font-body text-body-md focus:outline-none focus:border-brand-red"
              />

              {aiTruckError && (
                <div
                  role="alert"
                  className="rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3 py-2 font-body text-body-md"
                >
                  {aiTruckError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                {aiTruckFile && (
                  <button
                    type="button"
                    onClick={() => setAiTruckFile(null)}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap shrink-0"
                  >
                    ล้างรูป
                  </button>
                )}
                <button
                  type="button"
                  disabled={aiTruckLoading}
                  onClick={() => void handleAnalyzeTrucks()}
                  className="px-4 py-2 rounded-lg bg-brand-red text-white font-label text-label-lg hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  <CuteIcon name="sparkles" size={18} />
                  <span>{aiTruckLoading ? 'กำลังอ่านข้อมูลรถ...' : 'ให้ AI อ่านยอดรถไก่'}</span>
                </button>
              </div>

              {/* Editable AI Preview */}
              {aiTruckPreview && (
                <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-title text-label-lg">{aiTruckSummary}</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAiTruckPreview(null)}
                        className="px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        onClick={handleImportPreviewTrucks}
                        className="px-4 py-1.5 rounded-lg bg-success text-white font-label text-label-sm whitespace-nowrap"
                      >
                        นำเข้า {aiTruckPreview.length} คันเข้าตาราง
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-body-md">
                      <thead>
                        <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          <th className="py-2 pr-2">กะ</th>
                          <th className="py-2 pr-2">ประเภท</th>
                          <th className="py-2 pr-2">คันที่</th>
                          <th className="py-2 pr-2">ฟาร์ม</th>
                          <th className="py-2 pr-2 text-right">ตัว</th>
                          <th className="py-2 pr-2 text-right">กล่อง</th>
                          <th className="py-2 pr-2 text-right">นน.เฉลี่ย</th>
                          <th className="py-2 text-right">นน.รวม (กก.)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {aiTruckPreview.map((t, i) => (
                          <tr
                            key={i}
                            className="border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                          >
                            <td className="py-1.5 pr-2 font-mono">{t.shift}</td>
                            <td className="py-1.5 pr-2 whitespace-nowrap">{t.chickenType}</td>
                            <td className="py-1.5 pr-2 font-mono whitespace-nowrap">
                              {t.truckNo} {t.truckType}
                            </td>
                            <td className="py-1.5 pr-2">{t.farm}</td>
                            <td className="py-1.5 pr-2 text-right font-mono tabular-nums">
                              {fmt(t.birds)}
                            </td>
                            <td className="py-1.5 pr-2 text-right font-mono tabular-nums">
                              {fmt(t.boxes)}
                            </td>
                            <td className="py-1.5 pr-2 text-right font-mono tabular-nums">
                              {fmt(t.avgWeightKg, 2)}
                            </td>
                            <td className="py-1.5 text-right font-mono font-semibold tabular-nums">
                              {fmt(t.birds * t.avgWeightKg, 2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              </section>

              {/* Add Actual Truck (Right beside AI LINE Reader for instant daily entry!) */}
              <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4 flex flex-col gap-3">
                <div>
                  <h3 className="font-title text-title-md">
                    กรอกรถไก่เข้าจริงทีละคัน ({plan.actualTrucks.length} คัน)
                  </h3>
                  <p className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ถ้าไม่อยากวางแชท LINE พิมพ์จำนวนตัวและนน.เฉลี่ยจริงของแต่ละคันตรงนี้ได้เลย
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <select
                    value={newActualTruck.shift}
                    onChange={(e) =>
                      setNewActualTruck((p) => ({ ...p, shift: e.target.value as ShiftCode }))
                    }
                    className="h-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2 text-body-md"
                  >
                    <option value="A">กะ A (เช้า)</option>
                    <option value="B">กะ B (ค่ำ)</option>
                  </select>
                  <select
                    value={newActualTruck.chickenType}
                    onChange={(e) =>
                      setNewActualTruck((p) => ({
                        ...p,
                        chickenType: e.target.value as ChickenType,
                      }))
                    }
                    className="h-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2 text-body-md"
                  >
                    {CHICKEN_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newActualTruck.truckNo}
                    onChange={(e) => setNewActualTruck((p) => ({ ...p, truckNo: e.target.value }))}
                    placeholder="คันที่ (เช่น 7)"
                    className="h-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 text-body-md"
                  />
                  <input
                    value={newActualTruck.farm}
                    onChange={(e) => setNewActualTruck((p) => ({ ...p, farm: e.target.value }))}
                    placeholder="ชื่อฟาร์ม"
                    className="h-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 text-body-md"
                  />
                  <input
                    type="number"
                    value={newActualTruck.birds}
                    onChange={(e) => setNewActualTruck((p) => ({ ...p, birds: e.target.value }))}
                    placeholder="จำนวนตัวจริง"
                    className="h-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 font-mono tabular-nums text-body-md"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={newActualTruck.avgWeightKg}
                    onChange={(e) =>
                      setNewActualTruck((p) => ({ ...p, avgWeightKg: e.target.value }))
                    }
                    placeholder="นน.เฉลี่ยจริง (กก.)"
                    className="h-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 font-mono tabular-nums text-body-md"
                  />
                  <input
                    type="number"
                    value={newActualTruck.boxes}
                    onChange={(e) => setNewActualTruck((p) => ({ ...p, boxes: e.target.value }))}
                    placeholder="กล่อง"
                    className="h-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 font-mono tabular-nums text-body-md"
                  />
                  <input
                    value={newActualTruck.catchingTeam}
                    onChange={(e) =>
                      setNewActualTruck((p) => ({ ...p, catchingTeam: e.target.value }))
                    }
                    placeholder="ทีมจับ"
                    className="h-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 text-body-md"
                  />
                  <button
                    type="button"
                    onClick={handleAddActualTruck}
                    className="h-10 rounded-lg bg-brand-red text-white font-label text-label-sm whitespace-nowrap"
                  >
                    + เพิ่มรถจริง
                  </button>
                </div>

                {plan.actualTrucks.length > 0 && (
                  <div className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 max-h-52 overflow-auto">
                    {plan.actualTrucks.map((t) => (
                      <div key={t.id} className="py-1.5 flex items-center justify-between gap-2 text-body-md">
                        <span className="truncate font-mono tabular-nums">
                          #{t.truckNo || '-'} · กะ {t.shift} · {t.farm || t.chickenType} ·{' '}
                          {fmt(t.birds)} ตัว × {fmt(t.avgWeightKg, 2)} ={' '}
                          {fmt(t.birds * t.avgWeightKg, 2)} กก.
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            savePlan(selectedDayKey, (p) => ({
                              ...p,
                              actualTrucks: p.actualTrucks.filter((x) => x.id !== t.id),
                            }))
                          }
                          className="text-light-on-surface-variant hover:text-brand-red shrink-0"
                          aria-label="ลบรถจริง"
                        >
                          <CuteIcon name="trash" size={18} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Matched Plan vs Actual Table */}
            <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-title text-title-md">
                  ตารางเทียบรถไก่รายคัน (นน.แพลน vs นน.จริง)
                </h2>
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  จับคู่จากหมายเลขคันอัตโนมัติ (หรือจำนวนตัวเท่ากัน)
                </span>
              </div>

              {ts.rows.length === 0 ? (
                <div className="py-10 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col items-center gap-3">
                  <p className="font-body text-body-md">
                    ยังไม่มีรายการรถไก่ในวันนี้ เริ่มวางข้อความ LINE ด้านบนหรือกดโหลดตัวอย่างเพื่อทดสอบ
                  </p>
                  <button
                    type="button"
                    onClick={handleLoadSample2212}
                    className="px-4 py-2 rounded-lg bg-brand-red text-white font-label text-label-lg"
                  >
                    โหลดตัวอย่างวัน 22/12 (คันที่ 7–9)
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-body-md">
                    <thead>
                      <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <th className="py-2 pr-2 text-left">กะ / เวลา</th>
                        <th className="py-2 pr-2 text-left">ทะเบียน / คัน</th>
                        <th className="py-2 pr-2 text-left">ประเภท · ฟาร์ม / Lot</th>
                        <th className="py-2 pr-2 text-right">ตัวแพลน</th>
                        <th className="py-2 pr-2 text-right">เฉลี่ยแพลน</th>
                        <th className="py-2 pr-2 text-right">นน.แพลน (กก.)</th>
                        <th className="py-2 pr-2 text-right">ตัวจริง</th>
                        <th className="py-2 pr-2 text-right">เฉลี่ยจริง</th>
                        <th className="py-2 pr-2 text-right">นน.จริง (กก.)</th>
                        <th className="py-2 pr-2 text-right">ส่วนต่าง (กก.)</th>
                        <th className="py-2 text-left">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ts.rows.map((r) => {
                        const p = r.planned;
                        const isContract = Boolean(p?.isExternalContract);
                        return (
                          <tr
                            key={r.key}
                            className={`border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 ${
                              isContract
                                ? 'bg-amber-50/60 dark:bg-amber-950/25'
                                : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                            }`}
                          >
                            <td className="py-2 pr-2 whitespace-nowrap font-mono text-label-sm">
                              <span className="font-semibold">{r.shift}</span>
                              {p?.slaughterTime || p?.queueTime ? (
                                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant ml-1.5">
                                  {p.slaughterTime || p.queueTime}
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2 pr-2 whitespace-nowrap">
                              <span className="font-mono font-semibold">
                                {p?.truckPlate || `#${r.truckNo}`}
                              </span>
                              {(p?.truckType || r.actual?.truckType) && (
                                <span className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant ml-1">
                                  {p?.truckType || r.actual?.truckType}
                                </span>
                              )}
                              {r.actual && p?.truckPlate && (
                                <span className="block text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono">
                                  LINE คันที่ {r.actual.truckNo}
                                </span>
                              )}
                            </td>
                            <td className="py-2 pr-2 min-w-[200px]">
                              <div className="font-medium text-light-on-surface dark:text-dark-on-surface">
                                {r.chickenType}
                                {p?.lotNo && (
                                  <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant ml-1.5">
                                    Lot {p.lotNo}
                                  </span>
                                )}
                              </div>
                              <div className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                {p?.farm || r.actual?.farm || '—'}
                                {p?.sex ? ` · เพศ ${p.sex}` : ''}
                                {p?.ageDays ? ` · ${p.ageDays} วัน` : ''}
                                {p?.note ? ` · ${p.note}` : ''}
                              </div>
                            </td>
                            <td className="py-2 pr-2 text-right font-mono tabular-nums">
                              {r.planned ? fmt(r.planBirds) : '—'}
                            </td>
                            <td className="py-2 pr-2 text-right font-mono tabular-nums">
                              {r.planned ? fmt(r.planAvgKg, r.planAvgKg < 1.2 ? 3 : 2) : '—'}
                            </td>
                            <td className="py-2 pr-2 text-right font-mono tabular-nums">
                              {r.planned ? fmt(r.planWeightKg, 2) : '—'}
                            </td>
                            <td className="py-2 pr-2 text-right font-mono tabular-nums">
                              {r.actual ? fmt(r.actualBirds) : '—'}
                            </td>
                            <td className="py-2 pr-2 text-right font-mono tabular-nums">
                              {r.actual ? fmt(r.actualAvgKg, 2) : '—'}
                            </td>
                            <td className="py-2 pr-2 text-right font-mono font-semibold tabular-nums">
                              {r.actual ? fmt(r.actualWeightKg, 2) : '—'}
                            </td>
                            <td
                              className={`py-2 pr-2 text-right font-mono font-bold tabular-nums ${
                                r.status === 'plan-only'
                                  ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                  : r.diffWeightKg < 0
                                    ? 'text-brand-red dark:text-dark-error'
                                    : 'text-success dark:text-emerald-400'
                              }`}
                            >
                              {r.status === 'plan-only' ? '—' : fmtSigned(r.diffWeightKg, 2)}
                            </td>
                            <td className="py-2 text-label-sm whitespace-nowrap">
                              {isContract
                                ? 'รับจ้างเชือด'
                                : r.status === 'matched'
                                  ? r.diffWeightKg < 0
                                    ? 'ขาดจากแพลน'
                                    : r.diffWeightKg > 0
                                      ? 'เกินแพลน'
                                      : 'ตรงแพลน'
                                  : r.status === 'plan-only'
                                    ? 'รอรถจริง'
                                    : 'นอกแพลน'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-light-surface-container dark:bg-dark-surface-container font-semibold">
                        <td colSpan={3} className="py-2.5 pl-2">
                          รวมเฉพาะไก่โรงงาน
                          {ts.externalPlanBirds > 0 && (
                            <span className="font-normal text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant ml-2">
                              (ไม่รวมรับจ้างเชือด {fmt(ts.externalPlanBirds)} ตัว · {fmt(ts.externalPlanWeightKg, 0)} กก.)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-2 text-right font-mono tabular-nums">
                          {fmt(ts.internalPlanBirds)}
                        </td>
                        <td className="py-2.5 pr-2 text-right font-mono tabular-nums">
                          {ts.internalPlanBirds > 0 ? fmt(ts.internalPlanWeightKg / ts.internalPlanBirds, 2) : '0.00'}
                        </td>
                        <td className="py-2.5 pr-2 text-right font-mono tabular-nums">
                          {fmt(ts.internalPlanWeightKg, 2)}
                        </td>
                        <td className="py-2.5 pr-2 text-right font-mono tabular-nums">
                          {fmt(ts.totalActualBirds)}
                        </td>
                        <td className="py-2.5 pr-2 text-right font-mono tabular-nums">
                          {fmt(ts.avgActualWeightKg, 2)}
                        </td>
                        <td className="py-2.5 pr-2 text-right font-mono tabular-nums">
                          {fmt(ts.totalActualWeightKg, 2)}
                        </td>
                        <td
                          className={`py-2.5 pr-2 text-right font-mono tabular-nums ${
                            ts.diffWeightKg < 0
                              ? 'text-brand-red dark:text-dark-error'
                              : 'text-success dark:text-emerald-400'
                          }`}
                        >
                          {fmtSigned(ts.diffWeightKg, 2)}
                        </td>
                        <td className="py-2.5 font-mono tabular-nums text-label-sm">
                          {fmtSigned(ts.diffPct, 1)}%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {/* Live Bird Catch (จับไก่ขน) */}
              {(plan.liveCatch || []).length > 0 && (
                <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <p className="font-title text-label-lg mb-2">
                    รายการจับไก่ขน (ขายเป็นตัวหน้าฟาร์ม)
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-body-md">
                      <thead>
                        <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          <th className="py-1.5 pr-2 text-left">ชนิด</th>
                          <th className="py-1.5 pr-2 text-right">จำนวนตัว</th>
                          <th className="py-1.5 pr-2 text-right">นน.เฉลี่ย</th>
                          <th className="py-1.5 pr-2 text-right">นน.รวม (กก.)</th>
                          <th className="py-1.5 pr-2 text-left">ฟาร์ม / เพศ</th>
                          <th className="py-1.5 pr-2 text-left">ลูกค้า</th>
                          <th className="py-1.5 w-8"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {(plan.liveCatch || []).map((c) => (
                          <tr
                            key={c.id}
                            className="border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                          >
                            <td className="py-1.5 pr-2 whitespace-nowrap">{c.chickenType}</td>
                            <td className="py-1.5 pr-2 text-right font-mono tabular-nums">
                              {fmt(c.birds)}
                            </td>
                            <td className="py-1.5 pr-2 text-right font-mono tabular-nums">
                              {fmt(c.avgWeightKg, 2)}
                            </td>
                            <td className="py-1.5 pr-2 text-right font-mono font-semibold tabular-nums">
                              {fmt(c.birds * c.avgWeightKg, 2)}
                            </td>
                            <td className="py-1.5 pr-2">
                              {c.farm}
                              {c.sex ? ` · เพศ ${c.sex}` : ''}
                            </td>
                            <td className="py-1.5 pr-2 font-medium">{c.customer || '—'}</td>
                            <td className="py-1.5 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  savePlan(selectedDayKey, (p) => ({
                                    ...p,
                                    liveCatch: (p.liveCatch || []).filter((x) => x.id !== c.id),
                                  }))
                                }
                                className="text-light-on-surface-variant hover:text-brand-red"
                                aria-label="ลบรายการจับไก่ขน"
                              >
                                <CuteIcon name="trash" size={18} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Cut Impact from Variance */}
              {ts.rows.some((r) => r.status !== 'plan-only') && (
                <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <p className="font-title text-label-lg mb-2">
                    ผลกระทบต่อเนื้อชิ้นส่วน 7 ชนิด (จากส่วนต่างน้ำหนักรถจริงเทียบแพลน)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {DAILY_CUT_KEYS.map((cut) => {
                      const delta = ts.cutImpactByDiffKg[cut];
                      return (
                        <div
                          key={cut}
                          className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container px-2.5 py-2 border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                        >
                          <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {DAILY_CUT_LABELS[cut]}
                          </p>
                          <p
                            className={`font-mono text-body-md font-bold tabular-nums ${
                              delta < 0
                                ? 'text-brand-red dark:text-dark-error'
                                : delta > 0
                                  ? 'text-success dark:text-emerald-400'
                                  : ''
                            }`}
                          >
                            {fmtSigned(delta, 1)} กก.
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

          </div>
        )}

        {/* TAB 2: SALES-FIRST PLANNING (Only the 2 zones Sales uses!) */}
        {activeTab === 'planning' && (
          <div className="flex flex-col gap-4">
            {/* Slim Cross-Check Link to Verify Shift A / B Truck Queue vs Planning File */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] text-slate-700 dark:text-slate-200">
                เช็กว่าจำนวนรถ กะ A / กะ B และน้ำหนักเฉลี่ยตรงกับไฟล์แพลนนิ่งหรือไม่
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className="h-8 px-3 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-label text-[12px] font-semibold whitespace-nowrap cursor-pointer"
              >
                ตรวจคิวรถ กะ A / กะ B
              </button>
            </div>

            {/* AI Planning Importer (1 File -> All Days Preview & Confirm!) */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-[16px] font-bold text-slate-900 dark:text-white">
                    แนบไฟล์แพลนนิ่ง 1 ไฟล์ (ดึงครบทุกวันในชีท)
                  </h2>
                  <p className="font-body text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    รองรับ Excel (.xlsx / .xls / .csv), รูปภาพ และ PDF — แสดงตารางให้ตรวจทุกวันก่อนกดยืนยัน
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => planFileRef.current?.click()}
                    className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-700 hover:border-blue-500 font-label text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <CuteIcon name="upload" size={18} />
                    <span>{aiPlanFile ? aiPlanFile.name : 'เลือกไฟล์ Excel / รูป'}</span>
                  </button>
                  <input
                    ref={planFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.pdf,image/*,.txt"
                    className="hidden"
                    onChange={(e) => void handleSelectPlanningFile(e.target.files?.[0] || null)}
                  />
                  {aiPlanSheets.length > 1 && (
                    <select
                      aria-label="เลือกชีทสัปดาห์ในไฟล์ Excel"
                      value={aiPlanSelectedSheet}
                      onChange={(e) => setAiPlanSelectedSheet(e.target.value)}
                      className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-700 font-label text-[13px] font-bold text-blue-900 dark:text-blue-100"
                    >
                      {aiPlanSheets.map((name) => (
                        <option key={name} value={name}>
                          ชีท: {name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={aiPlanLoading}
                    onClick={() => void handleAnalyzePlanning()}
                    className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-label text-[13px] font-bold disabled:opacity-60 whitespace-nowrap transition-colors"
                  >
                    {aiPlanLoading ? 'กำลังอ่านไฟล์...' : 'ให้ AI อ่านทุกวัน'}
                  </button>
                </div>
              </div>

              {aiPlanError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 px-3 py-2 font-body text-[13px]"
                >
                  {aiPlanError}
                </div>
              )}

              {/* Multi-day Preview & Confirm Table */}
              {aiPlanPreview && aiPlanPreview.length > 0 && (
                <div className="rounded-2xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                  <div className="px-4 py-3 bg-blue-600 text-white flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-display text-[14.5px] font-bold">
                        พบข้อมูลแพลนนิ่งทั้งหมด {aiPlanPreview.length} วันขาย
                      </p>
                      <p className="font-label text-[11.5px] text-white/90">{aiPlanSummary}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAiPlanPreview(null);
                          setAiPlanCheckedIsos([]);
                        }}
                        className="h-9 px-3 rounded-xl bg-white/15 hover:bg-white/25 font-label text-[12.5px] font-semibold"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        disabled={aiPlanCheckedIsos.length === 0}
                        onClick={handleApplyPlanningPreview}
                        className="h-9 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-label text-[12.5px] font-bold disabled:opacity-45 shadow-xs"
                      >
                        ยืนยันลงทั้งหมด {aiPlanCheckedIsos.length} วัน
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[13px] border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 font-label text-[11.5px] text-slate-600 dark:text-slate-300">
                          <th className="py-2 pl-4 pr-2 text-left">เลือก</th>
                          <th className="py-2 px-2 text-left">วันขาย</th>
                          <th className="py-2 px-2 text-right">กะ B (ไก่ตอน)</th>
                          <th className="py-2 px-2 text-right">กะ A (ไก่ชำแหละ)</th>
                          <th className="py-2 pl-2 pr-4 text-right">Remaining รวม</th>
                        </tr>
                      </thead>
                      <tbody>
                        {aiPlanPreview.map((g) => {
                          const checked = aiPlanCheckedIsos.includes(g.saleDayIso);
                          return (
                            <tr
                              key={g.saleDayIso}
                              className="border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                            >
                              <td className="py-2 pl-4 pr-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setAiPlanCheckedIsos((prev) =>
                                      prev.includes(g.saleDayIso)
                                        ? prev.filter((x) => x !== g.saleDayIso)
                                        : [...prev, g.saleDayIso]
                                    )
                                  }
                                  className="w-4 h-4 accent-emerald-600"
                                />
                              </td>
                              <td className="py-2 px-2 font-semibold whitespace-nowrap">
                                {formatFullThaiDate(g.saleDayIso)}
                              </td>
                              <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {g.B?.caponBirds
                                  ? `${fmt(g.B.caponBirds)} ตัว (${fmt(g.B.caponAvgKg, 2)})`
                                  : '—'}
                              </td>
                              <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {g.A?.broilerBirds
                                  ? `${fmt(g.A.broilerBirds)} ตัว (${fmt(g.A.broilerAvgKg, 2)})`
                                  : '—'}
                              </td>
                              <td className="py-2 pl-2 pr-4 text-right font-mono font-bold tabular-nums text-blue-700 dark:text-blue-300">
                                {g.totalRemainingKg > 0 ? `${fmt(g.totalRemainingKg)} กก.` : 'คำนวณจากสูตร'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            {/* ZONE 1 (GREEN — MATCHES USER'S TOP CROP): จำนวนตัว & น้ำหนักเฉลี่ยไก่ */}
            <section className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-dark-surface-container-low overflow-hidden shadow-xs">
              <div className="px-4 py-3 bg-emerald-700 text-white flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-[16px] font-bold">
                    โซนบน · น้ำหนักไก่เฉลี่ย &amp; จำนวนตัว (เทียบกับ LINE จริง)
                  </h3>
                  <p className="font-label text-[12px] text-white/90">
                    ใช้เช็กทันทีว่าไก่วันนี้ตัวเล็กหรือใหญ่กว่าแพลน → กระทบยอดขายทั้งกะกี่ กก.
                  </p>
                </div>
                {avgWeightProjection.hasAvgVariance && (
                  <span className="font-mono text-[13px] font-bold bg-white/20 px-3 py-1 rounded-lg tabular-nums whitespace-nowrap">
                    คาดเนื้อทั้งวัน {fmtSigned(avgWeightProjection.totalDeltaKg, 0)} กก.
                  </span>
                )}
              </div>

              <div className="overflow-x-auto p-3">
                <table className="w-full border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b border-emerald-200 dark:border-emerald-800 text-[12px] font-label text-emerald-900 dark:text-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/40">
                      <th className="py-2 px-2.5 text-left">กะ / ประเภทไก่</th>
                      <th className="py-2 px-2 text-right">จำนวนตัว (แพลน)</th>
                      <th className="py-2 px-2 text-right">นน.เฉลี่ยแพลน</th>
                      <th className="py-2 px-2 text-right">นน.จริง LINE</th>
                      <th className="py-2 px-2 text-right">ส่วนต่าง/ตัว</th>
                      <th className="py-2 px-2.5 text-right">ผลกระทบทั้งกะ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {([
                      { shift: 'B' as ShiftCode, label: `กะ B · ไก่ตอน (${shiftBLabel})`, birdField: 'caponBirds' as const, avgField: 'caponAvgKg' as const, type: 'ไก่ตอน' as const },
                      { shift: 'A' as ShiftCode, label: `กะ A · ไก่ชำแหละ (${shiftALabel})`, birdField: 'broilerBirds' as const, avgField: 'broilerAvgKg' as const, type: 'ไก่ชำแหละ' as const },
                      { shift: 'B' as ShiftCode, label: `กะ B · ไก่ย่าง (${shiftBLabel})`, birdField: 'roastBirds' as const, avgField: 'roastAvgKg' as const, type: 'ไก่ย่าง' as const },
                    ]).map((row) => {
                      const inp = plan.planning[row.shift];
                      const birds = inp[row.birdField];
                      const planAvg = inp[row.avgField];
                      const actTrucks = plan.actualTrucks.filter(
                        (t) => t.shift === row.shift && t.chickenType === row.type && t.birds > 0 && t.avgWeightKg > 0
                      );
                      const actBirds = actTrucks.reduce((s, t) => s + t.birds, 0);
                      const actAvg =
                        actBirds > 0
                          ? actTrucks.reduce((s, t) => s + t.birds * t.avgWeightKg, 0) / actBirds
                          : 0;
                      const diffAvg = planAvg > 0 && actAvg > 0 ? actAvg - planAvg : 0;
                      const projLive =
                        row.type === 'ไก่ย่าง'
                          ? 0
                          : birds > 0 && planAvg > 0 && actAvg > 0
                            ? (row.type === 'ไก่ตอน' ? Math.max(0, birds - inp.caponWholeSaleBirds) : birds) * diffAvg
                            : 0;
                      return (
                        <tr
                          key={row.label}
                          className="border-b border-slate-100 dark:border-slate-800"
                        >
                          <td className="py-2 px-2.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            {row.label}
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              value={birds || ''}
                              onChange={(e) => updatePlanningField(row.shift, row.birdField, e.target.value)}
                              placeholder="0"
                              className="w-24 h-9 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30 px-2 text-right font-mono font-semibold tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              value={planAvg || ''}
                              onChange={(e) => updatePlanningField(row.shift, row.avgField, e.target.value)}
                              placeholder="0.00"
                              className="w-20 h-9 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30 px-2 text-right font-mono font-bold tabular-nums text-emerald-900 dark:text-emerald-200"
                            />
                          </td>
                          <td className="py-2 px-2 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                            {actAvg > 0 ? (
                              <span>
                                {fmt(actAvg, 2)} กก.{' '}
                                <span className="text-[11px] font-normal text-slate-500">
                                  ({actTrucks.length} คัน)
                                </span>
                              </span>
                            ) : (
                              <span className="text-slate-400 font-normal">รอ LINE</span>
                            )}
                          </td>
                          <td
                            className={`py-2 px-2 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                              diffAvg < -0.005
                                ? 'text-rose-600 dark:text-rose-400'
                                : diffAvg > 0.005
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {actAvg > 0 && planAvg > 0 ? `${fmtSigned(diffAvg, 2)} กก.` : '—'}
                          </td>
                          <td
                            className={`py-2 px-2.5 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                              projLive < -1
                                ? 'text-rose-600 dark:text-rose-400'
                                : projLive > 1
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {row.type === 'ไก่ย่าง'
                              ? '—'
                              : actAvg > 0 && planAvg > 0
                                ? `${fmtSigned(projLive, 0)} กก.เป็น`
                                : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* ZONE 2 (BOTTOM — MATCHES USER'S REMAINING MEAT CROP): หักศูนย์มาแล้ว → ปรับตาม นน.จริง */}
            <section className="rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-white dark:bg-dark-surface-container-low overflow-hidden shadow-sm">
              <div className="px-4 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-dark-surface-container/40">
                <div>
                  <h3 className="font-display text-[17px] font-bold text-slate-900 dark:text-white">
                    โซนล่าง · Remaining Meat จากแพลนนิ่ง (หักศูนย์กระจายสินค้าแล้ว)
                  </h3>
                  <p className="font-body text-[12.5px] text-slate-600 dark:text-slate-300">
                    {activeSalesOverride
                      ? 'กำลังใช้ยอดตรงจากใบแพลนนิ่ง (แก้ไขตัวเลขช่อง B/A ได้ทันที)'
                      : 'ดึงยอดจากสูตรโรงงานอัตโนมัติ (พิมพ์ทับตรงๆ จากใบแพลนนิ่งได้เลย)'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeSalesOverride && (
                    <button
                      type="button"
                      onClick={resetSalesRemainingOverride}
                      className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-600 font-label text-[12.5px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      ใช้ค่าจากสูตรแทน
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePushAdjustedToPreorder}
                    className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-label text-[13px] font-bold whitespace-nowrap transition-colors"
                  >
                    ส่งยอดขายจริงไปหักลูกค้าพิเศษ →
                  </button>
                </div>
              </div>

              {(() => {
                let sumPlanB = 0;
                let sumPlanA = 0;
                let sumDelta = 0;
                let sumAdj = 0;
                return (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[13.5px]">
                      <thead>
                        <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-label text-slate-600 dark:text-slate-300 bg-white dark:bg-dark-surface-container-low">
                          <th className="py-2.5 pl-4 pr-2 text-left">รายการสินค้า</th>
                          <th className="py-2.5 px-2 text-right">แพลน B ({shiftBLabel.slice(0, 7)})</th>
                          <th className="py-2.5 px-2 text-right">แพลน A ({shiftALabel.slice(0, 7)})</th>
                          <th className="py-2.5 px-2 text-right">รวมหักศูนย์แล้ว</th>
                          <th className="py-2.5 px-2 text-right">ปรับตาม นน.จริง</th>
                          <th className="py-2.5 pl-2 pr-4 text-right text-blue-700 dark:text-blue-300">
                            ยอดขายจริงแม่นที่สุด
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {DAILY_CUT_KEYS.map((cut) => {
                          const baseB = getBaseRemaining('B', cut);
                          const baseA = getBaseRemaining('A', cut);
                          const planTotal = baseB + baseA;
                          const delta = isCurrentVarianceApplied
                            ? 0
                            : avgWeightProjection.totalCutDelta[cut];
                          const adjusted = Math.round(planTotal + delta);
                          sumPlanB += baseB;
                          sumPlanA += baseA;
                          sumDelta += delta;
                          sumAdj += adjusted;

                          return (
                            <tr
                              key={cut}
                              className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                            >
                              <td className="py-2 pl-4 pr-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                {DAILY_CUT_LABELS[cut]}
                              </td>
                              <td className="py-2 px-2 text-right">
                                <input
                                  type="number"
                                  value={baseB || ''}
                                  onChange={(e) => updateSalesRemainingField('B', cut, e.target.value)}
                                  placeholder="0"
                                  className="w-24 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-orange-50/50 dark:bg-orange-950/25 px-2 text-right font-mono font-semibold tabular-nums"
                                />
                              </td>
                              <td className="py-2 px-2 text-right">
                                <input
                                  type="number"
                                  value={baseA || ''}
                                  onChange={(e) => updateSalesRemainingField('A', cut, e.target.value)}
                                  placeholder="0"
                                  className="w-24 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-blue-50/50 dark:bg-blue-950/25 px-2 text-right font-mono font-semibold tabular-nums"
                                />
                              </td>
                              <td className="py-2 px-2 text-right font-mono tabular-nums">
                                {fmt(planTotal, 0)}
                              </td>
                              <td
                                className={`py-2 px-2 text-right font-mono font-bold tabular-nums ${
                                  delta < 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : delta > 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-400'
                                }`}
                              >
                                {delta !== 0 ? fmtSigned(delta, 0) : '—'}
                              </td>
                              <td className="py-2 pl-2 pr-4 text-right font-mono text-[15px] font-bold tabular-nums text-blue-700 dark:text-blue-300 bg-blue-50/40 dark:bg-blue-950/25">
                                {fmt(adjusted, 0)} กก.
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 dark:bg-dark-surface-container font-bold text-[13.5px]">
                          <td className="py-3 pl-4 pr-2">ยอดคงเหลือรวม (KG / MT)</td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                            {fmt(sumPlanB, 0)}
                            <span className="block text-[11px] font-medium opacity-80">
                              {fmt(sumPlanB / 1000, 2)} MT
                            </span>
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                            {fmt(sumPlanA, 0)}
                            <span className="block text-[11px] font-medium opacity-80">
                              {fmt(sumPlanA / 1000, 2)} MT
                            </span>
                          </td>
                          <td className="py-3 px-2 text-right font-mono tabular-nums">
                            {fmt(sumPlanB + sumPlanA, 0)}
                            <span className="block text-[11px] font-medium text-slate-500">
                              {fmt((sumPlanB + sumPlanA) / 1000, 2)} MT
                            </span>
                          </td>
                          <td
                            className={`py-3 px-2 text-right font-mono tabular-nums ${
                              sumDelta < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : sumDelta > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {sumDelta !== 0 ? fmtSigned(sumDelta, 0) : '—'}
                          </td>
                          <td className="py-3 pl-2 pr-4 text-right font-mono text-[15px] tabular-nums text-blue-800 dark:text-blue-200 bg-blue-100/70 dark:bg-blue-950/50">
                            {fmt(sumAdj, 0)} กก.
                            <span className="block text-[11px] font-semibold opacity-80">
                              {fmt(sumAdj / 1000, 2)} MT
                            </span>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                );
              })()}
            </section>

            {/* COLLAPSIBLE ADVANCED FACTORY DETAILS (Grade C, Whole-bird, Usage Meat, % Yield) */}
            <section className="rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-white dark:bg-dark-surface-container-low p-4 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setShowAdvancedFactory((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left"
              >
                <div>
                  <h3 className="font-display text-[15px] font-bold text-slate-800 dark:text-slate-100">
                    สูตรคำนวณโรงงานขั้นสูง (ไก่ C / ขายไก่ตัว / สั่งศูนย์ / % Yield)
                  </h3>
                  <p className="font-body text-[12px] text-slate-500 dark:text-slate-400">
                    ฝ่ายขายไม่ต้องกรอกส่วนนี้ก็ได้ — กดเปิดเฉพาะเมื่อต้องการตรวจสูตรโรงงาน
                  </p>
                </div>
                <CuteIcon name={showAdvancedFactory ? 'chevron-up' : 'chevron-down'} size={20} />
              </button>

              {showAdvancedFactory && (
                <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-4">
                  {/* Usage Meat Inputs */}
                  <div>
                    <h4 className="font-label text-[13.5px] font-bold mb-2">
                      ยอดสั่งศูนย์ (Usage Meat) ที่ Planning หักไว้ให้แล้ว
                    </h4>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-[13px]">
                        <thead>
                          <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-[12px] text-slate-500">
                            <th className="py-1.5 pr-2 text-left">ชิ้นส่วน</th>
                            <th className="py-1.5 pr-2 text-right">สั่งศูนย์ B</th>
                            <th className="py-1.5 text-right">สั่งศูนย์ A</th>
                          </tr>
                        </thead>
                        <tbody>
                          {DAILY_CUT_KEYS.map((cut) => (
                            <tr key={cut} className="border-b border-slate-100 dark:border-slate-800">
                              <td className="py-1.5 pr-2 font-medium">{DAILY_CUT_LABELS[cut]}</td>
                              <td className="py-1.5 pr-2 text-right">
                                <input
                                  type="number"
                                  value={plan.usageMeat.B[cut] || ''}
                                  onChange={(e) => updateUsageField('B', cut, e.target.value)}
                                  placeholder="0"
                                  className="w-24 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-right font-mono tabular-nums"
                                />
                              </td>
                              <td className="py-1.5 text-right">
                                <input
                                  type="number"
                                  value={plan.usageMeat.A[cut] || ''}
                                  onChange={(e) => updateUsageField('A', cut, e.target.value)}
                                  placeholder="0"
                                  className="w-24 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-right font-mono tabular-nums"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* % Yield Editor */}
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h4 className="font-label text-[13.5px] font-bold">
                        % Yield แปลงน้ำหนักไก่เป็น → 7 ชิ้นส่วน (ใช้ปรับตาม นน.จริง LINE)
                      </h4>
                      <button
                        type="button"
                        onClick={() => setShowYieldEditor((v) => !v)}
                        className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-600 font-label text-[12px]"
                      >
                        {showYieldEditor ? 'ซ่อน %' : 'แก้ไข %'}
                      </button>
                    </div>
                    {showYieldEditor && (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-[13px]">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-700 text-[12px] text-slate-500">
                              <th className="py-1.5 pr-2 text-left">ชิ้นส่วน</th>
                              <th className="py-1.5 pr-2 text-right">ไก่ชำแหละ (%)</th>
                              <th className="py-1.5 text-right">ไก่ตอน (%)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {DAILY_CUT_KEYS.map((cut) => (
                              <tr key={cut} className="border-b border-slate-100 dark:border-slate-800">
                                <td className="py-1.5 pr-2">{DAILY_CUT_LABELS[cut]}</td>
                                <td className="py-1.5 pr-2 text-right">
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={plan.yieldConfig.broiler[cut]}
                                    onChange={(e) => updateYieldPct('broiler', cut, e.target.value)}
                                    className="w-20 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-right font-mono tabular-nums"
                                  />
                                </td>
                                <td className="py-1.5 text-right">
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={plan.yieldConfig.capon[cut]}
                                    onChange={(e) => updateYieldPct('capon', cut, e.target.value)}
                                    className="w-20 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-right font-mono tabular-nums"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4 SUB-HEADER: MORE TOOLS (5 Channels / Cutting) */}
        {(activeTab === 'dispatch' || activeTab === 'cutting') && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-violet-50/60 dark:bg-violet-950/30 p-2">
            <button
              type="button"
              onClick={() => setActiveTab('dispatch')}
              className={`h-9 px-4 rounded-xl font-label text-[13px] font-bold transition-colors ${
                activeTab === 'dispatch'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-white'
              }`}
            >
              ตารางจ่าย 5 ช่องทาง (คงเหลือขาย)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cutting')}
              className={`h-9 px-4 rounded-xl font-label text-[13px] font-bold transition-colors ${
                activeTab === 'cutting'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-white'
              }`}
            >
              ตัดแต่งชิ้นส่วนเสริม &amp; สูตรโรงงาน 13 SKU
            </button>
          </div>
        )}

        {/* TAB 4A: SALES-FRIENDLY CUTTING (7 Core Cuts + Custom Add/Remove + Optional 13 Factory SKUs) */}
        {activeTab === 'cutting' && (
          <div className="flex flex-col gap-4">
            {/* Friendly Explanation Card: Where did 13 SKU come from? */}
            <section className="glass-card-violet rounded-3xl p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-white/75 dark:bg-violet-500/20 border border-violet-200/80 dark:border-violet-400/35 flex items-center justify-center shrink-0">
                    <CuteIcon name="scissors" size={26} ambient />
                  </div>
                  <div>
                    <h2 className="font-display text-[18px] font-bold text-slate-900 dark:text-white">
                      โหมดตัดแต่งชิ้นส่วน (ไม่บังคับ · เน้น 7 ชิ้นส่วนหลัก)
                    </h2>
                    <p className="font-body text-[13.5px] text-slate-700 dark:text-slate-200 mt-0.5 max-w-2xl">
                      <strong>ตาราง 13 SKU เดิมมาจากไหน?</strong> — ถอดสูตรจากใบสั่งตัดแต่งฝั่งโรงงานที่แยก <strong>7 ชิ้นส่วนหลัก</strong> (อก, นส., สันใน, ปีกเต็ม, โครง, เครื่องใน, ขาซี) เป็นรหัสโรงงาน 13 ตัวแบบตายตัว ถ้าฝ่ายขายไม่ได้สั่งแยกชิ้นเพิ่มเติม ดูแค่ 7 ชิ้นส่วนหลักด้านล่างก็พอแล้วครับ
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('planning')}
                  className="glass-control h-9 px-3.5 rounded-xl font-label text-[12.5px] font-bold whitespace-nowrap shrink-0"
                >
                  ← กลับไปดูยอด 7 ชิ้นส่วนหลัก
                </button>
              </div>
            </section>

            {/* 7 Core Cuts Summary (Sales Default) */}
            <section className="glass-card rounded-3xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-[16.5px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CuteIcon name="box" size={24} />
                  <span>ยอด 7 ชิ้นส่วนหลักพร้อมขายวันนี้</span>
                </h3>
                <span className="font-mono text-[12px] text-slate-500 dark:text-slate-400">
                  รวม B + A
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                {DAILY_CUT_KEYS.map((cut) => {
                  const totalKg = getBaseRemaining('B', cut) + getBaseRemaining('A', cut);
                  return (
                    <motion.div
                      key={cut}
                      whileHover={{ y: -2, scale: 1.03 }}
                      className="rounded-2xl bg-white/75 dark:bg-white/[0.06] border border-white/85 dark:border-white/12 p-3 text-center shadow-2xs"
                    >
                      <p className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                        {DAILY_CUT_LABELS[cut]}
                      </p>
                      <p className="font-mono text-[17px] font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                        {fmt(totalKg)}
                      </p>
                      <p className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">กก.</p>
                    </motion.div>
                  );
                })}
              </div>
            </section>

            {/* Custom Cutting Item Manager (Add / Edit / Remove freely in localStorage) */}
            <section className="glass-card rounded-3xl p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-[16.5px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <CuteIcon name="sparkles" size={22} />
                    <span>รายการตัดแต่งเพิ่มเติม (เพิ่ม–ลดเองได้)</span>
                  </h3>
                  <p className="font-body text-[12.5px] text-slate-600 dark:text-slate-300">
                    เช่น อกลอกหนัง, เศษเนื้อ, ปีกแยกพิเศษ — คำนวณจากยอด 7 ชิ้นส่วนหลักอัตโนมัติ (เก็บในเครื่อง ไม่กระทบฐานข้อมูลทีม)
                  </p>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleanName = newCustomCut.name.trim();
                  if (!cleanName) return;
                  const ratio = Math.max(1, Math.min(100, Number(newCustomCut.ratioPct) || 100));
                  const nextItem: CustomCutItem = {
                    id: `custom-${Date.now()}`,
                    name: cleanName,
                    sourceCut: newCustomCut.sourceCut,
                    ratioPct: ratio,
                    note: newCustomCut.note.trim() || undefined,
                  };
                  saveCustomCuts([...customCuts, nextItem]);
                  setNewCustomCut({ name: '', sourceCut: 'BB', ratioPct: '100', note: '' });
                  showToast(`เพิ่มรายการตัดแต่ง "${cleanName}" แล้ว`);
                }}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
              >
                <div className="sm:col-span-4 flex flex-col gap-1">
                  <label className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                    ชื่อรายการใหม่
                  </label>
                  <input
                    type="text"
                    value={newCustomCut.name}
                    onChange={(e) => setNewCustomCut((p) => ({ ...p, name: e.target.value }))}
                    placeholder="เช่น อกลอกหนัง 10กก."
                    className="h-10 rounded-xl glass-control px-3 text-[13.5px]"
                  />
                </div>
                <div className="sm:col-span-3 flex flex-col gap-1">
                  <label className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                    ตัดมาจากชิ้นส่วนไหน
                  </label>
                  <select
                    value={newCustomCut.sourceCut}
                    onChange={(e) =>
                      setNewCustomCut((p) => ({ ...p, sourceCut: e.target.value as DailyCutKey }))
                    }
                    className="h-10 rounded-xl glass-control px-3 text-[13.5px]"
                  >
                    {DAILY_CUT_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {DAILY_CUT_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label className="font-label text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                    สัดส่วน (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={newCustomCut.ratioPct}
                    onChange={(e) => setNewCustomCut((p) => ({ ...p, ratioPct: e.target.value }))}
                    className="h-10 rounded-xl glass-control px-3 font-mono text-right text-[13.5px] tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="w-full h-10 rounded-md bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 font-label text-[13.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CuteIcon name="plus" size={18} />
                    <span>เพิ่มรายการ</span>
                  </button>
                </div>
              </form>

              {customCuts.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {customCuts.map((item) => {
                    const baseTotal =
                      getBaseRemaining('B', item.sourceCut) + getBaseRemaining('A', item.sourceCut);
                    const estKg = Math.round(baseTotal * (item.ratioPct / 100));
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-white/70 dark:bg-white/[0.06] border border-white/80 dark:border-white/12 p-3.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-label text-[14px] font-bold text-slate-900 dark:text-white truncate">
                            {item.name}
                          </p>
                          <p className="font-mono text-[12px] text-slate-600 dark:text-slate-300 tabular-nums">
                            {DAILY_CUT_LABELS[item.sourceCut]} × {item.ratioPct}% ≈{' '}
                            <strong className="text-sky-700 dark:text-sky-300">
                              {fmt(estKg)} กก.
                            </strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => saveCustomCuts(customCuts.filter((c) => c.id !== item.id))}
                          aria-label={`ลบ ${item.name}`}
                          className="w-9 h-9 rounded-xl glass-control text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                        >
                          <CuteIcon name="trash" size={18} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="font-body text-[13px] text-slate-500 dark:text-slate-400">
                  ยังไม่มีรายการตัดแต่งเสริม — ถ้าต้องการแยกชิ้นเพิ่ม เช่น อกลอกหนัง หรือเศษเนื้อ สามารถกรอกเพิ่มด้านบนได้ทันทีครับ
                </p>
              )}
            </section>

            {/* Collapsible Factory Cutting Formulas */}
            <section className="glass-card rounded-3xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowFactoryCutting((v) => !v)}
                className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-white/40 dark:hover:bg-white/[0.04] transition-colors"
              >
                <div>
                  <h3 className="font-display text-[16px] font-bold text-slate-900 dark:text-white">
                    {showFactoryCutting ? '▾ ซ่อน' : '▸ เปิด'} สูตรสั่งตัดแยกชิ้นฝั่งโรงงาน (สะโพก/น่อง · ปีกบน/กลาง/ปลาย)
                  </h3>
                  <p className="font-label text-[12px] text-slate-500 dark:text-slate-400">
                    สัดส่วนตั้งต้น: สะโพก {Math.round(plan.yieldConfig.thighCutRatio * 100)}% : น่อง{' '}
                    {Math.round((1 - plan.yieldConfig.thighCutRatio) * 100)}% · ปีกกลาง{' '}
                    {Math.round(plan.yieldConfig.midWingCutRatio * 100)}% : ปลายปีก{' '}
                    {Math.round((1 - plan.yieldConfig.midWingCutRatio) * 100)}%
                  </p>
                </div>
                <span className="glass-control px-3 py-1 rounded-xl font-label text-[12px] font-semibold whitespace-nowrap">
                  {showFactoryCutting ? 'พับเก็บ' : 'ขยายดู'}
                </span>
              </button>

              {showFactoryCutting && (
                <div className="px-5 pb-5 pt-1 border-t border-slate-200/70 dark:border-white/10">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                {(['B', 'A'] as ShiftCode[]).map((shift) => {
                  const isB = shift === 'B';
                  const thighKey = isB ? 'thighKgB' : 'thighKgA';
                  const wingTopKey = isB ? 'wingTopKgB' : 'wingTopKgA';
                  const wingTipKey = isB ? 'wingTipKgB' : 'wingTipKgA';
                  const wingMidKey = isB ? 'wingMidKgB' : 'wingMidKgA';
                  const d = computed.cuttingDerived;
                  const srcBil = isB ? computed.activeSupplyB.BIL : computed.activeSupplyA.BIL;
                  const srcWing = isB ? computed.activeSupplyB.Wing : computed.activeSupplyA.Wing;
                  return (
                    <div
                      key={shift}
                      className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-4 flex flex-col gap-3"
                    >
                      <h3 className="font-title text-title-md">
                        {isB ? `กะ B (${shiftBLabel})` : `กะ A (${shiftALabel})`}
                      </h3>

                      {/* ตัดสะโพก */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-label-sm">
                          <span className="font-semibold">ตัดสะโพก (จาก นส. {fmt(srcBil)} กก.)</span>
                          <span className="font-mono tabular-nums">
                            นส. เหลือ {fmt(isB ? d.bilRemainB : d.bilRemainA)} กก.
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            value={plan.cutting[thighKey] || ''}
                            onChange={(e) =>
                              savePlan(selectedDayKey, (p) => ({
                                ...p,
                                cutting: { ...p.cutting, [thighKey]: Math.max(0, Number(e.target.value) || 0) },
                              }))
                            }
                            placeholder="กก. สะโพก"
                            className="flex-1 h-9 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 text-right font-mono tabular-nums"
                          />
                          <span className="font-mono text-label-sm whitespace-nowrap tabular-nums">
                            → น่อง {fmt(isB ? d.drumKgB : d.drumKgA)} กก.
                          </span>
                        </div>
                      </div>

                      {/* แยกปีกบน / ปีกปลาย */}
                      <div className="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                        <div className="flex items-center justify-between text-label-sm">
                          <span className="font-semibold">แยกปีกเต็ม ({fmt(srcWing)} กก.)</span>
                          <span className="font-mono tabular-nums">
                            ปีกเต็มเหลือ {fmt(isB ? d.wingFullRemainB : d.wingFullRemainA)} กก.
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            value={plan.cutting[wingTopKey] || ''}
                            onChange={(e) =>
                              savePlan(selectedDayKey, (p) => ({
                                ...p,
                                cutting: {
                                  ...p.cutting,
                                  [wingTopKey]: Math.max(0, Number(e.target.value) || 0),
                                },
                              }))
                            }
                            placeholder="ปีกบน (กก.)"
                            className="h-9 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 text-right font-mono tabular-nums"
                          />
                          <input
                            type="number"
                            value={plan.cutting[wingTipKey] || ''}
                            onChange={(e) =>
                              savePlan(selectedDayKey, (p) => ({
                                ...p,
                                cutting: {
                                  ...p.cutting,
                                  [wingTipKey]: Math.max(0, Number(e.target.value) || 0),
                                },
                              }))
                            }
                            placeholder="ปีกปลาย (กก.)"
                            className="h-9 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 text-right font-mono tabular-nums"
                          />
                        </div>
                      </div>

                      {/* ตัดปีกกลาง */}
                      <div className="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                        <div className="flex items-center justify-between text-label-sm">
                          <span className="font-semibold">ตัดปีกกลาง (จากปีกปลาย)</span>
                          <span className="font-mono tabular-nums">
                            ปีกปลายเหลือ {fmt(isB ? d.wingTipRemainB : d.wingTipRemainA)} กก.
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            value={plan.cutting[wingMidKey] || ''}
                            onChange={(e) =>
                              savePlan(selectedDayKey, (p) => ({
                                ...p,
                                cutting: {
                                  ...p.cutting,
                                  [wingMidKey]: Math.max(0, Number(e.target.value) || 0),
                                },
                              }))
                            }
                            placeholder="กก. ปีกกลาง"
                            className="flex-1 h-9 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 text-right font-mono tabular-nums"
                          />
                          <span className="font-mono text-label-sm whitespace-nowrap tabular-nums">
                            → ปลายปีก {fmt(isB ? d.wingEndKgB : d.wingEndKgA)} กก.
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                  </div>
                </div>
              )}
            </section>

            {/* Collapsible 13 SKU Factory Table with Hide/Show Toggles */}
            <section className="glass-card rounded-3xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowFactory13Table((v) => !v)}
                className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-white/40 dark:hover:bg-white/[0.04] transition-colors"
              >
                <div>
                  <h3 className="font-display text-[16px] font-bold text-slate-900 dark:text-white">
                    {showFactory13Table ? '▾ ซ่อน' : '▸ เปิด'} ตารางผลผลิตโรงงาน 13 SKU (อ้างอิงเดิม)
                  </h3>
                  <p className="font-label text-[12px] text-slate-500 dark:text-slate-400">
                    ซ่อนอยู่แล้ว {hiddenFactorySkus.length} รายการ · กดเปิดเพื่อดูหรือซ่อนรหัสที่ไม่ใช้ได้
                  </p>
                </div>
                <span className="glass-control px-3 py-1 rounded-xl font-label text-[12px] font-semibold whitespace-nowrap">
                  {showFactory13Table ? 'พับเก็บ' : 'ขยายดู'}
                </span>
              </button>

              {showFactory13Table && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  {hiddenFactorySkus.length > 0 && (
                    <div className="flex items-center justify-between gap-2 pb-3">
                      <span className="font-label text-[12px] text-slate-500 dark:text-slate-400">
                        ซ่อนไว้ {hiddenFactorySkus.length} SKU ที่ไม่ได้ใช้งาน
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setHiddenFactorySkus([]);
                          try {
                            localStorage.removeItem(HIDDEN_SKUS_STORAGE_KEY);
                          } catch {
                            // ignore
                          }
                        }}
                        className="glass-control h-8 px-3 rounded-xl font-label text-[12px] font-semibold flex items-center gap-1"
                      >
                        <CuteIcon name="reset" size={16} />
                        <span>แสดงครบทั้ง 13 SKU</span>
                      </button>
                    </div>
                  )}
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-body-md">
                      <thead>
                        <tr className="border-b border-slate-200/70 dark:border-white/10 text-label-sm text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-2 text-left">ITEM</th>
                          <th className="py-2 pr-2 text-left">ชื่อสินค้า</th>
                          <th className="py-2 pr-2 text-right">ผลผลิต B (กก.)</th>
                          <th className="py-2 pr-2 text-right">ผลผลิต A (กก.)</th>
                          <th className="py-2 pr-2 text-right">รวม (กก.)</th>
                          <th className="py-2 text-center">ซ่อน</th>
                        </tr>
                      </thead>
                      <tbody>
                        {computed.skuRows
                          .filter((row) => !hiddenFactorySkus.includes(row.meta.key))
                          .map((row) => (
                            <tr
                              key={row.meta.key}
                              className="border-b border-slate-200/50 dark:border-white/8 hover:bg-white/40 dark:hover:bg-white/[0.03]"
                            >
                              <td className="py-1.5 pr-2 font-mono text-label-sm text-slate-500 dark:text-slate-400">
                                {row.meta.itemCode}
                              </td>
                              <td className="py-1.5 pr-2 font-medium whitespace-nowrap">
                                {row.meta.name}
                              </td>
                              <td
                                className={`py-1.5 pr-2 text-right font-mono tabular-nums ${
                                  row.prodB < 0 ? 'text-brand-red font-bold' : ''
                                }`}
                              >
                                {fmt(row.prodB, 1)}
                              </td>
                              <td
                                className={`py-1.5 pr-2 text-right font-mono tabular-nums ${
                                  row.prodA < 0 ? 'text-brand-red font-bold' : ''
                                }`}
                              >
                                {fmt(row.prodA, 1)}
                              </td>
                              <td className="py-1.5 pr-2 text-right font-mono font-semibold tabular-nums">
                                {fmt(row.prodB + row.prodA, 1)}
                              </td>
                              <td className="py-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => toggleHideFactorySku(row.meta.key)}
                                  aria-label={`ซ่อน ${row.meta.shortName}`}
                                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500"
                                >
                                  <CuteIcon name="eye-off" size={16} />
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: DISPATCH (5 Channels + Sub-customers + Remaining to Sell) */}
        {activeTab === 'dispatch' && (
          <div className="flex flex-col gap-4">
            {/* Action Bar */}
            <section className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncToPreorder}
                  className="px-4 py-2 rounded-lg bg-light-on-surface dark:bg-dark-on-surface text-light-surface dark:text-dark-surface font-label text-label-sm whitespace-nowrap shrink-0"
                >
                  ส่งยอดหลักไปหน้าขายล่วงหน้า
                </button>
                <button
                  type="button"
                  onClick={handleSendToSurplus}
                  className="px-4 py-2 rounded-lg bg-brand-red text-white font-label text-label-sm whitespace-nowrap shrink-0"
                >
                  ส่งคงเหลือเข้าหน้าขายของเหลือ
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyLine()}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap"
                >
                  คัดลอก LINE
                </button>
                <button
                  type="button"
                  disabled={!!isExporting}
                  onClick={() => void handleExportReport('png')}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap disabled:opacity-60"
                >
                  {isExporting === 'png' ? 'กำลังสร้าง...' : 'บันทึก PNG'}
                </button>
                <button
                  type="button"
                  disabled={!!isExporting}
                  onClick={() => void handleExportReport('pdf')}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap disabled:opacity-60"
                >
                  {isExporting === 'pdf' ? 'กำลังสร้าง...' : 'ดาวน์โหลด PDF'}
                </button>
              </div>
            </section>

            {/* Exact Sheet 2212 Dispatch Table */}
            <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-body-md">
                  <thead>
                    <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <th className="py-2 pr-2 text-left whitespace-nowrap">รายการ SKU</th>
                      <th className="py-2 px-1.5 text-right whitespace-nowrap">ผลิต B</th>
                      <th className="py-2 px-1.5 text-right whitespace-nowrap">จ่าย B</th>
                      <th className="py-2 px-1.5 text-right whitespace-nowrap">ผลิต A</th>
                      <th className="py-2 px-1.5 text-right whitespace-nowrap">รวม</th>
                      {DAILY_DISPATCH_CHANNELS.map((ch) => (
                        <th key={ch} className="py-2 px-1.5 text-right whitespace-nowrap">
                          {ch}
                        </th>
                      ))}
                      <th className="py-2 px-1.5 text-right whitespace-nowrap">จ่ายรวม A</th>
                      <th className="py-2 pl-2 text-right whitespace-nowrap">คงเหลือขายเพิ่ม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {computed.skuRows.map((row) => {
                      const isExpanded = expandedSubSku === row.meta.key;
                      const subs = plan.subCustomers.filter((s) => s.skuKey === row.meta.key);
                      return (
                        <React.Fragment key={row.meta.key}>
                          <tr className="border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container">
                            <td className="py-1.5 pr-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSubSku(isExpanded ? null : row.meta.key)
                                }
                                className="text-left hover:text-brand-red flex items-center gap-1 font-medium"
                              >
                                <CuteIcon name={isExpanded ? 'chevron-down' : 'chevron'} size={16} />
                                <span>{row.meta.shortName}</span>
                                {subs.length > 0 && (
                                  <span className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    ({subs.length})
                                  </span>
                                )}
                              </button>
                            </td>
                            <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                              {fmt(row.prodB, 0)}
                            </td>
                            <td className="py-1.5 px-1.5 text-right">
                              <input
                                type="number"
                                value={plan.dispatchB[row.meta.key] || ''}
                                onChange={(e) =>
                                  savePlan(selectedDayKey, (p) => ({
                                    ...p,
                                    dispatchB: {
                                      ...p.dispatchB,
                                      [row.meta.key]: Math.max(0, Number(e.target.value) || 0),
                                    },
                                  }))
                                }
                                placeholder="0"
                                className="w-16 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-1.5 text-right font-mono text-label-sm tabular-nums"
                              />
                            </td>
                            <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                              {fmt(row.prodA, 0)}
                            </td>
                            <td className="py-1.5 px-1.5 text-right font-mono font-semibold tabular-nums">
                              {fmt(row.availableTotal, 0)}
                            </td>
                            {DAILY_DISPATCH_CHANNELS.map((ch) => (
                              <td key={ch} className="py-1.5 px-1.5 text-right">
                                <input
                                  type="number"
                                  value={plan.dispatchA[row.meta.key]?.[ch] ?? ''}
                                  onChange={(e) => {
                                    const val = Math.max(0, Number(e.target.value) || 0);
                                    savePlan(selectedDayKey, (p) => ({
                                      ...p,
                                      dispatchA: {
                                        ...p.dispatchA,
                                        [row.meta.key]: {
                                          ...(p.dispatchA[row.meta.key] || {}),
                                          [ch]: val,
                                        },
                                      },
                                    }));
                                  }}
                                  placeholder={row.channels[ch] > 0 ? String(row.channels[ch]) : '0'}
                                  className="w-16 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-1.5 text-right font-mono text-label-sm tabular-nums"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-1.5 text-right font-mono font-semibold tabular-nums">
                              {fmt(row.dispatchATotal, 0)}
                            </td>
                            <td
                              className={`py-1.5 pl-2 text-right font-mono font-bold tabular-nums ${
                                row.remainingToSell < 0
                                  ? 'text-brand-red dark:text-dark-error'
                                  : 'text-success dark:text-emerald-400'
                              }`}
                            >
                              {fmt(row.remainingToSell, 0)}
                            </td>
                          </tr>

                          {/* Expandable sub-customers under channels */}
                          {isExpanded && (
                            <tr className="bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant">
                              <td colSpan={12} className="p-3">
                                <div className="flex flex-col gap-2">
                                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    รายชื่อลูกค้าย่อยของ {row.meta.shortName} (จะถูกบวกเข้าช่องทางนั้นอัตโนมัติเมื่อช่องตรงเป็น 0)
                                  </p>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <select
                                      value={newSub.channel}
                                      onChange={(e) =>
                                        setNewSub((p) => ({ ...p, channel: e.target.value }))
                                      }
                                      className="h-9 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-2 text-label-sm"
                                    >
                                      {DAILY_DISPATCH_CHANNELS.map((ch) => (
                                        <option key={ch} value={ch}>
                                          {ch}
                                        </option>
                                      ))}
                                    </select>
                                    <input
                                      value={newSub.customer}
                                      onChange={(e) =>
                                        setNewSub((p) => ({ ...p, customer: e.target.value }))
                                      }
                                      placeholder="ชื่อลูกค้า (เช่น แฝด)"
                                      className="h-9 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 text-label-sm"
                                    />
                                    <input
                                      type="number"
                                      value={newSub.kg}
                                      onChange={(e) =>
                                        setNewSub((p) => ({ ...p, kg: e.target.value }))
                                      }
                                      placeholder="กก."
                                      className="w-28 h-9 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 text-right font-mono tabular-nums text-label-sm"
                                    />
                                    <button
                                      type="button"
                                      onClick={handleAddSubCustomer}
                                      className="h-9 px-3 rounded-lg bg-brand-red text-white font-label text-label-sm whitespace-nowrap"
                                    >
                                      + เพิ่มลูกค้า
                                    </button>
                                  </div>
                                  {subs.length > 0 && (
                                    <div className="flex flex-wrap gap-3 pt-1">
                                      {subs.map((s) => (
                                        <span
                                          key={s.id}
                                          className="inline-flex items-center gap-1.5 text-label-sm font-mono tabular-nums"
                                        >
                                          <span>
                                            {s.channel}: {s.customer} {fmt(s.kg)} กก.
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              savePlan(selectedDayKey, (p) => ({
                                                ...p,
                                                subCustomers: p.subCustomers.filter(
                                                  (x) => x.id !== s.id
                                                ),
                                              }))
                                            }
                                            className="text-light-on-surface-variant hover:text-brand-red"
                                            aria-label="ลบลูกค้าย่อย"
                                          >
                                            ×
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-light-surface-container dark:bg-dark-surface-container font-semibold">
                      <td className="py-2.5 pl-2">รวมทั้งหมด</td>
                      <td colSpan={4} />
                      {DAILY_DISPATCH_CHANNELS.map((ch) => (
                        <td key={ch} className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                          {fmt(computed.channelGrandTotals[ch] || 0, 0)}
                        </td>
                      ))}
                      <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                        {fmt(computed.totalDispatchA, 0)}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums">
                        {fmt(computed.totalRemainingToSell, 0)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </div>
        )}
          </motion.div>
        </AnimatePresence>
        <WorkflowStepFooter
          currentStepLabel={`ขั้นที่ ${currentDailyStep.number}/${tabs.length} · ${currentDailyStep.label}`}
          hint={currentDailyStep.sub}
          prevLabel={prevDailyStep ? `ย้อนกลับ: ${prevDailyStep.label}` : 'กลับหน้าวันนี้'}
          onPrev={
            prevDailyStep ? () => setActiveTab(prevDailyStep.id) : () => setScreen('home')
          }
          nextLabel={
            nextDailyStep
              ? `ถัดไป: ${nextDailyStep.number}. ${nextDailyStep.label}`
              : 'ไปขั้นต่อไป: 2. วางยอด & รับจอง'
          }
          onNext={
            nextDailyStep ? () => setActiveTab(nextDailyStep.id) : () => setScreen('preorder-hub')
          }
        />
      </main>

      {/* Offscreen Light-Mode Report Card for PNG / PDF Export */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-14000px',
          top: 0,
          width: '1080px',
          background: '#ffffff',
          color: '#0f172a',
          fontFamily: '"Noto Sans Thai", "Prompt", sans-serif',
        }}
      >
        <div ref={reportRef} style={{ padding: '24px', background: '#ffffff', color: '#0f172a' }}>
          <div
            style={{
              borderTop: '4px solid #C91E24',
              borderBottom: '1px solid #cbd5e1',
              paddingBottom: '12px',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
            }}
          >
            <div>
              <div style={{ fontSize: '12px', color: '#64748b' }}>
                SIAM FEED &amp; FOOD · รายงานเทียบแพลน &amp; รถไก่จริงรายวัน
              </div>
              <div style={{ fontSize: '22px', fontWeight: 700, marginTop: '2px' }}>
                วันขาย {shiftALabel} (กะ B {getPreviousIsoDate(selectedDayKey)} + กะ A {selectedDayKey})
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '12px', color: '#334155' }}>
              โหมดยอดผลิต: {plan.supplyMode === 'actual' ? 'ยอดรถจริง' : 'ยอดแพลน'}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '10px',
              marginBottom: '16px',
            }}
          >
            <div style={{ border: '1px solid #cbd5e1', borderRadius: '6px', padding: '10px 12px' }}>
              <div style={{ fontSize: '11px', color: '#64748b' }}>แพลนรถไก่</div>
              <div style={{ fontSize: '18px', fontWeight: 700 }}>
                {fmt(ts.totalPlanWeightKg, 0)} กก.
              </div>
              <div style={{ fontSize: '11px', color: '#475569' }}>
                {fmt(ts.totalPlanBirds)} ตัว · เฉลี่ย {fmt(ts.avgPlanWeightKg, 2)}
              </div>
            </div>
            <div style={{ border: '1px solid #cbd5e1', borderRadius: '6px', padding: '10px 12px' }}>
              <div style={{ fontSize: '11px', color: '#64748b' }}>รถไก่จริง</div>
              <div style={{ fontSize: '18px', fontWeight: 700 }}>
                {fmt(ts.totalActualWeightKg, 0)} กก.
              </div>
              <div style={{ fontSize: '11px', color: '#475569' }}>
                {fmt(ts.totalActualBirds)} ตัว · เฉลี่ย {fmt(ts.avgActualWeightKg, 2)}
              </div>
            </div>
            <div style={{ border: '1px solid #cbd5e1', borderRadius: '6px', padding: '10px 12px' }}>
              <div style={{ fontSize: '11px', color: '#64748b' }}>ส่วนต่างจริง vs แพลน</div>
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: 700,
                  color: ts.diffWeightKg < 0 ? '#b91c1c' : '#15803d',
                }}
              >
                {fmtSigned(ts.diffWeightKg, 0)} กก.
              </div>
              <div style={{ fontSize: '11px', color: '#475569' }}>{fmtSigned(ts.diffPct, 1)}%</div>
            </div>
            <div style={{ border: '1px solid #cbd5e1', borderRadius: '6px', padding: '10px 12px' }}>
              <div style={{ fontSize: '11px', color: '#64748b' }}>คงเหลือขายเพิ่ม</div>
              <div style={{ fontSize: '18px', fontWeight: 700 }}>
                {fmt(computed.totalRemainingToSell, 0)} กก.
              </div>
              <div style={{ fontSize: '11px', color: '#475569' }}>
                {fmt(computed.totalRemainingToSellMt, 2)} ตัน
              </div>
            </div>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
            <thead>
              <tr style={{ background: '#1e293b', color: '#ffffff' }}>
                <th style={{ border: '1px solid #334155', padding: '6px 8px', textAlign: 'left' }}>
                  SKU
                </th>
                <th style={{ border: '1px solid #334155', padding: '6px', textAlign: 'right' }}>
                  ผลิต B
                </th>
                <th style={{ border: '1px solid #334155', padding: '6px', textAlign: 'right' }}>
                  จ่าย B
                </th>
                <th style={{ border: '1px solid #334155', padding: '6px', textAlign: 'right' }}>
                  ผลิต A
                </th>
                <th style={{ border: '1px solid #334155', padding: '6px', textAlign: 'right' }}>
                  รวม
                </th>
                {DAILY_DISPATCH_CHANNELS.map((ch) => (
                  <th
                    key={ch}
                    style={{ border: '1px solid #334155', padding: '6px', textAlign: 'right' }}
                  >
                    {ch}
                  </th>
                ))}
                <th style={{ border: '1px solid #334155', padding: '6px', textAlign: 'right' }}>
                  จ่ายรวม
                </th>
                <th style={{ border: '1px solid #334155', padding: '6px', textAlign: 'right' }}>
                  คงเหลือขายเพิ่ม
                </th>
              </tr>
            </thead>
            <tbody>
              {computed.skuRows.map((r, idx) => (
                <tr key={r.meta.key} style={{ background: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                  <td style={{ border: '1px solid #cbd5e1', padding: '5px 8px', fontWeight: 600 }}>
                    {r.meta.shortName}
                  </td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'right' }}>
                    {fmt(r.prodB, 0)}
                  </td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'right' }}>
                    {fmt(r.dispatchB, 0)}
                  </td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'right' }}>
                    {fmt(r.prodA, 0)}
                  </td>
                  <td
                    style={{
                      border: '1px solid #cbd5e1',
                      padding: '5px 6px',
                      textAlign: 'right',
                      fontWeight: 600,
                    }}
                  >
                    {fmt(r.availableTotal, 0)}
                  </td>
                  {DAILY_DISPATCH_CHANNELS.map((ch) => (
                    <td
                      key={ch}
                      style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'right' }}
                    >
                      {fmt(r.channels[ch] || 0, 0)}
                    </td>
                  ))}
                  <td
                    style={{
                      border: '1px solid #cbd5e1',
                      padding: '5px 6px',
                      textAlign: 'right',
                      fontWeight: 600,
                    }}
                  >
                    {fmt(r.dispatchATotal, 0)}
                  </td>
                  <td
                    style={{
                      border: '1px solid #cbd5e1',
                      padding: '5px 6px',
                      textAlign: 'right',
                      fontWeight: 700,
                      color: r.remainingToSell < 0 ? '#b91c1c' : '#15803d',
                    }}
                  >
                    {fmt(r.remainingToSell, 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
