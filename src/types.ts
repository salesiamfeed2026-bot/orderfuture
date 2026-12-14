export type ScreenId =
  | 'login'
  | 'home'
  | 'preorder-hub'
  | 'preorder-desktop'
  | 'daily-surplus'
  | 'customer-confirm'
  | 'settings';

export type PreorderTabId = 'prod' | 'deduct' | 'reserve' | 'audit' | 'docs';
export type SurplusTabId = 'stock' | 'bids' | 'boss' | 'analyze';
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
