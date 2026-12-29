export type ScreenId =
  | 'login'
  | 'mode-select'
  | 'home'
  | 'daily-control'
  | 'preorder-hub'
  | 'preorder-desktop'
  | 'daily-surplus'
  | 'customer-confirm'
  | 'invoice'
  | 'settings';

export type WorkMode = 'all' | 'weekly' | 'daily';

export type PreorderTabId = 'prod' | 'deduct' | 'reserve' | 'audit' | 'docs';
export type SurplusTabId = 'stock' | 'bids' | 'boss' | 'analyze';
export type DailyControlTabId = 'trucks' | 'planning' | 'queue' | 'cutting' | 'dispatch';
export type ShiftCode = 'A' | 'B';
export type ReservationStatus = 'จอง' | 'คอนเฟิร์ม' | 'ยกเลิก';
export type SurplusCondition = 'ปกติ' | 'ดี' | 'พอใช้' | 'ควรรีบขาย';

export type WeeklyAllocationStrategy = 'capacity' | 'even-14' | 'even-A' | 'even-B';

export interface ShiftDefinition {
  id: string; // e.g. '0-B'
  dayIndex: number;
  dayName: string;
  dayShort: string;
  shift: ShiftCode;
  timeRange: string;
  label: string;
  shortLabel: string;
  saleDayIndex: number;
  saleDayName: string;
}

export interface ReservationItem {
  id: string;
  customer: string;
  shiftLabel: string;
  shiftId?: string;
  shiftCode: ShiftCode;
  product: string;
  kg: number;
  price: number;
  useAnnouncedPrice?: boolean;
  status: ReservationStatus;
  paid?: boolean;
  paidAt?: string;
  createdAt: string;
  changedNote?: string;
  batchId?: string;
  batchLabel?: string;
  weekStartDate?: string;
}

export interface AuditLogEntry {
  id: string;
  time: string;
  message: string;
}

export type ApprovalRequestType =
  | 'ยืนราคาทั้งสัปดาห์'
  | 'ขอราคาต่างจากประกาศ'
  | 'ขอยืนราคาเดิม'
  | 'ขอราคาต่ำกว่าราคาประกาศ'
  | 'อื่น ๆ';

export type ApprovalStatus =
  | 'รออนุมัติ'
  | 'อนุมัติแล้ว'
  | 'ไม่อนุมัติ'
  | 'อนุมัติโดยมีเงื่อนไข'
  | 'ขอข้อมูลเพิ่มเติม';

export type ApprovalEvidenceType = 'quotation' | 'chat' | 'other' | 'none';
export type ApprovalMarketSourceFlag = 'verbal' | 'competitor' | 'both' | '';

export interface ApprovalPriceItem {
  product: string;
  announcedPrice: number;
  customerTargetPrice: number;
  requestedPrice: number;
}

export interface ApprovalRequest {
  id: string;
  docNumber?: string;
  docDate?: string;
  requesterName?: string;
  salesZone?: string;
  customer: string;
  customerContact?: string;
  product: string;
  announcedPrice: number;
  requestedPrice: number;
  priceItems?: ApprovalPriceItem[];
  expectedQty?: string;
  dateRange: string;
  reason: string;
  requestType?: ApprovalRequestType;
  requestTypeOther?: string;
  marketSource?: string;
  marketRefPrice?: number;
  marketRefProduct?: string;
  marketRefDate?: string;
  marketSourceFlag?: ApprovalMarketSourceFlag;
  evidenceType?: ApprovalEvidenceType;
  evidenceOtherText?: string;
  attachmentName?: string;
  attachmentSummary?: string;
  status: ApprovalStatus;
  approvedPrice?: string;
  approvedDateRange?: string;
  approvalNote?: string;
  approvedBy?: string;
  approvedAtLabel?: string;
  createdAt: string;
}

export interface SurplusLot {
  id: string;
  product: string;
  lotCode: string;
  ageDays: number;
  condition: SurplusCondition;
  remainingKg: number;
  soldKg: number;
  announcedPrice: number;
}

export interface SurplusBidItem {
  product: string;
  kg: number;
  pricePerKg: number;
}

export interface SurplusBid {
  id: string;
  customer: string;
  items: SurplusBidItem[];
  isBundle: boolean;
  note?: string;
  tag?: string;
}

export interface DiscountRules {
  agePerDayPct: number;
  conditionNormalPct?: number;
  conditionGoodPct: number;
  conditionFairPct: number;
  conditionUrgentPct: number;
}

export interface ArchivedWeekSummary {
  id: string;
  weekStartDate: string;
  weekRangeLabel: string;
  totalProdKg: number;
  totalDeductedKg: number;
  totalReservedKg: number;
  closedAt: string;
}

export type PendingOrderType = 'lump' | 'daily';
export type PendingOrderPriority = 'urgent' | 'normal' | 'flexible';
export type PendingOrderStatus = 'pending' | 'scheduled' | 'cancelled';

export interface PendingOrderItem {
  dayIndex?: number; // 0..6 (วันขาย อา.–ส.) when orderType === 'daily'
  shiftCode?: ShiftCode; // 'A' | 'B' when orderType === 'daily'
  product: string;
  kg: number;
  price: number;
  useAnnouncedPrice?: boolean;
}

export interface PendingOrder {
  id: string;
  customer: string;
  orderType: PendingOrderType;
  priority: PendingOrderPriority;
  paidDeposit: boolean;
  items: PendingOrderItem[];
  note?: string;
  status: PendingOrderStatus;
  createdAt: string;
  scheduledAt?: string;
}

export interface WeeklyPlanSnapshot {
  weekStartDate: string;
  announcedPrices: Record<string, number>;
  specialPriceNote: string;
  shiftProduction: Record<string, Record<string, number>>;
  closedShifts: Record<string, boolean>;
  deductionMode: 'day' | 'shift';
  deductions: Record<string, Record<string, number>>;
  deductionsByDay: Record<number, Record<string, Record<string, number>>>;
  deductionsByShift: {
    A: Record<string, Record<string, number>>;
    B: Record<string, Record<string, number>>;
  };
}

export interface AppState {
  pin: string;
  weekStartDate: string;
  legacyWeekStartDate?: string;
  weeklyPlans?: Record<string, WeeklyPlanSnapshot>;
  archivedWeeks: ArchivedWeekSummary[];
  products: string[];
  channels: string[];
  announcedPrices: Record<string, number>;
  specialPriceNote: string;
  // shiftProduction[shiftId][productName] = kg
  shiftProduction: Record<string, Record<string, number>>;
  closedShifts: Record<string, boolean>;
  // deductions[mode ('day' | 'A' | 'B')][productName][channelName] = kg
  deductionMode: 'day' | 'shift';
  deductions: Record<string, Record<string, number>>;
  deductionsByDay: Record<number, Record<string, Record<string, number>>>;
  deductionsByShift: {
    A: Record<string, Record<string, number>>;
    B: Record<string, Record<string, number>>;
  };
  reservations: ReservationItem[];
  pendingOrders: PendingOrder[];
  auditLogs: AuditLogEntry[];
  approvals: ApprovalRequest[];
  surplusLots: SurplusLot[];
  surplusBids: SurplusBid[];
  surplusProducts?: string[];
  surplusPrices?: Record<string, number>;
  discountRules: DiscountRules;
  customerConfirmState: {
    customerName: string;
    confirmedAt: string | null;
    hasUnreadChange: boolean;
    changeMessage: string;
  };
}

export type ChickenType = 'ไก่ชำแหละ' | 'ไก่ตอน' | 'ไก่ย่าง' | 'ไก่ย่างอินลุน';
export type DailyCutKey = 'BB' | 'BIL' | 'FL' | 'Wing' | 'โครง' | 'เครื่องใน' | 'ขาซี';
export type DailySupplyMode = 'plan' | 'actual';

export type DailySkuKey =
  | 'BB'
  | 'FL'
  | 'WING_TOP'
  | 'WING_TIP'
  | 'WING_MID'
  | 'WING_END'
  | 'WING_FULL'
  | 'DRUM'
  | 'THIGH'
  | 'BIL'
  | 'FRAME'
  | 'FEET'
  | 'OFFAL';

export interface DailyYieldConfig {
  /** % yield from live broiler weight after Grade C deduction */
  broiler: Record<DailyCutKey, number>;
  /** % yield from live capon/premium weight after whole-bird sales */
  capon: Record<DailyCutKey, number>;
  /** Grade C dressing yield divisor (default 0.85) */
  gradeCYieldFactor: number;
  /** Thigh share when cutting BIL into สะโพก + น่อง (default 0.60 -> 60:40) */
  thighCutRatio: number;
  /** Mid-wing share when cutting Wing Tip into ปีกกลาง + ปลายปีก (default 0.80 -> 80:20) */
  midWingCutRatio: number;
}

export interface LiveBirdShiftInput {
  broilerBirds: number;
  broilerAvgKg: number;
  gradeCKg: number;
  caponBirds: number;
  caponAvgKg: number;
  caponWholeSaleBirds: number;
  roastBirds: number;
  roastAvgKg: number;
  roastWholeSaleBirds: number;
  inloonBirds: number;
  inloonAvgKg: number;
  inloonWholeSaleBirds: number;
}

export interface PlannedTruckEntry {
  id: string;
  shift: ShiftCode;
  chickenType: ChickenType;
  truckNo: string;
  birds: number;
  avgWeightKg: number;
  queueTime?: string;
  weighTime?: string;
  slaughterTime?: string;
  truckPlate?: string;
  truckType?: string;
  lotNo?: string;
  farm?: string;
  batchCode?: string;
  ageDays?: number;
  sex?: string;
  isExternalContract?: boolean;
  note?: string;
}

export interface LiveBirdCatchEntry {
  id: string;
  chickenType: string;
  birds: number;
  avgWeightKg: number;
  farm: string;
  sex?: string;
  customer: string;
  note?: string;
}

export interface ActualTruckEntry {
  id: string;
  shift: ShiftCode;
  chickenType: ChickenType;
  truckNo: string;
  truckType: string;
  farm: string;
  birds: number;
  boxes: number;
  avgWeightKg: number;
  catchingTeam: string;
  note?: string;
}

export interface DailyCuttingOrders {
  /** กก. สะโพกที่ต้องการตัด (แตกน่องอัตโนมัติ 60:40 จากน่องติดสะโพก) */
  thighKgB: number;
  thighKgA: number;
  /** กก. ปีกบนที่แยกจากปีกเต็ม */
  wingTopKgB: number;
  wingTopKgA: number;
  /** กก. ปีกปลายที่แยกจากปีกเต็ม */
  wingTipKgB: number;
  wingTipKgA: number;
  /** กก. ปีกกลางที่ตัดจากปีกปลาย (แตกปลายปีกอัตโนมัติ 80:20) */
  wingMidKgB: number;
  wingMidKgA: number;
}

export interface ChannelSubCustomer {
  id: string;
  channel: string;
  skuKey: DailySkuKey;
  customer: string;
  kg: number;
  note?: string;
}

export interface DailyControlPlan {
  /** Sale day ISO key (YYYY-MM-DD), e.g., 2026-12-22 */
  dayKey: string;
  /** Night shift B date label (typically previous day) */
  shiftBDate: string;
  /** Morning shift A date label (sale day) */
  shiftADate: string;
  supplyMode: DailySupplyMode;
  planning: {
    B: LiveBirdShiftInput;
    A: LiveBirdShiftInput;
  };
  /** ยอดสั่งศูนย์ (Usage Meat) per shift for the 7 main cuts */
  usageMeat: {
    B: Record<DailyCutKey, number>;
    A: Record<DailyCutKey, number>;
  };
  plannedTrucks: PlannedTruckEntry[];
  actualTrucks: ActualTruckEntry[];
  /** รายการจับไก่ขน (ขายเป็นตัวหน้าฟาร์ม) */
  liveCatch?: LiveBirdCatchEntry[];
  cutting: DailyCuttingOrders;
  /** ยอดจ่าย B (shift B direct deduction per SKU key) */
  dispatchB: Partial<Record<DailySkuKey, number>>;
  /** ยอดจ่าย A per channel per SKU key: dispatchA[skuKey][channelName] = kg */
  dispatchA: Partial<Record<DailySkuKey, Record<string, number>>>;
  /** รายชื่อลูกค้าย่อยใต้แต่ละช่องทาง (เมื่อมีรายการจะบวกอัตโนมัติแทนหรือเสริมช่องทาง) */
  subCustomers: ChannelSubCustomer[];
  yieldConfig: DailyYieldConfig;
  updatedAt?: string;
}

