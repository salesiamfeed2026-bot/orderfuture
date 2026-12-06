import type { ShiftDefinition } from '../types';

export interface ShiftStockSlot {
  shift: ShiftDefinition;
  pickupLabel: string;
  isClosed: boolean;
  remainingKg: number;
  signedRemainingKg: number;
}

export interface MoveSplitLeg {
  shiftId: string;
  pickupLabel: string;
  kg: number;
}

export interface ShiftMoveRecommendation {
  headline: string;
  detail: string;
  canFulfillSameDaySingle: boolean;
  sameDayOtherSlot: ShiftStockSlot | null;
  tonightBSlot: ShiftStockSlot | null;
  nextMorningSlot: ShiftStockSlot | null;
  sameDaySplitLegs: MoveSplitLeg[] | null;
  sameDayCombinedKg: number;
  singleFitNextSlot: ShiftStockSlot | null;
  multiShiftSplitLegs: MoveSplitLeg[];
  multiShiftCoveredKg: number;
  shortfallAfterAllKg: number;
  openSlotsWithStock: ShiftStockSlot[];
}

/**
 * Analyze whether a customer order for `neededKg` on `currentShiftId` should:
 * 1) Move whole order to tonight's กะ B (20:00-04:00) or tomorrow morning's กะ A (06:00-15:40),
 * 2) Split between morning (06:00-15:40) & tonight (20:00-04:00) on the same day,
 * 3) Split cleanly across today morning + tonight + tomorrow morning without double-counting กะ B carryover.
 */
export function buildShiftMoveRecommendation(params: {
  slotsChronological: ShiftStockSlot[];
  currentShiftId: string;
  neededKg: number;
  /** When analyzing an already-saved reservation, pass its own kg back so curSlot available capacity excludes itself. */
  existingReservationKgInCurrentShift?: number;
}): ShiftMoveRecommendation {
  const {
    slotsChronological,
    currentShiftId,
    neededKg,
    existingReservationKgInCurrentShift = 0,
  } = params;

  const targetKg = Math.max(1, Math.round(neededKg || 0));
  const curIdx = slotsChronological.findIndex((s) => s.shift.id === currentShiftId);
  const curSlot = curIdx >= 0 ? slotsChronological[curIdx] : slotsChronological[0];

  const effectiveCurAvail = curSlot
    ? curSlot.isClosed
      ? 0
      : Math.max(0, curSlot.signedRemainingKg + existingReservationKgInCurrentShift)
    : 0;

  // Same calendar day opposite shift (e.g., if on 1-A morning, other is 1-B tonight 20:00-04:00)
  const sameDayOtherSlot =
    slotsChronological.find(
      (s) =>
        curSlot &&
        s.shift.dayIndex === curSlot.shift.dayIndex &&
        s.shift.id !== curSlot.shift.id &&
        !s.isClosed
    ) || null;

  const tonightBSlot =
    curSlot?.shift.shift === 'A' && sameDayOtherSlot?.shift.shift === 'B'
      ? sameDayOtherSlot
      : null;

  const nextDayIndex = curSlot ? (curSlot.shift.dayIndex + 1) % 7 : 2;
  const nextMorningSlot =
    slotsChronological.find(
      (s) => s.shift.id === `${nextDayIndex}-A` && !s.isClosed
    ) || null;

  const otherAvail = sameDayOtherSlot ? Math.max(0, sameDayOtherSlot.remainingKg) : 0;
  const sameDayCombinedKg = effectiveCurAvail + otherAvail;
  const canFulfillSameDaySingle = !!sameDayOtherSlot && otherAvail >= targetKg;

  // Same-day split: morning (d-A) + tonight (d-B) do NOT overlap with each other
  let sameDaySplitLegs: MoveSplitLeg[] | null = null;
  if (sameDayOtherSlot && curSlot && !curSlot.isClosed && effectiveCurAvail > 0 && otherAvail > 0) {
    const takeCur = Math.min(effectiveCurAvail, targetKg);
    const takeOther = Math.min(otherAvail, targetKg - takeCur);
    if (takeOther > 0) {
      sameDaySplitLegs = [
        { shiftId: curSlot.shift.id, pickupLabel: curSlot.pickupLabel, kg: takeCur },
        { shiftId: sameDayOtherSlot.shift.id, pickupLabel: sameDayOtherSlot.pickupLabel, kg: takeOther },
      ];
    }
  }

  // Forward chronological candidates starting from curSlot
  const forwardFromCur: ShiftStockSlot[] = [];
  if (curIdx >= 0) {
    forwardFromCur.push({
      ...curSlot,
      remainingKg: effectiveCurAvail,
    });
    for (let i = curIdx + 1; i < slotsChronological.length; i++) {
      forwardFromCur.push(slotsChronological[i]);
    }
  }

  const singleFitNextSlot =
    forwardFromCur.find(
      (s) => s.shift.id !== currentShiftId && !s.isClosed && s.remainingKg >= targetKg
    ) ||
    slotsChronological.find(
      (s) => s.shift.id !== currentShiftId && !s.isClosed && s.remainingKg >= targetKg
    ) ||
    null;

  // Greedy multi-shift split plan across forward shifts, deducting any consumed B-shift carryover
  // from the immediately following (d+1)-A morning pool so night carryover is never double-counted.
  const multiShiftSplitLegs: MoveSplitLeg[] = [];
  const consumedFromShiftBToNextA: Record<string, number> = {};
  let remainingToCover = targetKg;

  for (const s of forwardFromCur) {
    if (remainingToCover <= 0) break;
    if (s.isClosed) continue;
    const prevDeduction = consumedFromShiftBToNextA[s.shift.id] || 0;
    const budget = Math.max(0, s.remainingKg - prevDeduction);
    if (budget <= 0) continue;

    const take = Math.min(budget, remainingToCover);
    if (take > 0) {
      multiShiftSplitLegs.push({
        shiftId: s.shift.id,
        pickupLabel: s.pickupLabel,
        kg: take,
      });
      remainingToCover -= take;
      if (s.shift.shift === 'B') {
        const nextMorningId = `${(s.shift.dayIndex + 1) % 7}-A`;
        consumedFromShiftBToNextA[nextMorningId] =
          (consumedFromShiftBToNextA[nextMorningId] || 0) + take;
      }
    }
  }

  const multiShiftCoveredKg = targetKg - remainingToCover;
  const shortfallAfterAllKg = Math.max(0, remainingToCover);

  const openSlotsWithStock = slotsChronological.filter(
    (s) => s.shift.id !== currentShiftId && !s.isClosed && s.remainingKg > 0
  );

  const nextFutureSlot =
    forwardFromCur.find(
      (s) =>
        s.shift.id !== currentShiftId &&
        s.shift.id !== sameDayOtherSlot?.shift.id &&
        !s.isClosed &&
        s.remainingKg > 0
    ) || null;

  let headline = '';
  let detail = '';

  const tonightHasEnough = !!tonightBSlot && tonightBSlot.remainingKg >= targetKg;
  const tomorrowHasEnough = !!nextMorningSlot && nextMorningSlot.remainingKg >= targetKg;

  if (curSlot?.isClosed) {
    headline = `${curSlot.pickupLabel} ปิด/ไม่มีการขายรอบนี้`;
    if (tonightBSlot && tonightBSlot.remainingKg > 0) {
      detail = `แนะนำ: โยกไปรับรอบค่ำคืนนี้ ${tonightBSlot.pickupLabel} (เหลือ ${tonightBSlot.remainingKg.toLocaleString()} กก.)${nextMorningSlot && nextMorningSlot.remainingKg > 0 ? ` หรือ เช้าวันถัดไป (เหลือ ${nextMorningSlot.remainingKg.toLocaleString()} กก.)` : ''}`;
    } else if (singleFitNextSlot) {
      detail = `แนะนำ: โยกไปรับ ${singleFitNextSlot.pickupLabel} (เหลือ ${singleFitNextSlot.remainingKg.toLocaleString()} กก.)`;
    } else {
      detail = 'ยังไม่มีรอบเปิดอื่นที่มีสต็อกคงเหลือ กรุณาเติมยอดผลิตหรือเปิดกะ';
    }
  } else if (tonightHasEnough || tomorrowHasEnough) {
    headline =
      effectiveCurAvail > 0
        ? `รอบนี้เหลือ ${effectiveCurAvail.toLocaleString()} กก. (ขาดอีก ${(targetKg - effectiveCurAvail).toLocaleString()} กก.)`
        : `รอบนี้ขายหมดแล้ว (เหลือ 0 กก. • ต้องการ ${targetKg.toLocaleString()} กก.)`;

    if (tonightHasEnough && tomorrowHasEnough && tonightBSlot && nextMorningSlot) {
      detail = `แนะนำ: โยกให้ลูกค้ารับ ${tonightBSlot.pickupLabel} (เหลือ ${tonightBSlot.remainingKg.toLocaleString()} กก.) หรือ เช้าวันถัดไป ${nextMorningSlot.pickupLabel} (เหลือ ${nextMorningSlot.remainingKg.toLocaleString()} กก.)`;
    } else if (tonightHasEnough && tonightBSlot) {
      detail = `แนะนำ: โยกไปรับรอบค่ำคืนนี้ ${tonightBSlot.pickupLabel} (เหลือ ${tonightBSlot.remainingKg.toLocaleString()} กก. พอรับครบ)`;
    } else if (tomorrowHasEnough && nextMorningSlot) {
      detail = `แนะนำ: โยกไปรับเช้าวันถัดไป ${nextMorningSlot.pickupLabel} (เหลือ ${nextMorningSlot.remainingKg.toLocaleString()} กก. พอรับครบ)`;
    }
  } else if (sameDaySplitLegs && sameDayCombinedKg >= targetKg) {
    headline = `รอบนี้เหลือ ${effectiveCurAvail.toLocaleString()} กก. + ค่ำคืนนี้เหลือ ${otherAvail.toLocaleString()} กก. (รวม ${sameDayCombinedKg.toLocaleString()} กก.)`;
    detail = `แนะนำ: แบ่งรับรอบเช้า ${sameDaySplitLegs[0].kg.toLocaleString()} กก. + รอบค่ำคืนนี้ ${sameDaySplitLegs[1].kg.toLocaleString()} กก. (ครบในวันเดียว)`;
  } else if (singleFitNextSlot) {
    headline = `วันนี้เหลือรวม ${sameDayCombinedKg.toLocaleString()} กก. (ไม่พอ ${targetKg.toLocaleString()} กก.)`;
    detail = `แนะนำ: โยกไป ${singleFitNextSlot.pickupLabel} (เหลือ ${singleFitNextSlot.remainingKg.toLocaleString()} กก. พอรับครบทีเดียว)`;
  } else if (multiShiftSplitLegs.length > 1) {
    headline = `รอบนี้เหลือ ${effectiveCurAvail.toLocaleString()} กก.${nextFutureSlot ? ` • รอบถัดไปมี ${nextFutureSlot.remainingKg.toLocaleString()} กก.` : ''}`;
    detail =
      shortfallAfterAllKg === 0
        ? `แนะนำ: แบ่งส่งข้ามรอบ (${multiShiftSplitLegs.map((l) => `${l.pickupLabel} ${l.kg.toLocaleString()}`).join(' + ')}) ครบ ${targetKg.toLocaleString()} กก.`
        : `ยอดคงเหลือรวมทุกรอบถัดไปมี ${multiShiftCoveredKg.toLocaleString()} กก. (ยังขาดอีก ${shortfallAfterAllKg.toLocaleString()} กก. ต้องผลิตเพิ่ม)`;
  } else {
    headline = `รอบนี้เหลือ ${effectiveCurAvail.toLocaleString()} กก. (ต้องการ ${targetKg.toLocaleString()} กก.)`;
    detail =
      openSlotsWithStock.length > 0
        ? 'สามารถโยกไปรับกะ B คืนนี้ (20:00–04:00) หรือเช้าวันถัดไป (06:00–15:40)'
        : 'ยังไม่มีสต็อกเหลือเพียงพอในรอบถัดไป กรุณาเติมยอดผลิต';
  }

  return {
    headline,
    detail,
    canFulfillSameDaySingle,
    sameDayOtherSlot,
    tonightBSlot,
    nextMorningSlot,
    sameDaySplitLegs,
    sameDayCombinedKg,
    singleFitNextSlot,
    multiShiftSplitLegs,
    multiShiftCoveredKg,
    shortfallAfterAllKg,
    openSlotsWithStock,
  };
}
