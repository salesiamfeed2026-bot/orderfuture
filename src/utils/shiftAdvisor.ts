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
 * 1) Move whole order to the opposite shift on the same day,
 * 2) Split between morning & night on the same day (e.g. 300 morning + 700 night),
 * 3) Move or split onto the next day / upcoming shift (e.g. 200 morning + 200 night + 600 tomorrow morning).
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

  const sameDayOtherSlot =
    slotsChronological.find(
      (s) =>
        curSlot &&
        s.shift.saleDayIndex === curSlot.shift.saleDayIndex &&
        s.shift.id !== curSlot.shift.id &&
        !s.isClosed
    ) || null;

  const otherAvail = sameDayOtherSlot ? Math.max(0, sameDayOtherSlot.remainingKg) : 0;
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

  // Forward chronological candidates starting from curIdx (putting sameDayOther right after curSlot)
  const forwardFromCur: ShiftStockSlot[] = [];
  if (curIdx >= 0) {
    forwardFromCur.push({
      ...curSlot,
      remainingKg: effectiveCurAvail,
    });
    if (sameDayOtherSlot) {
      forwardFromCur.push(sameDayOtherSlot);
    }
    for (let i = curIdx + 1; i < slotsChronological.length; i++) {
      const s = slotsChronological[i];
      if (s.shift.id === curSlot.shift.id || s.shift.id === sameDayOtherSlot?.shift.id) continue;
      forwardFromCur.push(s);
    }
  }

  // Also allow wrapping earlier shifts if needed, but prioritize forward first
  const singleFitNextSlot =
    forwardFromCur.find(
      (s) => s.shift.id !== currentShiftId && !s.isClosed && s.remainingKg >= targetKg
    ) ||
    slotsChronological.find(
      (s) => s.shift.id !== currentShiftId && !s.isClosed && s.remainingKg >= targetKg
    ) ||
    null;

  // Greedy multi-shift split plan across forward shifts
  const multiShiftSplitLegs: MoveSplitLeg[] = [];
  let remainingToCover = targetKg;
  for (const s of forwardFromCur) {
    if (remainingToCover <= 0) break;
    if (s.isClosed || s.remainingKg <= 0) continue;
    const take = Math.min(s.remainingKg, remainingToCover);
    if (take > 0) {
      multiShiftSplitLegs.push({
        shiftId: s.shift.id,
        pickupLabel: s.pickupLabel,
        kg: take,
      });
      remainingToCover -= take;
    }
  }
  const multiShiftCoveredKg = targetKg - remainingToCover;
  const shortfallAfterAllKg = Math.max(0, remainingToCover);

  const openSlotsWithStock = slotsChronological.filter(
    (s) => s.shift.id !== currentShiftId && !s.isClosed && s.remainingKg > 0
  );

  // Build plain-Thai strategic headline & recommendation detail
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

  if (curSlot?.isClosed) {
    headline = `${curSlot.pickupLabel} โรงงานหยุดผลิต (ไม่มีของรอบนี้)`;
    if (canFulfillSameDaySingle && sameDayOtherSlot) {
      detail = `แนะนำ: ใช้ของจาก ${sameDayOtherSlot.pickupLabel} วันเดียวกันทั้งหมดได้เลย (เหลือ ${otherAvail.toLocaleString()} กก. พอรับครบ)`;
    } else if (singleFitNextSlot) {
      detail = `แนะนำ: โยกไปรับ ${singleFitNextSlot.pickupLabel} (เหลือ ${singleFitNextSlot.remainingKg.toLocaleString()} กก. พอรับครบในรอบเดียว)`;
    } else if (multiShiftSplitLegs.length > 0) {
      detail = `รอบอื่นในวันเดียวกันเหลือ ${otherAvail.toLocaleString()} กก. แนะนำแบ่งรับตามรอบถัดไปที่มีของ`;
    } else {
      detail = 'ยังไม่มีรอบเปิดอื่นที่มีสต็อกคงเหลือ กรุณาเติมยอดผลิตหรือเปิดกะ';
    }
  } else if (effectiveCurAvail <= 0 && canFulfillSameDaySingle && sameDayOtherSlot) {
    headline = `รอบนี้ไม่ได้ผลิต/ไม่มีสต็อกเหลือ • วันเดียวกันมีของใน ${sameDayOtherSlot.pickupLabel} เหลือ ${otherAvail.toLocaleString()} กก.`;
    detail = `ของขายวันนี้อยู่ในกะ ${sameDayOtherSlot.shift.shift} — กดสลับไปตัดสต็อกรอบวันเดียวกันได้เลย (พอรับครบ ${targetKg.toLocaleString()} กก.)`;
  } else if (canFulfillSameDaySingle && sameDayOtherSlot) {
    headline = `รอบนี้เหลือ ${effectiveCurAvail.toLocaleString()} กก. (ขาด ${(targetKg - effectiveCurAvail).toLocaleString()} กก.) • รอบอื่นวันเดียวกันเหลือ ${otherAvail.toLocaleString()} กก.`;
    detail =
      effectiveCurAvail > 0
        ? `ใช้สต็อกจาก ${sameDayOtherSlot.pickupLabel} ได้เลย (พอในรอบเดียว) หรือแบ่งส่ง 2 รอบในวันเดียวกัน (${effectiveCurAvail.toLocaleString()} + ${(targetKg - effectiveCurAvail).toLocaleString()} กก.)`
        : `แนะนำ: ใช้ของจาก ${sameDayOtherSlot.pickupLabel} วันเดียวกันได้เลย (เหลือ ${otherAvail.toLocaleString()} กก.)`;
  } else if (sameDaySplitLegs && sameDayCombinedKg >= targetKg) {
    headline = `รอบนี้เหลือ ${effectiveCurAvail.toLocaleString()} กก. + อีกรอบในวันเดียวกันเหลือ ${otherAvail.toLocaleString()} กก. (รวม ${sameDayCombinedKg.toLocaleString()} กก.)`;
    detail = `แนะนำ: แบ่งส่ง 2 รอบในวันเดียวกัน (${sameDaySplitLegs.map((l) => `${l.kg.toLocaleString()} กก.`).join(' + ')}) จะได้ครบในวันเดียวโดยไม่ต้องรอรอบวันถัดไป`;
  } else if (singleFitNextSlot) {
    headline = `รวมทั้งวันนี้มีแค่ ${sameDayCombinedKg.toLocaleString()} กก. (ยังไม่พอ ${targetKg.toLocaleString()} กก.)`;
    detail = `แนะนำ: โยกไป ${singleFitNextSlot.pickupLabel} ที่มีเหลือ ${singleFitNextSlot.remainingKg.toLocaleString()} กก. (พอรับครบทีเดียว) หรือแบ่งรับวันนี้บางส่วน + พรุ่งนี้`;
  } else if (multiShiftSplitLegs.length > 1) {
    headline = `รวมวันนี้มี ${sameDayCombinedKg.toLocaleString()} กก. (ขาดอีก ${(targetKg - sameDayCombinedKg).toLocaleString()} กก.)${nextFutureSlot ? ` • รอบถัดไปมีเพิ่ม ${nextFutureSlot.remainingKg.toLocaleString()} กก.` : ''}`;
    detail =
      shortfallAfterAllKg === 0
        ? `แนะนำ: แบ่งส่งข้ามรอบตามของจริง (${multiShiftSplitLegs.map((l) => `${l.pickupLabel} ${l.kg.toLocaleString()}`).join(' + ')}) จะได้ครบ ${targetKg.toLocaleString()} กก.`
        : `ยอดคงเหลือรวมทุกรอบถัดไปมี ${multiShiftCoveredKg.toLocaleString()} กก. (ยังขาดอีก ${shortfallAfterAllKg.toLocaleString()} กก. ต้องผลิตเพิ่ม)`;
  } else {
    headline = `รอบนี้เหลือ ${effectiveCurAvail.toLocaleString()} กก. (ต้องการ ${targetKg.toLocaleString()} กก.)`;
    detail =
      openSlotsWithStock.length > 0
        ? `สามารถโยกไปรอบอื่นที่มีของเหลือ หรือเติมยอดผลิตเพิ่ม`
        : `ยังไม่มีสต็อกเหลือเพียงพอในรอบถัดไป กรุณาเติมยอดผลิต`;
  }

  return {
    headline,
    detail,
    canFulfillSameDaySingle,
    sameDayOtherSlot,
    sameDaySplitLegs,
    sameDayCombinedKg,
    singleFitNextSlot,
    multiShiftSplitLegs,
    multiShiftCoveredKg,
    shortfallAfterAllKg,
    openSlotsWithStock,
  };
}
