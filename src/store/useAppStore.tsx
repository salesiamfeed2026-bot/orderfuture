import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type {
  AppState,
  ApprovalEvidenceType,
  ApprovalMarketSourceFlag,
  ApprovalPriceItem,
  ApprovalRequest,
  ApprovalRequestType,
  ApprovalStatus,
  ArchivedWeekSummary,
  AuditLogEntry,
  DailyControlTabId,
  DiscountRules,
  PendingOrder,
  PendingOrderItem,
  PendingOrderPriority,
  PendingOrderStatus,
  PendingOrderType,
  PreorderTabId,
  ReservationItem,
  ReservationStatus,
  ScreenId,
  ShiftCode,
  ShiftDefinition,
  SurplusBid,
  SurplusBidItem,
  SurplusCondition,
  SurplusLot,
  SurplusTabId,
  WeeklyAllocationStrategy,
  WeeklyPlanSnapshot,
  WorkMode,
} from '../types';

export const DAYS_FULL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'] as const;
export const DAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'] as const;
export const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const;

// Ordered chronologically Sunday -> Saturday (อา.–ส.), each day pairing Shift A (เช้า 06:00-15:40) -> Shift B (ค่ำ 20:00-04:00)
export const SALE_DAY_ORDER = [0, 1, 2, 3, 4, 5, 6] as const;

export const SHIFTS_14: ShiftDefinition[] = SALE_DAY_ORDER.flatMap((dayIndex) => {
  const dayName = DAYS_FULL[dayIndex];
  const dayShort = DAYS_SHORT[dayIndex];
  return [
    {
      id: `${dayIndex}-A`,
      dayIndex,
      dayName,
      dayShort,
      shift: 'A' as ShiftCode,
      timeRange: '06:00-15:40',
      label: `${dayName} — กะ A (06:00-15:40)`,
      shortLabel: `กะ A ${dayShort}`,
      saleDayIndex: dayIndex,
      saleDayName: dayName,
    },
    {
      id: `${dayIndex}-B`,
      dayIndex,
      dayName,
      dayShort,
      shift: 'B' as ShiftCode,
      timeRange: '20:00-04:00',
      label: `${dayName} — กะ B (20:00-04:00)`,
      shortLabel: `กะ B ${dayShort}`,
      saleDayIndex: dayIndex,
      saleDayName: dayName,
    },
  ];
});

const STORAGE_KEY = 'siam_poultry_app_state_v1';
const ALL_RES_STORAGE_KEY = 'siam_poultry_all_reservations_v1';
const THEME_KEY = 'siam_poultry_theme_v1';
const PREORDER_WEEK_MIGRATED_KEY = 'siam_poultry_preorder_nextweek_v2';

function getCalendarWeekSundayIso(): string {
  const now = new Date();
  const sun = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const y = sun.getFullYear();
  const m = String(sun.getMonth() + 1).padStart(2, '0');
  const d = String(sun.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Pre-order default week start (Sunday night):
// Mon–Sat -> upcoming Sunday (+ 7 - day); Sunday -> today (+0) since production starts tonight
export function getCurrentSundayIso(): string {
  const now = new Date();
  const day = now.getDay();
  const addDays = day === 0 ? 0 : 7 - day;
  const sun = new Date(now.getFullYear(), now.getMonth(), now.getDate() + addDays);
  const y = sun.getFullYear();
  const m = String(sun.getMonth() + 1).padStart(2, '0');
  const d = String(sun.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): Date {
  const parts = iso.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return new Date();
}

export function shiftWeekStartDate(iso: string, deltaWeeks: number): string {
  const base = parseIsoDate(iso);
  base.setDate(base.getDate() + deltaWeeks * 7);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getSaleDayOffset(saleDayIndex: number): number {
  return ((saleDayIndex % 7) + 7) % 7;
}

export function formatThaiDateByOffset(weekStartDate: string, offsetDays: number): string {
  const d = parseIsoDate(weekStartDate);
  d.setDate(d.getDate() + offsetDays);
  const shortDay = DAYS_SHORT[d.getDay()];
  const dayNum = d.getDate();
  const month = THAI_MONTHS_SHORT[d.getMonth()];
  return `${shortDay} ${dayNum} ${month}`;
}

export function formatThaiDayDate(weekStartDate: string, dayIndex: number): string {
  const d = parseIsoDate(weekStartDate);
  d.setDate(d.getDate() + (((dayIndex % 7) + 7) % 7));
  const shortDay = DAYS_SHORT[d.getDay()];
  const dayNum = d.getDate();
  const month = THAI_MONTHS_SHORT[d.getMonth()];
  return `${shortDay} ${dayNum} ${month}`;
}

export function formatThaiDayNumMonth(weekStartDate: string, dayIndex: number): string {
  const d = parseIsoDate(weekStartDate);
  d.setDate(d.getDate() + (((dayIndex % 7) + 7) % 7));
  return `${d.getDate()} ${THAI_MONTHS_SHORT[d.getMonth()]}`;
}

export function formatExcelNumericDate(weekStartDate: string, dayIndex: number): string {
  const d = parseIsoDate(weekStartDate);
  d.setDate(d.getDate() + (((dayIndex % 7) + 7) % 7));
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

export function formatSaleDayDate(weekStartDate: string, saleDayIndex: number): string {
  return formatThaiDateByOffset(weekStartDate, getSaleDayOffset(saleDayIndex));
}

export function formatSaleDayNumMonth(weekStartDate: string, saleDayIndex: number): string {
  const d = parseIsoDate(weekStartDate);
  d.setDate(d.getDate() + getSaleDayOffset(saleDayIndex));
  return `${d.getDate()} ${THAI_MONTHS_SHORT[d.getMonth()]}`;
}

export function formatActualTodayThaiDate(): string {
  const now = new Date();
  return `${DAYS_SHORT[now.getDay()]} ${now.getDate()} ${THAI_MONTHS_SHORT[now.getMonth()]}`;
}

export function getCustomerPickupWindow(
  shiftCode: ShiftCode,
  customShiftLabel?: string
): {
  periodLabel: string;
  timeRange: string;
  shortLabel: string;
} {
  if (shiftCode === 'B' || (customShiftLabel && customShiftLabel.includes('รอรับค่ำ'))) {
    return {
      periodLabel: 'รับรอบค่ำ',
      timeRange: '20:00–04:00',
      shortLabel: 'รับค่ำ (20:00–04:00)',
    };
  }
  return {
    periodLabel: 'รับรอบเช้า',
    timeRange: '06:00–15:40',
    shortLabel: 'รับเช้า (06:00–15:40)',
  };
}

function resolveShiftContext(
  shiftId: string | undefined,
  shiftCode: ShiftCode | undefined,
  fallbackLabel: string
): { prodOffset: number; saleOffset: number; saleDayIndex: number; code: ShiftCode } {
  const matched = shiftId ? SHIFTS_14.find((s) => s.id === shiftId) : undefined;
  if (matched) {
    const dayOffset = getSaleDayOffset(matched.dayIndex);
    return {
      prodOffset: dayOffset,
      saleOffset: dayOffset,
      saleDayIndex: matched.dayIndex,
      code: matched.shift,
    };
  }
  const code: ShiftCode =
    shiftCode === 'A' || shiftCode === 'B'
      ? shiftCode
      : fallbackLabel.includes('กะ A')
        ? 'A'
        : 'B';
  const matchedDayIdx = DAYS_SHORT.findIndex((short) => fallbackLabel.includes(short));
  const dayIndex = matchedDayIdx >= 0 ? matchedDayIdx : 1;
  const dayOffset = getSaleDayOffset(dayIndex);
  return { prodOffset: dayOffset, saleOffset: dayOffset, saleDayIndex: dayIndex, code };
}

export function formatShiftProdDate(
  weekStartDate: string,
  shiftId: string | undefined,
  shiftCode: ShiftCode | undefined,
  fallbackLabel: string
): string {
  const { prodOffset } = resolveShiftContext(shiftId, shiftCode, fallbackLabel);
  return formatThaiDateByOffset(weekStartDate, prodOffset);
}

export function formatTeamShiftBadge(
  shiftId: string | undefined,
  shiftCode: ShiftCode | undefined,
  fallbackLabel: string,
  weekStartDate: string
): string {
  const { prodOffset, saleOffset, code } = resolveShiftContext(
    shiftId,
    shiftCode,
    fallbackLabel
  );
  const prodDate = formatThaiDateByOffset(weekStartDate, prodOffset);
  const saleDate = formatThaiDateByOffset(weekStartDate, saleOffset);
  const pickup = getCustomerPickupWindow(code, fallbackLabel);
  const prodVerb = code === 'B' ? 'ผลิตค่ำ' : 'ผลิตเช้า';
  return `กะ ${code} (${prodVerb} ${prodDate}) • ลูกค้า${pickup.periodLabel} ${saleDate} (${pickup.timeRange})`;
}

export function formatCustomerPickupLabel(
  shiftId: string | undefined,
  shiftCode: ShiftCode | undefined,
  fallbackLabel: string,
  weekStartDate: string
): string {
  const { saleOffset, code } = resolveShiftContext(shiftId, shiftCode, fallbackLabel);
  const saleDate = formatThaiDateByOffset(weekStartDate, saleOffset);
  const pickup = getCustomerPickupWindow(code, fallbackLabel);
  return `${pickup.periodLabel} ${saleDate} (${pickup.timeRange})`;
}

export function formatThaiWeekRange(weekStartDate: string): string {
  const base = parseIsoDate(weekStartDate);
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const end = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 6);
  const sm = THAI_MONTHS_SHORT[start.getMonth()];
  const em = THAI_MONTHS_SHORT[end.getMonth()];
  if (start.getMonth() === end.getMonth()) {
    return `${start.getDate()}–${end.getDate()} ${em}`;
  }
  return `${start.getDate()} ${sm} – ${end.getDate()} ${em}`;
}

function makeDocId(prefix: string): string {
  const clean = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const rand = Math.random().toString(36).slice(2, 7);
  return `${clean}-${Date.now()}-${rand}`.slice(0, 64);
}

const DEFAULT_PRODUCTS = ['อกคู่', 'โครงไก่', 'น่องติดสะโพก', 'สันใน', 'ปีก'];
const DEFAULT_CHANNELS = ['ตลาดสด', 'หน้าโรง', 'เบทาโกร', 'เฟรชเก็ต', 'แมคโคร'];

const DEMO_CLEANED_KEY = 'siam_poultry_demo_cleaned_v1';
const DEMO_RESERVATION_IDS = new Set(['res-1', 'res-2', 'res-3', 'res-4']);
const DEMO_PENDING_ORDER_IDS = new Set(['po-1', 'po-2', 'po-3']);
const DEMO_SURPLUS_LOT_IDS = new Set(['lot-1', 'lot-2', 'lot-3']);
const DEMO_SURPLUS_BID_IDS = new Set(['bid-1', 'bid-2', 'bid-3']);
const DEMO_LOG_IDS = new Set(['log-1', 'log-2']);

function buildEmptyProduction(products: string[] = DEFAULT_PRODUCTS): Record<string, Record<string, number>> {
  const map: Record<string, Record<string, number>> = {};
  DAYS_FULL.forEach((_, idx) => {
    const emptyA: Record<string, number> = {};
    const emptyB: Record<string, number> = {};
    products.forEach((p) => {
      emptyA[p] = 0;
      emptyB[p] = 0;
    });
    map[`${idx}-A`] = emptyA;
    map[`${idx}-B`] = emptyB;
  });
  return map;
}

function buildEmptyProductChannelMap(
  products: string[] = DEFAULT_PRODUCTS,
  channels: string[] = DEFAULT_CHANNELS
): Record<string, Record<string, number>> {
  const map: Record<string, Record<string, number>> = {};
  products.forEach((p) => {
    const chMap: Record<string, number> = {};
    channels.forEach((c) => {
      chMap[c] = 0;
    });
    map[p] = chMap;
  });
  return map;
}

function buildEmptyDeductionsByDay(
  products: string[] = DEFAULT_PRODUCTS,
  channels: string[] = DEFAULT_CHANNELS
): Record<number, Record<string, Record<string, number>>> {
  const map: Record<number, Record<string, Record<string, number>>> = {};
  DAYS_FULL.forEach((_, idx) => {
    map[idx] = buildEmptyProductChannelMap(products, channels);
  });
  return map;
}

function createBlankWeekPlan(
  weekStartDate: string,
  products: string[],
  channels: string[],
  basePrices: Record<string, number>
): WeeklyPlanSnapshot {
  const emptyProdCh = buildEmptyProductChannelMap(products, channels);
  return {
    weekStartDate,
    announcedPrices: { ...basePrices },
    specialPriceNote: '',
    shiftProduction: buildEmptyProduction(products),
    closedShifts: {},
    deductionMode: 'day',
    deductions: emptyProdCh,
    deductionsByDay: buildEmptyDeductionsByDay(products, channels),
    deductionsByShift: {
      A: buildEmptyProductChannelMap(products, channels),
      B: buildEmptyProductChannelMap(products, channels),
    },
  };
}

function extractWeekPlanFromState(s: Pick<
  AppState,
  | 'weekStartDate'
  | 'products'
  | 'channels'
  | 'announcedPrices'
  | 'specialPriceNote'
  | 'shiftProduction'
  | 'closedShifts'
  | 'deductionMode'
  | 'deductions'
  | 'deductionsByDay'
  | 'deductionsByShift'
>, targetWeek?: string): WeeklyPlanSnapshot {
  const week = targetWeek || s.weekStartDate || getCurrentSundayIso();
  const prods = s.products && s.products.length > 0 ? s.products : DEFAULT_PRODUCTS;
  const chans = s.channels && s.channels.length > 0 ? s.channels : DEFAULT_CHANNELS;
  return {
    weekStartDate: week,
    announcedPrices: { ...(s.announcedPrices || {}) },
    specialPriceNote: String(s.specialPriceNote || '').slice(0, 300),
    shiftProduction: s.shiftProduction || buildEmptyProduction(prods),
    closedShifts: { ...(s.closedShifts || {}) },
    deductionMode: s.deductionMode === 'shift' ? 'shift' : 'day',
    deductions: s.deductions || buildEmptyProductChannelMap(prods, chans),
    deductionsByDay: s.deductionsByDay || buildEmptyDeductionsByDay(prods, chans),
    deductionsByShift: s.deductionsByShift || {
      A: buildEmptyProductChannelMap(prods, chans),
      B: buildEmptyProductChannelMap(prods, chans),
    },
  };
}

function hasWeekPlanData(plan: WeeklyPlanSnapshot | undefined): boolean {
  if (!plan) return false;
  if (plan.specialPriceNote && plan.specialPriceNote.trim().length > 0) return true;
  if (Object.values(plan.closedShifts || {}).some(Boolean)) return true;
  for (const prodMap of Object.values(plan.shiftProduction || {})) {
    for (const v of Object.values(prodMap || {})) {
      if ((Number(v) || 0) !== 0) return true;
    }
  }
  for (const chMap of Object.values(plan.deductions || {})) {
    for (const v of Object.values(chMap || {})) {
      if ((Number(v) || 0) !== 0) return true;
    }
  }
  for (const dayMap of Object.values(plan.deductionsByDay || {})) {
    for (const chMap of Object.values(dayMap || {})) {
      for (const v of Object.values(chMap || {})) {
        if ((Number(v) || 0) !== 0) return true;
      }
    }
  }
  return false;
}

function filterReservationsForWeek(
  allList: ReservationItem[],
  targetWeek: string,
  legacyAnchor: string
): ReservationItem[] {
  return allList.filter((r) => {
    const w = r.weekStartDate || legacyAnchor;
    return w === targetWeek;
  });
}

function buildLegacyMockProduction(): Record<string, Record<string, number>> {
  const map: Record<string, Record<string, number>> = {};
  DAYS_FULL.forEach((_, idx) => {
    map[`${idx}-A`] = { 'อก': 310, 'โครง': 240, 'น่องติดสะโพก': 200, 'สันใน': 100 };
    map[`${idx}-B`] = { 'อก': 310, 'โครง': 240, 'น่องติดสะโพก': 200, 'สันใน': 100 };
  });
  map['0-B'] = { 'อก': 450, 'โครง': 260, 'น่องติดสะโพก': 230, 'สันใน': 150 };
  map['1-A'] = { 'อก': 470, 'โครง': 280, 'น่องติดสะโพก': 250, 'สันใน': 160 };
  return map;
}

const LEGACY_MOCK_PRODUCTION = buildLegacyMockProduction();
const LEGACY_MOCK_DEDUCTIONS = {
  'อก': { 'ลูกค้าพิเศษ': 200, 'แมคโคร': 180, 'เบทาโกร': 140, 'ตลาด': 100 },
  'โครง': { 'ลูกค้าพิเศษ': 110, 'แมคโคร': 105, 'เบทาโกร': 80, 'ตลาด': 70 },
  'น่องติดสะโพก': { 'ลูกค้าพิเศษ': 110, 'แมคโคร': 100, 'เบทาโกร': 90, 'ตลาด': 60 },
  'สันใน': { 'ลูกค้าพิเศษ': 50, 'แมคโคร': 40, 'เบทาโกร': 35, 'ตลาด': 25 },
};

export function getSaleDayShiftIds(dayIndex: number) {
  const normalized = ((dayIndex % 7) + 7) % 7;
  const prevDayIndex = (normalized + 6) % 7;
  return {
    dayIndex: normalized,
    prevDayIndex,
    prevBShiftId: `${prevDayIndex}-B`,
    currAShiftId: `${normalized}-A`,
    currBShiftId: `${normalized}-B`,
  };
}

export interface SaleDayRow {
  product: string;
  sourceKg: number;
  netSupplyKg: number;
  prevCarryoverKg: number;
  dailyNetKg: number;
  pulledFromPrevKg: number;
  prevBSourceKg: number;
  prevBReservedKg: number;
  carryoverFromPrevNightKg: number;
  currASourceKg: number;
  currANetSupplyKg: number;
  currACumulativeKg: number;
  currBSourceKg: number;
  currBNetSupplyKg: number;
  currBCumulativeKg: number;
  deductedKg: number;
  reservedKg: number;
  currAReservedKg: number;
  currBReservedKg: number;
  reservedBaht: number;
  announcedPrice: number;
  remainingKg: number;
  signedRemainingKg: number;
}

export interface StockProvenanceSource {
  fromDayIndex: number;
  fromDateLabel: string;
  fromShiftCode: ShiftCode;
  kg: number;
  kind: 'carryover' | 'cross-shift';
}

export interface ShiftProductStockRow {
  product: string;
  sourceKg: number;
  netSupplyKg: number;
  prevCarryoverKg: number;
  dailyNetKg: number;
  pulledFromPrevKg: number;
  prevBSourceKg?: number;
  prevBReservedKg?: number;
  carryoverFromPrevNightKg?: number;
  currASourceKg?: number;
  deductedShareKg: number;
  reservedKg: number;
  signedRemainingKg: number;
  remainingKg: number;
  pulledSources?: StockProvenanceSource[];
  provenanceNote?: string;
}

export interface ShiftStockSummary {
  shift: ShiftDefinition;
  isClosed: boolean;
  rows: ShiftProductStockRow[];
  totalSourceKg: number;
  totalNetSupplyKg: number;
  totalPrevCarryoverKg: number;
  totalPulledFromPrevKg: number;
  totalCarryoverKg?: number;
  totalCurrASourceKg?: number;
  totalDeductedShareKg: number;
  totalReservedKg: number;
  totalSignedRemainingKg: number;
  totalRemainingKg: number;
}

export interface SaleDayInfo {
  dayIndex: number;
  prevDayIndex: number;
  prevBShift: ShiftDefinition;
  currAShift: ShiftDefinition;
  currBShift: ShiftDefinition;
  isPrevBClosed: boolean;
  isCurrAClosed: boolean;
  isCurrBClosed: boolean;
  isSaleDayClosed: boolean;
  prevBShiftStock: ShiftStockSummary;
  currAShiftStock: ShiftStockSummary;
  morningPoolStock: ShiftStockSummary;
  tonightBShiftStock: ShiftStockSummary;
  rows: SaleDayRow[];
  totalSourceKg: number;
  totalDeductedKg: number;
  totalReservedKg: number;
  totalRemainingKg: number;
  totalSignedRemainingKg: number;
  totalReservedBaht: number;
  paidReservedBaht: number;
  unpaidReservedBaht: number;
  reservationsCount: number;
  hasDeficit: boolean;
}

const INITIAL_STATE: AppState = {
  pin: '1234',
  weekStartDate: getCurrentSundayIso(),
  archivedWeeks: [],
  products: [...DEFAULT_PRODUCTS],
  channels: [...DEFAULT_CHANNELS],
  announcedPrices: {
    'อก': 68,
    'โครง': 32,
    'น่องติดสะโพก': 58,
    'สันใน': 74,
  },
  specialPriceNote: '',
  shiftProduction: buildEmptyProduction(),
  closedShifts: {},
  deductionMode: 'day',
  deductions: buildEmptyProductChannelMap(),
  deductionsByDay: buildEmptyDeductionsByDay(),
  deductionsByShift: {
    A: buildEmptyProductChannelMap(),
    B: buildEmptyProductChannelMap(),
  },
  reservations: [],
  pendingOrders: [],
  auditLogs: [],
  approvals: [],
  surplusLots: [],
  surplusBids: [],
  surplusProducts: [],
  surplusPrices: {},
  discountRules: {
    agePerDayPct: 4,
    conditionNormalPct: 0,
    conditionGoodPct: 5,
    conditionFairPct: 10,
    conditionUrgentPct: 15,
  },
  customerConfirmState: {
    customerName: '',
    confirmedAt: '',
    hasUnreadChange: false,
    changeMessage: '',
  },
};

export function normalizeProductBaseName(name: string): string {
  if (name === 'อกไก่') return 'อก';
  if (name === 'โครงไก่') return 'โครง';
  return name;
}

export function getRecommendedSurplusPrice(lot: SurplusLot, rules: DiscountRules): number {
  const condPct =
    lot.condition === 'ปกติ'
      ? (rules.conditionNormalPct ?? 0)
      : lot.condition === 'ดี'
        ? rules.conditionGoodPct
        : lot.condition === 'พอใช้'
          ? rules.conditionFairPct
          : rules.conditionUrgentPct;
  const agePct = lot.ageDays * rules.agePerDayPct;
  const totalDiscountPct = Math.min(45, Math.max(0, condPct + agePct)) / 100;
  return Math.max(1, Math.round(lot.announcedPrice * (1 - totalDiscountPct)));
}

export function normalizeCustomerName(name: string): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function cleanCustomerDisplayName(name: string): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ');
}

function mergeSurplusBidItems(items: SurplusBidItem[]): SurplusBidItem[] {
  const merged: SurplusBidItem[] = [];
  items.forEach((raw) => {
    const product = String(raw.product || '').trim().slice(0, 80);
    const kg = Math.max(0, Math.round((Number(raw.kg) || 0) * 100) / 100);
    const pricePerKg = Math.max(0, Math.round((Number(raw.pricePerKg) || 0) * 100) / 100);
    if (!product || kg <= 0 || pricePerKg <= 0) return;
    const existing = merged.find(
      (m) => m.product === product && Math.abs(m.pricePerKg - pricePerKg) < 0.01
    );
    if (existing) {
      existing.kg = Math.round((existing.kg + kg) * 100) / 100;
    } else if (merged.length < 40) {
      merged.push({ product, kg, pricePerKg });
    }
  });
  return merged;
}

export interface SurplusProductOfferRow {
  bidId: string;
  bidIds: string[];
  customer: string;
  kg: number;
  pricePerKg: number;
  isBundle: boolean;
  allocatedKg: number;
  allocatedBaht: number;
  diffVsBestBahtPerKg: number;
  isHighestPrice: boolean;
}

export interface SurplusProductComparison {
  product: string;
  stockKg: number;
  allocatedKg: number;
  remainingKg: number;
  bestPricePerKg: number;
  bestCustomers: string[];
  offers: SurplusProductOfferRow[];
  summaryNote: string;
}

export interface SurplusPlannedSaleLeg {
  bidId: string;
  customer: string;
  isBundle: boolean;
  items: SurplusBidItem[];
  totalKg: number;
  totalBaht: number;
}

export interface SurplusBidEvaluation {
  bid: SurplusBid;
  bidIds: string[];
  accepted: boolean;
  statusLabel: 'แนะนำขาย' | 'สต็อกไม่พอ' | 'ชนกับข้อเสนอที่คุ้มกว่า';
  reasonDetail: string;
  fulfilledItems: SurplusBidItem[];
  fulfilledKg: number;
  fulfilledBaht: number;
  shortDetails: string[];
}

export interface SurplusUnsoldLotSummary {
  lot: SurplusLot;
  remainingKg: number;
  recommendedUnitPrice: number;
  recommendedTotalValue: number;
}

export interface SurplusPlanResult {
  totalValue: number;
  cashToday: number;
  tomorrowValue: number;
  gainVsHoldAll: number;
  totalStockKg: number;
  soldTodayKg: number;
  unsoldKg: number;
  clearancePct: number;
  duplicateCustomerCount: number;
  selectedBids: SurplusBid[];
  plannedSaleLegs: SurplusPlannedSaleLeg[];
  productComparisons: SurplusProductComparison[];
  heldLots: { lot: SurplusLot; holdUnitPrice: number; holdValue: number }[];
  unsoldLots: SurplusUnsoldLotSummary[];
  bidEvaluations: SurplusBidEvaluation[];
  steps: { label: string; amount: number; kg?: number; customer?: string }[];
}

export function computeOptimalSurplusPlan(
  lots: SurplusLot[],
  bids: SurplusBid[],
  rules: DiscountRules
): SurplusPlanResult {
  const availableMap: Record<string, number> = {};
  lots.forEach((lot) => {
    if (lot.remainingKg > 0) {
      const p = lot.product.trim();
      availableMap[p] = (availableMap[p] || 0) + lot.remainingKg;
    }
  });

  const totalStockKg = Object.values(availableMap).reduce((s, v) => s + v, 0);

  const bundleBids = bids.filter((b) => b.isBundle).slice(0, 12);
  const splitBids = bids.filter((b) => !b.isBundle);

  // Pre-group splittable offers by product, sorted highest pricePerKg first
  type SplitEntry = { bid: SurplusBid; item: SurplusBidItem; itemIdx: number };
  const splitByProduct = new Map<string, SplitEntry[]>();
  splitBids.forEach((bid) => {
    bid.items.forEach((item, itemIdx) => {
      const p = item.product.trim();
      if (!p || item.kg <= 0 || item.pricePerKg <= 0) return;
      const list = splitByProduct.get(p) || [];
      list.push({ bid, item: { ...item, product: p }, itemIdx });
      splitByProduct.set(p, list);
    });
  });
  splitByProduct.forEach((list) => {
    list.sort((a, b) => b.item.pricePerKg - a.item.pricePerKg || b.item.kg - a.item.kg);
  });

  function solveSplits(remMap: Record<string, number>) {
    const nextRem = { ...remMap };
    const allocMap = new Map<string, { bid: SurplusBid; items: SurplusBidItem[] }>();
    let cash = 0;
    let kg = 0;

    splitByProduct.forEach((entries, prod) => {
      let avail = nextRem[prod] || 0;
      if (avail <= 0) return;
      for (const entry of entries) {
        if (avail <= 0) break;
        const take = Math.min(avail, entry.item.kg);
        if (take <= 0) continue;
        avail -= take;
        cash += take * entry.item.pricePerKg;
        kg += take;
        const cur = allocMap.get(entry.bid.id) || { bid: entry.bid, items: [] };
        cur.items.push({ ...entry.item, kg: take });
        allocMap.set(entry.bid.id, cur);
      }
      nextRem[prod] = avail;
    });

    return { nextRem, allocMap, cash, kg };
  }

  function tryApplyBundle(bid: SurplusBid, remMap: Record<string, number>) {
    const nextRem = { ...remMap };
    const items: SurplusBidItem[] = [];
    let cash = 0;
    let kg = 0;
    for (const item of bid.items) {
      const p = item.product.trim();
      const avail = nextRem[p] || 0;
      if (item.kg <= 0 || item.pricePerKg <= 0 || avail < item.kg) return null;
      nextRem[p] = avail - item.kg;
      items.push({ ...item, product: p });
      cash += item.kg * item.pricePerKg;
      kg += item.kg;
    }
    if (cash <= 0 || kg <= 0) return null;
    return { nextRem, items, cash, kg };
  }

  let bestCash = -1;
  let bestSoldKg = -1;
  let bestBundleMask: number[] = [];

  function evaluateBundles(
    index: number,
    remaining: Record<string, number>,
    chosen: number[],
    bundleCash: number,
    bundleKg: number
  ) {
    if (index >= bundleBids.length) {
      const splitRes = solveSplits(remaining);
      const totalCash = Math.round(bundleCash + splitRes.cash);
      const totalKg = bundleKg + splitRes.kg;
      if (
        totalCash > bestCash ||
        (totalCash === bestCash && totalKg > bestSoldKg)
      ) {
        bestCash = totalCash;
        bestSoldKg = totalKg;
        bestBundleMask = [...chosen];
      }
      return;
    }

    const applied = tryApplyBundle(bundleBids[index], remaining);
    if (applied) {
      evaluateBundles(
        index + 1,
        applied.nextRem,
        [...chosen, index],
        bundleCash + applied.cash,
        bundleKg + applied.kg
      );
    }

    evaluateBundles(index + 1, remaining, chosen, bundleCash, bundleKg);
  }

  evaluateBundles(0, availableMap, [], 0, 0);

  // Reconstruct optimal allocation (bundles + greedy item splits)
  const usedAfter = { ...availableMap };
  const plannedSaleLegs: SurplusPlannedSaleLeg[] = [];
  const legByBidId = new Map<string, SurplusPlannedSaleLeg>();
  const allocByBidAndProduct = new Map<string, number>();

  bestBundleMask.forEach((bIdx) => {
    const bid = bundleBids[bIdx];
    const applied = tryApplyBundle(bid, usedAfter);
    if (!applied) return;
    Object.assign(usedAfter, applied.nextRem);
    const totalBaht = Math.round(applied.cash);
    const leg: SurplusPlannedSaleLeg = {
      bidId: bid.id,
      customer: bid.customer,
      isBundle: true,
      items: applied.items,
      totalKg: applied.kg,
      totalBaht,
    };
    plannedSaleLegs.push(leg);
    legByBidId.set(bid.id, leg);
    applied.items.forEach((it) => {
      const key = `${bid.id}::${it.product.trim()}`;
      allocByBidAndProduct.set(key, (allocByBidAndProduct.get(key) || 0) + it.kg);
    });
  });

  const finalSplitRes = solveSplits(usedAfter);
  Object.assign(usedAfter, finalSplitRes.nextRem);
  finalSplitRes.allocMap.forEach(({ bid, items }) => {
    const totalKg = items.reduce((s, it) => s + it.kg, 0);
    const totalBaht = Math.round(items.reduce((s, it) => s + it.kg * it.pricePerKg, 0));
    const leg: SurplusPlannedSaleLeg = {
      bidId: bid.id,
      customer: bid.customer,
      isBundle: false,
      items,
      totalKg,
      totalBaht,
    };
    plannedSaleLegs.push(leg);
    legByBidId.set(bid.id, leg);
    items.forEach((it) => {
      const key = `${bid.id}::${it.product.trim()}`;
      allocByBidAndProduct.set(key, (allocByBidAndProduct.get(key) || 0) + it.kg);
    });
  });

  const cashToday = plannedSaleLegs.reduce((s, leg) => s + leg.totalBaht, 0);
  const soldTodayKg = plannedSaleLegs.reduce((s, leg) => s + leg.totalKg, 0);
  const selectedBids = plannedSaleLegs
    .map((leg) => bids.find((b) => b.id === leg.bidId))
    .filter((b): b is SurplusBid => Boolean(b));

  const groupedStepsMap = new Map<
    string,
    { customer: string; items: SurplusBidItem[]; totalBaht: number; totalKg: number }
  >();
  plannedSaleLegs.forEach((leg) => {
    const custKey = normalizeCustomerName(leg.customer) || leg.bidId;
    const existing = groupedStepsMap.get(custKey);
    if (existing) {
      existing.items = mergeSurplusBidItems([...existing.items, ...leg.items]);
      existing.totalBaht += leg.totalBaht;
      existing.totalKg += leg.totalKg;
    } else {
      groupedStepsMap.set(custKey, {
        customer: cleanCustomerDisplayName(leg.customer) || leg.customer,
        items: mergeSurplusBidItems(leg.items),
        totalBaht: leg.totalBaht,
        totalKg: leg.totalKg,
      });
    }
  });

  const steps = Array.from(groupedStepsMap.values()).map((grp, idx) => {
    const descParts = grp.items.map((it) => `${it.product} ${it.kg.toLocaleString()} (@${it.pricePerKg})`);
    return {
      label: `${idx + 1}. ขายให้ ${grp.customer.split(' ')[0]} (${descParts.join(' + ')})`,
      amount: grp.totalBaht,
      kg: grp.totalKg,
      customer: grp.customer,
    };
  });

  // Per-product comparison: "ตัวไหนควรขายให้ใคร ได้ราคาดีกว่ากัน" (grouped by normalized customer name)
  const allProducts = new Set<string>(Object.keys(availableMap));
  bids.forEach((b) =>
    b.items.forEach((it) => {
      const p = it.product.trim();
      if (p) allProducts.add(p);
    })
  );

  const productComparisons: SurplusProductComparison[] = Array.from(allProducts)
    .map((prod) => {
      const stockKg = availableMap[prod] || 0;
      const byCustomerMap = new Map<
        string,
        {
          bidIds: string[];
          customer: string;
          kg: number;
          totalBaht: number;
          allocatedKg: number;
          allocatedBaht: number;
          allBundle: boolean;
        }
      >();

      bids.forEach((b) => {
        const matchingItems = b.items.filter(
          (it) => it.product.trim() === prod && it.kg > 0 && it.pricePerKg > 0
        );
        if (matchingItems.length === 0) return;
        const custKey = normalizeCustomerName(b.customer) || b.id;
        const sumKg = matchingItems.reduce((s, it) => s + it.kg, 0);
        const sumBaht = matchingItems.reduce((s, it) => s + it.kg * it.pricePerKg, 0);
        const allocKgForBid = allocByBidAndProduct.get(`${b.id}::${prod}`) || 0;
        const avgBidPrice = sumKg > 0 ? sumBaht / sumKg : matchingItems[0].pricePerKg;
        const allocBahtForBid = allocKgForBid * avgBidPrice;

        const cur = byCustomerMap.get(custKey);
        if (cur) {
          cur.bidIds.push(b.id);
          cur.kg += sumKg;
          cur.totalBaht += sumBaht;
          cur.allocatedKg += allocKgForBid;
          cur.allocatedBaht += allocBahtForBid;
          cur.allBundle = cur.allBundle && b.isBundle;
        } else {
          byCustomerMap.set(custKey, {
            bidIds: [b.id],
            customer: cleanCustomerDisplayName(b.customer) || b.customer,
            kg: sumKg,
            totalBaht: sumBaht,
            allocatedKg: allocKgForBid,
            allocatedBaht: allocBahtForBid,
            allBundle: b.isBundle,
          });
        }
      });

      const rawOffers = Array.from(byCustomerMap.values()).map((c) => {
        const weightedPrice =
          c.kg > 0 ? Math.round((c.totalBaht / c.kg) * 10) / 10 : 0;
        return {
          bidId: c.bidIds[0],
          bidIds: c.bidIds,
          customer: c.customer,
          kg: Math.round(c.kg * 100) / 100,
          pricePerKg: weightedPrice,
          isBundle: c.allBundle,
          allocatedKg: Math.round(c.allocatedKg * 100) / 100,
          allocatedBaht: Math.round(c.allocatedBaht),
        };
      });

      rawOffers.sort((a, b) => b.pricePerKg - a.pricePerKg || b.kg - a.kg);
      const bestPricePerKg = rawOffers.length > 0 ? rawOffers[0].pricePerKg : 0;

      const offers: SurplusProductOfferRow[] = rawOffers.map((o) => ({
        ...o,
        diffVsBestBahtPerKg: Math.round((o.pricePerKg - bestPricePerKg) * 10) / 10,
        isHighestPrice: bestPricePerKg > 0 && o.pricePerKg === bestPricePerKg,
      }));

      const allocatedKg = offers.reduce((s, o) => s + o.allocatedKg, 0);
      const remainingKg = Math.max(0, stockKg - allocatedKg);
      const winners = offers.filter((o) => o.allocatedKg > 0);
      const bestCustomers = winners.map((w) => w.customer.split(' ')[0]);

      let summaryNote = '';
      if (offers.length === 0) {
        summaryNote = 'ยังไม่มีลูกค้าเสนอราคาสินค้านี้';
      } else if (winners.length > 0) {
        const topWinner = winners[0];
        const runnerUp = offers.find(
          (o) => normalizeCustomerName(o.customer) !== normalizeCustomerName(topWinner.customer)
        );
        const winnerStr = winners
          .map(
            (w) =>
              `${w.customer.split(' ')[0]} ${w.allocatedKg.toLocaleString()} กก. @ ${w.pricePerKg} บ.`
          )
          .join(' + ');
        if (runnerUp && topWinner.pricePerKg > runnerUp.pricePerKg) {
          const gap = Math.round((topWinner.pricePerKg - runnerUp.pricePerKg) * 10) / 10;
          summaryNote = `ขายให้ ${winnerStr} (ดีกว่า ${runnerUp.customer.split(' ')[0]} +${gap} บ./กก.)`;
        } else {
          summaryNote = `แนะนำขายให้ ${winnerStr}`;
        }
      } else {
        const topOffer = offers[0];
        if (stockKg <= 0) {
          summaryNote = 'ไม่มีสต็อกคงเหลือสำหรับสินค้านี้';
        } else if (topOffer.isBundle) {
          summaryNote = `ราคาดีสุดคือ ${topOffer.customer.split(' ')[0]} @ ${topOffer.pricePerKg} บ. แต่ติดเงื่อนไข "รับทั้งชุด" (ลองปลดล็อกเป็นแยกขายรายตัว)`;
        } else {
          summaryNote = `มีผู้เสนอ ${topOffer.customer.split(' ')[0]} @ ${topOffer.pricePerKg} บ.`;
        }
      }

      return {
        product: prod,
        stockKg,
        allocatedKg,
        remainingKg,
        bestPricePerKg,
        bestCustomers,
        offers,
        summaryNote,
      };
    })
    .sort((a, b) => {
      if (a.offers.length !== b.offers.length) return b.offers.length - a.offers.length;
      return b.stockKg - a.stockKg;
    });

  // Group bids by normalized customer name so same-name bids combine automatically in AI analysis
  const bidsByCustomer = new Map<string, SurplusBid[]>();
  bids.forEach((b) => {
    const key = normalizeCustomerName(b.customer) || b.id;
    const list = bidsByCustomer.get(key) || [];
    list.push(b);
    bidsByCustomer.set(key, list);
  });

  let duplicateCustomerCount = 0;
  bidsByCustomer.forEach((list) => {
    if (list.length > 1) duplicateCustomerCount += 1;
  });

  const bidEvaluations: SurplusBidEvaluation[] = Array.from(bidsByCustomer.values()).map((group) => {
    const first = group[0];
    const bidIds = group.map((b) => b.id);
    const combinedItems = mergeSurplusBidItems(group.flatMap((b) => b.items));
    const combinedNote = Array.from(
      new Set(group.map((b) => (b.note || '').trim()).filter(Boolean))
    ).join(' / ');
    const anyBundle = group.some((b) => b.isBundle);
    const allBundle = group.every((b) => b.isBundle);
    const combinedBid: SurplusBid = {
      id: first.id,
      customer: cleanCustomerDisplayName(first.customer) || first.customer,
      items: combinedItems.length > 0 ? combinedItems : first.items,
      isBundle: allBundle,
      note: combinedNote || undefined,
      tag: first.tag,
    };

    const acceptedLegs = group
      .map((b) => legByBidId.get(b.id))
      .filter((l): l is SurplusPlannedSaleLeg => Boolean(l));

    if (acceptedLegs.length > 0) {
      const fulfilledItems = mergeSurplusBidItems(acceptedLegs.flatMap((l) => l.items));
      const fulfilledKg = acceptedLegs.reduce((s, l) => s + l.totalKg, 0);
      const fulfilledBaht = acceptedLegs.reduce((s, l) => s + l.totalBaht, 0);
      const requestedKg = combinedBid.items.reduce((s, it) => s + it.kg, 0);
      const isPartialItems =
        fulfilledItems.length < combinedBid.items.length || fulfilledKg < requestedKg;
      return {
        bid: combinedBid,
        bidIds,
        accepted: true,
        statusLabel: 'แนะนำขาย',
        reasonDetail: isPartialItems
          ? `เลือกเฉพาะตัวที่ให้ราคาดีกว่า/มีสต็อก (${fulfilledItems
              .map((it) => `${it.product} ${it.kg.toLocaleString()}`)
              .join(', ')})`
          : 'ให้ยอดขายรวมวันนี้สูงสุด',
        fulfilledItems,
        fulfilledKg,
        fulfilledBaht,
        shortDetails: [],
      };
    }

    const shortDetails: string[] = [];
    let anyCanFulfill = false;
    for (const item of combinedBid.items) {
      const p = item.product.trim();
      const avail = availableMap[p] || 0;
      if (avail <= 0) {
        shortDetails.push(`ไม่มีสต็อก ${p}`);
      } else if (avail < item.kg) {
        shortDetails.push(
          `${p} ขาด ${(item.kg - avail).toLocaleString()} กก. (มี ${avail.toLocaleString()})`
        );
      }
      if (avail > 0 && item.kg > 0 && item.pricePerKg > 0) {
        anyCanFulfill = true;
      }
    }

    const totalKg = combinedBid.items.reduce((s, it) => s + it.kg, 0);
    const totalBaht = Math.round(
      combinedBid.items.reduce((s, it) => s + it.kg * it.pricePerKg, 0)
    );

    const isStockShort = anyBundle ? shortDetails.length > 0 : !anyCanFulfill;
    if (isStockShort) {
      return {
        bid: combinedBid,
        bidIds,
        accepted: false,
        statusLabel: 'สต็อกไม่พอ',
        reasonDetail: shortDetails.slice(0, 2).join(', ') || 'สต็อกไม่พอสำหรับรายการนี้',
        fulfilledItems: [],
        fulfilledKg: totalKg,
        fulfilledBaht: totalBaht,
        shortDetails,
      };
    }

    return {
      bid: combinedBid,
      bidIds,
      accepted: false,
      statusLabel: 'ชนกับข้อเสนอที่คุ้มกว่า',
      reasonDetail: anyBundle
        ? 'ติดเงื่อนไข "รับทั้งชุด" จึงชนกับรายอื่นที่คุ้มกว่า (กดปลดล็อกเป็นแยกขายรายตัวได้)'
        : 'มีลูกค้ารายอื่นเสนอราคาต่อ กก. สูงกว่า',
      fulfilledItems: [],
      fulfilledKg: totalKg,
      fulfilledBaht: totalBaht,
      shortDetails,
    };
  });

  // Compute remaining unsold stock sequentially by lot (zero double-counting)
  const soldByProduct: Record<string, number> = {};
  Object.keys(availableMap).forEach((p) => {
    soldByProduct[p] = Math.max(0, (availableMap[p] || 0) - (usedAfter[p] || 0));
  });
  const remainingToDeduct = { ...soldByProduct };
  const unsoldLots: SurplusUnsoldLotSummary[] = [];
  const heldLots: { lot: SurplusLot; holdUnitPrice: number; holdValue: number }[] = [];

  lots.forEach((lot) => {
    if (lot.remainingKg <= 0) return;
    const p = lot.product.trim();
    const deduct = Math.min(lot.remainingKg, remainingToDeduct[p] || 0);
    remainingToDeduct[p] = Math.max(0, (remainingToDeduct[p] || 0) - deduct);
    const rem = lot.remainingKg - deduct;
    if (rem > 0) {
      const recP = getRecommendedSurplusPrice(lot, rules);
      const val = Math.round(rem * recP);
      unsoldLots.push({
        lot: { ...lot, remainingKg: rem },
        remainingKg: rem,
        recommendedUnitPrice: recP,
        recommendedTotalValue: val,
      });
      heldLots.push({
        lot: { ...lot, remainingKg: rem },
        holdUnitPrice: recP,
        holdValue: val,
      });
    }
  });

  const unsoldKg = Math.max(0, totalStockKg - soldTodayKg);
  const clearancePct = totalStockKg > 0 ? Math.round((soldTodayKg / totalStockKg) * 100) : 0;

  return {
    totalValue: cashToday,
    cashToday,
    tomorrowValue: 0,
    gainVsHoldAll: cashToday,
    totalStockKg,
    soldTodayKg,
    unsoldKg,
    clearancePct,
    duplicateCustomerCount,
    selectedBids,
    plannedSaleLegs,
    productComparisons,
    heldLots,
    unsoldLots,
    bidEvaluations,
    steps,
  };
}

export type CloudSyncStatus = 'local' | 'connecting' | 'synced' | 'error';

export interface PrioritizedPendingOrder {
  order: PendingOrder;
  rank: number;
  priorityScore: number;
  totalKg: number;
  totalBaht: number;
  stockReadiness: 'ready' | 'tight' | 'short';
  shortKg: number;
  stockNote: string;
  reasons: string[];
}

export interface TeamMemberInfo {
  uid: string;
  displayName: string;
  role: 'owner' | 'staff';
}

export interface ApprovalDecisionInput {
  status: ApprovalStatus;
  approvedPrice?: string;
  approvedDateRange?: string;
  approvalNote?: string;
  approvedBy?: string;
}

export type PreorderReserveMode = 'queue' | 'single' | 'weekly';

interface AppContextValue {
  state: AppState;
  screen: ScreenId;
  setScreen: (screen: ScreenId) => void;
  preorderTab: PreorderTabId;
  setPreorderTab: (tab: PreorderTabId) => void;
  preorderReserveMode: PreorderReserveMode;
  setPreorderReserveMode: (mode: PreorderReserveMode) => void;
  surplusTab: SurplusTabId;
  setSurplusTab: (tab: SurplusTabId) => void;
  dailyControlTab: DailyControlTabId;
  setDailyControlTab: (tab: DailyControlTabId) => void;
  openDailyControl: (tab: DailyControlTabId) => void;
  workMode: WorkMode;
  setWorkMode: (mode: WorkMode) => void;
  enterWorkMode: (mode: WorkMode) => void;
  openModeSelect: () => void;
  isDark: boolean;
  toggleTheme: () => void;
  setDarkTheme: (dark: boolean) => void;
  isUnlocked: boolean;
  unlockWithPin: (pinAttempt: string) => boolean;
  lockApp: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  // Cloud auth & cross-device team sync
  user: User | null;
  authReady: boolean;
  cloudStatus: CloudSyncStatus;
  workspaceId: string | null;
  workspaceOwnerId: string | null;
  isWorkspaceOwner: boolean;
  activeTeamLinkHash: string;
  teamPasscodeHint: string;
  teamMembers: TeamMemberInfo[];
  authError: string | null;
  isSigningInGoogle: boolean;
  isSyncingTeamLink: boolean;
  clearAuthError: () => void;
  retryCloudSync: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signOutGoogle: () => Promise<void>;
  setTeamPasscode: (passcode: string) => Promise<boolean>;
  disableTeamPasscode: ( ) => Promise<boolean>;
  joinWorkspaceWithPasscode: (passcode: string, deviceName?: string) => Promise<boolean>;
  leaveSharedWorkspace: () => Promise<void>;
  removeTeamMember: (memberUid: string) => Promise<void>;
  // Customer confirm target
  selectedConfirmCustomer: string;
  setSelectedConfirmCustomer: (name: string) => void;
  // Preorder actions
  updateShiftCell: (shiftId: string, product: string, kg: number) => void;
  applyAiProductionImport: (
    entries: {
      dayIndex: number;
      shift: ShiftCode;
      product: string;
      kg: number;
      isClosed: boolean;
    }[],
    mode?: 'merge' | 'replace'
  ) => number;
  toggleShiftClosed: (shiftId: string) => void;
  toggleDayClosed: (dayIndex: number) => void;
  toggleSaleDayClosed: (dayIndex: number) => void;
  getSaleDayInfo: (dayIndex: number) => SaleDayInfo;
  setDeductMode: (mode: 'day' | 'shift') => void;
  updateDeduction: (
    product: string,
    channel: string,
    kg: number,
    shift?: ShiftCode,
    dayIndex?: number
  ) => void;
  updateAnnouncedPrice: (product: string, price: number) => void;
  updateSpecialPriceNote: (note: string) => void;
  addReservation: (item: Omit<ReservationItem, 'id' | 'createdAt' | 'status'>) => void;
  addMultiItemReservations: (params: {
    customer: string;
    shiftId: string;
    shiftLabel: string;
    shiftCode: ShiftCode;
    items: { product: string; kg: number; price: number; useAnnouncedPrice?: boolean }[];
    paid?: boolean;
  }) => void;
  addMultiShiftReservation: (params: {
    customer: string;
    product: string;
    price: number;
    useAnnouncedPrice?: boolean;
    paid?: boolean;
    legs: { shiftId: string; kg: number }[];
    note?: string;
  }) => void;
  moveOrSplitReservation: (
    reservationId: string,
    legs: { shiftId: string; kg: number }[],
    reasonLabel?: string
  ) => boolean;
  rebalanceSaleDayToActiveShift: (dayIndex: number, targetShiftId: string) => number;
  updateReservationDetails: (
    id: string,
    kg: number,
    price: number,
    opts?: {
      customer?: string;
      product?: string;
      shiftId?: string;
      paid?: boolean;
      useAnnouncedPrice?: boolean;
    }
  ) => boolean;
  toggleReservationPaid: (id: string) => void;
  computeWeeklyDistribution: (
    product: string,
    totalKg: number,
    strategy: WeeklyAllocationStrategy
  ) => Record<string, number>;
  addWeeklyBulkReservation: (params: {
    customer: string;
    product: string;
    price: number;
    useAnnouncedPrice?: boolean;
    allocations: Record<string, number>;
    batchLabel: string;
  }) => void;
  setReservationStatus: (id: string, status: ReservationStatus) => void;
  setBatchReservationStatus: (batchId: string, status: ReservationStatus) => void;
  // Pending order queue (ออเดอร์รอลงยอด)
  prioritizedPendingOrders: PrioritizedPendingOrder[];
  pendingOrdersCount: number;
  pendingOrdersTotalKg: number;
  addPendingOrder: (params: {
    customer: string;
    orderType: PendingOrderType;
    priority: PendingOrderPriority;
    paidDeposit: boolean;
    items: PendingOrderItem[];
    note?: string;
  }) => void;
  togglePendingOrderDeposit: (id: string) => void;
  setPendingOrderPriority: (id: string, priority: PendingOrderPriority) => void;
  cancelPendingOrder: (id: string) => void;
  deletePendingOrder: (id: string) => void;
  markPendingOrderScheduled: (id: string) => void;
  commitPendingOrderToSchedule: (id: string, strategy?: WeeklyAllocationStrategy) => boolean;
  transferStock: (fromShiftId: string, toShiftId: string, product: string, kg: number) => boolean;
  getOppositePullableKg: (targetDayIndex: number, targetShiftCode: ShiftCode, product: string) => number;
  pullStockFromOppositeShift: (
    targetDayIndex: number,
    targetShiftCode: ShiftCode,
    product: string,
    kg: number
  ) => boolean;
  submitApproval: (req: Omit<ApprovalRequest, 'id' | 'status' | 'createdAt'>) => string;
  updateApprovalStatus: (id: string, decision: ApprovalStatus | ApprovalDecisionInput) => void;
  // Week calendar & archiving
  setWeekStartDate: (isoDate: string) => void;
  archiveAndStartNextWeek: () => void;
  savedWeekDates: string[];
  isCurrentWeekSaved: boolean;
  // Surplus actions
  addSurplusLot: (
    lot: Omit<SurplusLot, 'id' | 'soldKg' | 'announcedPrice'> & { announcedPrice?: number }
  ) => void;
  addSurplusLotsBatch: (
    lots: Array<
      Omit<SurplusLot, 'id' | 'soldKg' | 'announcedPrice'> & { announcedPrice?: number }
    >,
    mode?: 'append' | 'replace'
  ) => number;
  updateSurplusLot: (
    lotId: string,
    patch: { remainingKg?: number; soldKg?: number; condition?: SurplusCondition }
  ) => void;
  deleteSurplusLot: (lotId: string) => void;
  addSurplusProduct: (name: string, defaultPrice?: number) => boolean;
  removeSurplusProduct: (name: string) => void;
  updateSurplusProductPrice: (name: string, price: number) => void;
  importSaleDaySurplus: (dayIndex: number) => number;
  addSurplusBid: (bid: Omit<SurplusBid, 'id'>) => void;
  updateSurplusBid: (
    id: string,
    patch: { customer: string; items: SurplusBidItem[]; isBundle: boolean; note?: string }
  ) => boolean;
  mergeDuplicateCustomerBids: () => number;
  removeSurplusBid: (id: string) => void;
  toggleSurplusBidBundle: (idOrIds: string | string[]) => void;
  executeRecommendedPlan: () => void;
  executeSurplusBid: (bidIdOrIds: string | string[]) => boolean;
  sellProductToBid: (bidIdOrIds: string | string[], product: string) => boolean;
  // Confirm actions
  confirmCustomerOrder: (customerName?: string, reservationIds?: string[]) => void;
  // Settings actions
  addProduct: (name: string) => boolean;
  removeProduct: (name: string) => void;
  addChannel: (name: string) => boolean;
  removeChannel: (name: string) => void;
  updateDiscountRules: (patch: Partial<DiscountRules>) => void;
  updatePin: (newPin: string) => void;
  // Backup / Restore
  exportBackupJson: () => string;
  restoreBackupJson: (raw: string) => boolean;
  resetDemoData: () => Promise<void>;
  // Derived metrics
  totalWeeklyProductionKg: number;
  totalChannelsDeductedKg: number;
  totalMondayDeductedKg: number;
  totalReservedKg: number;
  totalRemainingPreorderKg: number;
  totalRemainingPreorderSignedKg: number;
  totalSurplusRemainingKg: number;
  reconciliationRows: {
    product: string;
    saleDaySourceKg: number;
    saleDayReservedKg: number;
    saleDayRemainingKg: number;
    sourceKg: number;
    deductedKg: number;
    reservedKg: number;
    remainingKg: number;
  }[];
  optimalSurplusPlan: SurplusPlanResult;
}

const AppContext = createContext<AppContextValue | null>(null);

function formatNowTime(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} น.`;
}

function buildReservationDocPayload(
  item: ReservationItem,
  ownerId: string
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    workspaceOwnerId: ownerId,
    customer: String(item.customer || 'ลูกค้า').slice(0, 120),
    shiftLabel: String(item.shiftLabel || 'กะ A').slice(0, 60),
    shiftCode: item.shiftCode === 'B' ? 'B' : 'A',
    product: String(item.product || 'อก').slice(0, 80),
    kg: Math.max(0, Math.min(1000000, Number(item.kg) || 0)),
    price: item.useAnnouncedPrice ? 0 : Math.max(0, Math.min(10000, Number(item.price) || 0)),
    status: item.status || 'จอง',
    paid: !!item.paid,
    createdAtLabel: String(item.createdAt || formatNowTime()).slice(0, 40),
  };
  if (typeof item.useAnnouncedPrice === 'boolean') {
    payload.useAnnouncedPrice = item.useAnnouncedPrice;
  }
  if (item.shiftId) payload.shiftId = String(item.shiftId).slice(0, 16);
  if (item.paidAt) payload.paidAt = String(item.paidAt).slice(0, 40);
  if (item.changedNote) payload.changedNote = String(item.changedNote).slice(0, 240);
  if (item.batchId) payload.batchId = String(item.batchId).slice(0, 80);
  if (item.batchLabel) payload.batchLabel = String(item.batchLabel).slice(0, 120);
  if (item.weekStartDate && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(item.weekStartDate)) {
    payload.weekStartDate = item.weekStartDate;
  }
  return payload;
}

function buildWeekPlanDocPayload(
  plan: WeeklyPlanSnapshot,
  ownerId: string
): Record<string, unknown> {
  const dedByDay: Record<string, Record<string, Record<string, number>>> = {};
  Object.entries(plan.deductionsByDay || {}).forEach(([k, v]) => {
    dedByDay[String(k)] = v;
  });
  return {
    workspaceOwnerId: ownerId,
    weekStartDate: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(plan.weekStartDate || '')
      ? plan.weekStartDate
      : getCurrentSundayIso(),
    announcedPrices: plan.announcedPrices || {},
    specialPriceNote: String(plan.specialPriceNote || '').slice(0, 300),
    shiftProduction: plan.shiftProduction || {},
    closedShifts: plan.closedShifts || {},
    deductionMode: plan.deductionMode === 'shift' ? 'shift' : 'day',
    deductions: plan.deductions || {},
    deductionsByDay: dedByDay,
    deductionsByShift: plan.deductionsByShift || { A: {}, B: {} },
  };
}

function buildPendingOrderDocPayload(
  order: PendingOrder,
  ownerId: string
): Record<string, unknown> {
  const cleanItems = (order.items || []).slice(0, 30).map((it) => {
    const obj: Record<string, unknown> = {
      product: String(it.product || 'อก').slice(0, 80),
      kg: Math.max(0, Math.min(1000000, Number(it.kg) || 0)),
      price: it.useAnnouncedPrice ? 0 : Math.max(0, Math.min(10000, Number(it.price) || 0)),
    };
    if (typeof it.useAnnouncedPrice === 'boolean') {
      obj.useAnnouncedPrice = it.useAnnouncedPrice;
    }
    if (typeof it.dayIndex === 'number' && !Number.isNaN(it.dayIndex)) {
      obj.dayIndex = ((Math.round(it.dayIndex) % 7) + 7) % 7;
    }
    if (it.shiftCode === 'A' || it.shiftCode === 'B') {
      obj.shiftCode = it.shiftCode;
    }
    return obj;
  });

  const payload: Record<string, unknown> = {
    workspaceOwnerId: ownerId,
    customer: String(order.customer || 'ลูกค้า').slice(0, 120),
    orderType: order.orderType === 'lump' ? 'lump' : 'daily',
    priority:
      order.priority === 'urgent' || order.priority === 'flexible' ? order.priority : 'normal',
    paidDeposit: !!order.paidDeposit,
    items: cleanItems,
    status:
      order.status === 'scheduled' || order.status === 'cancelled' ? order.status : 'pending',
    createdAtLabel: String(order.createdAt || formatNowTime()).slice(0, 40),
  };
  if (order.note) payload.note = String(order.note).slice(0, 240);
  if (order.scheduledAt) payload.scheduledAtLabel = String(order.scheduledAt).slice(0, 40);
  return payload;
}

function buildSurplusLotDocPayload(lot: SurplusLot, ownerId: string): Record<string, unknown> {
  return {
    workspaceOwnerId: ownerId,
    product: String(lot.product || 'อกไก่').slice(0, 80),
    lotCode: String(lot.lotCode || 'L-01').slice(0, 40),
    ageDays: Math.max(0, Math.min(60, Number(lot.ageDays) || 0)),
    condition: lot.condition || 'ดี',
    remainingKg: Math.max(0, Math.min(1000000, Number(lot.remainingKg) || 0)),
    soldKg: Math.max(0, Math.min(1000000, Number(lot.soldKg) || 0)),
    announcedPrice: Math.max(0, Math.min(10000, Number(lot.announcedPrice) || 0)),
  };
}

function buildSurplusBidDocPayload(bid: SurplusBid, ownerId: string): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    workspaceOwnerId: ownerId,
    customer: String(bid.customer || 'ลูกค้า').slice(0, 120),
    items: (bid.items || []).slice(0, 40).map((it: SurplusBidItem) => ({
      product: String(it.product || 'อกไก่').slice(0, 80),
      kg: Math.max(0, Number(it.kg) || 0),
      pricePerKg: Math.max(0, Number(it.pricePerKg) || 0),
    })),
    isBundle: !!bid.isBundle,
  };
  if (bid.note) payload.note = String(bid.note).slice(0, 240);
  if (bid.tag) payload.tag = String(bid.tag).slice(0, 60);
  return payload;
}

function formatThaiNumericDate(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const beYear = now.getFullYear() + 543;
  return `${dd} / ${mm} / ${beYear}`;
}

async function hashTeamPasscode(rawPasscode: string): Promise<string> {
  const normalized = `siamfeed-team-link:${rawPasscode.trim()}`;
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const ALLOWED_REQUEST_TYPES = new Set<ApprovalRequestType>([
  'ยืนราคาทั้งสัปดาห์',
  'ขอราคาต่างจากประกาศ',
  'ขอยืนราคาเดิม',
  'ขอราคาต่ำกว่าราคาประกาศ',
  'อื่น ๆ',
]);

function buildApprovalDocPayload(req: ApprovalRequest, ownerId: string): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    workspaceOwnerId: ownerId,
    customer: String(req.customer || 'ลูกค้า').slice(0, 120),
    product: String(req.product || 'อกไก่').slice(0, 80),
    announcedPrice: Math.max(0, Math.min(10000, Number(req.announcedPrice) || 0)),
    requestedPrice: Math.max(0, Math.min(10000, Number(req.requestedPrice) || 0)),
    dateRange: String(req.dateRange || 'ทั้งสัปดาห์').slice(0, 100),
    reason: String(req.reason || 'ขออนุมัติราคาพิเศษ').slice(0, 400),
    status: req.status || 'รออนุมัติ',
    createdAtLabel: String(req.createdAt || formatNowTime()).slice(0, 40),
  };
  if (req.docNumber) payload.docNumber = String(req.docNumber).slice(0, 60);
  if (req.docDate) payload.docDate = String(req.docDate).slice(0, 40);
  if (req.requesterName) payload.requesterName = String(req.requesterName).slice(0, 120);
  if (req.salesZone) payload.salesZone = String(req.salesZone).slice(0, 120);
  if (req.customerContact) payload.customerContact = String(req.customerContact).slice(0, 120);
  if (Array.isArray(req.priceItems) && req.priceItems.length > 0) {
    payload.priceItems = req.priceItems.slice(0, 10).map((it) => ({
      product: String(it.product || 'อก').slice(0, 80),
      announcedPrice: Math.max(0, Math.min(10000, Number(it.announcedPrice) || 0)),
      customerTargetPrice: Math.max(0, Math.min(10000, Number(it.customerTargetPrice) || 0)),
      requestedPrice: Math.max(0, Math.min(10000, Number(it.requestedPrice) || 0)),
    }));
  }
  if (req.expectedQty) payload.expectedQty = String(req.expectedQty).slice(0, 120);
  if (req.requestType && ALLOWED_REQUEST_TYPES.has(req.requestType)) {
    payload.requestType = req.requestType;
  }
  if (req.requestTypeOther) payload.requestTypeOther = String(req.requestTypeOther).slice(0, 120);
  if (req.marketSource) payload.marketSource = String(req.marketSource).slice(0, 120);
  if (typeof req.marketRefPrice === 'number' && !Number.isNaN(req.marketRefPrice)) {
    payload.marketRefPrice = Math.max(0, Math.min(10000, req.marketRefPrice));
  }
  if (req.marketRefProduct) payload.marketRefProduct = String(req.marketRefProduct).slice(0, 120);
  if (req.marketRefDate) payload.marketRefDate = String(req.marketRefDate).slice(0, 40);
  if (
    req.marketSourceFlag === 'verbal' ||
    req.marketSourceFlag === 'competitor' ||
    req.marketSourceFlag === 'both' ||
    req.marketSourceFlag === ''
  ) {
    payload.marketSourceFlag = req.marketSourceFlag;
  }
  if (
    req.evidenceType === 'quotation' ||
    req.evidenceType === 'chat' ||
    req.evidenceType === 'other' ||
    req.evidenceType === 'none'
  ) {
    payload.evidenceType = req.evidenceType;
  }
  if (req.evidenceOtherText) payload.evidenceOtherText = String(req.evidenceOtherText).slice(0, 120);
  if (req.attachmentName) {
    payload.attachmentName = String(req.attachmentName).slice(0, 120);
  }
  if (req.attachmentSummary) {
    payload.attachmentSummary = String(req.attachmentSummary).slice(0, 300);
  }
  if (req.approvedPrice) payload.approvedPrice = String(req.approvedPrice).slice(0, 80);
  if (req.approvedDateRange) payload.approvedDateRange = String(req.approvedDateRange).slice(0, 100);
  if (req.approvalNote) payload.approvalNote = String(req.approvalNote).slice(0, 300);
  if (req.approvedBy) payload.approvedBy = String(req.approvedBy).slice(0, 120);
  if (req.approvedAtLabel) payload.approvedAtLabel = String(req.approvedAtLabel).slice(0, 40);
  return payload;
}

function buildAuditLogDocPayload(entry: { time: string; message: string }, ownerId: string): Record<string, unknown> {
  return {
    workspaceOwnerId: ownerId,
    time: String(entry.time || formatNowTime()).slice(0, 40),
    message: String(entry.message || 'อัปเดตข้อมูล').slice(0, 300),
  };
}

function buildWorkspaceDocPayload(s: AppState, ownerId: string): Record<string, unknown> {
  const dedByDay: Record<string, Record<string, Record<string, number>>> = {};
  Object.entries(s.deductionsByDay || {}).forEach(([k, v]) => {
    dedByDay[String(k)] = v;
  });
  const base: Record<string, unknown> = {
    ownerId,
    name: 'ระบบขายไก่สด',
    weekStartDate: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s.weekStartDate || '')
      ? s.weekStartDate
      : getCurrentSundayIso(),
    pin: /^[0-9]{4}$/.test(s.pin || '') ? s.pin : '1234',
    products: (s.products.length > 0 ? s.products : ['อก']).slice(0, 30),
    channels: (s.channels.length > 0 ? s.channels : ['ลูกค้าพิเศษ']).slice(0, 20),
    announcedPrices: s.announcedPrices || {},
    specialPriceNote: String(s.specialPriceNote || '').slice(0, 300),
    shiftProduction: s.shiftProduction || {},
    closedShifts: s.closedShifts || {},
    deductionMode: s.deductionMode === 'shift' ? 'shift' : 'day',
    deductions: s.deductions || {},
    deductionsByDay: dedByDay,
    deductionsByShift: s.deductionsByShift || { A: {}, B: {} },
    discountRules: s.discountRules || INITIAL_STATE.discountRules,
    surplusProducts: (s.surplusProducts || [])
      .map((p) => String(p || '').trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 60),
    surplusPrices: Object.fromEntries(
      Object.entries(s.surplusPrices || {}).map(([k, v]) => [
        String(k).slice(0, 80),
        Math.max(0, Math.min(10000, Number(v) || 0)),
      ])
    ),
    archivedWeeks: (s.archivedWeeks || []).slice(0, 52),
    customerConfirmState: s.customerConfirmState || INITIAL_STATE.customerConfirmState,
  };
  if (s.legacyWeekStartDate && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s.legacyWeekStartDate)) {
    base.legacyWeekStartDate = s.legacyWeekStartDate;
  }
  return base;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialQueryConfirm = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('confirm');
    } catch {
      return null;
    }
  }, []);

  const hadLocalStorageAtBootRef = useRef<boolean>(
    (() => {
      try {
        return !!localStorage.getItem(STORAGE_KEY);
      } catch {
        return false;
      }
    })()
  );

  const [allReservations, setAllReservations] = useState<ReservationItem[]>(() => {
    try {
      const savedAll = localStorage.getItem(ALL_RES_STORAGE_KEY);
      if (savedAll) {
        const parsedAll = JSON.parse(savedAll);
        if (Array.isArray(parsedAll)) {
          let cleaned = false;
          try {
            cleaned = localStorage.getItem(DEMO_CLEANED_KEY) === '1';
          } catch {
            // ignore
          }
          return cleaned
            ? (parsedAll as ReservationItem[])
            : (parsedAll as ReservationItem[]).filter((r) => !DEMO_RESERVATION_IDS.has(r.id));
        }
      }
      const savedState = localStorage.getItem(STORAGE_KEY);
      if (savedState) {
        const parsedState = JSON.parse(savedState) as Partial<AppState>;
        if (Array.isArray(parsedState.reservations)) {
          const anchor = parsedState.legacyWeekStartDate || parsedState.weekStartDate || getCurrentSundayIso();
          return parsedState.reservations
            .filter((r) => !DEMO_RESERVATION_IDS.has(r.id))
            .map((r) => ({ ...r, weekStartDate: r.weekStartDate || anchor }));
        }
      }
    } catch {
      // ignore malformed storage
    }
    return [];
  });
  const allReservationsRef = useRef<ReservationItem[]>(allReservations);
  allReservationsRef.current = allReservations;

  const [state, setState] = useState<AppState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<AppState>;
        let alreadyCleanedLocal = false;
        try {
          alreadyCleanedLocal = localStorage.getItem(DEMO_CLEANED_KEY) === '1';
        } catch {
          // ignore
        }

        const preorderDefaultSunday = getCurrentSundayIso();
        const oldCalendarSunday = getCalendarWeekSundayIso();
        let resolvedWeekStart = parsed.weekStartDate || preorderDefaultSunday;
        let weekMigrated = false;
        try {
          weekMigrated = localStorage.getItem(PREORDER_WEEK_MIGRATED_KEY) === '1';
        } catch {
          // ignore
        }
        if (
          !weekMigrated &&
          resolvedWeekStart === oldCalendarSunday &&
          oldCalendarSunday < preorderDefaultSunday
        ) {
          resolvedWeekStart = preorderDefaultSunday;
          try {
            localStorage.setItem(PREORDER_WEEK_MIGRATED_KEY, '1');
          } catch {
            // ignore
          }
        }

        const resolvedLegacyAnchor = parsed.legacyWeekStartDate || resolvedWeekStart;
        const merged: AppState = {
          ...INITIAL_STATE,
          ...parsed,
          weekStartDate: resolvedWeekStart,
          legacyWeekStartDate: resolvedLegacyAnchor,
          archivedWeeks: parsed.archivedWeeks || [],
          closedShifts: parsed.closedShifts || {},
          deductionsByDay: parsed.deductionsByDay || INITIAL_STATE.deductionsByDay,
          pendingOrders: parsed.pendingOrders || [],
          surplusProducts: Array.isArray(parsed.surplusProducts) ? parsed.surplusProducts : [],
          surplusPrices: parsed.surplusPrices || {},
        };

        if (!alreadyCleanedLocal) {
          merged.reservations = (merged.reservations || []).filter(
            (r) => !DEMO_RESERVATION_IDS.has(r.id)
          );
          merged.pendingOrders = (merged.pendingOrders || []).filter(
            (o) => !DEMO_PENDING_ORDER_IDS.has(o.id)
          );
          merged.surplusLots = (merged.surplusLots || []).filter(
            (l) => !DEMO_SURPLUS_LOT_IDS.has(l.id)
          );
          merged.surplusBids = (merged.surplusBids || []).filter(
            (b) => !DEMO_SURPLUS_BID_IDS.has(b.id)
          );
          merged.auditLogs = (merged.auditLogs || []).filter((l) => !DEMO_LOG_IDS.has(l.id));
          if (merged.customerConfirmState?.customerName === 'เจ๊นุช ตลาดไท') {
            merged.customerConfirmState = { ...INITIAL_STATE.customerConfirmState };
          }
          if (JSON.stringify(merged.shiftProduction) === JSON.stringify(LEGACY_MOCK_PRODUCTION)) {
            merged.shiftProduction = buildEmptyProduction(merged.products);
          }
          if (JSON.stringify(merged.deductions) === JSON.stringify(LEGACY_MOCK_DEDUCTIONS)) {
            const emptyMap = buildEmptyProductChannelMap(merged.products, merged.channels);
            merged.deductions = emptyMap;
            merged.deductionsByDay = buildEmptyDeductionsByDay(merged.products, merged.channels);
            merged.deductionsByShift = { A: emptyMap, B: emptyMap };
          }
          try {
            localStorage.setItem(DEMO_CLEANED_KEY, '1');
          } catch {
            // ignore
          }
        }

        const existingWeeklyPlans: Record<string, WeeklyPlanSnapshot> = {
          ...(parsed.weeklyPlans || {}),
        };
        if (!existingWeeklyPlans[resolvedWeekStart]) {
          existingWeeklyPlans[resolvedWeekStart] = extractWeekPlanFromState(merged, resolvedWeekStart);
        }
        merged.weeklyPlans = existingWeeklyPlans;

        const savedAllRaw = localStorage.getItem(ALL_RES_STORAGE_KEY);
        if (savedAllRaw) {
          const parsedAll = JSON.parse(savedAllRaw);
          if (Array.isArray(parsedAll)) {
            merged.reservations = filterReservationsForWeek(
              parsedAll as ReservationItem[],
              resolvedWeekStart,
              resolvedLegacyAnchor
            );
          }
        }
        return merged;
      }
    } catch {
      // Ignore malformed storage
    }
    return {
      ...INITIAL_STATE,
      legacyWeekStartDate: INITIAL_STATE.weekStartDate,
      weeklyPlans: {},
    };
  });

  const [screen, setScreen] = useState<ScreenId>(initialQueryConfirm ? 'customer-confirm' : 'login');
  const [preorderTab, setPreorderTab] = useState<PreorderTabId>('prod');
  const [preorderReserveMode, setPreorderReserveMode] = useState<PreorderReserveMode>('queue');
  const [surplusTab, setSurplusTab] = useState<SurplusTabId>('stock');
  const [dailyControlTab, setDailyControlTab] = useState<DailyControlTabId>('planning');
  const [workMode, setWorkMode] = useState<WorkMode>('all');
  const openDailyControl = (tab: DailyControlTabId) => {
    setDailyControlTab(tab);
    setScreen('daily-control');
  };
  const enterWorkMode = (mode: WorkMode) => {
    setWorkMode(mode);
    if (mode === 'weekly') {
      setPreorderTab('prod');
      setScreen('preorder-hub');
    } else if (mode === 'daily') {
      setScreen('home');
    } else {
      setScreen('home');
    }
  };
  const openModeSelect = () => {
    setScreen('mode-select');
  };
  const [isUnlocked, setIsUnlocked] = useState(!!initialQueryConfirm);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectedConfirmCustomer, setSelectedConfirmCustomer] = useState<string>(
    initialQueryConfirm || state.customerConfirmState.customerName || ''
  );

  // Firebase Auth & Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('local');
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspaceOwnerId, setWorkspaceOwnerId] = useState<string | null>(null);
  const [activeTeamLinkHash, setActiveTeamLinkHash] = useState<string>('');
  const [teamPasscodeHint, setTeamPasscodeHint] = useState<string>('');
  const [teamMembers, setTeamMembers] = useState<TeamMemberInfo[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [isSyncingTeamLink, setIsSyncingTeamLink] = useState(false);
  const [teamSyncNonce, setTeamSyncNonce] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const cloudKnownWeekIdsRef = useRef<Set<string>>(new Set());

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved !== null) return saved === 'dark';
    } catch {
      // ignore
    }
    return false;
  });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state]);

  useEffect(() => {
    try {
      localStorage.setItem(ALL_RES_STORAGE_KEY, JSON.stringify(allReservations));
    } catch {
      // ignore
    }
  }, [allReservations]);

  const applyReservationsMutation = (
    updater: (prevAll: ReservationItem[]) => ReservationItem[],
    extraStatePatch?: (prev: AppState) => Partial<AppState>
  ) => {
    const nextAll = updater(allReservationsRef.current);
    allReservationsRef.current = nextAll;
    setAllReservations(nextAll);
    try {
      localStorage.setItem(ALL_RES_STORAGE_KEY, JSON.stringify(nextAll));
    } catch {
      // ignore
    }
    setState((prev) => {
      const extra = extraStatePatch ? extraStatePatch(prev) : {};
      const nextWeek =
        typeof extra.weekStartDate === 'string' ? extra.weekStartDate : prev.weekStartDate;
      const nextAnchor =
        typeof extra.legacyWeekStartDate === 'string'
          ? extra.legacyWeekStartDate
          : prev.legacyWeekStartDate || nextWeek;
      return {
        ...prev,
        ...extra,
        reservations: filterReservationsForWeek(nextAll, nextWeek, nextAnchor),
      };
    });
  };

  const syncWeekPlanCloud = async (weekId: string, plan: WeeklyPlanSnapshot) => {
    if (!user || !workspaceId || !workspaceOwnerId) return;
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(weekId)) return;
    const path = `workspaces/${workspaceId}/weeks/${weekId}`;
    const ref = doc(db, path);
    try {
      if (cloudKnownWeekIdsRef.current.has(weekId)) {
        const payload = buildWeekPlanDocPayload(plan, workspaceOwnerId);
        await updateDoc(ref, {
          announcedPrices: payload.announcedPrices,
          specialPriceNote: payload.specialPriceNote,
          shiftProduction: payload.shiftProduction,
          closedShifts: payload.closedShifts,
          deductionMode: payload.deductionMode,
          deductions: payload.deductions,
          deductionsByDay: payload.deductionsByDay,
          deductionsByShift: payload.deductionsByShift,
          updatedAt: serverTimestamp(),
        });
      } else {
        cloudKnownWeekIdsRef.current.add(weekId);
        await setDoc(ref, {
          ...buildWeekPlanDocPayload(plan, workspaceOwnerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      cloudKnownWeekIdsRef.current.delete(weekId);
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  // Firestore Auth + Real-Time Sync Listeners (supports shared team workspace linking)
  useEffect(() => {
    const unsubs: (() => void)[] = [];
    const clearListeners = () => {
      while (unsubs.length > 0) {
        const fn = unsubs.pop();
        try {
          fn?.();
        } catch {
          // ignore cleanup error
        }
      }
    };

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      clearListeners();
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        cloudKnownWeekIdsRef.current = new Set();
        setCloudStatus('local');
        setWorkspaceId(null);
        setWorkspaceOwnerId(null);
        setActiveTeamLinkHash('');
        setTeamPasscodeHint('');
        setTeamMembers([]);
        return;
      }

      setCloudStatus('connecting');
      const defaultWsId = nextUser.email === 'salesiamfeed2026@gmail.com' ? 'main' : nextUser.uid;
      let wsId = defaultWsId;

      try {
        const userWsSnap = await getDoc(doc(db, 'userWorkspaces', nextUser.uid));
        if (userWsSnap.exists()) {
          const linkedWs = userWsSnap.data().workspaceId;
          if (typeof linkedWs === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(linkedWs)) {
            wsId = linkedWs;
          }
        }
      } catch {
        // Ignore userWorkspaces lookup failure and use default workspace
      }

      let wsRef = doc(db, 'workspaces', wsId);

      try {
        let snap;
        try {
          snap = await getDoc(wsRef);
        } catch {
          // If linked workspace access was revoked, fall back safely to user's default workspace
          if (wsId !== defaultWsId) {
            wsId = defaultWsId;
            wsRef = doc(db, 'workspaces', wsId);
            snap = await getDoc(wsRef);
            setAuthError('รหัสเชื่อมทีมเดิมถูกยกเลิกหรือถูกถอดสิทธิ์ — กรุณาใส่รหัสเชื่อมทีมใหม่อีกครั้ง');
          } else {
            throw new Error('Cannot access default workspace');
          }
        }
        let resolvedOwnerId = nextUser.uid;

        if (!snap.exists()) {
          const currentLocal = stateRef.current;
          const seedAnchor = currentLocal.legacyWeekStartDate || currentLocal.weekStartDate || getCurrentSundayIso();
          const localWithAnchor: AppState = {
            ...currentLocal,
            legacyWeekStartDate: seedAnchor,
          };
          // Create workspace document FIRST so security rules' get(.../workspaces/wsId) passes for subcollections
          await setDoc(wsRef, {
            ...buildWorkspaceDocPayload(localWithAnchor, resolvedOwnerId),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          try {
            const batch = writeBatch(db);
            let opCount = 0;

            const weekPlansToSeed: Record<string, WeeklyPlanSnapshot> = {
              ...(localWithAnchor.weeklyPlans || {}),
              [localWithAnchor.weekStartDate]: extractWeekPlanFromState(
                localWithAnchor,
                localWithAnchor.weekStartDate
              ),
            };
            Object.entries(weekPlansToSeed).forEach(([wId, plan]) => {
              if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(wId)) return;
              if (wId === localWithAnchor.weekStartDate || hasWeekPlanData(plan)) {
                const wRef = doc(db, 'workspaces', wsId, 'weeks', wId);
                batch.set(wRef, {
                  ...buildWeekPlanDocPayload({ ...plan, weekStartDate: wId }, resolvedOwnerId),
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                cloudKnownWeekIdsRef.current.add(wId);
                opCount++;
              }
            });

            const resSeedList =
              allReservationsRef.current.length > 0
                ? allReservationsRef.current
                : currentLocal.reservations;
            resSeedList.forEach((res) => {
              const ref = doc(db, 'workspaces', wsId, 'reservations', res.id);
              batch.set(ref, {
                ...buildReservationDocPayload(
                  { ...res, weekStartDate: res.weekStartDate || localWithAnchor.weekStartDate },
                  resolvedOwnerId
                ),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              opCount++;
            });

            (currentLocal.pendingOrders || []).slice(0, 30).forEach((po) => {
              const ref = doc(db, 'workspaces', wsId, 'pendingOrders', po.id);
              batch.set(ref, {
                ...buildPendingOrderDocPayload(po, resolvedOwnerId),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              opCount++;
            });

            currentLocal.surplusLots.forEach((lot) => {
              const ref = doc(db, 'workspaces', wsId, 'surplusLots', lot.id);
              batch.set(ref, {
                ...buildSurplusLotDocPayload(lot, resolvedOwnerId),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              opCount++;
            });

            currentLocal.surplusBids.forEach((bid) => {
              const ref = doc(db, 'workspaces', wsId, 'surplusBids', bid.id);
              batch.set(ref, {
                ...buildSurplusBidDocPayload(bid, resolvedOwnerId),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              opCount++;
            });

            currentLocal.approvals.forEach((app) => {
              const ref = doc(db, 'workspaces', wsId, 'approvals', app.id);
              batch.set(ref, {
                ...buildApprovalDocPayload(app, resolvedOwnerId),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              opCount++;
            });

            currentLocal.auditLogs.slice(0, 40).forEach((entry) => {
              const ref = doc(db, 'workspaces', wsId, 'auditLogs', entry.id);
              batch.set(ref, {
                ...buildAuditLogDocPayload(entry, resolvedOwnerId),
                createdAt: serverTimestamp(),
              });
              opCount++;
            });

            if (opCount > 0) {
              await batch.commit();
            }
          } catch (seedErr) {
            console.warn('Initial local subcollection sync partial:', seedErr);
          }
        } else {
          const data = snap.data();
          if (typeof data.ownerId === 'string' && data.ownerId) {
            resolvedOwnerId = data.ownerId;
          }

          // One-time cleanup of previously seeded demo/test customer records in Firestore
          const cloudCleanKey = `siam_poultry_cloud_demo_cleaned_v1_${wsId}`;
          let alreadyCleanedCloud = false;
          try {
            alreadyCleanedCloud = localStorage.getItem(cloudCleanKey) === '1';
          } catch {
            // ignore
          }
          if (
            !alreadyCleanedCloud &&
            (nextUser.email === 'salesiamfeed2026@gmail.com' || resolvedOwnerId === nextUser.uid)
          ) {
            try {
              const cleanBatch = writeBatch(db);
              DEMO_RESERVATION_IDS.forEach((id) =>
                cleanBatch.delete(doc(db, 'workspaces', wsId, 'reservations', id))
              );
              DEMO_PENDING_ORDER_IDS.forEach((id) =>
                cleanBatch.delete(doc(db, 'workspaces', wsId, 'pendingOrders', id))
              );
              DEMO_SURPLUS_LOT_IDS.forEach((id) =>
                cleanBatch.delete(doc(db, 'workspaces', wsId, 'surplusLots', id))
              );
              DEMO_SURPLUS_BID_IDS.forEach((id) =>
                cleanBatch.delete(doc(db, 'workspaces', wsId, 'surplusBids', id))
              );

              const wsCleanupPatch: Record<string, unknown> = {};
              if (data.customerConfirmState?.customerName === 'เจ๊นุช ตลาดไท') {
                wsCleanupPatch.customerConfirmState = {
                  customerName: '',
                  confirmedAt: '',
                  hasUnreadChange: false,
                  changeMessage: '',
                };
              }
              if (
                JSON.stringify(data.shiftProduction) === JSON.stringify(LEGACY_MOCK_PRODUCTION)
              ) {
                const prods = Array.isArray(data.products) ? data.products : DEFAULT_PRODUCTS;
                wsCleanupPatch.shiftProduction = buildEmptyProduction(prods);
              }
              if (JSON.stringify(data.deductions) === JSON.stringify(LEGACY_MOCK_DEDUCTIONS)) {
                const prods = Array.isArray(data.products) ? data.products : DEFAULT_PRODUCTS;
                const chans = Array.isArray(data.channels) ? data.channels : DEFAULT_CHANNELS;
                const emptyMap = buildEmptyProductChannelMap(prods, chans);
                wsCleanupPatch.deductions = emptyMap;
                wsCleanupPatch.deductionsByDay = buildEmptyDeductionsByDay(prods, chans);
                wsCleanupPatch.deductionsByShift = { A: emptyMap, B: emptyMap };
              }
              if (Object.keys(wsCleanupPatch).length > 0) {
                cleanBatch.update(wsRef, {
                  ...wsCleanupPatch,
                  updatedAt: serverTimestamp(),
                });
              }
              await cleanBatch.commit();
              try {
                localStorage.setItem(cloudCleanKey, '1');
              } catch {
                // ignore
              }
            } catch (cleanErr) {
              console.warn('Demo cleanup skipped or partial:', cleanErr);
            }
          }

          // Anchor existing root-level week data into /weeks/{legacyAnchor} once without overwriting newer edits
          const rawCloudWeek =
            typeof data.weekStartDate === 'string' &&
            /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(data.weekStartDate)
              ? data.weekStartDate
              : getCurrentSundayIso();
          const legacyAnchor =
            typeof data.legacyWeekStartDate === 'string' &&
            /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(data.legacyWeekStartDate)
              ? data.legacyWeekStartDate
              : rawCloudWeek;

          if (!hadLocalStorageAtBootRef.current && rawCloudWeek) {
            setState((prev) => ({
              ...prev,
              weekStartDate: rawCloudWeek,
              legacyWeekStartDate: legacyAnchor,
            }));
          }

          try {
            if (!data.legacyWeekStartDate) {
              await updateDoc(wsRef, {
                legacyWeekStartDate: legacyAnchor,
                updatedAt: serverTimestamp(),
              });
            }
            const legacyWeekRef = doc(db, 'workspaces', wsId, 'weeks', legacyAnchor);
            const legacyWeekSnap = await getDoc(legacyWeekRef);
            if (!legacyWeekSnap.exists()) {
              const prods = Array.isArray(data.products) ? data.products : DEFAULT_PRODUCTS;
              const chans = Array.isArray(data.channels) ? data.channels : DEFAULT_CHANNELS;
              const legacyPlan: WeeklyPlanSnapshot = {
                weekStartDate: legacyAnchor,
                announcedPrices: data.announcedPrices || { ...INITIAL_STATE.announcedPrices },
                specialPriceNote:
                  typeof data.specialPriceNote === 'string' ? data.specialPriceNote : '',
                shiftProduction: data.shiftProduction || buildEmptyProduction(prods),
                closedShifts: data.closedShifts || {},
                deductionMode: data.deductionMode === 'shift' ? 'shift' : 'day',
                deductions: data.deductions || buildEmptyProductChannelMap(prods, chans),
                deductionsByDay: data.deductionsByDay || buildEmptyDeductionsByDay(prods, chans),
                deductionsByShift: data.deductionsByShift || {
                  A: buildEmptyProductChannelMap(prods, chans),
                  B: buildEmptyProductChannelMap(prods, chans),
                },
              };
              await setDoc(legacyWeekRef, {
                ...buildWeekPlanDocPayload(legacyPlan, resolvedOwnerId),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            cloudKnownWeekIdsRef.current.add(legacyAnchor);
          } catch (seedWeekErr) {
            console.warn('Legacy week migration skipped or partial:', seedWeekErr);
          }
        }

        setWorkspaceId(wsId);
        setWorkspaceOwnerId(resolvedOwnerId);

        // 1. Workspace global config listener (does not override active viewed week or saved per-week data)
        unsubs.push(
          onSnapshot(
            wsRef,
            (docSnap) => {
              if (!docSnap.exists()) return;
              const d = docSnap.data();
              const resolvedAnchor =
                typeof d.legacyWeekStartDate === 'string' &&
                /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d.legacyWeekStartDate)
                  ? d.legacyWeekStartDate
                  : typeof d.weekStartDate === 'string' &&
                      /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d.weekStartDate)
                    ? d.weekStartDate
                    : '';

              setState((prev) => {
                const anchor = resolvedAnchor || prev.legacyWeekStartDate || prev.weekStartDate;
                const activeWeekHasCloudOrLocalPlan = !!prev.weeklyPlans?.[prev.weekStartDate];
                const shouldFallbackRootToActive =
                  !activeWeekHasCloudOrLocalPlan && prev.weekStartDate === anchor;

                return {
                  ...prev,
                  pin: typeof d.pin === 'string' ? d.pin : prev.pin,
                  legacyWeekStartDate: anchor,
                  archivedWeeks: Array.isArray(d.archivedWeeks) ? d.archivedWeeks : prev.archivedWeeks,
                  products: Array.isArray(d.products) ? d.products : prev.products,
                  channels: Array.isArray(d.channels) ? d.channels : prev.channels,
                  discountRules: d.discountRules || prev.discountRules,
                  surplusProducts: Array.isArray(d.surplusProducts)
                    ? d.surplusProducts
                    : prev.surplusProducts || [],
                  surplusPrices:
                    d.surplusPrices && typeof d.surplusPrices === 'object'
                      ? d.surplusPrices
                      : prev.surplusPrices || {},
                  customerConfirmState: d.customerConfirmState || prev.customerConfirmState,
                  ...(shouldFallbackRootToActive
                    ? {
                        announcedPrices: d.announcedPrices || prev.announcedPrices,
                        specialPriceNote:
                          typeof d.specialPriceNote === 'string'
                            ? d.specialPriceNote
                            : prev.specialPriceNote,
                        shiftProduction: d.shiftProduction || prev.shiftProduction,
                        closedShifts: d.closedShifts || {},
                        deductionMode: d.deductionMode === 'shift' ? 'shift' : 'day',
                        deductions: d.deductions || prev.deductions,
                        deductionsByDay: d.deductionsByDay || prev.deductionsByDay,
                        deductionsByShift: d.deductionsByShift || prev.deductionsByShift,
                      }
                    : {}),
                };
              });
              setActiveTeamLinkHash(
                typeof d.activeTeamLinkHash === 'string' ? d.activeTeamLinkHash : ''
              );
              setTeamPasscodeHint(
                typeof d.teamPasscodeHint === 'string' ? d.teamPasscodeHint : ''
              );
              setCloudStatus('synced');
              setAuthError(null);
            },
            (err) => {
              setCloudStatus('error');
              setAuthError('เชื่อมต่อฐานข้อมูลคลาวด์ไม่สำเร็จ (ตรวจสอบสิทธิ์การเข้าถึง Firebase)');
              handleFirestoreError(err, OperationType.GET, `workspaces/${wsId}`);
            }
          )
        );

        // 1a. Per-Week Plans subcollection listener (Query Enforcer compliant)
        const weeksPath = `workspaces/${wsId}/weeks`;
        unsubs.push(
          onSnapshot(
            query(collection(db, weeksPath), where('workspaceOwnerId', '==', resolvedOwnerId)),
            (snap) => {
              const nextKnown = new Set<string>();
              const cloudWeeksMap: Record<string, WeeklyPlanSnapshot> = {};
              snap.docs.forEach((wDoc) => {
                const wd = wDoc.data();
                const wDate =
                  typeof wd.weekStartDate === 'string' &&
                  /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(wd.weekStartDate)
                    ? wd.weekStartDate
                    : wDoc.id;
                nextKnown.add(wDoc.id);
                cloudWeeksMap[wDate] = {
                  weekStartDate: wDate,
                  announcedPrices: wd.announcedPrices || { ...INITIAL_STATE.announcedPrices },
                  specialPriceNote:
                    typeof wd.specialPriceNote === 'string' ? wd.specialPriceNote : '',
                  shiftProduction: wd.shiftProduction || buildEmptyProduction(),
                  closedShifts: wd.closedShifts || {},
                  deductionMode: wd.deductionMode === 'shift' ? 'shift' : 'day',
                  deductions: wd.deductions || {},
                  deductionsByDay: wd.deductionsByDay || {},
                  deductionsByShift: wd.deductionsByShift || { A: {}, B: {} },
                };
              });
              cloudKnownWeekIdsRef.current = nextKnown;
              setState((prev) => {
                const mergedWeeklyPlans: Record<string, WeeklyPlanSnapshot> = {
                  ...(prev.weeklyPlans || {}),
                  ...cloudWeeksMap,
                };
                const activePlan = cloudWeeksMap[prev.weekStartDate];
                if (activePlan) {
                  return {
                    ...prev,
                    weeklyPlans: mergedWeeklyPlans,
                    announcedPrices: activePlan.announcedPrices,
                    specialPriceNote: activePlan.specialPriceNote,
                    shiftProduction: activePlan.shiftProduction,
                    closedShifts: activePlan.closedShifts,
                    deductionMode: activePlan.deductionMode,
                    deductions: activePlan.deductions,
                    deductionsByDay: activePlan.deductionsByDay,
                    deductionsByShift: activePlan.deductionsByShift,
                  };
                }
                return {
                  ...prev,
                  weeklyPlans: mergedWeeklyPlans,
                };
              });
            },
            (err) => handleFirestoreError(err, OperationType.LIST, weeksPath)
          )
        );

        // 1b. Workspace Members listener (shows joined team devices)
        const memPath = `workspaces/${wsId}/members`;
        unsubs.push(
          onSnapshot(
            query(collection(db, memPath), where('workspaceOwnerId', '==', resolvedOwnerId)),
            (snap) => {
              const members: TeamMemberInfo[] = snap.docs.map((mDoc) => {
                const md = mDoc.data();
                return {
                  uid: mDoc.id,
                  displayName: String(md.displayName || mDoc.id),
                  role: md.role === 'owner' ? 'owner' : 'staff',
                };
              });
              setTeamMembers(members);
            },
            () => {
              setTeamMembers([]);
            }
          )
        );

        // 2. Reservations subcollection listener (Query Enforcer compliant)
        const resPath = `workspaces/${wsId}/reservations`;
        unsubs.push(
          onSnapshot(
            query(collection(db, resPath), where('workspaceOwnerId', '==', resolvedOwnerId)),
            (snap) => {
              const items: ReservationItem[] = snap.docs
                .map((d) => {
                  const data = d.data();
                  return {
                    id: d.id,
                    customer: String(data.customer || ''),
                    shiftLabel: String(data.shiftLabel || ''),
                    shiftId: data.shiftId ? String(data.shiftId) : undefined,
                    shiftCode: (data.shiftCode === 'B' ? 'B' : 'A') as ShiftCode,
                    product: String(data.product || ''),
                    kg: Number(data.kg) || 0,
                    price: data.useAnnouncedPrice === true ? 0 : Number(data.price) || 0,
                    ...(typeof data.useAnnouncedPrice === 'boolean'
                      ? { useAnnouncedPrice: data.useAnnouncedPrice }
                      : {}),
                    status: (data.status || 'จอง') as ReservationStatus,
                    paid: !!data.paid,
                    paidAt: data.paidAt ? String(data.paidAt) : undefined,
                    createdAt: String(data.createdAtLabel || ''),
                    changedNote: data.changedNote ? String(data.changedNote) : undefined,
                    batchId: data.batchId ? String(data.batchId) : undefined,
                    batchLabel: data.batchLabel ? String(data.batchLabel) : undefined,
                    weekStartDate:
                      typeof data.weekStartDate === 'string' &&
                      /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(data.weekStartDate)
                        ? data.weekStartDate
                        : undefined,
                    _ts: data.createdAt?.toMillis?.() || 0,
                  };
                })
                .sort((a, b) => b._ts - a._ts)
                .map(({ _ts: _unused, ...rest }) => rest);

              allReservationsRef.current = items;
              setAllReservations(items);
              try {
                localStorage.setItem(ALL_RES_STORAGE_KEY, JSON.stringify(items));
              } catch {
                // ignore
              }
              setState((prev) => ({
                ...prev,
                reservations: filterReservationsForWeek(
                  items,
                  prev.weekStartDate,
                  prev.legacyWeekStartDate || prev.weekStartDate
                ),
              }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, resPath)
          )
        );

        // 2b. Pending Orders Queue listener (Query Enforcer compliant)
        const poPath = `workspaces/${wsId}/pendingOrders`;
        unsubs.push(
          onSnapshot(
            query(collection(db, poPath), where('workspaceOwnerId', '==', resolvedOwnerId)),
            (snap) => {
              const list: PendingOrder[] = snap.docs
                .map((d) => {
                  const data = d.data();
                  const rawItems = Array.isArray(data.items) ? data.items : [];
                  return {
                    id: d.id,
                    customer: String(data.customer || ''),
                    orderType: (data.orderType === 'lump' ? 'lump' : 'daily') as PendingOrderType,
                    priority: (data.priority === 'urgent' || data.priority === 'flexible'
                      ? data.priority
                      : 'normal') as PendingOrderPriority,
                    paidDeposit: !!data.paidDeposit,
                    items: rawItems.map((it: Record<string, unknown>): PendingOrderItem => ({
                      dayIndex: typeof it.dayIndex === 'number' ? it.dayIndex : undefined,
                      shiftCode:
                        it.shiftCode === 'A' || it.shiftCode === 'B'
                          ? (it.shiftCode as ShiftCode)
                          : undefined,
                      product: String(it.product || ''),
                      kg: Number(it.kg) || 0,
                      price: it.useAnnouncedPrice === true ? 0 : Number(it.price) || 0,
                      ...(typeof it.useAnnouncedPrice === 'boolean'
                        ? { useAnnouncedPrice: it.useAnnouncedPrice }
                        : {}),
                    })),
                    note: data.note ? String(data.note) : undefined,
                    status: (data.status === 'scheduled' || data.status === 'cancelled'
                      ? data.status
                      : 'pending') as PendingOrderStatus,
                    createdAt: String(data.createdAtLabel || ''),
                    scheduledAt: data.scheduledAtLabel ? String(data.scheduledAtLabel) : undefined,
                    _ts: data.createdAt?.toMillis?.() || 0,
                  };
                })
                .sort((a, b) => b._ts - a._ts)
                .map(({ _ts: _unused, ...rest }) => rest);
              setState((prev) => ({ ...prev, pendingOrders: list }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, poPath)
          )
        );

        // 3. Surplus Lots listener
        const lotsPath = `workspaces/${wsId}/surplusLots`;
        unsubs.push(
          onSnapshot(
            query(collection(db, lotsPath), where('workspaceOwnerId', '==', resolvedOwnerId)),
            (snap) => {
              const lots: SurplusLot[] = snap.docs
                .map((d) => {
                  const data = d.data();
                  return {
                    id: d.id,
                    product: String(data.product || ''),
                    lotCode: String(data.lotCode || ''),
                    ageDays: Number(data.ageDays) || 0,
                    condition: (data.condition || 'ปกติ') as SurplusCondition,
                    remainingKg: Number(data.remainingKg) || 0,
                    soldKg: Number(data.soldKg) || 0,
                    announcedPrice: Number(data.announcedPrice) || 0,
                    _ts: data.createdAt?.toMillis?.() || 0,
                  };
                })
                .sort((a, b) => b._ts - a._ts)
                .map(({ _ts: _unused, ...rest }) => rest);
              setState((prev) => ({ ...prev, surplusLots: lots }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, lotsPath)
          )
        );

        // 4. Surplus Bids listener
        const bidsPath = `workspaces/${wsId}/surplusBids`;
        unsubs.push(
          onSnapshot(
            query(collection(db, bidsPath), where('workspaceOwnerId', '==', resolvedOwnerId)),
            (snap) => {
              const bids: SurplusBid[] = snap.docs
                .map((d) => {
                  const data = d.data();
                  return {
                    id: d.id,
                    customer: String(data.customer || ''),
                    items: Array.isArray(data.items) ? data.items : [],
                    isBundle: !!data.isBundle,
                    note: data.note ? String(data.note) : undefined,
                    tag: data.tag ? String(data.tag) : undefined,
                    _ts: data.createdAt?.toMillis?.() || 0,
                  };
                })
                .sort((a, b) => b._ts - a._ts)
                .map(({ _ts: _unused, ...rest }) => rest);
              setState((prev) => ({ ...prev, surplusBids: bids }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, bidsPath)
          )
        );

        // 5. Approvals listener
        const appPath = `workspaces/${wsId}/approvals`;
        unsubs.push(
          onSnapshot(
            query(collection(db, appPath), where('workspaceOwnerId', '==', resolvedOwnerId)),
            (snap) => {
              const list: ApprovalRequest[] = snap.docs
                .map((d) => {
                  const data = d.data();
                  const rawType = data.requestType ? String(data.requestType) : undefined;
                  const requestType =
                    rawType && ALLOWED_REQUEST_TYPES.has(rawType as ApprovalRequestType)
                      ? (rawType as ApprovalRequestType)
                      : undefined;
                  const priceItems: ApprovalPriceItem[] | undefined = Array.isArray(data.priceItems)
                    ? data.priceItems.map((it: Record<string, unknown>) => ({
                        product: String(it.product || ''),
                        announcedPrice: Number(it.announcedPrice) || 0,
                        customerTargetPrice: Number(it.customerTargetPrice) || 0,
                        requestedPrice: Number(it.requestedPrice) || 0,
                      }))
                    : undefined;
                  const rawFlag = String(data.marketSourceFlag || '');
                  const marketSourceFlag: ApprovalMarketSourceFlag | undefined =
                    rawFlag === 'verbal' || rawFlag === 'competitor' || rawFlag === 'both'
                      ? rawFlag
                      : undefined;
                  const rawEv = data.evidenceType ? String(data.evidenceType) : '';
                  const evidenceType: ApprovalEvidenceType | undefined =
                    rawEv === 'quotation' || rawEv === 'chat' || rawEv === 'other' || rawEv === 'none'
                      ? rawEv
                      : undefined;

                  return {
                    id: d.id,
                    ...(data.docNumber ? { docNumber: String(data.docNumber) } : {}),
                    ...(data.docDate ? { docDate: String(data.docDate) } : {}),
                    ...(data.requesterName ? { requesterName: String(data.requesterName) } : {}),
                    ...(data.salesZone ? { salesZone: String(data.salesZone) } : {}),
                    customer: String(data.customer || ''),
                    ...(data.customerContact ? { customerContact: String(data.customerContact) } : {}),
                    product: String(data.product || ''),
                    announcedPrice: Number(data.announcedPrice) || 0,
                    requestedPrice: Number(data.requestedPrice) || 0,
                    ...(priceItems && priceItems.length > 0 ? { priceItems } : {}),
                    ...(data.expectedQty ? { expectedQty: String(data.expectedQty) } : {}),
                    dateRange: String(data.dateRange || ''),
                    reason: String(data.reason || ''),
                    ...(requestType ? { requestType } : {}),
                    ...(data.requestTypeOther
                      ? { requestTypeOther: String(data.requestTypeOther) }
                      : {}),
                    ...(data.marketSource ? { marketSource: String(data.marketSource) } : {}),
                    ...(typeof data.marketRefPrice === 'number'
                      ? { marketRefPrice: data.marketRefPrice }
                      : {}),
                    ...(data.marketRefProduct
                      ? { marketRefProduct: String(data.marketRefProduct) }
                      : {}),
                    ...(data.marketRefDate ? { marketRefDate: String(data.marketRefDate) } : {}),
                    ...(marketSourceFlag ? { marketSourceFlag } : {}),
                    ...(evidenceType ? { evidenceType } : {}),
                    ...(data.evidenceOtherText
                      ? { evidenceOtherText: String(data.evidenceOtherText) }
                      : {}),
                    ...(data.attachmentName ? { attachmentName: String(data.attachmentName) } : {}),
                    ...(data.attachmentSummary
                      ? { attachmentSummary: String(data.attachmentSummary) }
                      : {}),
                    status: (data.status || 'รออนุมัติ') as ApprovalStatus,
                    ...(data.approvedPrice ? { approvedPrice: String(data.approvedPrice) } : {}),
                    ...(data.approvedDateRange
                      ? { approvedDateRange: String(data.approvedDateRange) }
                      : {}),
                    ...(data.approvalNote ? { approvalNote: String(data.approvalNote) } : {}),
                    ...(data.approvedBy ? { approvedBy: String(data.approvedBy) } : {}),
                    ...(data.approvedAtLabel ? { approvedAtLabel: String(data.approvedAtLabel) } : {}),
                    createdAt: String(data.createdAtLabel || ''),
                    _ts: data.createdAt?.toMillis?.() || 0,
                  };
                })
                .sort((a, b) => b._ts - a._ts)
                .map(({ _ts: _unused, ...rest }) => rest);
              setState((prev) => ({ ...prev, approvals: list }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, appPath)
          )
        );

        // 6. Audit Logs listener
        const logsPath = `workspaces/${wsId}/auditLogs`;
        unsubs.push(
          onSnapshot(
            query(collection(db, logsPath), where('workspaceOwnerId', '==', resolvedOwnerId)),
            (snap) => {
              const logs = snap.docs
                .filter((d) => !DEMO_LOG_IDS.has(d.id))
                .map((d) => {
                  const data = d.data();
                  return {
                    id: d.id,
                    time: String(data.time || ''),
                    message: String(data.message || ''),
                    _ts: data.createdAt?.toMillis?.() || 0,
                  };
                })
                .sort((a, b) => b._ts - a._ts)
                .slice(0, 120)
                .map(({ _ts: _unused, ...rest }) => rest);
              setState((prev) => ({ ...prev, auditLogs: logs }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, logsPath)
          )
        );
      } catch (err) {
        setCloudStatus('error');
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('offline') || msg.includes('unavailable')) {
          setAuthError('เชื่อมต่อฐานข้อมูลคลาวด์ไม่ได้ในขณะนี้ (เครือข่ายขัดข้องหรือยังเชื่อมต่อ Firestore ไม่สำเร็จ) — กดลองเชื่อมต่อใหม่ได้เลย');
        } else {
          setAuthError(`เข้าสู่ระบบ Google แล้ว แต่ไม่สามารถอ่านข้อมูลคลาวด์ได้: ${msg.slice(0, 140)}`);
        }
        console.error('Workspace cloud sync failed:', err);
      }
    });

    return () => {
      clearListeners();
      unsubAuth();
    };
  }, [teamSyncNonce]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const clearAuthError = () => setAuthError(null);
  const retryCloudSync = () => {
    setAuthError(null);
    setTeamSyncNonce((n) => n + 1);
  };

  const formatGoogleAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';

    switch (code) {
      case 'auth/popup-blocked':
        return 'เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ Google — กรุณากดอนุญาตป๊อปอัป (Pop-ups) หรือเปิดลิงก์ผ่าน Chrome / Safari โดยตรง';
      case 'auth/popup-closed-by-user':
        return 'หน้าต่างเข้าสู่ระบบ Google ถูกปิดก่อนเสร็จ — กรุณากดลองใหม่อีกครั้ง (หากเปิดใน LINE/Messenger แนะนำเปิดด้วย Chrome/Safari)';
      case 'auth/cancelled-popup-request':
        return 'มีหน้าต่างเข้าสู่ระบบเปิดค้างอยู่ กรุณารอสักครู่แล้วกดใหม่อีกครั้ง';
      case 'auth/unauthorized-domain':
        return `โดเมน "${hostname}" ยังไม่ได้รับอนุญาตใน Firebase Auth — ต้องเพิ่มโดเมนนี้ใน Firebase Console > Authentication > Settings > Authorized domains`;
      case 'auth/operation-not-allowed':
        return 'โปรเจกต์ Firebase นี้ยังไม่ได้เปิดใช้งาน Google Sign-In (Authentication > Sign-in method)';
      case 'auth/network-request-failed':
        return 'เชื่อมต่ออินเทอร์เน็ตไม่สำเร็จ กรุณาตรวจสอบสัญญาณแล้วลองใหม่';
      case 'auth/internal-error':
      case 'auth/web-storage-unsupported':
        return 'เบราว์เซอร์จำกัดคุกกี้ข้ามเว็บไซต์ (Cross-site cookies) — แนะนำเปิดลิงก์ใน Chrome / Safari โหมดปกติ';
      default:
        return code
          ? `ไม่สามารถเข้าสู่ระบบ Google ได้ (${code})`
          : 'ไม่สามารถเข้าสู่ระบบ Google ได้ กรุณาลองเปิดใน Chrome / Safari โดยตรง';
    }
  };

  const signInWithGoogle = async (): Promise<boolean> => {
    if (isSigningInGoogle) return false;
    setIsSigningInGoogle(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('ซิงก์ข้อมูลคลาวด์ Firebase แล้ว');
      return true;
    } catch (err) {
      const msg = formatGoogleAuthError(err);
      setAuthError(msg);
      showToast(msg);
      console.error('Google Sign-In failed:', err);
      return false;
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const signOutGoogle = async () => {
    await signOut(auth);
    setAuthError(null);
    showToast('ออกจากบัญชี Google แล้ว (โหมดในเครื่อง)');
  };

  const isWorkspaceOwnerUser =
    !!user &&
    !!workspaceOwnerId &&
    (user.uid === workspaceOwnerId || user.email === 'salesiamfeed2026@gmail.com');

  const setTeamPasscode = async (rawPasscode: string): Promise<boolean> => {
    const clean = rawPasscode.trim();
    if (clean.length < 6 || clean.length > 40) {
      setAuthError('รหัสเชื่อมทีมต้องยาว 6–40 ตัวอักษร (ตัวเลขหรือตัวอักษรก็ได้)');
      return false;
    }
    if (!user || !workspaceId || !workspaceOwnerId || !isWorkspaceOwnerUser) {
      setAuthError('กรุณาเข้าสู่ระบบ Google ในฐานะเจ้าของข้อมูลก่อนตั้งรหัสเชื่อมทีม');
      return false;
    }
    setIsSyncingTeamLink(true);
    setAuthError(null);
    try {
      const newHash = await hashTeamPasscode(clean);
      const batch = writeBatch(db);
      if (activeTeamLinkHash && activeTeamLinkHash !== newHash) {
        batch.delete(doc(db, 'teamLinks', activeTeamLinkHash));
      }
      batch.set(doc(db, 'teamLinks', newHash), {
        workspaceId,
        workspaceOwnerId,
        createdBy: user.uid,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const hint = `ตั้งรหัสเชื่อมทีมแล้ว • ล่าสุด ${formatNowTime()}`;
      batch.update(doc(db, 'workspaces', workspaceId), {
        activeTeamLinkHash: newHash,
        teamPasscodeHint: hint,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setActiveTeamLinkHash(newHash);
      setTeamPasscodeHint(hint);
      showToast('ตั้งรหัสเชื่อมทีมสำเร็จ — นำรหัสนี้ไปกรอกในเครื่องอื่นได้ทันที');
      return true;
    } catch (err) {
      const msg = 'ไม่สามารถบันทึกรหัสเชื่อมทีมได้ (กรุณาตรวจสอบการ Deploy Firestore Rules)';
      setAuthError(msg);
      console.error('setTeamPasscode error:', err);
      return false;
    } finally {
      setIsSyncingTeamLink(false);
    }
  };

  const disableTeamPasscode = async (): Promise<boolean> => {
    if (!user || !workspaceId || !isWorkspaceOwnerUser) return false;
    setIsSyncingTeamLink(true);
    setAuthError(null);
    try {
      const batch = writeBatch(db);
      if (activeTeamLinkHash) {
        batch.delete(doc(db, 'teamLinks', activeTeamLinkHash));
      }
      batch.update(doc(db, 'workspaces', workspaceId), {
        activeTeamLinkHash: '',
        teamPasscodeHint: '',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setActiveTeamLinkHash('');
      setTeamPasscodeHint('');
      showToast('ปิดรหัสเชื่อมทีมแล้ว');
      return true;
    } catch (err) {
      setAuthError('ไม่สามารถปิดรหัสเชื่อมทีมได้');
      console.error('disableTeamPasscode error:', err);
      return false;
    } finally {
      setIsSyncingTeamLink(false);
    }
  };

  const joinWorkspaceWithPasscode = async (
    rawPasscode: string,
    deviceName?: string
  ): Promise<boolean> => {
    const clean = rawPasscode.trim();
    if (clean.length < 6) {
      setAuthError('รหัสเชื่อมทีมต้องยาวอย่างน้อย 6 ตัวอักษร');
      return false;
    }
    if (!user) {
      setAuthError('กรุณากด "เข้าสู่ระบบ Google" ก่อน จากนั้นกรอกรหัสเชื่อมทีมเพื่อดึงข้อมูลตรงกัน');
      return false;
    }
    setIsSyncingTeamLink(true);
    setAuthError(null);
    try {
      const linkHash = await hashTeamPasscode(clean);
      const linkSnap = await getDoc(doc(db, 'teamLinks', linkHash));
      if (!linkSnap.exists() || !linkSnap.data().active) {
        setAuthError('ไม่พบรหัสเชื่อมทีมนี้ หรือรหัสถูกยกเลิกแล้ว กรุณาตรวจสอบกับเครื่องหลัก');
        return false;
      }
      const targetWsId = String(linkSnap.data().workspaceId || '');
      const targetOwnerId = String(linkSnap.data().workspaceOwnerId || '');
      if (!targetWsId || !targetOwnerId) {
        setAuthError('ข้อมูลรหัสเชื่อมทีมไม่สมบูรณ์');
        return false;
      }
      if (targetWsId === workspaceId) {
        showToast('เครื่องนี้เชื่อมต่อฐานข้อมูลนี้อยู่แล้ว');
        return true;
      }

      const displayName = (
        deviceName?.trim() ||
        user.displayName ||
        user.email ||
        'สมาชิกทีม'
      ).slice(0, 120);

      const batch = writeBatch(db);
      batch.set(doc(db, 'workspaces', targetWsId, 'members', user.uid), {
        uid: user.uid,
        workspaceOwnerId: targetOwnerId,
        role: 'staff',
        displayName,
        addedBy: user.uid,
        joinLinkHash: linkHash,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'userWorkspaces', user.uid), {
        uid: user.uid,
        workspaceId: targetWsId,
        workspaceOwnerId: targetOwnerId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      setTeamSyncNonce((n) => n + 1);
      showToast('เชื่อมข้อมูลทีมเดียวกันสำเร็จ! กำลังโหลดข้อมูลจากคลาวด์...');
      return true;
    } catch (err) {
      setAuthError('เชื่อมทีมไม่สำเร็จ — ตรวจสอบว่ารหัสถูกต้องและบัญชี Google ยืนยันอีเมลแล้ว');
      console.error('joinWorkspaceWithPasscode error:', err);
      return false;
    } finally {
      setIsSyncingTeamLink(false);
    }
  };

  const leaveSharedWorkspace = async (): Promise<void> => {
    if (!user || !workspaceId) return;
    setIsSyncingTeamLink(true);
    try {
      const batch = writeBatch(db);
      if (workspaceOwnerId && user.uid !== workspaceOwnerId) {
        batch.delete(doc(db, 'workspaces', workspaceId, 'members', user.uid));
      }
      batch.delete(doc(db, 'userWorkspaces', user.uid));
      await batch.commit();
      setTeamSyncNonce((n) => n + 1);
      showToast('ออกจากฐานข้อมูลทีมที่เชื่อมไว้แล้ว');
    } catch (err) {
      console.error('leaveSharedWorkspace error:', err);
    } finally {
      setIsSyncingTeamLink(false);
    }
  };

  const removeTeamMember = async (memberUid: string): Promise<void> => {
    if (!user || !workspaceId || !isWorkspaceOwnerUser || memberUid === user.uid) return;
    try {
      await deleteDoc(doc(db, 'workspaces', workspaceId, 'members', memberUid));
      showToast('ถอดสิทธิ์อุปกรณ์สมาชิกแล้ว');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/members/${memberUid}`);
    }
  };

  // Helpers to persist workspace/subcollection writes safely when authenticated
  const syncWorkspacePatch = async (patch: Record<string, unknown>) => {
    if (!user || !workspaceId) return;
    const path = `workspaces/${workspaceId}`;
    try {
      await updateDoc(doc(db, path), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const writeAuditLogCloud = async (entry: { id: string; time: string; message: string }) => {
    if (!user || !workspaceId || !workspaceOwnerId) return;
    const path = `workspaces/${workspaceId}/auditLogs`;
    try {
      await setDoc(doc(db, path, entry.id), {
        ...buildAuditLogDocPayload(entry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${path}/${entry.id}`);
    }
  };

  const toggleTheme = () => setIsDark((prev) => !prev);
  const setDarkTheme = (dark: boolean) => setIsDark(dark);

  const unlockWithPin = (pinAttempt: string) => {
    if (pinAttempt === state.pin || pinAttempt === '') {
      setIsUnlocked(true);
      setScreen('home');
      return true;
    }
    return false;
  };

  const lockApp = () => {
    setIsUnlocked(false);
    setIsDark(true);
    setWorkMode('all');
    setScreen('login');
  };

  const updateShiftCell = (shiftId: string, product: string, kg: number) => {
    const cleanKg = Math.round(Number.isFinite(kg) ? kg : 0);
    setState((prev) => {
      const nextShiftProd = {
        ...prev.shiftProduction,
        [shiftId]: {
          ...(prev.shiftProduction[shiftId] || {}),
          [product]: cleanKg,
        },
      };
      const nextDraft: AppState = { ...prev, shiftProduction: nextShiftProd };
      const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
      void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
      return {
        ...nextDraft,
        weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
      };
    });
  };

  const applyAiProductionImport = (
    entries: {
      dayIndex: number;
      shift: ShiftCode;
      product: string;
      kg: number;
      isClosed: boolean;
    }[],
    mode: 'merge' | 'replace' = 'merge'
  ): number => {
    if (!entries || entries.length === 0) return 0;

    let updatedCount = 0;
    const nowTime = formatNowTime();
    const logEntry = {
      id: makeDocId('log'),
      time: nowTime,
      message: `AI นำเข้ายอดผลิต (${mode === 'replace' ? 'แทนที่ทั้งสัปดาห์' : 'เติม/อัปเดตรายการ'}) ${entries.length} รายการ`,
    };

    setState((prev) => {
      const nextProducts = [...prev.products];
      const nextPrices = { ...prev.announcedPrices };
      const nextDed = { ...prev.deductions };
      const nextDedByDay = { ...(prev.deductionsByDay || {}) };
      const nextDedByShift = {
        A: { ...prev.deductionsByShift.A },
        B: { ...prev.deductionsByShift.B },
      };
      let productsAdded = false;

      const resolveProductKey = (rawName: string): string => {
        const trimmed = rawName.trim().slice(0, 80);
        if (!trimmed) return nextProducts[0] || 'อก';
        const exact = nextProducts.find((p) => p === trimmed);
        if (exact) return exact;
        const norm = normalizeProductBaseName(trimmed);
        const byNorm = nextProducts.find((p) => normalizeProductBaseName(p) === norm);
        if (byNorm) return byNorm;
        if (nextProducts.length < 30) {
          productsAdded = true;
          nextProducts.push(trimmed);
          nextPrices[trimmed] = nextPrices[trimmed] || 60;
          const emptyChan: Record<string, number> = {};
          prev.channels.forEach((c) => {
            emptyChan[c] = 0;
          });
          nextDed[trimmed] = { ...emptyChan };
          DAYS_FULL.forEach((_, idx) => {
            nextDedByDay[idx] = { ...(nextDedByDay[idx] || {}), [trimmed]: { ...emptyChan } };
          });
          nextDedByShift.A[trimmed] = { ...emptyChan };
          nextDedByShift.B[trimmed] = { ...emptyChan };
          return trimmed;
        }
        return nextProducts[0] || 'อก';
      };

      const nextShiftProd =
        mode === 'replace' ? buildEmptyProduction(nextProducts) : { ...prev.shiftProduction };
      const nextClosed = mode === 'replace' ? {} : { ...(prev.closedShifts || {}) };

      entries.forEach((entry) => {
        const dIdx = ((Math.round(entry.dayIndex) % 7) + 7) % 7;
        const sCode: ShiftCode = entry.shift === 'A' ? 'A' : 'B';
        const shiftId = `${dIdx}-${sCode}`;
        const prodKey = resolveProductKey(entry.product);
        const rawKg = Number(entry.kg);
        const cleanKg = Math.round(Number.isFinite(rawKg) ? rawKg : 0);

        nextShiftProd[shiftId] = {
          ...(nextShiftProd[shiftId] || {}),
          [prodKey]: entry.isClosed ? 0 : cleanKg,
        };
        if (entry.isClosed) {
          nextClosed[shiftId] = true;
        } else if (cleanKg !== 0) {
          nextClosed[shiftId] = false;
        }
        updatedCount += 1;
      });

      const nextDraft: AppState = {
        ...prev,
        products: nextProducts,
        announcedPrices: nextPrices,
        shiftProduction: nextShiftProd,
        closedShifts: nextClosed,
        deductions: nextDed,
        deductionsByDay: nextDedByDay,
        deductionsByShift: nextDedByShift,
        auditLogs: [logEntry, ...prev.auditLogs],
      };
      const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
      void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
      if (productsAdded) {
        void syncWorkspacePatch({ products: nextProducts, announcedPrices: nextPrices });
      }
      void writeAuditLogCloud(logEntry);

      return {
        ...nextDraft,
        weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
      };
    });

    showToast(`นำเข้ายอดผลิตจาก AI สำเร็จ (${entries.length} รายการ)`);
    return updatedCount;
  };

  const toggleShiftClosed = (shiftId: string) => {
    const shiftDef = SHIFTS_14.find((s) => s.id === shiftId);
    const label = shiftDef?.shortLabel || shiftId;
    const willClose = !state.closedShifts?.[shiftId];
    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: willClose ? `ปิดกะหยุดขาย ${label}` : `เปิดขายปกติ ${label}`,
    };
    setState((prev) => {
      const nextClosed = {
        ...(prev.closedShifts || {}),
        [shiftId]: willClose,
      };
      const nextDraft: AppState = {
        ...prev,
        closedShifts: nextClosed,
        auditLogs: [logEntry, ...prev.auditLogs],
      };
      const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
      void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
      void writeAuditLogCloud(logEntry);
      return {
        ...nextDraft,
        weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
      };
    });
    showToast(willClose ? `ปิดกะ ${label} (วันหยุด)` : `เปิดขาย ${label} แล้ว`);
  };

  const toggleDayClosed = (dayIndex: number) => {
    const normalized = ((Math.round(dayIndex) % 7) + 7) % 7;
    const prevDayIndex = (normalized + 6) % 7;
    const prevBId = `${prevDayIndex}-B`;
    const currAId = `${normalized}-A`;
    const currBId = `${normalized}-B`;
    const isCurrentlyHoliday =
      normalized === 0
        ? !!state.closedShifts?.[currAId]
        : !!state.closedShifts?.[currAId] && !!state.closedShifts?.[prevBId];
    const shouldCloseHoliday = !isCurrentlyHoliday;
    const dayName = DAYS_FULL[normalized] || '';
    const prevDayName = DAYS_FULL[prevDayIndex] || '';
    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: shouldCloseHoliday
        ? normalized === 0
          ? `ตั้งวัน${dayName}เป็นวันหยุด (ปิด ${dayName}เช้า • เริ่มผลิตใหม่ ${dayName}ค่ำ)`
          : `ตั้งวัน${dayName}เป็นวันหยุด (ปิด ${prevDayName}ค่ำ + ${dayName}เช้า • เริ่มผลิตใหม่ ${dayName}ค่ำ)`
        : normalized === 0
          ? `เปิดขายปกติ วัน${dayName}`
          : `เปิดขายปกติ วัน${dayName} (เปิด ${prevDayName}ค่ำ + ${dayName}เช้า)`,
    };
    setState((prev) => {
      const nextClosed = { ...(prev.closedShifts || {}) };
      if (normalized === 0) {
        nextClosed[currAId] = shouldCloseHoliday;
        if (shouldCloseHoliday) nextClosed[currBId] = false;
      } else if (shouldCloseHoliday) {
        nextClosed[prevBId] = true;
        nextClosed[currAId] = true;
        nextClosed[currBId] = false;
      } else {
        nextClosed[prevBId] = false;
        nextClosed[currAId] = false;
        nextClosed[currBId] = false;
      }
      const nextDraft: AppState = {
        ...prev,
        closedShifts: nextClosed,
        auditLogs: [logEntry, ...prev.auditLogs],
      };
      const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
      void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
      void writeAuditLogCloud(logEntry);
      return {
        ...nextDraft,
        weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
      };
    });
    showToast(
      shouldCloseHoliday
        ? normalized === 0
          ? `หยุดวัน${dayName} (ปิดเช้า • เริ่มผลิตใหม่ค่ำ)`
          : `หยุดวัน${dayName} (ปิด ${prevDayName}ค่ำ + ${dayName}เช้า • เริ่มผลิตใหม่ค่ำ)`
        : `เปิดขายปกติ: วัน${dayName}`
    );
  };

  const toggleSaleDayClosed = (dayIndex: number) => {
    toggleDayClosed(dayIndex);
  };

  const getDayProductShiftDeductions = (
    dayIdx: number,
    prod: string,
    isAClosed: boolean,
    isBClosed: boolean
  ): { dedA: number; dedB: number } => {
    const baseProd = normalizeProductBaseName(prod);
    const prevDayIdx = (dayIdx + 6) % 7;
    const isPrevBClosed = dayIdx === 0 ? false : !!state.closedShifts?.[`${prevDayIdx}-B`];
    const isHolidayClosed = isAClosed && (dayIdx === 0 || isPrevBClosed);

    if (dayIdx === 1 && state.deductionMode === 'shift') {
      const mapA = state.deductionsByShift?.A?.[prod] || state.deductionsByShift?.A?.[baseProd] || {};
      const mapB = state.deductionsByShift?.B?.[prod] || state.deductionsByShift?.B?.[baseProd] || {};
      const dedA = isAClosed ? 0 : state.channels.reduce((s, ch) => s + (mapA[ch] || 0), 0);
      const dedB = isBClosed ? 0 : state.channels.reduce((s, ch) => s + (mapB[ch] || 0), 0);
      return { dedA, dedB };
    }
    if (isHolidayClosed) return { dedA: 0, dedB: 0 };
    const dayDeducts =
      state.deductionsByDay?.[dayIdx] || (dayIdx === 1 ? state.deductions : {}) || {};
    const prodChannels = dayDeducts[prod] || dayDeducts[baseProd] || {};
    const totalDayDed = state.channels.reduce((s, ch) => s + (prodChannels[ch] || 0), 0);
    if (!isAClosed) return { dedA: totalDayDed, dedB: 0 };
    if (!isBClosed) return { dedA: 0, dedB: totalDayDed };
    return { dedA: 0, dedB: 0 };
  };

  // Unified chronological 14-shift stock pipeline (0-A -> 0-B -> 1-A -> 1-B -> ... -> 6-A -> 6-B):
  // Leftover from กะ A automatically flows into กะ B of the same day, and leftover from กะ B flows into กะ A of the next morning.
  const saleDaysMap = useMemo<Record<number, SaleDayInfo>>(() => {
    const runningCum: Record<string, number> = {};
    const fifoQueue: Record<
      string,
      { dayIndex: number; dateLabel: string; shiftCode: ShiftCode; remainingKg: number }[]
    > = {};

    state.products.forEach((p) => {
      runningCum[p] = 0;
      fifoQueue[p] = [];
    });

    const consumeFifo = (
      queue: { dayIndex: number; dateLabel: string; shiftCode: ShiftCode; remainingKg: number }[],
      neededKg: number
    ): StockProvenanceSource[] => {
      let rem = neededKg;
      const used: StockProvenanceSource[] = [];
      while (rem > 0 && queue.length > 0) {
        const head = queue[0];
        const take = Math.min(rem, head.remainingKg);
        if (take > 0) {
          used.push({
            fromDayIndex: head.dayIndex,
            fromDateLabel: head.dateLabel,
            fromShiftCode: head.shiftCode,
            kg: take,
            kind: 'carryover',
          });
          head.remainingKg -= take;
          rem -= take;
        }
        if (head.remainingKg <= 0) {
          queue.shift();
        }
      }
      return used;
    };

    const formatProvenanceNote = (sources: StockProvenanceSource[]): string | undefined => {
      if (sources.length === 0) return undefined;
      return sources
        .map(
          (s) =>
            `ทบจาก ${s.fromDateLabel} กะ ${s.fromShiftCode} (+${s.kg.toLocaleString()} กก.)`
        )
        .join(' · ');
    };

    const buildShiftStockSummary = (
      shift: ShiftDefinition,
      isClosed: boolean,
      sRows: ShiftProductStockRow[]
    ): ShiftStockSummary => {
      const totalSrc = sRows.reduce((s, r) => s + r.sourceKg, 0);
      const totalNetSupply = sRows.reduce((s, r) => s + r.netSupplyKg, 0);
      const totalPrevCarry = sRows.reduce((s, r) => s + r.prevCarryoverKg, 0);
      const totalPulled = sRows.reduce((s, r) => s + r.pulledFromPrevKg, 0);
      const totalDed = sRows.reduce((s, r) => s + r.deductedShareKg, 0);
      const totalRes = sRows.reduce((s, r) => s + r.reservedKg, 0);
      const totalSigned = sRows.reduce((s, r) => s + r.signedRemainingKg, 0);
      return {
        shift,
        isClosed,
        rows: sRows,
        totalSourceKg: totalSrc,
        totalNetSupplyKg: totalNetSupply,
        totalPrevCarryoverKg: totalPrevCarry,
        totalPulledFromPrevKg: totalPulled,
        totalCarryoverKg: totalPrevCarry,
        totalCurrASourceKg: totalSrc,
        totalDeductedShareKg: totalDed,
        totalReservedKg: totalRes,
        totalSignedRemainingKg: totalSigned,
        totalRemainingKg: Math.max(0, totalSigned),
      };
    };

    const rawByDay: Record<
      number,
      {
        dayIndex: number;
        prevDayIndex: number;
        prevBShift: ShiftDefinition;
        currAShift: ShiftDefinition;
        currBShift: ShiftDefinition;
        isPrevBClosed: boolean;
        isCurrAClosed: boolean;
        isCurrBClosed: boolean;
        currAShiftStock: ShiftStockSummary;
        tonightBShiftStock: ShiftStockSummary;
        rows: SaleDayRow[];
        totalReservedBaht: number;
        paidReservedBaht: number;
        unpaidReservedBaht: number;
        reservationsCount: number;
      }
    > = {};

    SALE_DAY_ORDER.forEach((normalized) => {
      const { prevDayIndex, prevBShiftId, currAShiftId, currBShiftId } =
        getSaleDayShiftIds(normalized);
      const prevBShift = SHIFTS_14.find((s) => s.id === prevBShiftId) || SHIFTS_14[1];
      const currAShift = SHIFTS_14.find((s) => s.id === currAShiftId) || SHIFTS_14[2];
      const currBShift = SHIFTS_14.find((s) => s.id === currBShiftId) || SHIFTS_14[3];
      const isPrevBClosed = !!state.closedShifts?.[prevBShiftId];
      const isCurrAClosed = !!state.closedShifts?.[currAShiftId];
      const isCurrBClosed = !!state.closedShifts?.[currBShiftId];
      const currDateLabel = formatSaleDayDate(state.weekStartDate, normalized);

      const activeMorningRes = state.reservations.filter(
        (r) =>
          r.status !== 'ยกเลิก' &&
          (r.shiftId === currAShiftId || (!r.shiftId && normalized === 1 && r.shiftCode !== 'B'))
      );
      const activeTonightBRes = state.reservations.filter(
        (r) =>
          r.status !== 'ยกเลิก' &&
          (r.shiftId === currBShiftId || (!r.shiftId && normalized === 1 && r.shiftCode === 'B'))
      );
      const activeCalendarDayRes = [...activeMorningRes, ...activeTonightBRes];

      const currARows: ShiftProductStockRow[] = [];
      const tonightBRows: ShiftProductStockRow[] = [];

      const rows: SaleDayRow[] = state.products.map((prod) => {
        const baseProd = normalizeProductBaseName(prod);
        const prodAKg = isCurrAClosed
          ? 0
          : state.shiftProduction[currAShiftId]?.[prod] ??
            state.shiftProduction[currAShiftId]?.[baseProd] ??
            0;
        const prodBKg = isCurrBClosed
          ? 0
          : state.shiftProduction[currBShiftId]?.[prod] ??
            state.shiftProduction[currBShiftId]?.[baseProd] ??
            0;

        const { dedA, dedB } = getDayProductShiftDeductions(
          normalized,
          prod,
          isCurrAClosed,
          isCurrBClosed
        );

        const netSupplyA = prodAKg - dedA;
        const netSupplyB = prodBKg - dedB;

        const reservedAKg = activeMorningRes
          .filter((r) => normalizeProductBaseName(r.product) === baseProd)
          .reduce((s, r) => s + r.kg, 0);
        const reservedBKg = activeTonightBRes
          .filter((r) => normalizeProductBaseName(r.product) === baseProd)
          .reduce((s, r) => s + r.kg, 0);

        // Step 1: กะ A เช้า receives cumulative leftover from previous chronological shift (yesterday's กะ B)
        const prevCarryA = runningCum[prod] || 0;
        const dailyNetA = netSupplyA - reservedAKg;
        const cumRemainingA = prevCarryA + dailyNetA;
        const pulledFromPrevA =
          prevCarryA > 0 && dailyNetA < 0 ? Math.min(prevCarryA, -dailyNetA) : 0;

        const pulledSourcesA =
          pulledFromPrevA > 0 ? consumeFifo(fifoQueue[prod], pulledFromPrevA) : [];
        if (dailyNetA > 0 && cumRemainingA > 0) {
          const addedKg = prevCarryA < 0 ? Math.min(dailyNetA, cumRemainingA) : dailyNetA;
          if (addedKg > 0) {
            fifoQueue[prod].push({
              dayIndex: normalized,
              dateLabel: currDateLabel,
              shiftCode: 'A',
              remainingKg: addedKg,
            });
          }
        }
        runningCum[prod] = cumRemainingA;

        // Step 2: กะ B ค่ำ receives cumulative leftover directly from today's กะ A
        const prevCarryB = runningCum[prod] || 0;
        const dailyNetB = netSupplyB - reservedBKg;
        const cumRemainingB = prevCarryB + dailyNetB;
        const pulledFromPrevB =
          prevCarryB > 0 && dailyNetB < 0 ? Math.min(prevCarryB, -dailyNetB) : 0;

        const pulledSourcesB =
          pulledFromPrevB > 0 ? consumeFifo(fifoQueue[prod], pulledFromPrevB) : [];
        if (dailyNetB > 0 && cumRemainingB > 0) {
          const addedKg = prevCarryB < 0 ? Math.min(dailyNetB, cumRemainingB) : dailyNetB;
          if (addedKg > 0) {
            fifoQueue[prod].push({
              dayIndex: normalized,
              dateLabel: currDateLabel,
              shiftCode: 'B',
              remainingKg: addedKg,
            });
          }
        }
        runningCum[prod] = cumRemainingB;

        currARows.push({
          product: prod,
          sourceKg: prodAKg,
          netSupplyKg: netSupplyA,
          prevCarryoverKg: prevCarryA,
          dailyNetKg: dailyNetA,
          pulledFromPrevKg: pulledFromPrevA,
          carryoverFromPrevNightKg: prevCarryA,
          currASourceKg: prodAKg,
          deductedShareKg: dedA,
          reservedKg: reservedAKg,
          signedRemainingKg: cumRemainingA,
          remainingKg: Math.max(0, cumRemainingA),
          pulledSources: pulledSourcesA,
          provenanceNote: formatProvenanceNote(pulledSourcesA),
        });

        tonightBRows.push({
          product: prod,
          sourceKg: prodBKg,
          netSupplyKg: netSupplyB,
          prevCarryoverKg: prevCarryB,
          dailyNetKg: dailyNetB,
          pulledFromPrevKg: pulledFromPrevB,
          carryoverFromPrevNightKg: prevCarryB,
          deductedShareKg: dedB,
          reservedKg: reservedBKg,
          signedRemainingKg: cumRemainingB,
          remainingKg: Math.max(0, cumRemainingB),
          pulledSources: pulledSourcesB,
          provenanceNote: formatProvenanceNote(pulledSourcesB),
        });

        const dayMatchingRes = activeCalendarDayRes.filter(
          (r) => normalizeProductBaseName(r.product) === baseProd
        );
        const reservedBaht = Math.round(
          dayMatchingRes.reduce((s, r) => s + (r.useAnnouncedPrice ? 0 : r.kg * r.price), 0)
        );
        // End-of-day cumulative balance is กะ B's ending balance (since กะ A already flowed into กะ B)
        const combinedCumSigned = cumRemainingB;

        return {
          product: prod,
          sourceKg: prodAKg + prodBKg,
          netSupplyKg: netSupplyA + netSupplyB,
          prevCarryoverKg: prevCarryA,
          dailyNetKg: dailyNetA + dailyNetB,
          pulledFromPrevKg: pulledFromPrevA + pulledFromPrevB,
          prevBSourceKg: prodBKg,
          prevBReservedKg: reservedBKg,
          carryoverFromPrevNightKg: prevCarryA,
          currASourceKg: prodAKg,
          currANetSupplyKg: netSupplyA,
          currACumulativeKg: cumRemainingA,
          currBSourceKg: prodBKg,
          currBNetSupplyKg: netSupplyB,
          currBCumulativeKg: cumRemainingB,
          deductedKg: dedA + dedB,
          reservedKg: reservedAKg + reservedBKg,
          currAReservedKg: reservedAKg,
          currBReservedKg: reservedBKg,
          reservedBaht,
          announcedPrice: state.announcedPrices[prod] || state.announcedPrices[baseProd] || 60,
          remainingKg: Math.max(0, combinedCumSigned),
          signedRemainingKg: combinedCumSigned,
        };
      });

      const currAShiftStock = buildShiftStockSummary(currAShift, isCurrAClosed, currARows);
      const tonightBShiftStock = buildShiftStockSummary(currBShift, isCurrBClosed, tonightBRows);

      const totalReservedBaht = Math.round(
        activeCalendarDayRes.reduce((s, r) => s + (r.useAnnouncedPrice ? 0 : r.kg * r.price), 0)
      );
      const paidReservedBaht = Math.round(
        activeCalendarDayRes
          .filter((r) => !!r.paid)
          .reduce((s, r) => s + (r.useAnnouncedPrice ? 0 : r.kg * r.price), 0)
      );
      const unpaidReservedBaht = Math.max(0, totalReservedBaht - paidReservedBaht);

      rawByDay[normalized] = {
        dayIndex: normalized,
        prevDayIndex,
        prevBShift,
        currAShift,
        currBShift,
        isPrevBClosed,
        isCurrAClosed,
        isCurrBClosed,
        currAShiftStock,
        tonightBShiftStock,
        rows,
        totalReservedBaht,
        paidReservedBaht,
        unpaidReservedBaht,
        reservationsCount: activeCalendarDayRes.length,
      };
    });

    const finalized: Record<number, SaleDayInfo> = {};
    SALE_DAY_ORDER.forEach((d) => {
      const cur = rawByDay[d];
      const prev = rawByDay[cur.prevDayIndex];
      const prevBShiftStock = prev.tonightBShiftStock;
      const totalSourceKg = cur.rows.reduce((s, r) => s + r.sourceKg, 0);
      const totalDeductedKg = cur.rows.reduce((s, r) => s + r.deductedKg, 0);
      const totalReservedKg = cur.rows.reduce((s, r) => s + r.reservedKg, 0);
      const totalSignedRemainingKg = cur.rows.reduce((s, r) => s + r.signedRemainingKg, 0);

      finalized[d] = {
        dayIndex: d,
        prevDayIndex: cur.prevDayIndex,
        prevBShift: cur.prevBShift,
        currAShift: cur.currAShift,
        currBShift: cur.currBShift,
        isPrevBClosed: cur.isPrevBClosed,
        isCurrAClosed: cur.isCurrAClosed,
        isCurrBClosed: cur.isCurrBClosed,
        isSaleDayClosed:
          (cur.isCurrAClosed && cur.isCurrBClosed) ||
          (cur.isCurrAClosed && (d === 0 || cur.isPrevBClosed)),
        prevBShiftStock,
        currAShiftStock: cur.currAShiftStock,
        morningPoolStock: cur.currAShiftStock,
        tonightBShiftStock: cur.tonightBShiftStock,
        rows: cur.rows,
        totalSourceKg,
        totalDeductedKg,
        totalReservedKg,
        totalRemainingKg: Math.max(0, totalSignedRemainingKg),
        totalSignedRemainingKg,
        totalReservedBaht: cur.totalReservedBaht,
        paidReservedBaht: cur.paidReservedBaht,
        unpaidReservedBaht: cur.unpaidReservedBaht,
        reservationsCount: cur.reservationsCount,
        hasDeficit:
          cur.currAShiftStock.rows.some((r) => r.signedRemainingKg < 0) ||
          cur.tonightBShiftStock.rows.some((r) => r.signedRemainingKg < 0),
      };
    });

    return finalized;
  }, [
    state.weekStartDate,
    state.products,
    state.channels,
    state.closedShifts,
    state.shiftProduction,
    state.deductionMode,
    state.deductions,
    state.deductionsByDay,
    state.deductionsByShift,
    state.reservations,
    state.announcedPrices,
    state.auditLogs,
  ]);

  const getSaleDayInfo = (dayIndex: number): SaleDayInfo => {
    const normalized = ((Math.round(dayIndex) % 7) + 7) % 7;
    return saleDaysMap[normalized];
  };

  const setDeductMode = (mode: 'day' | 'shift') => {
    setState((prev) => {
      const nextDraft: AppState = { ...prev, deductionMode: mode };
      const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
      void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
      return {
        ...nextDraft,
        weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
      };
    });
  };

  const updateDeduction = (
    product: string,
    channel: string,
    kg: number,
    shift?: ShiftCode,
    dayIndex = 1
  ) => {
    const cleanKg = Math.max(0, Math.round(kg || 0));
    setState((prev) => {
      const currentDayMap = prev.deductionsByDay?.[dayIndex] || {};
      if (dayIndex === 1 && prev.deductionMode === 'shift' && shift) {
        const nextByShift = {
          ...prev.deductionsByShift,
          [shift]: {
            ...prev.deductionsByShift[shift],
            [product]: {
              ...(prev.deductionsByShift[shift][product] || {}),
              [channel]: cleanKg,
            },
          },
        };
        const sumChannel =
          (nextByShift.A[product]?.[channel] || 0) + (nextByShift.B[product]?.[channel] || 0);
        const nextDayProduct = {
          ...(currentDayMap[product] || prev.deductions[product] || {}),
          [channel]: sumChannel,
        };
        const nextDeducts = { ...prev.deductions, [product]: nextDayProduct };
        const nextDedByDay = {
          ...(prev.deductionsByDay || {}),
          [dayIndex]: { ...currentDayMap, [product]: nextDayProduct },
        };
        const nextDraft: AppState = {
          ...prev,
          deductionsByShift: nextByShift,
          deductions: nextDeducts,
          deductionsByDay: nextDedByDay,
        };
        const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
        void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
        return {
          ...nextDraft,
          weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
        };
      }

      const baseDayProd =
        currentDayMap[product] || (dayIndex === 1 ? prev.deductions[product] : {}) || {};
      const nextDayProd = { ...baseDayProd, [channel]: cleanKg };
      const nextDeducts =
        dayIndex === 1 ? { ...prev.deductions, [product]: nextDayProd } : prev.deductions;
      const nextDedByDay = {
        ...(prev.deductionsByDay || {}),
        [dayIndex]: { ...currentDayMap, [product]: nextDayProd },
      };
      const nextDraft: AppState = {
        ...prev,
        deductions: nextDeducts,
        deductionsByDay: nextDedByDay,
      };
      const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
      void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
      return {
        ...nextDraft,
        weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
      };
    });
  };

  const updateAnnouncedPrice = (product: string, price: number) => {
    setState((prev) => {
      const nextPrices = {
        ...prev.announcedPrices,
        [product]: Math.max(0, Math.round(price || 0)),
      };
      const nextDraft: AppState = { ...prev, announcedPrices: nextPrices };
      const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
      void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
      void syncWorkspacePatch({ announcedPrices: nextPrices });
      return {
        ...nextDraft,
        weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
      };
    });
  };

  const updateSpecialPriceNote = (note: string) => {
    const cleanNote = note.slice(0, 300);
    setState((prev) => {
      const nextDraft: AppState = { ...prev, specialPriceNote: cleanNote };
      const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
      void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
      return {
        ...nextDraft,
        weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
      };
    });
  };

  const addReservation = (item: Omit<ReservationItem, 'id' | 'createdAt' | 'status'>) => {
    const nowTime = formatNowTime();
    const activeWeek = stateRef.current.weekStartDate;
    const isAnnounced = !!item.useAnnouncedPrice;
    const cleanPrice = isAnnounced ? 0 : Math.max(0, Math.round(item.price || 0));
    const newItem: ReservationItem = {
      ...item,
      price: cleanPrice,
      ...(isAnnounced ? { useAnnouncedPrice: true } : { useAnnouncedPrice: false }),
      id: makeDocId('res'),
      status: 'จอง',
      paid: !!item.paid,
      paidAt: item.paid ? nowTime : undefined,
      createdAt: nowTime,
      weekStartDate: item.weekStartDate || activeWeek,
    };
    const priceDesc = isAnnounced ? 'ราคาตามประกาศ' : `@${cleanPrice} บ.`;
    const logEntry = {
      id: makeDocId('log'),
      time: nowTime,
      message: `${item.customer} จอง ${item.product} ${item.kg} กก. (${item.shiftLabel} ${priceDesc})`,
    };
    applyReservationsMutation(
      (prevAll) => [newItem, ...prevAll],
      (prev) => ({ auditLogs: [logEntry, ...prev.auditLogs] })
    );
    if (user && workspaceId && workspaceOwnerId) {
      const resPath = `workspaces/${workspaceId}/reservations`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      batch.set(doc(db, resPath, newItem.id), {
        ...buildReservationDocPayload(newItem, workspaceOwnerId),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, logPath, logEntry.id), {
        ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, resPath));
    }
    showToast('จองสำเร็จ');
  };

  const addMultiItemReservations = ({
    customer,
    shiftId,
    shiftLabel,
    shiftCode,
    items,
    paid = false,
  }: {
    customer: string;
    shiftId: string;
    shiftLabel: string;
    shiftCode: ShiftCode;
    items: { product: string; kg: number; price: number; useAnnouncedPrice?: boolean }[];
    paid?: boolean;
  }) => {
    const cleanItems = items.filter((it) => it.kg > 0);
    if (cleanItems.length === 0) return;
    const nowTime = formatNowTime();
    const activeWeek = stateRef.current.weekStartDate;
    const newItems: ReservationItem[] = cleanItems.map((it) => ({
      id: makeDocId('res'),
      customer,
      shiftId,
      shiftLabel,
      shiftCode,
      product: it.product,
      kg: Math.round(it.kg),
      price: it.useAnnouncedPrice ? 0 : Math.max(0, Math.round(it.price || 0)),
      useAnnouncedPrice: !!it.useAnnouncedPrice,
      status: 'จอง',
      paid,
      paidAt: paid ? nowTime : undefined,
      createdAt: nowTime,
      weekStartDate: activeWeek,
    }));
    const summaryDesc = newItems.map((i) => `${i.product} ${i.kg}`).join(' + ');
    const logEntry = {
      id: makeDocId('log'),
      time: nowTime,
      message: `${customer} จอง ${summaryDesc} กก. (${shiftLabel})`,
    };

    applyReservationsMutation(
      (prevAll) => [...newItems, ...prevAll],
      (prev) => ({ auditLogs: [logEntry, ...prev.auditLogs] })
    );

    if (user && workspaceId && workspaceOwnerId) {
      const resPath = `workspaces/${workspaceId}/reservations`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      newItems.forEach((item) => {
        batch.set(doc(db, resPath, item.id), {
          ...buildReservationDocPayload(item, workspaceOwnerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      batch.set(doc(db, logPath, logEntry.id), {
        ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, resPath));
    }
    showToast(`บันทึกการจอง ${newItems.length} รายการแล้ว`);
  };

  const addMultiShiftReservation = ({
    customer,
    product,
    price,
    useAnnouncedPrice = false,
    paid = false,
    legs,
    note,
  }: {
    customer: string;
    product: string;
    price: number;
    useAnnouncedPrice?: boolean;
    paid?: boolean;
    legs: { shiftId: string; kg: number }[];
    note?: string;
  }) => {
    const cleanLegs = legs
      .map((l) => ({ shiftId: l.shiftId, kg: Math.round(Number(l.kg) || 0) }))
      .filter((l) => l.kg > 0 && !state.closedShifts?.[l.shiftId]);
    if (cleanLegs.length === 0) {
      showToast('ไม่มีรอบที่เปิดขายสำหรับบันทึกยอด');
      return;
    }

    const nowTime = formatNowTime();
    const activeWeek = stateRef.current.weekStartDate;
    const cleanCustomer = customer.trim() || 'ลูกค้าใหม่';
    const cleanPrice = useAnnouncedPrice ? 0 : Math.max(0, Math.round(price || 0));

    const newItems: ReservationItem[] = cleanLegs.map((leg) => {
      const shiftDef = SHIFTS_14.find((s) => s.id === leg.shiftId) || SHIFTS_14[0];
      return {
        id: makeDocId('res'),
        customer: cleanCustomer,
        shiftId: shiftDef.id,
        shiftLabel: shiftDef.shortLabel,
        shiftCode: shiftDef.shift,
        product,
        kg: leg.kg,
        price: cleanPrice,
        useAnnouncedPrice: !!useAnnouncedPrice,
        status: 'จอง',
        paid,
        paidAt: paid ? nowTime : undefined,
        ...(note ? { changedNote: note.slice(0, 240) } : {}),
        createdAt: nowTime,
        weekStartDate: activeWeek,
      };
    });

    const totalKg = newItems.reduce((s, i) => s + i.kg, 0);
    const legSummary = newItems
      .map((i) =>
        `${formatCustomerPickupLabel(i.shiftId, i.shiftCode, i.shiftLabel, state.weekStartDate)} ${i.kg.toLocaleString()} กก.`
      )
      .join(' + ');

    const logEntry = {
      id: makeDocId('log'),
      time: nowTime,
      message: `${cleanCustomer} แบ่งจอง ${product} รวม ${totalKg.toLocaleString()} กก. (${legSummary})`,
    };

    applyReservationsMutation(
      (prevAll) => [...newItems, ...prevAll],
      (prev) => ({ auditLogs: [logEntry, ...prev.auditLogs] })
    );

    if (user && workspaceId && workspaceOwnerId) {
      const resPath = `workspaces/${workspaceId}/reservations`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      newItems.forEach((item) => {
        batch.set(doc(db, resPath, item.id), {
          ...buildReservationDocPayload(item, workspaceOwnerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      batch.set(doc(db, logPath, logEntry.id), {
        ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, resPath));
    }

    showToast(`บันทึกแบ่งส่ง ${newItems.length} รอบ รวม ${totalKg.toLocaleString()} กก. แล้ว`);
  };

  const moveOrSplitReservation = (
    reservationId: string,
    legs: { shiftId: string; kg: number }[],
    reasonLabel?: string
  ): boolean => {
    const target = state.reservations.find((r) => r.id === reservationId);
    if (!target || target.status === 'ยกเลิก') return false;

    const cleanLegs = legs
      .map((l) => ({ shiftId: l.shiftId, kg: Math.round(Number(l.kg) || 0) }))
      .filter((l) => l.kg > 0 && !state.closedShifts?.[l.shiftId]);

    if (cleanLegs.length === 0) {
      showToast('ไม่สามารถย้ายไปรอบที่ปิดวันหยุดได้');
      return false;
    }

    const nowTime = formatNowTime();
    const targetWeek = target.weekStartDate || state.weekStartDate;
    const firstLeg = cleanLegs[0];
    const firstShift = SHIFTS_14.find((s) => s.id === firstLeg.shiftId) || SHIFTS_14[0];
    const oldPickup = formatCustomerPickupLabel(
      target.shiftId,
      target.shiftCode,
      target.shiftLabel,
      state.weekStartDate
    );

    const legDesc = cleanLegs
      .map((l) => {
        const sDef = SHIFTS_14.find((s) => s.id === l.shiftId);
        const lbl = formatCustomerPickupLabel(
          l.shiftId,
          sDef?.shift || 'B',
          sDef?.shortLabel || l.shiftId,
          state.weekStartDate
        );
        return `${lbl} ${l.kg.toLocaleString()} กก.`;
      })
      .join(' + ');

    const note =
      reasonLabel ||
      (cleanLegs.length === 1
        ? `โยกรอบรับจาก ${oldPickup} → ${legDesc}`
        : `แบ่งรับจาก ${oldPickup} (${target.kg.toLocaleString()} กก.) → ${legDesc}`);

    const replacementPrimaryId = makeDocId('res');
    const updatedPrimary: ReservationItem = {
      ...target,
      id: replacementPrimaryId,
      shiftId: firstShift.id,
      shiftCode: firstShift.shift,
      shiftLabel: firstShift.shortLabel,
      kg: firstLeg.kg,
      status: 'จอง',
      changedNote: note.slice(0, 240),
      weekStartDate: targetWeek,
    };

    const extraItems: ReservationItem[] = cleanLegs.slice(1).map((leg) => {
      const sDef = SHIFTS_14.find((s) => s.id === leg.shiftId) || SHIFTS_14[0];
      return {
        id: makeDocId('res'),
        customer: target.customer,
        shiftId: sDef.id,
        shiftLabel: sDef.shortLabel,
        shiftCode: sDef.shift,
        product: target.product,
        kg: leg.kg,
        price: target.price,
        ...(typeof target.useAnnouncedPrice === 'boolean'
          ? { useAnnouncedPrice: target.useAnnouncedPrice }
          : {}),
        status: 'จอง',
        paid: target.paid,
        paidAt: target.paidAt,
        changedNote: note.slice(0, 240),
        createdAt: nowTime,
        weekStartDate: targetWeek,
      };
    });

    const logEntry = {
      id: makeDocId('log'),
      time: nowTime,
      message: `${target.customer} (${target.product}): ${note}`,
    };

    applyReservationsMutation(
      (prevAll) => [
        ...extraItems,
        ...prevAll.map((r) => (r.id === reservationId ? updatedPrimary : r)),
      ],
      (prev) => ({
        customerConfirmState:
          prev.customerConfirmState.customerName === target.customer
            ? {
                ...prev.customerConfirmState,
                hasUnreadChange: true,
                changeMessage: note,
              }
            : prev.customerConfirmState,
        auditLogs: [logEntry, ...prev.auditLogs],
      })
    );

    if (user && workspaceId && workspaceOwnerId) {
      const resPath = `workspaces/${workspaceId}/reservations`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      batch.delete(doc(db, resPath, reservationId));
      batch.set(doc(db, resPath, updatedPrimary.id), {
        ...buildReservationDocPayload(updatedPrimary, workspaceOwnerId),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      extraItems.forEach((item) => {
        batch.set(doc(db, resPath, item.id), {
          ...buildReservationDocPayload(item, workspaceOwnerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      batch.set(doc(db, logPath, logEntry.id), {
        ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, resPath));
    }

    showToast(
      cleanLegs.length === 1
        ? `โยกรอบรับของ ${target.customer} เรียบร้อยแล้ว`
        : `แบ่งส่ง ${target.customer} เป็น ${cleanLegs.length} รอบเรียบร้อยแล้ว`
    );
    return true;
  };

  const rebalanceSaleDayToActiveShift = (dayIndex: number, targetShiftId: string): number => {
    const info = getSaleDayInfo(dayIndex);
    const targetShift = SHIFTS_14.find((s) => s.id === targetShiftId);
    if (!targetShift || state.closedShifts?.[targetShift.id]) {
      showToast('รอบปลายทางปิดวันหยุดอยู่');
      return 0;
    }
    const otherShiftId =
      targetShift.id === info.prevBShift.id ? info.currAShift.id : info.prevBShift.id;
    const toMove = state.reservations.filter(
      (r) =>
        r.status !== 'ยกเลิก' &&
        (r.shiftId === otherShiftId || (!r.shiftId && info.dayIndex === 1 && targetShift.id === info.currAShift.id))
    );
    if (toMove.length === 0) return 0;

    const nowTime = formatNowTime();
    const targetPickup = formatCustomerPickupLabel(
      targetShift.id,
      targetShift.shift,
      targetShift.shortLabel,
      state.weekStartDate
    );

    const replacements = new Map<string, ReservationItem>();
    toMove.forEach((orig) => {
      const preservedWait = orig.shiftLabel?.includes('รอรับค่ำ') ? ' • รอรับค่ำ (20:00–04:00)' : '';
      const nextLabel = `${targetShift.shortLabel}${preservedWait}`.slice(0, 60);
      replacements.set(orig.id, {
        ...orig,
        id: makeDocId('res'),
        shiftId: targetShift.id,
        shiftCode: targetShift.shift,
        shiftLabel: nextLabel,
        changedNote: `ตัดจากสต็อก ${targetPickup} (วันเดียวกัน)`.slice(0, 240),
        weekStartDate: orig.weekStartDate || state.weekStartDate,
      });
    });

    const movedKg = toMove.reduce((s, r) => s + r.kg, 0);
    const logEntry = {
      id: makeDocId('log'),
      time: nowTime,
      message: `ปรับยอดจองวัน${DAYS_FULL[info.dayIndex]} ${toMove.length} รายการ (${movedKg.toLocaleString()} กก.) มาตัดจาก ${targetShift.shortLabel}`,
    };

    applyReservationsMutation(
      (prevAll) => prevAll.map((r) => replacements.get(r.id) || r),
      (prev) => ({ auditLogs: [logEntry, ...prev.auditLogs] })
    );

    if (user && workspaceId && workspaceOwnerId) {
      const resPath = `workspaces/${workspaceId}/reservations`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      toMove.forEach((orig) => {
        const rep = replacements.get(orig.id);
        if (!rep) return;
        batch.delete(doc(db, resPath, orig.id));
        batch.set(doc(db, resPath, rep.id), {
          ...buildReservationDocPayload(rep, workspaceOwnerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      batch.set(doc(db, logPath, logEntry.id), {
        ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, resPath));
    }

    showToast(`ย้าย ${toMove.length} รายการ (${movedKg.toLocaleString()} กก.) มาตัดสต็อก ${targetShift.shortLabel} แล้ว`);
    return toMove.length;
  };

  const updateReservationDetails = (
    id: string,
    kg: number,
    price: number,
    opts?: {
      customer?: string;
      product?: string;
      shiftId?: string;
      paid?: boolean;
      useAnnouncedPrice?: boolean;
    }
  ): boolean => {
    const cleanKg = Math.max(1, Math.round(kg || 0));
    const target = state.reservations.find((r) => r.id === id);
    if (!target) return false;
    const nextUseAnnounced =
      opts?.useAnnouncedPrice !== undefined ? opts.useAnnouncedPrice : !!target.useAnnouncedPrice;
    const cleanPrice = nextUseAnnounced ? 0 : Math.max(0, Math.round(price || 0));

    const cleanCustomer =
      opts?.customer !== undefined && opts.customer.trim()
        ? opts.customer.trim()
        : target.customer;
    const cleanProduct =
      opts?.product && state.products.includes(opts.product)
        ? opts.product
        : target.product;

    const desiredShiftId = opts?.shiftId || target.shiftId || '1-A';
    const targetShiftDef = SHIFTS_14.find((s) => s.id === desiredShiftId) || SHIFTS_14[0];
    if (opts?.shiftId && opts.shiftId !== target.shiftId && state.closedShifts?.[targetShiftDef.id]) {
      showToast('รอบที่เลือกปิดวันหยุดอยู่ กรุณาเลือกรอบที่เปิดขาย');
      return false;
    }

    const nextPaid = opts?.paid !== undefined ? opts.paid : !!target.paid;
    const nowTime = formatNowTime();
    const nextPaidAt = nextPaid ? target.paidAt || nowTime : undefined;
    const nextStatus: ReservationStatus = target.status === 'คอนเฟิร์ม' ? 'จอง' : target.status;

    const structuralChanged =
      cleanCustomer !== target.customer ||
      cleanProduct !== target.product ||
      targetShiftDef.id !== (target.shiftId || '') ||
      targetShiftDef.shift !== target.shiftCode;

    const useAnnouncedChanged = nextUseAnnounced !== !!target.useAnnouncedPrice;

    const scalarChanged =
      cleanKg !== target.kg ||
      cleanPrice !== target.price ||
      useAnnouncedChanged ||
      nextStatus !== target.status;

    const paidChanged = nextPaid !== !!target.paid;

    const oldPickupLabel = formatCustomerPickupLabel(
      target.shiftId,
      target.shiftCode,
      target.shiftLabel,
      state.weekStartDate
    );
    const newPickupLabel = formatCustomerPickupLabel(
      targetShiftDef.id,
      targetShiftDef.shift,
      targetShiftDef.shortLabel,
      state.weekStartDate
    );
    const oldPriceLabel = target.useAnnouncedPrice ? 'ราคาตามประกาศ' : `@${target.price} บ.`;
    const newPriceLabel = nextUseAnnounced ? 'ราคาตามประกาศ' : `@${cleanPrice} บ.`;

    const note = structuralChanged
      ? `แก้ไขรายการ: ${cleanCustomer} • ${cleanProduct} (${oldPickupLabel} ${target.kg} กก. → ${newPickupLabel} ${cleanKg} กก. ${newPriceLabel})`
      : `แก้ไข${cleanProduct} จาก ${target.kg} กก. (${oldPriceLabel}) → ${cleanKg} กก. (${newPriceLabel})`;

    const logEntry = {
      id: makeDocId('log'),
      time: nowTime,
      message: `${cleanCustomer}: ${note}`,
    };

    if (structuralChanged) {
      const replacementId = makeDocId('res');
      const updatedItem: ReservationItem = {
        ...target,
        id: replacementId,
        customer: cleanCustomer,
        product: cleanProduct,
        shiftId: targetShiftDef.id,
        shiftCode: targetShiftDef.shift,
        shiftLabel: targetShiftDef.shortLabel,
        kg: cleanKg,
        price: cleanPrice,
        useAnnouncedPrice: nextUseAnnounced,
        paid: nextPaid,
        paidAt: nextPaidAt,
        status: nextStatus,
        changedNote: note.slice(0, 240),
        weekStartDate: target.weekStartDate || state.weekStartDate,
      };

      applyReservationsMutation(
        (prevAll) => prevAll.map((r) => (r.id === id ? updatedItem : r)),
        (prev) => ({
          customerConfirmState:
            prev.customerConfirmState.customerName === target.customer ||
            prev.customerConfirmState.customerName === cleanCustomer
              ? {
                  ...prev.customerConfirmState,
                  hasUnreadChange: true,
                  changeMessage: note,
                }
              : prev.customerConfirmState,
          auditLogs: [logEntry, ...prev.auditLogs],
        })
      );

      if (user && workspaceId && workspaceOwnerId) {
        const resPath = `workspaces/${workspaceId}/reservations`;
        const logPath = `workspaces/${workspaceId}/auditLogs`;
        const batch = writeBatch(db);
        batch.delete(doc(db, resPath, id));
        batch.set(doc(db, resPath, updatedItem.id), {
          ...buildReservationDocPayload(updatedItem, workspaceOwnerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, logPath, logEntry.id), {
          ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
          createdAt: serverTimestamp(),
        });
        void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, resPath));
      }
      showToast('บันทึกการแก้ไขยอดจองแล้ว');
      return true;
    }

    applyReservationsMutation(
      (prevAll) =>
        prevAll.map((r) =>
          r.id === id
            ? {
                ...r,
                kg: cleanKg,
                price: cleanPrice,
                useAnnouncedPrice: nextUseAnnounced,
                paid: nextPaid,
                paidAt: nextPaidAt,
                changedNote: scalarChanged ? note : r.changedNote,
                status: nextStatus,
              }
            : r
        ),
      (prev) => ({
        customerConfirmState:
          prev.customerConfirmState.customerName === target.customer
            ? {
                ...prev.customerConfirmState,
                hasUnreadChange: true,
                changeMessage: note,
              }
            : prev.customerConfirmState,
        auditLogs: [logEntry, ...prev.auditLogs],
      })
    );

    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/reservations/${id}`;
      if (scalarChanged) {
        void updateDoc(doc(db, docPath), {
          kg: cleanKg,
          price: cleanPrice,
          useAnnouncedPrice: nextUseAnnounced,
          changedNote: note.slice(0, 240),
          status: nextStatus,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
      }
      if (paidChanged) {
        void updateDoc(doc(db, docPath), {
          paid: nextPaid,
          paidAt: nextPaidAt || '',
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
      }
      void writeAuditLogCloud(logEntry);
    }
    showToast('แก้ไขยอดจองแล้ว');
    return true;
  };

  const toggleReservationPaid = (id: string) => {
    const target = state.reservations.find((r) => r.id === id);
    if (!target) return;
    const nextPaid = !target.paid;
    const nextPaidAt = nextPaid ? formatNowTime() : '';
    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: nextPaid
        ? `รับเงินแล้ว: ${target.customer} (${target.product} ${target.kg} กก.)`
        : `ยกเลิกสถานะจ่ายเงิน: ${target.customer} (${target.product})`,
    };

    applyReservationsMutation(
      (prevAll) =>
        prevAll.map((r) =>
          r.id === id ? { ...r, paid: nextPaid, paidAt: nextPaidAt || undefined } : r
        ),
      (prev) => ({ auditLogs: [logEntry, ...prev.auditLogs] })
    );

    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/reservations/${id}`;
      void updateDoc(doc(db, docPath), {
        paid: nextPaid,
        paidAt: nextPaidAt,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
      void writeAuditLogCloud(logEntry);
    }
    showToast(nextPaid ? 'บันทึกการรับเงินแล้ว' : 'เปลี่ยนเป็นยังไม่ชำระ');
  };

  const computeWeeklyDistribution = (
    product: string,
    rawTotalKg: number,
    strategy: WeeklyAllocationStrategy
  ): Record<string, number> => {
    const totalKg = Math.max(0, Math.round(rawTotalKg || 0));
    const result: Record<string, number> = {};
    SHIFTS_14.forEach((s) => {
      result[s.id] = 0;
    });
    if (totalKg <= 0) return result;

    const openShifts = SHIFTS_14.filter((s) => !state.closedShifts?.[s.id]);
    if (openShifts.length === 0) return result;

    if (strategy === 'even-14' || strategy === 'even-A' || strategy === 'even-B') {
      const targetShifts =
        strategy === 'even-A'
          ? openShifts.filter((s) => s.shift === 'A')
          : strategy === 'even-B'
            ? openShifts.filter((s) => s.shift === 'B')
            : openShifts;
      if (targetShifts.length === 0) return result;
      const base = Math.floor(totalKg / targetShifts.length);
      let rem = totalKg - base * targetShifts.length;
      targetShifts.forEach((s) => {
        result[s.id] = base + (rem > 0 ? 1 : 0);
        if (rem > 0) rem -= 1;
      });
      return result;
    }

    const baseProd = normalizeProductBaseName(product);
    const availablePerShift: Record<string, number> = {};
    let totalAvail = 0;

    openShifts.forEach((s) => {
      const prodKg =
        state.shiftProduction[s.id]?.[product] ?? state.shiftProduction[s.id]?.[baseProd] ?? 0;

      const alreadyReserved = state.reservations
        .filter(
          (r) =>
            r.status !== 'ยกเลิก' &&
            r.shiftId === s.id &&
            normalizeProductBaseName(r.product) === baseProd
        )
        .reduce((acc, r) => acc + r.kg, 0);

      const isAClosed = !!state.closedShifts?.[`${s.dayIndex}-A`];
      const isBClosed = !!state.closedShifts?.[`${s.dayIndex}-B`];
      const { dedA, dedB } = getDayProductShiftDeductions(
        s.dayIndex,
        product,
        isAClosed,
        isBClosed
      );
      const shiftDedKg = s.shift === 'A' ? dedA : dedB;
      const avail = Math.max(0, prodKg - shiftDedKg - alreadyReserved);

      availablePerShift[s.id] = avail;
      totalAvail += avail;
    });

    if (totalAvail > 0) {
      const toFillFromCapacity = Math.min(totalKg, totalAvail);
      let allocated = 0;
      openShifts.forEach((s) => {
        const share = Math.floor((toFillFromCapacity * availablePerShift[s.id]) / totalAvail);
        result[s.id] = share;
        allocated += share;
      });
      let capRem = toFillFromCapacity - allocated;
      for (const s of openShifts) {
        if (capRem <= 0) break;
        if (result[s.id] < availablePerShift[s.id]) {
          result[s.id] += 1;
          capRem -= 1;
        }
      }
      const overflow = totalKg - toFillFromCapacity;
      if (overflow > 0) {
        const extraBase = Math.floor(overflow / openShifts.length);
        let extraRem = overflow - extraBase * openShifts.length;
        openShifts.forEach((s) => {
          result[s.id] += extraBase + (extraRem > 0 ? 1 : 0);
          if (extraRem > 0) extraRem -= 1;
        });
      }
      return result;
    }

    const base = Math.floor(totalKg / openShifts.length);
    let rem = totalKg - base * openShifts.length;
    openShifts.forEach((s) => {
      result[s.id] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
    });
    return result;
  };

  const addWeeklyBulkReservation = ({
    customer,
    product,
    price,
    useAnnouncedPrice = false,
    allocations,
    batchLabel,
  }: {
    customer: string;
    product: string;
    price: number;
    useAnnouncedPrice?: boolean;
    allocations: Record<string, number>;
    batchLabel: string;
  }) => {
    const batchId = makeDocId('batch');
    const createdAt = formatNowTime();
    const activeWeek = stateRef.current.weekStartDate;
    const cleanPrice = useAnnouncedPrice ? 0 : Math.max(0, Math.round(price || 0));
    const newItems: ReservationItem[] = [];
    let grandKg = 0;

    SHIFTS_14.forEach((shiftDef) => {
      const kg = Math.round(allocations[shiftDef.id] || 0);
      if (kg > 0) {
        grandKg += kg;
        newItems.push({
          id: `${batchId}-${shiftDef.id}`,
          customer,
          shiftLabel: shiftDef.shortLabel,
          shiftId: shiftDef.id,
          shiftCode: shiftDef.shift,
          product,
          kg,
          price: cleanPrice,
          useAnnouncedPrice: !!useAnnouncedPrice,
          status: 'จอง',
          paid: false,
          createdAt,
          batchId,
          batchLabel,
          weekStartDate: activeWeek,
        });
      }
    });

    if (newItems.length === 0) return;

    const priceDesc = useAnnouncedPrice ? 'ราคาตามประกาศ' : `@${cleanPrice} บ.`;
    const logEntry = {
      id: makeDocId('log'),
      time: createdAt,
      message: `${customer} สั่งเหมาสัปดาห์ ${product} ${grandKg.toLocaleString()} กก. (กระจายลง ${newItems.length} กะ ${priceDesc})`,
    };

    applyReservationsMutation(
      (prevAll) => [...newItems, ...prevAll],
      (prev) => ({ auditLogs: [logEntry, ...prev.auditLogs] })
    );

    if (user && workspaceId && workspaceOwnerId) {
      const resPath = `workspaces/${workspaceId}/reservations`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      newItems.forEach((item) => {
        batch.set(doc(db, resPath, item.id), {
          ...buildReservationDocPayload(item, workspaceOwnerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      batch.set(doc(db, logPath, logEntry.id), {
        ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, resPath));
    }

    showToast(`กระจายยอด ${grandKg.toLocaleString()} กก. ลง ${newItems.length} กะแล้ว`);
  };

  const setReservationStatus = (id: string, status: ReservationStatus) => {
    const target = state.reservations.find((r) => r.id === id);
    if (!target || target.status === status) return;
    const priceDesc = target.useAnnouncedPrice ? 'ราคาตามประกาศ' : `@${target.price} บ.`;
    const logMsg =
      status === 'ยกเลิก'
        ? `ยกเลิกจอง ${target.customer} คืนยอด ${target.product} ${target.kg} กก.`
        : `${target.customer} คอนเฟิร์ม ${target.product} ${target.kg} กก. (${priceDesc})`;
    const logEntry = { id: makeDocId('log'), time: formatNowTime(), message: logMsg };

    applyReservationsMutation(
      (prevAll) => prevAll.map((r) => (r.id === id ? { ...r, status } : r)),
      (prev) => ({ auditLogs: [logEntry, ...prev.auditLogs] })
    );

    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/reservations/${id}`;
      void updateDoc(doc(db, docPath), {
        status,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
      void writeAuditLogCloud(logEntry);
    }
    showToast(status === 'ยกเลิก' ? 'คืนยอดเข้าสต็อกแล้ว' : 'คอนเฟิร์มยอดแล้ว');
  };

  const setBatchReservationStatus = (batchId: string, status: ReservationStatus) => {
    const batchItems = state.reservations.filter((r) => r.batchId === batchId);
    if (batchItems.length === 0) return;
    const first = batchItems[0];
    const totalKg = batchItems.reduce((s, r) => s + r.kg, 0);
    const logMsg =
      status === 'ยกเลิก'
        ? `ยกเลิกออเดอร์เหมา ${first.customer} คืนยอด ${first.product} ${totalKg.toLocaleString()} กก.`
        : `${first.customer} คอนเฟิร์มออเดอร์เหมา ${first.product} ${totalKg.toLocaleString()} กก.`;
    const logEntry = { id: makeDocId('log'), time: formatNowTime(), message: logMsg };

    applyReservationsMutation(
      (prevAll) => prevAll.map((r) => (r.batchId === batchId ? { ...r, status } : r)),
      (prev) => ({ auditLogs: [logEntry, ...prev.auditLogs] })
    );

    if (user && workspaceId) {
      const resPath = `workspaces/${workspaceId}/reservations`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      batchItems.forEach((item) => {
        batch.update(doc(db, resPath, item.id), {
          status,
          updatedAt: serverTimestamp(),
        });
      });
      if (workspaceOwnerId) {
        batch.set(doc(db, logPath, logEntry.id), {
          ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
          createdAt: serverTimestamp(),
        });
      }
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.UPDATE, resPath));
    }
    showToast(status === 'ยกเลิก' ? 'คืนยอดทั้งสัปดาห์แล้ว' : 'คอนเฟิร์มทั้งสัปดาห์แล้ว');
  };

  const addPendingOrder = ({
    customer,
    orderType,
    priority,
    paidDeposit,
    items,
    note,
  }: {
    customer: string;
    orderType: PendingOrderType;
    priority: PendingOrderPriority;
    paidDeposit: boolean;
    items: PendingOrderItem[];
    note?: string;
  }) => {
    const cleanItems = items
      .map((it) => ({
        product: it.product,
        kg: Math.max(0, Math.round(Number(it.kg) || 0)),
        price: it.useAnnouncedPrice ? 0 : Math.max(0, Number(it.price) || 0),
        useAnnouncedPrice: !!it.useAnnouncedPrice,
        ...(typeof it.dayIndex === 'number'
          ? { dayIndex: ((Math.round(it.dayIndex) % 7) + 7) % 7 }
          : {}),
        ...(it.shiftCode === 'A' || it.shiftCode === 'B' ? { shiftCode: it.shiftCode } : {}),
      }))
      .filter((it) => it.kg > 0);

    if (cleanItems.length === 0) {
      showToast('กรุณาระบุน้ำหนักสินค้าอย่างน้อย 1 รายการ');
      return;
    }

    const cleanCustomer = customer.trim() || 'ลูกค้าใหม่';
    const createdAt = formatNowTime();
    const totalKg = cleanItems.reduce((s, it) => s + it.kg, 0);
    const newOrder: PendingOrder = {
      id: makeDocId('po'),
      customer: cleanCustomer,
      orderType,
      priority,
      paidDeposit,
      items: cleanItems,
      ...(note?.trim() ? { note: note.trim() } : {}),
      status: 'pending',
      createdAt,
    };

    const logEntry = {
      id: makeDocId('log'),
      time: createdAt,
      message: `รับออเดอร์รอลงยอด: ${cleanCustomer} (${orderType === 'lump' ? 'สั่งเป็นก้อน' : 'ย่อยรายวัน'}) ${totalKg.toLocaleString()} กก.`,
    };

    setState((prev) => ({
      ...prev,
      pendingOrders: [newOrder, ...(prev.pendingOrders || [])],
      auditLogs: [logEntry, ...prev.auditLogs],
    }));

    if (user && workspaceId && workspaceOwnerId) {
      const poPath = `workspaces/${workspaceId}/pendingOrders`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      batch.set(doc(db, poPath, newOrder.id), {
        ...buildPendingOrderDocPayload(newOrder, workspaceOwnerId),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, logPath, logEntry.id), {
        ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, poPath));
    }

    showToast('บันทึกเข้าคิวรอลงยอดแล้ว');
  };

  const togglePendingOrderDeposit = (id: string) => {
    const target = (state.pendingOrders || []).find((o) => o.id === id);
    if (!target || target.status !== 'pending') return;
    const nextPaidDeposit = !target.paidDeposit;

    setState((prev) => ({
      ...prev,
      pendingOrders: (prev.pendingOrders || []).map((o) =>
        o.id === id ? { ...o, paidDeposit: nextPaidDeposit } : o
      ),
    }));

    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/pendingOrders/${id}`;
      void updateDoc(doc(db, docPath), {
        paidDeposit: nextPaidDeposit,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
    }
    showToast(nextPaidDeposit ? 'ทำเครื่องหมายโอนมัดจำแล้ว' : 'นำสถานะมัดจำออกแล้ว');
  };

  const setPendingOrderPriority = (id: string, priority: PendingOrderPriority) => {
    const target = (state.pendingOrders || []).find((o) => o.id === id);
    if (!target || target.status !== 'pending' || target.priority === priority) return;

    setState((prev) => ({
      ...prev,
      pendingOrders: (prev.pendingOrders || []).map((o) =>
        o.id === id ? { ...o, priority } : o
      ),
    }));

    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/pendingOrders/${id}`;
      void updateDoc(doc(db, docPath), {
        priority,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
    }
    showToast(
      priority === 'urgent'
        ? 'ตั้งความสำคัญเป็น: ด่วน / VIP'
        : priority === 'flexible'
          ? 'ตั้งความสำคัญเป็น: รอได้'
          : 'ตั้งความสำคัญเป็น: ปกติ'
    );
  };

  const cancelPendingOrder = (id: string) => {
    const target = (state.pendingOrders || []).find((o) => o.id === id);
    if (!target || target.status !== 'pending') return;
    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: `ยกเลิกออเดอร์รอลงยอด: ${target.customer}`,
    };

    setState((prev) => ({
      ...prev,
      pendingOrders: (prev.pendingOrders || []).map((o) =>
        o.id === id ? { ...o, status: 'cancelled' as PendingOrderStatus } : o
      ),
      auditLogs: [logEntry, ...prev.auditLogs],
    }));

    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/pendingOrders/${id}`;
      void updateDoc(doc(db, docPath), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
      void writeAuditLogCloud(logEntry);
    }
    showToast('ยกเลิกออเดอร์ในคิวแล้ว');
  };

  const deletePendingOrder = (id: string) => {
    setState((prev) => ({
      ...prev,
      pendingOrders: (prev.pendingOrders || []).filter((o) => o.id !== id),
    }));

    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/pendingOrders/${id}`;
      void deleteDoc(doc(db, docPath)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, docPath)
      );
    }
    showToast('ลบรายการออกจากคิวแล้ว');
  };

  const markPendingOrderScheduled = (id: string) => {
    const target = (state.pendingOrders || []).find((o) => o.id === id);
    if (!target || target.status !== 'pending') return;
    const scheduledAt = formatNowTime();

    setState((prev) => ({
      ...prev,
      pendingOrders: (prev.pendingOrders || []).map((o) =>
        o.id === id
          ? { ...o, status: 'scheduled' as PendingOrderStatus, scheduledAt }
          : o
      ),
    }));

    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/pendingOrders/${id}`;
      void updateDoc(doc(db, docPath), {
        status: 'scheduled',
        scheduledAtLabel: scheduledAt,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
    }
  };

  const commitPendingOrderToSchedule = (
    id: string,
    strategy: WeeklyAllocationStrategy = 'capacity'
  ): boolean => {
    const target = (state.pendingOrders || []).find((o) => o.id === id);
    if (!target || target.status !== 'pending' || target.items.length === 0) return false;

    const nowTime = formatNowTime();
    const activeWeek = stateRef.current.weekStartDate;
    const newReservations: ReservationItem[] = [];

    if (target.orderType === 'daily') {
      for (const it of target.items) {
        const dIdx = typeof it.dayIndex === 'number' ? ((it.dayIndex % 7) + 7) % 7 : 1;
        const sCode: ShiftCode = it.shiftCode === 'B' ? 'B' : 'A';
        const info = getSaleDayInfo(dIdx);
        let shiftDef = sCode === 'B' ? info.currBShift : info.currAShift;
        const chosenStock = sCode === 'B' ? info.tonightBShiftStock : info.currAShiftStock;
        const altShift = sCode === 'B' ? info.currAShift : info.currBShift;
        const altStock = sCode === 'B' ? info.currAShiftStock : info.tonightBShiftStock;
        if (
          (chosenStock.isClosed || chosenStock.totalRemainingKg <= 0) &&
          !altStock.isClosed &&
          altStock.totalRemainingKg > 0
        ) {
          shiftDef = altShift;
        }
        const finalClosed =
          shiftDef.shift === 'B' ? info.isCurrBClosed : info.isCurrAClosed;
        if (finalClosed) {
          showToast(`ไม่สามารถลงยอดได้ เพราะ ${shiftDef.shortLabel} ปิดวันหยุดอยู่`);
          return false;
        }
        newReservations.push({
          id: makeDocId('res'),
          customer: target.customer,
          shiftLabel: shiftDef.shortLabel,
          shiftId: shiftDef.id,
          shiftCode: shiftDef.shift,
          product: it.product,
          kg: it.kg,
          price: it.useAnnouncedPrice ? 0 : it.price,
          useAnnouncedPrice: !!it.useAnnouncedPrice,
          status: 'จอง',
          paid: target.paidDeposit,
          ...(target.paidDeposit ? { paidAt: nowTime } : {}),
          ...(target.note ? { changedNote: `จากคิวรอลงยอด: ${target.note}` } : {}),
          createdAt: nowTime,
          weekStartDate: activeWeek,
        });
      }
    } else {
      for (const it of target.items) {
        const alloc = computeWeeklyDistribution(it.product, it.kg, strategy);
        const batchId = makeDocId('batch');
        const batchLabel = `${it.kg >= 1000 ? `${(it.kg / 1000).toFixed(2)} ตัน` : `${it.kg.toLocaleString()} กก.`} • จากคิวสั่งเป็นก้อน`;
        let itemCount = 0;

        SHIFTS_14.forEach((shiftDef) => {
          const kg = Math.round(alloc[shiftDef.id] || 0);
          if (kg > 0) {
            itemCount += 1;
            newReservations.push({
              id: `${batchId}-${shiftDef.id}`,
              customer: target.customer,
              shiftLabel: shiftDef.shortLabel,
              shiftId: shiftDef.id,
              shiftCode: shiftDef.shift,
              product: it.product,
              kg,
              price: it.useAnnouncedPrice ? 0 : it.price,
              useAnnouncedPrice: !!it.useAnnouncedPrice,
              status: 'จอง',
              paid: target.paidDeposit,
              ...(target.paidDeposit ? { paidAt: nowTime } : {}),
              createdAt: nowTime,
              batchId,
              batchLabel,
              weekStartDate: activeWeek,
            });
          }
        });

        if (itemCount === 0) {
          showToast('ไม่สามารถลงยอดได้ เพราะทุกกะถูกปิดวันหยุดอยู่');
          return false;
        }
      }
    }

    if (newReservations.length === 0) return false;

    const totalKg = target.items.reduce((s, it) => s + it.kg, 0);
    const logEntry = {
      id: makeDocId('log'),
      time: nowTime,
      message: `ลงยอดเข้าตาราง: ${target.customer} (${target.orderType === 'lump' ? 'สั่งเป็นก้อน' : 'ย่อยรายวัน'}) ${totalKg.toLocaleString()} กก. → ${newReservations.length} รายการจอง`,
    };

    applyReservationsMutation(
      (prevAll) => [...newReservations, ...prevAll],
      (prev) => ({
        pendingOrders: (prev.pendingOrders || []).map((o) =>
          o.id === id
            ? { ...o, status: 'scheduled' as PendingOrderStatus, scheduledAt: nowTime }
            : o
        ),
        auditLogs: [logEntry, ...prev.auditLogs],
      })
    );

    if (user && workspaceId && workspaceOwnerId) {
      const resPath = `workspaces/${workspaceId}/reservations`;
      const poRef = doc(db, `workspaces/${workspaceId}/pendingOrders/${id}`);
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      newReservations.forEach((res) => {
        batch.set(doc(db, resPath, res.id), {
          ...buildReservationDocPayload(res, workspaceOwnerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      batch.update(poRef, {
        status: 'scheduled',
        scheduledAtLabel: nowTime,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, logPath, logEntry.id), {
        ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, resPath));
    }

    showToast(`ลงยอด ${target.customer} (${totalKg.toLocaleString()} กก.) เข้าตารางแล้ว`);
    return true;
  };

  const transferStock = (fromShiftId: string, toShiftId: string, product: string, kg: number): boolean => {
    if (fromShiftId === toShiftId || kg <= 0) return false;
    if (state.closedShifts?.[fromShiftId] || state.closedShifts?.[toShiftId]) {
      showToast('ไม่สามารถย้ายเข้า/ออกจากกะที่ปิดหยุดได้');
      return false;
    }
    const fromShift = SHIFTS_14.find((s) => s.id === fromShiftId);
    const toShift = SHIFTS_14.find((s) => s.id === toShiftId);
    const available = state.shiftProduction[fromShiftId]?.[product] || 0;
    const moveKg = Math.min(available, Math.round(kg));
    if (moveKg <= 0) return false;

    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: `ย้าย${product} ${moveKg} กก. จาก ${fromShift?.shortLabel || fromShiftId} → ${toShift?.shortLabel || toShiftId}`,
    };

    setState((prev) => {
      const nextProd = { ...prev.shiftProduction };
      nextProd[fromShiftId] = {
        ...(nextProd[fromShiftId] || {}),
        [product]: Math.max(0, (nextProd[fromShiftId]?.[product] || 0) - moveKg),
      };
      nextProd[toShiftId] = {
        ...(nextProd[toShiftId] || {}),
        [product]: (nextProd[toShiftId]?.[product] || 0) + moveKg,
      };
      const nextDraft: AppState = {
        ...prev,
        shiftProduction: nextProd,
        auditLogs: [logEntry, ...prev.auditLogs],
      };
      const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
      void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
      void writeAuditLogCloud(logEntry);
      return {
        ...nextDraft,
        weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
      };
    });
    showToast('ย้ายยอดสำเร็จ');
    return true;
  };

  const getOppositePullableKg = (
    _targetDayIndex: number,
    _targetShiftCode: ShiftCode,
    _product: string
  ): number => {
    // Stock now flows continuously in chronological order (กะ A -> กะ B -> กะ A วันถัดไป)
    return 0;
  };

  const pullStockFromOppositeShift = (
    _targetDayIndex: number,
    _targetShiftCode: ShiftCode,
    _product: string,
    _kg: number
  ): boolean => {
    showToast('ระบบทบสต็อกต่อเนื่องจากกะก่อนหน้าให้อัตโนมัติแล้ว');
    return false;
  };

  const submitApproval = (req: Omit<ApprovalRequest, 'id' | 'status' | 'createdAt'>): string => {
    const nowTime = formatNowTime();
    const fallbackDocNum = `S&F-SPA-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${String(
      state.approvals.length + 1
    ).padStart(2, '0')}`;
    const nextReq: ApprovalRequest = {
      ...req,
      docNumber: req.docNumber?.trim() || fallbackDocNum,
      docDate: req.docDate?.trim() || formatThaiNumericDate(),
      id: makeDocId('app'),
      status: 'รออนุมัติ',
      createdAt: nowTime,
    };
    const logEntry = {
      id: makeDocId('log'),
      time: nowTime,
      message: `ส่งขออนุมัติ (${nextReq.docNumber}) ${req.customer} (${req.product} @${req.requestedPrice} บ.)`,
    };
    setState((prev) => ({
      ...prev,
      approvals: [nextReq, ...prev.approvals],
      auditLogs: [logEntry, ...prev.auditLogs],
    }));

    if (user && workspaceId && workspaceOwnerId) {
      const appPath = `workspaces/${workspaceId}/approvals`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      batch.set(doc(db, appPath, nextReq.id), {
        ...buildApprovalDocPayload(nextReq, workspaceOwnerId),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, logPath, logEntry.id), {
        ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, appPath));
    }
    showToast('บันทึกใบขออนุมัติ (S&F-SPA) ส่งคุณนรินทร์แล้ว');
    return nextReq.id;
  };

  const updateApprovalStatus = (id: string, decision: ApprovalStatus | ApprovalDecisionInput) => {
    const target = state.approvals.find((a) => a.id === id);
    if (!target) return;

    const payload: ApprovalDecisionInput =
      typeof decision === 'string' ? { status: decision } : decision;
    const status = payload.status;
    const approvedAtLabel = formatThaiNumericDate();
    const approvedBy = (payload.approvedBy || 'คุณนรินทร์ ยุรยาตร์สัมพันธ์').slice(0, 120);
    const approvedPrice = payload.approvedPrice?.trim()
      ? payload.approvedPrice.trim().slice(0, 80)
      : target.approvedPrice || String(target.requestedPrice);
    const approvedDateRange = payload.approvedDateRange?.trim()
      ? payload.approvedDateRange.trim().slice(0, 100)
      : target.approvedDateRange || target.dateRange;
    const approvalNote = payload.approvalNote?.trim()
      ? payload.approvalNote.trim().slice(0, 300)
      : target.approvalNote;

    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: `${status}: ${target.customer} (${target.docNumber || target.product})`,
    };

    setState((prev) => ({
      ...prev,
      approvals: prev.approvals.map((a) =>
        a.id === id
          ? {
              ...a,
              status,
              approvedPrice,
              approvedDateRange,
              ...(approvalNote ? { approvalNote } : {}),
              approvedBy,
              approvedAtLabel,
            }
          : a
      ),
      auditLogs: [logEntry, ...prev.auditLogs],
    }));

    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/approvals/${id}`;
      const patch: Record<string, unknown> = {
        status,
        approvedPrice,
        approvedDateRange,
        approvedBy,
        approvedAtLabel,
        updatedAt: serverTimestamp(),
      };
      if (approvalNote) patch.approvalNote = approvalNote;
      void updateDoc(doc(db, docPath), patch).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, docPath)
      );
      void writeAuditLogCloud(logEntry);
    }
    showToast(`อัปเดตผลพิจารณา: ${status}`);
  };

  const setWeekStartDate = (isoDate: string) => {
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(isoDate)) return;
    if (isoDate === stateRef.current.weekStartDate) return;
    try {
      localStorage.setItem(PREORDER_WEEK_MIGRATED_KEY, '1');
      if (workspaceId) {
        localStorage.setItem(`siam_poultry_cloud_nextweek_v2_${workspaceId}`, '1');
      }
    } catch {
      // ignore
    }
    const anchorNow = stateRef.current.legacyWeekStartDate || stateRef.current.weekStartDate;
    const targetPlanSnapshot = stateRef.current.weeklyPlans?.[isoDate];
    const targetHasRes = filterReservationsForWeek(
      allReservationsRef.current,
      isoDate,
      anchorNow
    ).length > 0;
    const targetHasSaved = hasWeekPlanData(targetPlanSnapshot) || targetHasRes;

    setState((prev) => {
      const prevSnapshot = extractWeekPlanFromState(prev, prev.weekStartDate);
      const nextWeeklyPlans = {
        ...(prev.weeklyPlans || {}),
        [prev.weekStartDate]: prevSnapshot,
      };
      const existingNextPlan = nextWeeklyPlans[isoDate];
      const resolvedNextPlan =
        existingNextPlan ||
        createBlankWeekPlan(isoDate, prev.products, prev.channels, prev.announcedPrices);
      const anchor = prev.legacyWeekStartDate || prev.weekStartDate;
      return {
        ...prev,
        weekStartDate: isoDate,
        legacyWeekStartDate: anchor,
        weeklyPlans: nextWeeklyPlans,
        announcedPrices: resolvedNextPlan.announcedPrices,
        specialPriceNote: resolvedNextPlan.specialPriceNote,
        shiftProduction: resolvedNextPlan.shiftProduction,
        closedShifts: resolvedNextPlan.closedShifts,
        deductionMode: resolvedNextPlan.deductionMode,
        deductions: resolvedNextPlan.deductions,
        deductionsByDay: resolvedNextPlan.deductionsByDay,
        deductionsByShift: resolvedNextPlan.deductionsByShift,
        reservations: filterReservationsForWeek(allReservationsRef.current, isoDate, anchor),
      };
    });
    showToast(
      targetHasSaved
        ? `เปิดสัปดาห์ ${formatThaiWeekRange(isoDate)} (โหลดข้อมูลที่บันทึกไว้แล้ว)`
        : `เปิดสัปดาห์ใหม่ ${formatThaiWeekRange(isoDate)} (ตารางว่างพร้อมกรอก)`
    );
  };

  const addSurplusLot = (
    lot: Omit<SurplusLot, 'id' | 'soldKg' | 'announcedPrice'> & { announcedPrice?: number }
  ) => {
    const cleanProduct = String(lot.product || '').trim().slice(0, 80) || 'อกไก่';
    const baseKey = normalizeProductBaseName(cleanProduct);
    const explicitPrice =
      typeof lot.announcedPrice === 'number' &&
      Number.isFinite(lot.announcedPrice) &&
      lot.announcedPrice > 0
        ? Math.min(10000, Math.round(lot.announcedPrice))
        : null;
    const announced =
      explicitPrice ??
      state.surplusPrices?.[cleanProduct] ??
      state.announcedPrices[cleanProduct] ??
      state.announcedPrices[baseKey] ??
      60;
    const nextLot: SurplusLot = {
      ...lot,
      product: cleanProduct,
      id: makeDocId('lot'),
      soldKg: 0,
      announcedPrice: announced,
    };

    const existingCustom = state.surplusProducts || [];
    const coreSet = new Set(['อกไก่', 'น่องติดสะโพก', 'โครงไก่', 'สันใน', ...state.products]);
    const shouldAddCustom =
      !coreSet.has(cleanProduct) && !existingCustom.includes(cleanProduct) && existingCustom.length < 60;
    const nextSurplusProducts = shouldAddCustom
      ? [...existingCustom, cleanProduct]
      : existingCustom;
    const nextSurplusPrices =
      explicitPrice !== null
        ? { ...(state.surplusPrices || {}), [cleanProduct]: announced }
        : state.surplusPrices || {};

    setState((prev) => ({
      ...prev,
      surplusLots: [nextLot, ...prev.surplusLots],
      surplusProducts: nextSurplusProducts,
      surplusPrices: nextSurplusPrices,
    }));
    if (shouldAddCustom || explicitPrice !== null) {
      void syncWorkspacePatch({
        surplusProducts: nextSurplusProducts,
        surplusPrices: nextSurplusPrices,
      });
    }
    if (user && workspaceId && workspaceOwnerId) {
      const path = `workspaces/${workspaceId}/surplusLots`;
      void setDoc(doc(db, path, nextLot.id), {
        ...buildSurplusLotDocPayload(nextLot, workspaceOwnerId),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `${path}/${nextLot.id}`));
    }
    showToast('เพิ่มของเหลือแล้ว');
  };

  const addSurplusLotsBatch = (
    lots: Array<
      Omit<SurplusLot, 'id' | 'soldKg' | 'announcedPrice'> & { announcedPrice?: number }
    >,
    mode: 'append' | 'replace' = 'append'
  ): number => {
    const validInputs = lots.filter((l) => (Number(l.remainingKg) || 0) > 0 && String(l.product || '').trim());
    if (validInputs.length === 0) return 0;

    const coreSet = new Set(['อกไก่', 'น่องติดสะโพก', 'โครงไก่', 'สันใน', ...state.products]);
    let nextSurplusProducts = [...(state.surplusProducts || [])];
    const nextSurplusPrices: Record<string, number> = { ...(state.surplusPrices || {}) };
    let customChanged = false;
    let priceChanged = false;

    const newLots: SurplusLot[] = validInputs.map((lot) => {
      const cleanProduct = String(lot.product || '').trim().slice(0, 80);
      const baseKey = normalizeProductBaseName(cleanProduct);
      const explicitPrice =
        typeof lot.announcedPrice === 'number' &&
        Number.isFinite(lot.announcedPrice) &&
        lot.announcedPrice > 0
          ? Math.min(10000, Math.round(lot.announcedPrice))
          : null;
      const announced =
        explicitPrice ??
        nextSurplusPrices[cleanProduct] ??
        state.announcedPrices[cleanProduct] ??
        state.announcedPrices[baseKey] ??
        60;

      if (
        !coreSet.has(cleanProduct) &&
        !nextSurplusProducts.includes(cleanProduct) &&
        nextSurplusProducts.length < 60
      ) {
        nextSurplusProducts = [...nextSurplusProducts, cleanProduct];
        customChanged = true;
      }
      if (explicitPrice !== null && nextSurplusPrices[cleanProduct] !== announced) {
        nextSurplusPrices[cleanProduct] = announced;
        priceChanged = true;
      }

      return {
        product: cleanProduct,
        lotCode: String(lot.lotCode || '').trim().slice(0, 40) || `L-${String(new Date().getDate()).padStart(2, '0')}${String(new Date().getMonth() + 1).padStart(2, '0')}`,
        ageDays: Math.max(0, Math.min(30, Math.round(Number(lot.ageDays) || 0))),
        condition: lot.condition || 'ปกติ',
        remainingKg: Math.max(0, Math.round((Number(lot.remainingKg) || 0) * 100) / 100),
        soldKg: 0,
        announcedPrice: announced,
        id: makeDocId('lot'),
      };
    });

    const previousLots = mode === 'replace' ? state.surplusLots : [];

    setState((prev) => ({
      ...prev,
      surplusLots: mode === 'replace' ? newLots : [...newLots, ...prev.surplusLots],
      surplusProducts: nextSurplusProducts,
      surplusPrices: nextSurplusPrices,
    }));

    if (customChanged || priceChanged) {
      void syncWorkspacePatch({
        surplusProducts: nextSurplusProducts,
        surplusPrices: nextSurplusPrices,
      });
    }

    if (user && workspaceId && workspaceOwnerId) {
      const path = `workspaces/${workspaceId}/surplusLots`;
      previousLots.forEach((oldLot) => {
        const docPath = `${path}/${oldLot.id}`;
        void deleteDoc(doc(db, docPath)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, docPath)
        );
      });
      newLots.forEach((nextLot) => {
        void setDoc(doc(db, path, nextLot.id), {
          ...buildSurplusLotDocPayload(nextLot, workspaceOwnerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `${path}/${nextLot.id}`));
      });
    }

    const totalKg = Math.round(newLots.reduce((s, l) => s + l.remainingKg, 0) * 100) / 100;
    showToast(
      mode === 'replace'
        ? `แทนที่ของเหลือ ${newLots.length} รายการ (รวม ${totalKg.toLocaleString()} กก.) แล้ว`
        : `เพิ่มของเหลือ ${newLots.length} รายการ (รวม ${totalKg.toLocaleString()} กก.) แล้ว`
    );
    return newLots.length;
  };

  const updateSurplusLot = (
    lotId: string,
    patch: { remainingKg?: number; soldKg?: number; condition?: SurplusCondition }
  ) => {
    const existing = state.surplusLots.find((l) => l.id === lotId);
    if (!existing) return;
    const updatedLot: SurplusLot = {
      ...existing,
      remainingKg:
        patch.remainingKg !== undefined
          ? Math.max(0, Math.min(1000000, Number(patch.remainingKg) || 0))
          : existing.remainingKg,
      soldKg:
        patch.soldKg !== undefined
          ? Math.max(0, Math.min(1000000, Number(patch.soldKg) || 0))
          : existing.soldKg,
      condition: patch.condition ?? existing.condition,
    };
    setState((prev) => ({
      ...prev,
      surplusLots: prev.surplusLots.map((l) => (l.id === lotId ? updatedLot : l)),
    }));
    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/surplusLots/${lotId}`;
      void updateDoc(doc(db, docPath), {
        remainingKg: updatedLot.remainingKg,
        soldKg: updatedLot.soldKg,
        condition: updatedLot.condition,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
    }
    showToast('อัปเดตรายการของเหลือแล้ว');
  };

  const deleteSurplusLot = (lotId: string) => {
    setState((prev) => ({
      ...prev,
      surplusLots: prev.surplusLots.filter((l) => l.id !== lotId),
    }));
    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/surplusLots/${lotId}`;
      void deleteDoc(doc(db, docPath)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, docPath)
      );
    }
    showToast('ลบรายการของเหลือแล้ว');
  };

  const addSurplusProduct = (rawName: string, defaultPrice?: number): boolean => {
    const name = String(rawName || '').trim().slice(0, 80);
    if (!name) return false;
    const existingCustom = state.surplusProducts || [];
    const baseSet = new Set(['อกไก่', 'น่องติดสะโพก', 'โครงไก่', 'สันใน', ...state.products, ...existingCustom]);
    const cleanPrice =
      typeof defaultPrice === 'number' && Number.isFinite(defaultPrice) && defaultPrice > 0
        ? Math.min(10000, Math.round(defaultPrice))
        : null;

    if (baseSet.has(name)) {
      if (cleanPrice !== null) {
        updateSurplusProductPrice(name, cleanPrice);
        return true;
      }
      showToast(`มีสินค้า "${name}" ในรายการแล้ว`);
      return false;
    }
    if (existingCustom.length >= 60) {
      showToast('เพิ่มสินค้าของเหลือเพิ่มได้สูงสุด 60 รายการ');
      return false;
    }
    const nextList = [...existingCustom, name];
    const nextPrices = {
      ...(state.surplusPrices || {}),
      ...(cleanPrice !== null ? { [name]: cleanPrice } : {}),
    };
    setState((prev) => ({
      ...prev,
      surplusProducts: nextList,
      surplusPrices: nextPrices,
    }));
    void syncWorkspacePatch({ surplusProducts: nextList, surplusPrices: nextPrices });
    showToast(`เพิ่มสินค้า "${name}" แล้ว`);
    return true;
  };

  const removeSurplusProduct = (name: string) => {
    const nextList = (state.surplusProducts || []).filter((p) => p !== name);
    setState((prev) => ({
      ...prev,
      surplusProducts: nextList,
    }));
    void syncWorkspacePatch({ surplusProducts: nextList });
    showToast(`นำ "${name}" ออกจากรายการเพิ่มแล้ว`);
  };

  const updateSurplusProductPrice = (name: string, price: number) => {
    const cleanName = String(name || '').trim().slice(0, 80);
    if (!cleanName) return;
    const cleanPrice = Math.max(0, Math.min(10000, Math.round(Number(price) || 0)));
    setState((prev) => {
      const nextPrices = { ...(prev.surplusPrices || {}), [cleanName]: cleanPrice };
      void syncWorkspacePatch({ surplusPrices: nextPrices });
      return { ...prev, surplusPrices: nextPrices };
    });
    showToast(`บันทึกราคาอ้างอิง ${cleanName} (${cleanPrice} บ./กก.)`);
  };

  const importSaleDaySurplus = (dayIndex: number): number => {
    const info = getSaleDayInfo(dayIndex);
    const positiveRows = info.rows.filter((r) => r.remainingKg > 0);
    if (positiveRows.length === 0) {
      showToast('ไม่มียอดเหลือในวันขายนี้');
      return 0;
    }
    const dayTag = DAYS_SHORT[info.dayIndex].replace('.', '');
    const newLots: SurplusLot[] = positiveRows.map((row) => ({
      id: makeDocId('lot'),
      product: row.product === 'อก' ? 'อกไก่' : row.product === 'โครง' ? 'โครงไก่' : row.product,
      lotCode: `S-${dayTag}-${String(new Date().getDate()).padStart(2, '0')}`,
      ageDays: 0,
      condition: 'ปกติ',
      remainingKg: row.remainingKg,
      soldKg: 0,
      announcedPrice: state.announcedPrices[row.product] || 60,
    }));
    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: `โอนยอดเหลือวันขาย${DAYS_FULL[info.dayIndex]} (${newLots.length} รายการ) เข้าขายของเหลือรายวัน`,
    };
    setState((prev) => ({
      ...prev,
      surplusLots: [...newLots, ...prev.surplusLots],
      auditLogs: [logEntry, ...prev.auditLogs],
    }));
    if (user && workspaceId && workspaceOwnerId) {
      const path = `workspaces/${workspaceId}/surplusLots`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      newLots.forEach((lot) => {
        batch.set(doc(db, path, lot.id), {
          ...buildSurplusLotDocPayload(lot, workspaceOwnerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      batch.set(doc(db, logPath, logEntry.id), {
        ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
        createdAt: serverTimestamp(),
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, path));
    }
    showToast(`โอนของเหลือ ${newLots.length} รายการเรียบร้อย`);
    return newLots.length;
  };

  const addSurplusBid = (bid: Omit<SurplusBid, 'id'>) => {
    const cleanCust = (cleanCustomerDisplayName(bid.customer) || 'ลูกค้าใหม่').slice(0, 120);
    const normCust = normalizeCustomerName(cleanCust);
    const incomingItems = mergeSurplusBidItems(bid.items || []);
    if (incomingItems.length === 0) {
      showToast('กรุณาระบุรายการสินค้าและราคาที่ถูกต้อง');
      return;
    }

    const existingSameMode = state.surplusBids.find(
      (b) => normalizeCustomerName(b.customer) === normCust && !!b.isBundle === !!bid.isBundle
    );

    if (existingSameMode) {
      const mergedItems = mergeSurplusBidItems([...existingSameMode.items, ...incomingItems]);
      const mergedNote = Array.from(
        new Set(
          [existingSameMode.note || '', bid.note || '']
            .map((s) => s.trim())
            .filter(Boolean)
        )
      )
        .join(' / ')
        .slice(0, 240);
      const nextTag = existingSameMode.isBundle ? 'ต้องรับทั้งชุด' : '';
      const updatedBid: SurplusBid = {
        ...existingSameMode,
        customer: cleanCust,
        items: mergedItems,
        note: mergedNote || undefined,
        tag: nextTag || undefined,
      };
      setState((prev) => ({
        ...prev,
        surplusBids: prev.surplusBids.map((b) =>
          b.id === existingSameMode.id ? updatedBid : b
        ),
      }));
      if (user && workspaceId) {
        const docPath = `workspaces/${workspaceId}/surplusBids/${existingSameMode.id}`;
        void updateDoc(doc(db, docPath), {
          customer: cleanCust,
          items: mergedItems.slice(0, 40).map((it) => ({
            product: String(it.product).slice(0, 80),
            kg: Math.max(0, Number(it.kg) || 0),
            pricePerKg: Math.max(0, Number(it.pricePerKg) || 0),
          })),
          isBundle: !!existingSameMode.isBundle,
          note: mergedNote,
          tag: nextTag,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
      }
      showToast(`รวมสินค้าเข้าข้อเสนอของ "${cleanCust}" แล้ว`);
      return;
    }

    const nextBid: SurplusBid = {
      ...bid,
      customer: cleanCust,
      items: incomingItems,
      id: makeDocId('bid'),
      note: bid.note ? bid.note.trim().slice(0, 240) : undefined,
      tag: bid.isBundle ? 'ต้องรับทั้งชุด' : bid.tag ? bid.tag.trim().slice(0, 60) : undefined,
    };
    setState((prev) => ({
      ...prev,
      surplusBids: [nextBid, ...prev.surplusBids],
    }));
    if (user && workspaceId && workspaceOwnerId) {
      const path = `workspaces/${workspaceId}/surplusBids`;
      void setDoc(doc(db, path, nextBid.id), {
        ...buildSurplusBidDocPayload(nextBid, workspaceOwnerId),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `${path}/${nextBid.id}`));
    }
    showToast('คำนวณแผนใหม่แล้ว');
  };

  const updateSurplusBid = (
    id: string,
    patch: { customer: string; items: SurplusBidItem[]; isBundle: boolean; note?: string }
  ): boolean => {
    const target = state.surplusBids.find((b) => b.id === id);
    if (!target) return false;
    const cleanCust = (cleanCustomerDisplayName(patch.customer) || target.customer).slice(0, 120);
    const cleanedItems = mergeSurplusBidItems(patch.items);
    if (cleanedItems.length === 0) {
      showToast('ต้องมีรายการสินค้าอย่างน้อย 1 รายการที่ถูกต้อง');
      return false;
    }
    const cleanNote = (patch.note || '').trim().slice(0, 240);
    const nextIsBundle = !!patch.isBundle;
    const nextTag = nextIsBundle ? 'ต้องรับทั้งชุด' : '';

    setState((prev) => ({
      ...prev,
      surplusBids: prev.surplusBids.map((b) =>
        b.id === id
          ? {
              ...b,
              customer: cleanCust,
              items: cleanedItems,
              isBundle: nextIsBundle,
              note: cleanNote || undefined,
              tag: nextTag || undefined,
            }
          : b
      ),
    }));

    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/surplusBids/${id}`;
      void updateDoc(doc(db, docPath), {
        customer: cleanCust,
        items: cleanedItems.slice(0, 40).map((it) => ({
          product: String(it.product).slice(0, 80),
          kg: Math.max(0, Number(it.kg) || 0),
          pricePerKg: Math.max(0, Number(it.pricePerKg) || 0),
        })),
        isBundle: nextIsBundle,
        note: cleanNote,
        tag: nextTag,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, docPath));
    }
    showToast(`อัปเดตข้อเสนอของ "${cleanCust}" แล้ว`);
    return true;
  };

  const mergeDuplicateCustomerBids = (): number => {
    const byCustomer = new Map<string, SurplusBid[]>();
    state.surplusBids.forEach((b) => {
      const key = normalizeCustomerName(b.customer) || b.id;
      const list = byCustomer.get(key) || [];
      list.push(b);
      byCustomer.set(key, list);
    });

    let mergedGroups = 0;
    const nextBids: SurplusBid[] = [];
    const updatedPrimary: SurplusBid[] = [];
    const deletedIds: string[] = [];

    byCustomer.forEach((group) => {
      if (group.length <= 1) {
        nextBids.push(group[0]);
        return;
      }
      mergedGroups += 1;
      const primary = group[0];
      const cleanCust = (cleanCustomerDisplayName(primary.customer) || primary.customer).slice(0, 120);
      const mergedItems = mergeSurplusBidItems(group.flatMap((b) => b.items));
      const nextIsBundle = group.every((b) => b.isBundle);
      const mergedNote = Array.from(
        new Set(group.map((b) => (b.note || '').trim()).filter(Boolean))
      )
        .join(' / ')
        .slice(0, 240);
      const nextTag = nextIsBundle ? 'ต้องรับทั้งชุด' : '';

      const consolidated: SurplusBid = {
        ...primary,
        customer: cleanCust,
        items: mergedItems.length > 0 ? mergedItems : primary.items,
        isBundle: nextIsBundle,
        note: mergedNote || undefined,
        tag: nextTag || undefined,
      };
      nextBids.push(consolidated);
      updatedPrimary.push(consolidated);
      group.slice(1).forEach((dup) => deletedIds.push(dup.id));
    });

    if (mergedGroups === 0) {
      showToast('ไม่พบลูกค้าชื่อซ้ำกัน');
      return 0;
    }

    setState((prev) => ({
      ...prev,
      surplusBids: nextBids,
    }));

    if (user && workspaceId) {
      const bidsPath = `workspaces/${workspaceId}/surplusBids`;
      const batch = writeBatch(db);
      updatedPrimary.forEach((b) => {
        batch.update(doc(db, bidsPath, b.id), {
          customer: b.customer,
          items: b.items.slice(0, 40).map((it) => ({
            product: String(it.product).slice(0, 80),
            kg: Math.max(0, Number(it.kg) || 0),
            pricePerKg: Math.max(0, Number(it.pricePerKg) || 0),
          })),
          isBundle: b.isBundle,
          note: b.note || '',
          tag: b.tag || '',
          updatedAt: serverTimestamp(),
        });
      });
      deletedIds.forEach((delId) => {
        batch.delete(doc(db, bidsPath, delId));
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, bidsPath));
    }

    showToast(`รวมข้อเสนอชื่อซ้ำ ${mergedGroups} รายเข้าด้วยกันแล้ว`);
    return mergedGroups;
  };

  const removeSurplusBid = (id: string) => {
    setState((prev) => ({
      ...prev,
      surplusBids: prev.surplusBids.filter((b) => b.id !== id),
    }));
    if (user && workspaceId) {
      const docPath = `workspaces/${workspaceId}/surplusBids/${id}`;
      void deleteDoc(doc(db, docPath)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, docPath)
      );
    }
    showToast('ลบข้อเสนอแล้ว');
  };

  const optimalSurplusPlan = useMemo(
    () => computeOptimalSurplusPlan(state.surplusLots, state.surplusBids, state.discountRules),
    [state.surplusLots, state.surplusBids, state.discountRules]
  );

  const executeRecommendedPlan = () => {
    const plan = optimalSurplusPlan;
    if (plan.plannedSaleLegs.length === 0) {
      showToast('ยังไม่มีข้อเสนอที่พร้อมขายตามสต็อกวันนี้');
      return;
    }
    const nextLots = state.surplusLots.map((lot) => ({ ...lot }));
    const changedLotIds = new Set<string>();
    const soldByBidAndProd = new Map<string, number>();

    plan.plannedSaleLegs.forEach((leg) => {
      leg.items.forEach((item) => {
        let toDeduct = item.kg;
        const pName = item.product.trim();
        let deductedTotal = 0;
        for (const lot of nextLots) {
          if (lot.product.trim() === pName && lot.remainingKg > 0 && toDeduct > 0) {
            const take = Math.min(lot.remainingKg, toDeduct);
            lot.remainingKg -= take;
            lot.soldKg += take;
            toDeduct -= take;
            deductedTotal += take;
            changedLotIds.add(lot.id);
          }
        }
        if (deductedTotal > 0) {
          const k = `${leg.bidId}::${pName}`;
          soldByBidAndProd.set(k, (soldByBidAndProd.get(k) || 0) + deductedTotal);
        }
      });
    });

    const deletedBidIds = new Set<string>();
    const updatedBidsMap = new Map<string, SurplusBidItem[]>();
    const nextBids: SurplusBid[] = [];

    state.surplusBids.forEach((b) => {
      const hasAnyFulfilled = b.items.some(
        (it) => (soldByBidAndProd.get(`${b.id}::${it.product.trim()}`) || 0) > 0
      );
      if (!hasAnyFulfilled) {
        nextBids.push(b);
        return;
      }
      if (b.isBundle) {
        deletedBidIds.add(b.id);
        return;
      }
      const remainingItems: SurplusBidItem[] = [];
      b.items.forEach((it) => {
        const key = `${b.id}::${it.product.trim()}`;
        const soldHere = soldByBidAndProd.get(key) || 0;
        const remItemKg = Math.max(0, it.kg - soldHere);
        if (remItemKg > 0) {
          remainingItems.push({ ...it, kg: remItemKg });
        }
      });
      if (remainingItems.length === 0) {
        deletedBidIds.add(b.id);
      } else {
        updatedBidsMap.set(b.id, remainingItems);
        nextBids.push({ ...b, items: remainingItems });
      }
    });

    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: `ขายของเหลือวันนี้ตามแผน (${plan.soldTodayKg.toLocaleString()} กก.) รับเงินสด ${plan.cashToday.toLocaleString()} บ.`,
    };

    setState((prev) => ({
      ...prev,
      surplusLots: nextLots,
      surplusBids: nextBids,
      auditLogs: [logEntry, ...prev.auditLogs],
    }));

    if (user && workspaceId) {
      const lotsPath = `workspaces/${workspaceId}/surplusLots`;
      const bidsPath = `workspaces/${workspaceId}/surplusBids`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      nextLots.forEach((lot) => {
        if (changedLotIds.has(lot.id)) {
          batch.update(doc(db, lotsPath, lot.id), {
            remainingKg: lot.remainingKg,
            soldKg: lot.soldKg,
            condition: lot.condition,
            updatedAt: serverTimestamp(),
          });
        }
      });
      deletedBidIds.forEach((bidId) => {
        batch.delete(doc(db, bidsPath, bidId));
      });
      updatedBidsMap.forEach((items, bidId) => {
        batch.update(doc(db, bidsPath, bidId), {
          items: items.slice(0, 40).map((it) => ({
            product: String(it.product).slice(0, 80),
            kg: Math.max(0, Number(it.kg) || 0),
            pricePerKg: Math.max(0, Number(it.pricePerKg) || 0),
          })),
          updatedAt: serverTimestamp(),
        });
      });
      if (workspaceOwnerId) {
        batch.set(doc(db, logPath, logEntry.id), {
          ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
          createdAt: serverTimestamp(),
        });
      }
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, lotsPath));
    }
    showToast(`ปิดการขายวันนี้ ${plan.cashToday.toLocaleString()} บ. แล้ว!`);
  };

  const toggleSurplusBidBundle = (idOrIds: string | string[]) => {
    const idList = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
    const targetIds = new Set(idList);
    const targets = state.surplusBids.filter((b) => targetIds.has(b.id));
    if (targets.length === 0) return;

    const currentlyAllBundle = targets.every((b) => b.isBundle);
    const nextIsBundle = !currentlyAllBundle;
    const nextTag = nextIsBundle ? 'ต้องรับทั้งชุด' : '';

    setState((prev) => ({
      ...prev,
      surplusBids: prev.surplusBids.map((b) =>
        targetIds.has(b.id) ? { ...b, isBundle: nextIsBundle, tag: nextTag || undefined } : b
      ),
    }));
    if (user && workspaceId) {
      const bidsPath = `workspaces/${workspaceId}/surplusBids`;
      const batch = writeBatch(db);
      targets.forEach((t) => {
        batch.update(doc(db, bidsPath, t.id), {
          isBundle: nextIsBundle,
          tag: nextTag,
          updatedAt: serverTimestamp(),
        });
      });
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.UPDATE, bidsPath));
    }
    showToast(
      nextIsBundle
        ? `ตั้ง ${targets[0].customer} เป็น "รับทั้งชุด (ไม่แยก)" แล้ว`
        : `ปลดล็อก ${targets[0].customer} เป็น "แยกขายรายตัวได้" แล้ว`
    );
  };

  const sellProductToBid = (bidIdOrIds: string | string[], product: string): boolean => {
    const idList = Array.isArray(bidIdOrIds) ? bidIdOrIds : [bidIdOrIds];
    const targetIds = new Set(idList);
    const matchingBids = state.surplusBids.filter((b) => targetIds.has(b.id));
    if (matchingBids.length === 0) return false;
    const pName = product.trim();

    const matchingItemsWithBid: { bidId: string; item: SurplusBidItem }[] = [];
    matchingBids.forEach((b) => {
      b.items.forEach((it) => {
        if (it.product.trim() === pName && it.kg > 0) {
          matchingItemsWithBid.push({ bidId: b.id, item: it });
        }
      });
    });
    if (matchingItemsWithBid.length === 0) return false;

    const nextLots = state.surplusLots.map((lot) => ({ ...lot }));
    const changedLotIds = new Set<string>();
    let soldKg = 0;
    let cashTotal = 0;

    matchingItemsWithBid.forEach(({ item }) => {
      let toDeduct = item.kg;
      for (const lot of nextLots) {
        if (lot.product.trim() === pName && lot.remainingKg > 0 && toDeduct > 0) {
          const take = Math.min(lot.remainingKg, toDeduct);
          lot.remainingKg -= take;
          lot.soldKg += take;
          toDeduct -= take;
          soldKg += take;
          cashTotal += take * item.pricePerKg;
          changedLotIds.add(lot.id);
        }
      }
    });

    if (soldKg <= 0) {
      showToast(`ไม่มีสต็อก ${pName} คงเหลือสำหรับขาย`);
      return false;
    }

    const deletedBidIds = new Set<string>();
    const updatedBids = new Map<string, SurplusBidItem[]>();
    matchingBids.forEach((b) => {
      const remainingItems = b.items.filter((it) => it.product.trim() !== pName);
      if (remainingItems.length === 0) {
        deletedBidIds.add(b.id);
      } else {
        updatedBids.set(b.id, remainingItems);
      }
    });

    const roundedCash = Math.round(cashTotal);
    const customerLabel = matchingBids[0].customer;
    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: `ขาย ${pName} ${soldKg.toLocaleString()} กก. ให้ ${customerLabel} (${roundedCash.toLocaleString()} บ.)`,
    };

    setState((prev) => ({
      ...prev,
      surplusLots: nextLots,
      surplusBids: prev.surplusBids
        .filter((b) => !deletedBidIds.has(b.id))
        .map((b) => {
          const rem = updatedBids.get(b.id);
          return rem ? { ...b, items: rem, isBundle: false } : b;
        }),
      auditLogs: [logEntry, ...prev.auditLogs],
    }));

    if (user && workspaceId) {
      const lotsPath = `workspaces/${workspaceId}/surplusLots`;
      const bidsPath = `workspaces/${workspaceId}/surplusBids`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      nextLots.forEach((lot) => {
        if (changedLotIds.has(lot.id)) {
          batch.update(doc(db, lotsPath, lot.id), {
            remainingKg: lot.remainingKg,
            soldKg: lot.soldKg,
            condition: lot.condition,
            updatedAt: serverTimestamp(),
          });
        }
      });
      deletedBidIds.forEach((bidId) => {
        batch.delete(doc(db, bidsPath, bidId));
      });
      updatedBids.forEach((remainingItems, bidId) => {
        batch.update(doc(db, bidsPath, bidId), {
          items: remainingItems.slice(0, 40).map((it) => ({
            product: String(it.product).slice(0, 80),
            kg: Math.max(0, Number(it.kg) || 0),
            pricePerKg: Math.max(0, Number(it.pricePerKg) || 0),
          })),
          isBundle: false,
          updatedAt: serverTimestamp(),
        });
      });
      if (workspaceOwnerId) {
        batch.set(doc(db, logPath, logEntry.id), {
          ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
          createdAt: serverTimestamp(),
        });
      }
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, lotsPath));
    }

    showToast(`ขาย ${pName} ${soldKg.toLocaleString()} กก. ให้ ${customerLabel} แล้ว!`);
    return true;
  };

  const executeSurplusBid = (bidIdOrIds: string | string[]): boolean => {
    const idList = Array.isArray(bidIdOrIds) ? bidIdOrIds : [bidIdOrIds];
    const targetIds = new Set(idList);
    const matchingBids = state.surplusBids.filter((b) => targetIds.has(b.id));
    if (matchingBids.length === 0) return false;

    const availableMap: Record<string, number> = {};
    state.surplusLots.forEach((l) => {
      if (l.remainingKg > 0) {
        const p = l.product.trim();
        availableMap[p] = (availableMap[p] || 0) + l.remainingKg;
      }
    });

    for (const b of matchingBids) {
      if (b.isBundle) {
        for (const item of b.items) {
          if ((availableMap[item.product.trim()] || 0) < item.kg) {
            showToast(`สต็อก ${item.product} ไม่พอสำหรับรับทั้งชุด`);
            return false;
          }
        }
      }
    }

    const nextLots = state.surplusLots.map((lot) => ({ ...lot }));
    const changedLotIds = new Set<string>();
    let soldKg = 0;
    let cashTotal = 0;

    matchingBids.forEach((bid) => {
      bid.items.forEach((item) => {
        let toDeduct = item.kg;
        const pName = item.product.trim();
        for (const lot of nextLots) {
          if (lot.product.trim() === pName && lot.remainingKg > 0 && toDeduct > 0) {
            const take = Math.min(lot.remainingKg, toDeduct);
            lot.remainingKg -= take;
            lot.soldKg += take;
            toDeduct -= take;
            soldKg += take;
            cashTotal += take * item.pricePerKg;
            changedLotIds.add(lot.id);
          }
        }
      });
    });

    if (soldKg <= 0) {
      showToast('ไม่มีสต็อกเพียงพอสำหรับข้อเสนอนี้');
      return false;
    }

    const roundedCash = Math.round(cashTotal);
    const customerLabel = matchingBids[0].customer;
    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: `ปิดการขายของเหลือให้ ${customerLabel} (${soldKg.toLocaleString()} กก. · ${roundedCash.toLocaleString()} บ.)`,
    };

    setState((prev) => ({
      ...prev,
      surplusLots: nextLots,
      surplusBids: prev.surplusBids.filter((b) => !targetIds.has(b.id)),
      auditLogs: [logEntry, ...prev.auditLogs],
    }));

    if (user && workspaceId) {
      const lotsPath = `workspaces/${workspaceId}/surplusLots`;
      const bidsPath = `workspaces/${workspaceId}/surplusBids`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      nextLots.forEach((lot) => {
        if (changedLotIds.has(lot.id)) {
          batch.update(doc(db, lotsPath, lot.id), {
            remainingKg: lot.remainingKg,
            soldKg: lot.soldKg,
            condition: lot.condition,
            updatedAt: serverTimestamp(),
          });
        }
      });
      matchingBids.forEach((b) => {
        batch.delete(doc(db, bidsPath, b.id));
      });
      if (workspaceOwnerId) {
        batch.set(doc(db, logPath, logEntry.id), {
          ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
          createdAt: serverTimestamp(),
        });
      }
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, lotsPath));
    }

    showToast(`ปิดการขายให้ ${customerLabel} (${roundedCash.toLocaleString()} บ.) แล้ว!`);
    return true;
  };

  const confirmCustomerOrder = (customerName?: string, reservationIds?: string[]) => {
    const targetName = customerName || selectedConfirmCustomer || state.customerConfirmState.customerName;
    const nowTime = formatNowTime();
    const targetIds = reservationIds
      ? new Set(reservationIds)
      : new Set(
          state.reservations
            .filter((r) => r.customer === targetName && r.status === 'จอง')
            .map((r) => r.id)
        );
    const nextConfirmState = {
      customerName: targetName,
      hasUnreadChange: false,
      confirmedAt: `วันนี้ เวลา ${nowTime} (บันทึกลงระบบแล้ว)`,
      changeMessage: '',
    };
    const logEntry = {
      id: makeDocId('log'),
      time: nowTime,
      message: `${targetName} กดยืนยันยอดสั่งซื้อผ่านลิงก์แล้ว`,
    };

    applyReservationsMutation(
      (prevAll) =>
        prevAll.map((r) => (targetIds.has(r.id) ? { ...r, status: 'คอนเฟิร์ม' } : r)),
      (prev) => ({
        customerConfirmState: nextConfirmState,
        auditLogs: [logEntry, ...prev.auditLogs],
      })
    );

    if (user && workspaceId) {
      const wsRef = doc(db, `workspaces/${workspaceId}`);
      const resPath = `workspaces/${workspaceId}/reservations`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      batch.update(wsRef, {
        customerConfirmState: nextConfirmState,
        updatedAt: serverTimestamp(),
      });
      targetIds.forEach((resId) => {
        const resItem = state.reservations.find((r) => r.id === resId);
        if (resItem && resItem.status !== 'ยกเลิก') {
          batch.update(doc(db, resPath, resId), {
            status: 'คอนเฟิร์ม',
            updatedAt: serverTimestamp(),
          });
        }
      });
      if (workspaceOwnerId) {
        batch.set(doc(db, logPath, logEntry.id), {
          ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
          createdAt: serverTimestamp(),
        });
      }
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, resPath));
    }
    showToast('ยืนยันยอดเรียบร้อยแล้ว');
  };

  const addProduct = (rawName: string): boolean => {
    const name = rawName.trim().slice(0, 80);
    if (!name || state.products.includes(name) || state.products.length >= 30) return false;
    setState((prev) => {
      const nextProducts = [...prev.products, name];
      const nextPrices = { ...prev.announcedPrices, [name]: 60 };
      const nextShiftProd = { ...prev.shiftProduction };
      Object.keys(nextShiftProd).forEach((sid) => {
        nextShiftProd[sid] = { ...nextShiftProd[sid], [name]: 0 };
      });
      const chanMap: Record<string, number> = {};
      prev.channels.forEach((c) => {
        chanMap[c] = 0;
      });
      const nextDed = { ...prev.deductions, [name]: { ...chanMap } };
      const nextDeductsByDay = { ...(prev.deductionsByDay || {}) };
      DAYS_FULL.forEach((_, idx) => {
        nextDeductsByDay[idx] = {
          ...(nextDeductsByDay[idx] || {}),
          [name]: { ...chanMap },
        };
      });
      const nextDedByShift = {
        A: { ...prev.deductionsByShift.A, [name]: { ...chanMap } },
        B: { ...prev.deductionsByShift.B, [name]: { ...chanMap } },
      };
      const nextDraft: AppState = {
        ...prev,
        products: nextProducts,
        announcedPrices: nextPrices,
        shiftProduction: nextShiftProd,
        deductions: nextDed,
        deductionsByDay: nextDeductsByDay,
        deductionsByShift: nextDedByShift,
      };
      const nextPlan = extractWeekPlanFromState(nextDraft, prev.weekStartDate);
      void syncWeekPlanCloud(prev.weekStartDate, nextPlan);
      void syncWorkspacePatch({
        products: nextProducts,
        announcedPrices: nextPrices,
      });
      return {
        ...nextDraft,
        weeklyPlans: { ...(prev.weeklyPlans || {}), [prev.weekStartDate]: nextPlan },
      };
    });
    showToast('เพิ่มสินค้าแล้ว');
    return true;
  };

  const removeProduct = (name: string) => {
    if (state.products.length <= 1) return;
    setState((prev) => {
      const nextProducts = prev.products.filter((p) => p !== name);
      void syncWorkspacePatch({ products: nextProducts });
      return { ...prev, products: nextProducts };
    });
    showToast('ลบสินค้าแล้ว');
  };

  const addChannel = (rawName: string): boolean => {
    const name = rawName.trim().slice(0, 80);
    if (!name || state.channels.includes(name) || state.channels.length >= 20) return false;
    setState((prev) => {
      const nextChannels = [...prev.channels, name];
      void syncWorkspacePatch({ channels: nextChannels });
      return { ...prev, channels: nextChannels };
    });
    showToast('เพิ่มช่องหักแล้ว');
    return true;
  };

  const removeChannel = (name: string) => {
    if (state.channels.length <= 1) return;
    setState((prev) => {
      const nextChannels = prev.channels.filter((c) => c !== name);
      void syncWorkspacePatch({ channels: nextChannels });
      return { ...prev, channels: nextChannels };
    });
    showToast('ลบช่องหักแล้ว');
  };

  const updateDiscountRules = (patch: Partial<DiscountRules>) => {
    setState((prev) => {
      const nextRules = { ...prev.discountRules, ...patch };
      void syncWorkspacePatch({ discountRules: nextRules });
      return { ...prev, discountRules: nextRules };
    });
    showToast('บันทึกเกณฑ์แล้ว');
  };

  const updatePin = (newPin: string) => {
    const cleaned = newPin.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length === 4) {
      setState((prev) => {
        void syncWorkspacePatch({ pin: cleaned });
        return { ...prev, pin: cleaned };
      });
      showToast('เปลี่ยนรหัส PIN แล้ว');
    }
  };

  const exportBackupJson = () => JSON.stringify(state, null, 2);

  const restoreBackupJson = (raw: string): boolean => {
    try {
      const parsed = JSON.parse(raw) as AppState;
      if (!parsed.products || !parsed.shiftProduction) return false;
      const targetWeek = parsed.weekStartDate || getCurrentSundayIso();
      const targetAnchor = parsed.legacyWeekStartDate || targetWeek;
      const restoredRes = (parsed.reservations || []).map((r) => ({
        ...r,
        weekStartDate: r.weekStartDate || targetWeek,
      }));
      const merged: AppState = {
        ...INITIAL_STATE,
        ...parsed,
        weekStartDate: targetWeek,
        legacyWeekStartDate: targetAnchor,
        archivedWeeks: parsed.archivedWeeks || [],
        closedShifts: parsed.closedShifts || {},
        deductionsByDay: parsed.deductionsByDay || INITIAL_STATE.deductionsByDay,
        pendingOrders: parsed.pendingOrders || [],
        weeklyPlans: {
          ...(parsed.weeklyPlans || {}),
          [targetWeek]: extractWeekPlanFromState(
            { ...INITIAL_STATE, ...parsed, weekStartDate: targetWeek },
            targetWeek
          ),
        },
        reservations: restoredRes,
      };
      allReservationsRef.current = restoredRes;
      setAllReservations(restoredRes);
      try {
        localStorage.setItem(ALL_RES_STORAGE_KEY, JSON.stringify(restoredRes));
      } catch {
        // ignore
      }
      setState(merged);
      if (user && workspaceId && workspaceOwnerId) {
        void syncWorkspacePatch(buildWorkspaceDocPayload(merged, workspaceOwnerId));
        void syncWeekPlanCloud(targetWeek, merged.weeklyPlans![targetWeek]);
      }
      showToast('กู้คืนข้อมูลสำเร็จ');
      return true;
    } catch {
      return false;
    }
  };

  const resetDemoData = async () => {
    const emptyShiftProd = buildEmptyProduction(state.products);
    const emptyProdCh = buildEmptyProductChannelMap(state.products, state.channels);
    const emptyDedByDay = buildEmptyDeductionsByDay(state.products, state.channels);
    const resetWeek = getCurrentSundayIso();
    const resetLogEntry: AuditLogEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: 'รีเซ็ตระบบเริ่มใหม่ทั้งหมดจาก 0',
    };

    const clearedState: AppState = {
      ...INITIAL_STATE,
      pin: state.pin,
      weekStartDate: resetWeek,
      legacyWeekStartDate: resetWeek,
      weeklyPlans: {},
      products: state.products,
      channels: state.channels,
      announcedPrices: state.announcedPrices,
      surplusProducts: state.surplusProducts || [],
      surplusPrices: state.surplusPrices || {},
      discountRules: state.discountRules,
      shiftProduction: emptyShiftProd,
      closedShifts: {},
      deductions: emptyProdCh,
      deductionsByDay: emptyDedByDay,
      deductionsByShift: { A: emptyProdCh, B: emptyProdCh },
      reservations: [],
      pendingOrders: [],
      approvals: [],
      surplusLots: [],
      surplusBids: [],
      archivedWeeks: [],
      auditLogs: [resetLogEntry],
    };

    const resIds = new Set(allReservationsRef.current.map((r) => r.id));
    const poIds = new Set((state.pendingOrders || []).map((o) => o.id));
    const lotIds = new Set(state.surplusLots.map((l) => l.id));
    const bidIds = new Set(state.surplusBids.map((b) => b.id));
    const approvalIds = new Set((state.approvals || []).map((a) => a.id));
    const weekIds = new Set(Array.from(cloudKnownWeekIdsRef.current));
    const dailyPlanIds = new Set<string>();

    // Also include any IDs already persisted in local daily control plans
    try {
      const rawPlans = localStorage.getItem('siam_poultry_daily_control_plans_v1');
      if (rawPlans) {
        const parsedPlans = JSON.parse(rawPlans) as Record<string, unknown>;
        Object.keys(parsedPlans || {}).forEach((k) => dailyPlanIds.add(k));
      }
    } catch {
      // ignore
    }

    if (user && workspaceId && workspaceOwnerId) {
      const isOwnerOrAdmin =
        user.uid === workspaceOwnerId || user.email === 'salesiamfeed2026@gmail.com';
      const collectIds = async (subName: string, target: Set<string>) => {
        try {
          const snap = await getDocs(collection(db, 'workspaces', workspaceId, subName));
          snap.docs.forEach((d) => target.add(d.id));
        } catch {
          // ignore read error for optional collections
        }
      };

      await Promise.all([
        collectIds('reservations', resIds),
        collectIds('pendingOrders', poIds),
        collectIds('surplusLots', lotIds),
        collectIds('surplusBids', bidIds),
        ...(isOwnerOrAdmin
          ? [
              collectIds('weeks', weekIds),
              collectIds('dailyPlans', dailyPlanIds),
              collectIds('approvals', approvalIds),
            ]
          : []),
      ]);

      const wsRef = doc(db, `workspaces/${workspaceId}`);
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      ops.push((batch) =>
        batch.update(wsRef, {
          ...buildWorkspaceDocPayload(clearedState, workspaceOwnerId),
          updatedAt: serverTimestamp(),
        })
      );
      ops.push((batch) =>
        batch.set(doc(db, 'workspaces', workspaceId, 'auditLogs', resetLogEntry.id), {
          ...buildAuditLogDocPayload(resetLogEntry, workspaceOwnerId),
          createdAt: serverTimestamp(),
        })
      );

      resIds.forEach((id) =>
        ops.push((batch) => batch.delete(doc(db, 'workspaces', workspaceId, 'reservations', id)))
      );
      poIds.forEach((id) =>
        ops.push((batch) => batch.delete(doc(db, 'workspaces', workspaceId, 'pendingOrders', id)))
      );
      lotIds.forEach((id) =>
        ops.push((batch) => batch.delete(doc(db, 'workspaces', workspaceId, 'surplusLots', id)))
      );
      bidIds.forEach((id) =>
        ops.push((batch) => batch.delete(doc(db, 'workspaces', workspaceId, 'surplusBids', id)))
      );
      if (isOwnerOrAdmin) {
        weekIds.forEach((id) =>
          ops.push((batch) => batch.delete(doc(db, 'workspaces', workspaceId, 'weeks', id)))
        );
        dailyPlanIds.forEach((id) =>
          ops.push((batch) => batch.delete(doc(db, 'workspaces', workspaceId, 'dailyPlans', id)))
        );
        approvalIds.forEach((id) =>
          ops.push((batch) => batch.delete(doc(db, 'workspaces', workspaceId, 'approvals', id)))
        );
      }

      // Commit in safe chunks of 400 ops (Firestore max is 500 per batch)
      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        ops.slice(i, i + 400).forEach((applyOp) => applyOp(batch));
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}`);
        }
      }
    }

    allReservationsRef.current = [];
    setAllReservations([]);
    cloudKnownWeekIdsRef.current.clear();
    setState(clearedState);
    setSelectedConfirmCustomer('');

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clearedState));
      localStorage.setItem(ALL_RES_STORAGE_KEY, '[]');
      localStorage.setItem('siam_poultry_invoices_v1', '[]');
      localStorage.setItem('siam_poultry_daily_control_plans_v1', '{}');
    } catch {
      // ignore storage errors
    }

    showToast('รีเซ็ตข้อมูลทั้งหมดเริ่มจาก 0 เรียบร้อยแล้ว!');
  };

  // Derived metrics across the whole system (excluding closed/holiday shifts)
  const totalWeeklyProductionKg = useMemo(() => {
    return SHIFTS_14.reduce((sum, sh) => {
      if (state.closedShifts?.[sh.id]) return sum;
      const shiftMap = state.shiftProduction[sh.id] || {};
      return sum + state.products.reduce((s, prod) => s + (shiftMap[prod] || 0), 0);
    }, 0);
  }, [state.shiftProduction, state.products, state.closedShifts]);

  // Weekly deducted kg across ALL 7 open Sale Days (0..6)
  const totalWeeklyDeductedKg = useMemo(() => {
    let sum = 0;
    for (let d = 0; d < 7; d++) {
      const info = getSaleDayInfo(d);
      if (!info.isSaleDayClosed) {
        sum += info.rows.reduce((s, r) => s + r.deductedKg, 0);
      }
    }
    return sum;
  }, [
    state.products,
    state.channels,
    state.closedShifts,
    state.deductions,
    state.deductionsByDay,
    state.shiftProduction,
    state.reservations,
  ]);

  const reconciliationRows = useMemo(() => {
    const monInfo = getSaleDayInfo(1);
    return state.products.map((prod) => {
      const monRow = monInfo.rows.find((r) => r.product === prod);
      const saleDaySourceKg = monRow?.sourceKg || 0;
      const saleDayReservedKg = monRow?.reservedKg || 0;
      const saleDayRemainingKg = monRow?.remainingKg || 0;

      // Weekly deducted across all open sale days for this product
      let weeklyDeductedProdKg = 0;
      for (let d = 0; d < 7; d++) {
        const dInfo = getSaleDayInfo(d);
        if (!dInfo.isSaleDayClosed) {
          weeklyDeductedProdKg += dInfo.rows.find((r) => r.product === prod)?.deductedKg || 0;
        }
      }

      const baseProd = normalizeProductBaseName(prod);
      const reservedKg = state.reservations
        .filter((r) => r.status !== 'ยกเลิก' && normalizeProductBaseName(r.product) === baseProd)
        .reduce((s, r) => s + r.kg, 0);

      const weeklyProdKg = SHIFTS_14.reduce((s, sh) => {
        if (state.closedShifts?.[sh.id]) return s;
        return s + (state.shiftProduction[sh.id]?.[prod] || 0);
      }, 0);

      return {
        product: prod,
        saleDaySourceKg,
        saleDayReservedKg,
        saleDayRemainingKg,
        sourceKg: weeklyProdKg,
        deductedKg: weeklyDeductedProdKg,
        reservedKg,
        remainingKg: Math.max(0, weeklyProdKg - weeklyDeductedProdKg - reservedKg),
      };
    });
  }, [
    state.products,
    state.shiftProduction,
    state.closedShifts,
    state.deductions,
    state.deductionsByDay,
    state.channels,
    state.reservations,
  ]);

  // Smart prioritization ("ควรลงใครก่อน") for pending incoming orders
  const prioritizedPendingOrders = useMemo<PrioritizedPendingOrder[]>(() => {
    const pendingList = (state.pendingOrders || []).filter((o) => o.status === 'pending');
    if (pendingList.length === 0) return [];

    const todayIdx = new Date().getDay();
    const saleDayInfoMap: Record<number, SaleDayInfo> = {};
    for (let d = 0; d < 7; d++) {
      saleDayInfoMap[d] = getSaleDayInfo(d);
    }

    const scored = pendingList.map((order) => {
      const totalKg = order.items.reduce((s, it) => s + (Number(it.kg) || 0), 0);
      const totalBaht = Math.round(
        order.items.reduce(
          (s, it) => s + (it.useAnnouncedPrice ? 0 : (Number(it.kg) || 0) * (Number(it.price) || 0)),
          0
        )
      );

      let score = 0;
      const reasons: string[] = [];

      if (order.priority === 'urgent') {
        score += 1000;
        reasons.push('ด่วน / VIP');
      } else if (order.priority === 'normal') {
        score += 300;
      } else {
        score += 50;
      }

      if (order.paidDeposit) {
        score += 450;
        reasons.push('โอนมัดจำแล้ว');
      }

      let shortKg = 0;
      let hasClosedShiftTarget = false;
      let isTight = false;

      if (order.orderType === 'daily') {
        score += 350; // Fixed-day orders should be placed before flexible lump-sum orders
        const daySet = new Set<number>();
        let hasShiftB = false;
        let minOffset = 7;

        const reqBySlotProd: Record<string, { dayIdx: number; shiftCode: ShiftCode; prod: string; kg: number }> = {};

        order.items.forEach((it) => {
          const dIdx = typeof it.dayIndex === 'number' ? ((it.dayIndex % 7) + 7) % 7 : 1;
          const sCode: ShiftCode = it.shiftCode === 'B' ? 'B' : 'A';
          daySet.add(dIdx);
          if (sCode === 'B') hasShiftB = true;
          const offset = (dIdx - todayIdx + 7) % 7;
          if (offset < minOffset) minOffset = offset;

          const info = saleDayInfoMap[dIdx];
          const isSlotClosed = sCode === 'B' ? info.isCurrBClosed : info.isCurrAClosed;
          if (isSlotClosed) {
            hasClosedShiftTarget = true;
          }
          const baseProd = normalizeProductBaseName(it.product);
          const key = `${dIdx}__${sCode}__${baseProd}`;
          if (!reqBySlotProd[key]) {
            reqBySlotProd[key] = { dayIdx: dIdx, shiftCode: sCode, prod: baseProd, kg: 0 };
          }
          reqBySlotProd[key].kg += Number(it.kg) || 0;
        });

        score += (7 - minOffset) * 25;
        if (hasShiftB) {
          score += 60;
          reasons.push('มีรอบค่ำ (20:00–04:00)');
        }
        const dayLabels = Array.from(daySet)
          .sort((a, b) => a - b)
          .map((d) => DAYS_SHORT[d])
          .join(', ');
        reasons.push(`ย่อยรายวัน (ล็อกวัน ${dayLabels})`);

        Object.values(reqBySlotProd).forEach((entry) => {
          const info = saleDayInfoMap[entry.dayIdx];
          const slotStock =
            entry.shiftCode === 'B' ? info.tonightBShiftStock : info.currAShiftStock;
          const row = slotStock.rows.find(
            (r) => normalizeProductBaseName(r.product) === entry.prod
          );
          const avail = row ? row.remainingKg : 0;
          if (entry.kg > avail) {
            shortKg += entry.kg - avail;
          } else if (avail > 0 && entry.kg >= avail * 0.7) {
            isTight = true;
          }
        });
      } else {
        // Lump-sum order
        reasons.push('สั่งเป็นก้อน (กระจายกะว่างได้)');
        score += Math.min(120, Math.round(totalKg / 200));

        const reqByProd: Record<string, number> = {};
        order.items.forEach((it) => {
          const baseProd = normalizeProductBaseName(it.product);
          reqByProd[baseProd] = (reqByProd[baseProd] || 0) + (Number(it.kg) || 0);
        });
        Object.entries(reqByProd).forEach(([baseProd, reqKg]) => {
          const row = reconciliationRows.find(
            (r) => normalizeProductBaseName(r.product) === baseProd
          );
          const avail = row ? row.remainingKg : 0;
          if (reqKg > avail) {
            shortKg += reqKg - avail;
          } else if (avail > 0 && reqKg >= avail * 0.7) {
            isTight = true;
          }
        });
      }

      let stockReadiness: 'ready' | 'tight' | 'short' = 'ready';
      let stockNote = 'สต็อกพอ ลงได้ทันที';
      if (hasClosedShiftTarget) {
        stockReadiness = 'short';
        stockNote = 'มีวัน/กะที่ลูกค้าขอปิดวันหยุดอยู่';
      } else if (shortKg > 0) {
        stockReadiness = 'short';
        stockNote = `สต็อกตอนนี้ขาด ${shortKg.toLocaleString()} กก.`;
      } else if (isTight) {
        stockReadiness = 'tight';
        stockNote = 'สต็อกตึง (ใช้ >70% ของยอดเหลือ)';
      }

      if (stockReadiness === 'ready') {
        score += 40;
      }

      return {
        order,
        priorityScore: score,
        totalKg,
        totalBaht,
        stockReadiness,
        shortKg,
        stockNote,
        reasons,
      };
    });

    scored.sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      return b.totalKg - a.totalKg;
    });

    return scored.map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
  }, [
    state.pendingOrders,
    state.closedShifts,
    state.shiftProduction,
    state.deductions,
    state.deductionsByDay,
    state.channels,
    state.reservations,
    state.products,
    reconciliationRows,
  ]);

  const pendingOrdersCount = prioritizedPendingOrders.length;
  const pendingOrdersTotalKg = useMemo(
    () => prioritizedPendingOrders.reduce((s, p) => s + p.totalKg, 0),
    [prioritizedPendingOrders]
  );

  const totalMondayDeductedKg = useMemo(() => {
    const monInfo = getSaleDayInfo(1);
    return monInfo.rows.reduce((s, r) => s + r.deductedKg, 0);
  }, [state.products, state.channels, state.closedShifts, state.deductions, state.deductionsByDay]);

  const totalChannelsDeductedKg = totalWeeklyDeductedKg;

  const totalReservedKg = useMemo(
    () => reconciliationRows.reduce((s, r) => s + r.reservedKg, 0),
    [reconciliationRows]
  );

  const totalRemainingPreorderSignedKg = useMemo(
    () => totalWeeklyProductionKg - totalChannelsDeductedKg - totalReservedKg,
    [totalWeeklyProductionKg, totalChannelsDeductedKg, totalReservedKg]
  );

  const totalRemainingPreorderKg = useMemo(
    () => Math.max(0, totalRemainingPreorderSignedKg),
    [totalRemainingPreorderSignedKg]
  );

  const totalSurplusRemainingKg = useMemo(
    () => state.surplusLots.reduce((s, l) => s + l.remainingKg, 0),
    [state.surplusLots]
  );

  const archiveAndStartNextWeek = () => {
    const oldWeek = state.weekStartDate;
    const oldPlan = extractWeekPlanFromState(state, oldWeek);
    const summary: ArchivedWeekSummary = {
      id: makeDocId('wk'),
      weekStartDate: oldWeek,
      weekRangeLabel: formatThaiWeekRange(oldWeek),
      totalProdKg: totalWeeklyProductionKg,
      totalDeductedKg: totalChannelsDeductedKg,
      totalReservedKg,
      closedAt: formatNowTime(),
    };
    const nextStart = shiftWeekStartDate(oldWeek, 1);
    const finalizedPoIds = (state.pendingOrders || [])
      .filter((o) => o.status !== 'pending')
      .map((o) => o.id);
    const remainingPendingOrders = (state.pendingOrders || []).filter((o) => o.status === 'pending');

    const logEntry = {
      id: makeDocId('log'),
      time: formatNowTime(),
      message: `ปิดรอบสัปดาห์ ${summary.weekRangeLabel} (รวมจอง ${totalReservedKg.toLocaleString()} กก.) → เปิดรอบ ${formatThaiWeekRange(nextStart)}`,
    };
    const nextArchived = [summary, ...(state.archivedWeeks || [])].slice(0, 52);

    setState((prev) => {
      const nextWeeklyPlans = {
        ...(prev.weeklyPlans || {}),
        [oldWeek]: oldPlan,
      };
      const existingNextPlan = nextWeeklyPlans[nextStart];
      const resolvedNextPlan =
        existingNextPlan ||
        createBlankWeekPlan(nextStart, prev.products, prev.channels, prev.announcedPrices);
      const anchor = prev.legacyWeekStartDate || oldWeek;
      return {
        ...prev,
        weekStartDate: nextStart,
        legacyWeekStartDate: anchor,
        archivedWeeks: nextArchived,
        weeklyPlans: nextWeeklyPlans,
        announcedPrices: resolvedNextPlan.announcedPrices,
        specialPriceNote: resolvedNextPlan.specialPriceNote,
        shiftProduction: resolvedNextPlan.shiftProduction,
        closedShifts: resolvedNextPlan.closedShifts,
        deductionMode: resolvedNextPlan.deductionMode,
        deductions: resolvedNextPlan.deductions,
        deductionsByDay: resolvedNextPlan.deductionsByDay,
        deductionsByShift: resolvedNextPlan.deductionsByShift,
        reservations: filterReservationsForWeek(allReservationsRef.current, nextStart, anchor),
        pendingOrders: remainingPendingOrders,
        auditLogs: [logEntry, ...prev.auditLogs],
      };
    });

    if (hasWeekPlanData(oldPlan) || cloudKnownWeekIdsRef.current.has(oldWeek)) {
      void syncWeekPlanCloud(oldWeek, oldPlan);
    }

    if (user && workspaceId) {
      const wsRef = doc(db, `workspaces/${workspaceId}`);
      const poPath = `workspaces/${workspaceId}/pendingOrders`;
      const logPath = `workspaces/${workspaceId}/auditLogs`;
      const batch = writeBatch(db);
      batch.update(wsRef, {
        weekStartDate: nextStart,
        archivedWeeks: nextArchived,
        updatedAt: serverTimestamp(),
      });
      finalizedPoIds.forEach((id) => {
        batch.delete(doc(db, poPath, id));
      });
      if (workspaceOwnerId) {
        batch.set(doc(db, logPath, logEntry.id), {
          ...buildAuditLogDocPayload(logEntry, workspaceOwnerId),
          createdAt: serverTimestamp(),
        });
      }
      void batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, poPath));
    }

    showToast(`ปิดรอบและขึ้นสัปดาห์ใหม่: ${formatThaiWeekRange(nextStart)} (ย้อนดูรอบเก่าได้เสมอ)`);
  };

  const savedWeekDates = useMemo(() => {
    const set = new Set<string>();
    Object.entries(state.weeklyPlans || {}).forEach(([w, plan]) => {
      if (hasWeekPlanData(plan)) set.add(w);
    });
    const anchor = state.legacyWeekStartDate || state.weekStartDate;
    allReservations.forEach((r) => {
      set.add(r.weekStartDate || anchor);
    });
    return Array.from(set).sort();
  }, [state.weeklyPlans, state.legacyWeekStartDate, state.weekStartDate, allReservations]);

  const isCurrentWeekSaved = savedWeekDates.includes(state.weekStartDate);

  const value: AppContextValue = {
    state,
    screen,
    setScreen,
    preorderTab,
    setPreorderTab,
    preorderReserveMode,
    setPreorderReserveMode,
    surplusTab,
    setSurplusTab,
    dailyControlTab,
    setDailyControlTab,
    openDailyControl,
    workMode,
    setWorkMode,
    enterWorkMode,
    openModeSelect,
    isDark,
    toggleTheme,
    setDarkTheme,
    isUnlocked,
    unlockWithPin,
    lockApp,
    toastMessage,
    showToast,
    user,
    authReady,
    cloudStatus,
    workspaceId,
    workspaceOwnerId,
    isWorkspaceOwner: isWorkspaceOwnerUser,
    activeTeamLinkHash,
    teamPasscodeHint,
    teamMembers,
    authError,
    isSigningInGoogle,
    isSyncingTeamLink,
    clearAuthError,
    retryCloudSync,
    signInWithGoogle,
    signOutGoogle,
    setTeamPasscode,
    disableTeamPasscode,
    joinWorkspaceWithPasscode,
    leaveSharedWorkspace,
    removeTeamMember,
    selectedConfirmCustomer,
    setSelectedConfirmCustomer,
    updateShiftCell,
    applyAiProductionImport,
    toggleShiftClosed,
    toggleDayClosed,
    toggleSaleDayClosed,
    getSaleDayInfo,
    setDeductMode,
    updateDeduction,
    updateAnnouncedPrice,
    updateSpecialPriceNote,
    addReservation,
    addMultiItemReservations,
    addMultiShiftReservation,
    moveOrSplitReservation,
    rebalanceSaleDayToActiveShift,
    updateReservationDetails,
    toggleReservationPaid,
    computeWeeklyDistribution,
    addWeeklyBulkReservation,
    setReservationStatus,
    setBatchReservationStatus,
    prioritizedPendingOrders,
    pendingOrdersCount,
    pendingOrdersTotalKg,
    addPendingOrder,
    togglePendingOrderDeposit,
    setPendingOrderPriority,
    cancelPendingOrder,
    deletePendingOrder,
    markPendingOrderScheduled,
    commitPendingOrderToSchedule,
    transferStock,
    getOppositePullableKg,
    pullStockFromOppositeShift,
    submitApproval,
    updateApprovalStatus,
    setWeekStartDate,
    archiveAndStartNextWeek,
    savedWeekDates,
    isCurrentWeekSaved,
    addSurplusLot,
    addSurplusLotsBatch,
    updateSurplusLot,
    deleteSurplusLot,
    addSurplusProduct,
    removeSurplusProduct,
    updateSurplusProductPrice,
    importSaleDaySurplus,
    addSurplusBid,
    updateSurplusBid,
    mergeDuplicateCustomerBids,
    removeSurplusBid,
    toggleSurplusBidBundle,
    executeRecommendedPlan,
    executeSurplusBid,
    sellProductToBid,
    confirmCustomerOrder,
    addProduct,
    removeProduct,
    addChannel,
    removeChannel,
    updateDiscountRules,
    updatePin,
    exportBackupJson,
    restoreBackupJson,
    resetDemoData,
    totalWeeklyProductionKg,
    totalChannelsDeductedKg,
    totalMondayDeductedKg,
    totalReservedKg,
    totalRemainingPreorderKg,
    totalRemainingPreorderSignedKg,
    totalSurplusRemainingKg,
    reconciliationRows,
    optimalSurplusPlan,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
