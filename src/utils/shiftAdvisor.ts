import type { ShiftCode, ShiftDefinition } from '../types';

export interface ShiftStockSlot {
  shift: ShiftDefinition;
  pickupLabel: string;
  isClosed: boolean;
  /** Cumulative remaining >= 0 (includes prevCarryoverKg) */
  remainingKg: number;
  /** Cumulative remaining signed (includes prevCarryoverKg) */
  signedRemainingKg: number;
  /** Running carryover brought in from yesterday in the same shift */
  prevCarryoverKg?: number;
  /** Today's net supply (prod - deducted) before carryover & reservations */
  dailyNetSupplyKg?: number;
  /** Today's reservations on this shift */
  dailyReservedKg?: number;
  /** How many kg can safely be pulled from the opposite shift through this day */
  canPullFromOppositeKg?: number;
}

export interface MoveSplitLeg {
  shiftId: string;
  pickupLabel: string;
  kg: number;
}

export interface ShiftMoveRecommendation {
  headline: string;
  detail: string;
  shortfallKg: number;
  effectiveCurAvail: number;
  isCoveredByCarryover: boolean;
  usedCarryoverKg: number;
  oppositeShiftCode: ShiftCode;
  canPullFromOppositeKg: number;
  canFullyCoverByOppositePull: boolean;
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
 * Analyze shortage & carryover handling under the Excel cumulative model:
 * 1) Automatically pull yesterday's leftover (`prevCarryoverKg`) in the SAME shift first,
 * 2) If still short by `shortfallKg`, offer pulling stock from the opposite shift (e.g., กะ B -> กะ A)
 *    for morning pickup, OR splitting (A + B), OR moving the order to กะ B (20:00-04:00) / tomorrow morning (06:00-15:40).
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
  const curShiftCode: ShiftCode = curSlot?.shift.shift === 'B' ? 'B' : 'A';
  const oppositeShiftCode: ShiftCode = curShiftCode === 'A' ? 'B' : 'A';

  const effectiveCurAvail = curSlot
    ? curSlot.isClosed
      ? 0
      : Math.max(0, curSlot.signedRemainingKg + existingReservationKgInCurrentShift)
    : 0;

  const todayOnlyAvail = curSlot
    ? curSlot.isClosed
      ? 0
      : Math.max(
          0,
          (curSlot.dailyNetSupplyKg ?? 0) -
            (curSlot.dailyReservedKg ?? 0) +
            existingReservationKgInCurrentShift
        )
    : 0;
  const prevCarry = Math.max(0, curSlot?.prevCarryoverKg ?? 0);
  const usedCarryoverKg =
    curSlot && !curSlot.isClosed && prevCarry > 0 && targetKg > todayOnlyAvail
      ? Math.min(prevCarry, targetKg - todayOnlyAvail)
      : 0;
  const isCoveredByCarryover =
    !!curSlot &&
    !curSlot.isClosed &&
    usedCarryoverKg > 0 &&
    effectiveCurAvail >= targetKg;

  const shortfallKg = Math.max(0, targetKg - effectiveCurAvail);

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
  const canPullFromOppositeKg =
    curSlot && !curSlot.isClosed
      ? Math.max(0, curSlot.canPullFromOppositeKg ?? otherAvail)
      : 0;
  const canFullyCoverByOppositePull =
    shortfallKg > 0 && canPullFromOppositeKg >= shortfallKg;

  const sameDayCombinedKg = effectiveCurAvail + otherAvail;
  const canFulfillSameDaySingle = !!sameDayOtherSlot && otherAvail >= targetKg;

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

  // Greedy multi-shift split across forward shifts.
  // Because each shift (A and B) accumulates carryover independently across days,
  // track `consumedByTrack` per shift code so cumulative carryover isn't double-counted on subsequent days of the same shift.
  const multiShiftSplitLegs: MoveSplitLeg[] = [];
  const consumedByTrack: Record<ShiftCode, number> = { A: 0, B: 0 };
  let remainingToCover = targetKg;

  for (const s of forwardFromCur) {
    if (remainingToCover <= 0) break;
    if (s.isClosed) continue;
    const track = s.shift.shift;
    const budget = Math.max(0, s.remainingKg - consumedByTrack[track]);
    if (budget <= 0) continue;

    const take = Math.min(budget, remainingToCover);
    if (take > 0) {
      multiShiftSplitLegs.push({
        shiftId: s.shift.id,
        pickupLabel: s.pickupLabel,
        kg: take,
      });
      remainingToCover -= take;
      consumedByTrack[track] += take;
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
      detail = `แนะนำ: โยกไปรับรอบค่ำคืนนี้ ${tonightBSlot.pickupLabel} (เหลือสะสม ${tonightBSlot.remainingKg.toLocaleString()} กก.)${nextMorningSlot && nextMorningSlot.remainingKg > 0 ? ` หรือ เช้าวันถัดไป (เหลือสะสม ${nextMorningSlot.remainingKg.toLocaleString()} กก.)` : ''}`;
    } else if (singleFitNextSlot) {
      detail = `แนะนำ: โยกไปรับ ${singleFitNextSlot.pickupLabel} (เหลือสะสม ${singleFitNextSlot.remainingKg.toLocaleString()} กก.)`;
    } else {
      detail = 'ยังไม่มีรอบเปิดอื่นที่มีสต็อกคงเหลือ กรุณาเติมยอดผลิตหรือเปิดกะ';
    }
  } else if (isCoveredByCarryover) {
    headline = `ยอดวันนี้เหลือไม่พอ แต่ดึงของเหลือเมื่อวาน (+${usedCarryoverKg.toLocaleString()} กก.) มาชดครบพอดี`;
    detail = `รวมยอดเหลือสะสมรอบนี้มี ${effectiveCurAvail.toLocaleString()} กก. — กดบันทึกได้เลยโดยไม่ต้องโยกกะ`;
  } else if (canFullyCoverByOppositePull) {
    headline =
      effectiveCurAvail > 0
        ? `ทบเมื่อวานแล้วยังขาดอีก ${shortfallKg.toLocaleString()} กก. (กะ ${curShiftCode} เหลือสะสม ${effectiveCurAvail.toLocaleString()} กก.)`
        : `กะ ${curShiftCode} เหลือสะสม 0 กก. (ต้องการ ${targetKg.toLocaleString()} กก.)`;
    detail = `แนะนำ: กดดึงสต็อก กะ ${oppositeShiftCode} (+${shortfallKg.toLocaleString()} กก.) มาเติมกะ ${curShiftCode} เพื่อให้รับครบตามรอบเดิม หรือโยกไป กะ ${oppositeShiftCode}`;
  } else if (tonightHasEnough || tomorrowHasEnough) {
    headline =
      effectiveCurAvail > 0
        ? `ทบเมื่อวานแล้วยังเหลือ ${effectiveCurAvail.toLocaleString()} กก. (ขาดอีก ${shortfallKg.toLocaleString()} กก.)`
        : `รอบนี้ขายหมดแล้ว (เหลือสะสม 0 กก. • ต้องการ ${targetKg.toLocaleString()} กก.)`;

    if (tonightHasEnough && tomorrowHasEnough && tonightBSlot && nextMorningSlot) {
      detail = `แนะนำ: โยกให้ลูกค้ารับ ${tonightBSlot.pickupLabel} (เหลือสะสม ${tonightBSlot.remainingKg.toLocaleString()} กก.) หรือ เช้าวันถัดไป ${nextMorningSlot.pickupLabel} (เหลือสะสม ${nextMorningSlot.remainingKg.toLocaleString()} กก.)`;
    } else if (tonightHasEnough && tonightBSlot) {
      detail = `แนะนำ: โยกไปรับรอบค่ำคืนนี้ ${tonightBSlot.pickupLabel} (เหลือสะสม ${tonightBSlot.remainingKg.toLocaleString()} กก. พอรับครบ)`;
    } else if (tomorrowHasEnough && nextMorningSlot) {
      detail = `แนะนำ: โยกไปรับเช้าวันถัดไป ${nextMorningSlot.pickupLabel} (เหลือสะสม ${nextMorningSlot.remainingKg.toLocaleString()} กก. พอรับครบ)`;
    }
  } else if (sameDaySplitLegs && sameDayCombinedKg >= targetKg) {
    headline = `รอบนี้เหลือ ${effectiveCurAvail.toLocaleString()} กก. + กะ ${oppositeShiftCode} เหลือ ${otherAvail.toLocaleString()} กก. (รวม ${sameDayCombinedKg.toLocaleString()} กก.)`;
    detail = `แนะนำ: ดึงจาก กะ ${oppositeShiftCode} มาเติม หรือแบ่งรับ เช้า ${sameDaySplitLegs[0].kg.toLocaleString()} + ค่ำ ${sameDaySplitLegs[1].kg.toLocaleString()} กก.`;
  } else if (singleFitNextSlot) {
    headline = `วันนี้เหลือรวม ${sameDayCombinedKg.toLocaleString()} กก. (ไม่พอ ${targetKg.toLocaleString()} กก.)`;
    detail = `แนะนำ: โยกไป ${singleFitNextSlot.pickupLabel} (เหลือสะสม ${singleFitNextSlot.remainingKg.toLocaleString()} กก. พอรับครบทีเดียว)`;
  } else if (multiShiftSplitLegs.length > 1) {
    headline = `รอบนี้เหลือ ${effectiveCurAvail.toLocaleString()} กก.${nextFutureSlot ? ` • รอบถัดไปมี ${nextFutureSlot.remainingKg.toLocaleString()} กก.` : ''}`;
    detail =
      shortfallAfterAllKg === 0
        ? `แนะนำ: แบ่งส่งข้ามรอบ (${multiShiftSplitLegs.map((l) => `${l.pickupLabel} ${l.kg.toLocaleString()}`).join(' + ')}) ครบ ${targetKg.toLocaleString()} กก.`
        : `ยอดคงเหลือรวมทุกรอบถัดไปมี ${multiShiftCoveredKg.toLocaleString()} กก. (ยังขาดอีก ${shortfallAfterAllKg.toLocaleString()} กก. ต้องผลิตเพิ่ม)`;
  } else {
    headline = `รอบนี้เหลือสะสม ${effectiveCurAvail.toLocaleString()} กก. (ต้องการ ${targetKg.toLocaleString()} กก.)`;
    detail =
      openSlotsWithStock.length > 0
        ? 'สามารถดึงจากอีกกะ หรือโยกไปรับกะ B คืนนี้ (20:00–04:00) / เช้าวันถัดไป (06:00–15:40)'
        : 'ยังไม่มีสต็อกเหลือเพียงพอในรอบถัดไป กรุณาเติมยอดผลิต';
  }

  return {
    headline,
    detail,
    shortfallKg,
    effectiveCurAvail,
    isCoveredByCarryover,
    usedCarryoverKg,
    oppositeShiftCode,
    canPullFromOppositeKg,
    canFullyCoverByOppositePull,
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
