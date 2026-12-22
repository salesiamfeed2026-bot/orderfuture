import type {
  ActualTruckEntry,
  ChickenType,
  DailyControlPlan,
  DailyCutKey,
  DailyCuttingOrders,
  DailySkuKey,
  DailyYieldConfig,
  LiveBirdShiftInput,
  PlannedTruckEntry,
  ShiftCode,
} from '../types';

export const DAILY_CUT_KEYS: DailyCutKey[] = [
  'BB',
  'BIL',
  'FL',
  'Wing',
  'โครง',
  'เครื่องใน',
  'ขาซี',
];

export const DAILY_CUT_LABELS: Record<DailyCutKey, string> = {
  BB: 'อก (BB)',
  BIL: 'น่องติดสะโพก (BIL)',
  FL: 'สันใน (FL)',
  Wing: 'ปีกเต็ม (Wing)',
  โครง: 'โครง',
  เครื่องใน: 'เครื่องใน',
  ขาซี: 'ขาซี',
};

export const CHICKEN_TYPES: ChickenType[] = [
  'ไก่ชำแหละ',
  'ไก่ตอน',
  'ไก่ย่าง',
  'ไก่ย่างอินลุน',
];

export const DAILY_DISPATCH_CHANNELS = [
  'หน้าโรง',
  'สายตลาด',
  'แม็คโคร+เบทเทอร์',
  'เบทาโกร',
  'เฟรชเก็ต',
] as const;

export interface DailySkuMeta {
  key: DailySkuKey;
  itemCode: string;
  name: string;
  shortName: string;
  packLabel: string;
  sourceCut: DailyCutKey;
  isCutVariant: boolean;
  quickYieldPct?: number;
  preorderProductName?: string;
}

export const DAILY_SKU_LIST: DailySkuMeta[] = [
  {
    key: 'BB',
    itemCode: '3881001',
    name: 'T-เนื้ออกคู่ 10 KG/ถุง',
    shortName: 'เนื้ออกคู่',
    packLabel: '10 KG/ถุง',
    sourceCut: 'BB',
    isCutVariant: false,
    quickYieldPct: 24,
    preorderProductName: 'อก',
  },
  {
    key: 'FL',
    itemCode: '3871001',
    name: 'T-สันใน 10 KG/ถุง',
    shortName: 'สันใน',
    packLabel: '10 KG/ถุง',
    sourceCut: 'FL',
    isCutVariant: false,
    quickYieldPct: 4,
    preorderProductName: 'สันใน',
  },
  {
    key: 'WING_TOP',
    itemCode: '3861001',
    name: 'T-ปีกบน 10 KG/ถุง',
    shortName: 'ปีกบน',
    packLabel: '10 KG/ถุง',
    sourceCut: 'Wing',
    isCutVariant: true,
    quickYieldPct: 4,
  },
  {
    key: 'WING_TIP',
    itemCode: '3861002',
    name: 'T-ปีกปลาย 10 KG/ถุง',
    shortName: 'ปีกปลาย',
    packLabel: '10 KG/ถุง',
    sourceCut: 'Wing',
    isCutVariant: true,
    quickYieldPct: 4,
  },
  {
    key: 'WING_MID',
    itemCode: '3861003',
    name: 'T-ปีกกลาง 10 KG/ถุง',
    shortName: 'ปีกกลาง',
    packLabel: '10 KG/ถุง',
    sourceCut: 'Wing',
    isCutVariant: true,
  },
  {
    key: 'WING_END',
    itemCode: '3861004',
    name: 'T-ปลายปีก 10 KG/ถุง',
    shortName: 'ปลายปีก',
    packLabel: '10 KG/ถุง',
    sourceCut: 'Wing',
    isCutVariant: true,
  },
  {
    key: 'WING_FULL',
    itemCode: '3861001',
    name: 'T-ปีกเต็ม 10 KG/ถุง',
    shortName: 'ปีกเต็ม',
    packLabel: '10 KG/ถุง',
    sourceCut: 'Wing',
    isCutVariant: false,
    quickYieldPct: 8,
  },
  {
    key: 'DRUM',
    itemCode: '3821002',
    name: 'T-น่อง 10 KG/ถุง',
    shortName: 'น่อง',
    packLabel: '10 KG/ถุง',
    sourceCut: 'BIL',
    isCutVariant: true,
  },
  {
    key: 'THIGH',
    itemCode: '3821003',
    name: 'T-สะโพก 10 KG/ถุง',
    shortName: 'สะโพก',
    packLabel: '10 KG/ถุง',
    sourceCut: 'BIL',
    isCutVariant: true,
  },
  {
    key: 'BIL',
    itemCode: '3821001',
    name: 'T-น่องติดสะโพก 10 KG/ถุง',
    shortName: 'น่องติดสะโพก',
    packLabel: '10 KG/ถุง',
    sourceCut: 'BIL',
    isCutVariant: false,
    quickYieldPct: 24,
    preorderProductName: 'น่องติดสะโพก',
  },
  {
    key: 'FRAME',
    itemCode: '3852001',
    name: 'T-โครง 10 KG/ถุง',
    shortName: 'โครง',
    packLabel: '10 KG/ถุง',
    sourceCut: 'โครง',
    isCutVariant: false,
    quickYieldPct: 20,
    preorderProductName: 'โครง',
  },
  {
    key: 'FEET',
    itemCode: '3841008',
    name: 'T-ขาซีเกรด AA 10KG/ถุง',
    shortName: 'ขาซีเกรด AA',
    packLabel: '10 KG/ถุง',
    sourceCut: 'ขาซี',
    isCutVariant: false,
    quickYieldPct: 2.5,
  },
  {
    key: 'OFFAL',
    itemCode: '3831002',
    name: 'T-เครื่องในผ่าไก่ชำแหละ 5 KG/ถุง',
    shortName: 'เครื่องใน',
    packLabel: '5 KG/ถุง',
    sourceCut: 'เครื่องใน',
    isCutVariant: false,
    quickYieldPct: 4.5,
  },
];

export const DEFAULT_YIELD_CONFIG: DailyYieldConfig = {
  broiler: {
    BB: 23.19,
    BIL: 22.08,
    FL: 3.91,
    Wing: 6.9,
    โครง: 20.6,
    เครื่องใน: 4.59,
    ขาซี: 2.47,
  },
  capon: {
    BB: 22.5,
    BIL: 21.48,
    FL: 3.9,
    Wing: 7.0,
    โครง: 20.0,
    เครื่องใน: 4.07,
    ขาซี: 3.07,
  },
  gradeCYieldFactor: 0.85,
  thighCutRatio: 0.6,
  midWingCutRatio: 0.8,
};

export function createEmptyCutMap(): Record<DailyCutKey, number> {
  return {
    BB: 0,
    BIL: 0,
    FL: 0,
    Wing: 0,
    โครง: 0,
    เครื่องใน: 0,
    ขาซี: 0,
  };
}

export function createEmptyLiveBirdShiftInput(): LiveBirdShiftInput {
  return {
    broilerBirds: 0,
    broilerAvgKg: 0,
    gradeCKg: 0,
    caponBirds: 0,
    caponAvgKg: 0,
    caponWholeSaleBirds: 0,
    roastBirds: 0,
    roastAvgKg: 0,
    roastWholeSaleBirds: 0,
    inloonBirds: 0,
    inloonAvgKg: 0,
    inloonWholeSaleBirds: 0,
  };
}

export function createEmptyCuttingOrders(): DailyCuttingOrders {
  return {
    thighKgB: 0,
    thighKgA: 0,
    wingTopKgB: 0,
    wingTopKgA: 0,
    wingTipKgB: 0,
    wingTipKgA: 0,
    wingMidKgB: 0,
    wingMidKgA: 0,
  };
}

export function getPreviousIsoDate(dayKey: string): string {
  const parts = dayKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dayKey;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] - 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function createEmptyDailyControlPlan(dayKey: string): DailyControlPlan {
  return {
    dayKey,
    shiftBDate: getPreviousIsoDate(dayKey),
    shiftADate: dayKey,
    supplyMode: 'plan',
    planning: {
      B: createEmptyLiveBirdShiftInput(),
      A: createEmptyLiveBirdShiftInput(),
    },
    usageMeat: {
      B: createEmptyCutMap(),
      A: createEmptyCutMap(),
    },
    plannedTrucks: [],
    actualTrucks: [],
    liveCatch: [],
    cutting: createEmptyCuttingOrders(),
    dispatchB: {},
    dispatchA: {},
    subCustomers: [],
    yieldConfig: {
      broiler: { ...DEFAULT_YIELD_CONFIG.broiler },
      capon: { ...DEFAULT_YIELD_CONFIG.capon },
      gradeCYieldFactor: DEFAULT_YIELD_CONFIG.gradeCYieldFactor,
      thighCutRatio: DEFAULT_YIELD_CONFIG.thighCutRatio,
      midWingCutRatio: DEFAULT_YIELD_CONFIG.midWingCutRatio,
    },
  };
}

/**
 * Sample based on real 22/12/2026 Planning + 2212 sheet (loaded ONLY on explicit user click).
 */
export function createSample2212Plan(dayKey = '2026-12-22'): DailyControlPlan {
  return {
    dayKey,
    shiftBDate: getPreviousIsoDate(dayKey),
    shiftADate: dayKey,
    supplyMode: 'plan',
    planning: {
      B: {
        broilerBirds: 0,
        broilerAvgKg: 0,
        gradeCKg: 0,
        caponBirds: 16960,
        caponAvgKg: 3.48,
        caponWholeSaleBirds: 4024,
        roastBirds: 7500,
        roastAvgKg: 0.92,
        roastWholeSaleBirds: 6130,
        inloonBirds: 0,
        inloonAvgKg: 0,
        inloonWholeSaleBirds: 0,
      },
      A: {
        broilerBirds: 29010,
        broilerAvgKg: 2.9,
        gradeCKg: 1130,
        caponBirds: 0,
        caponAvgKg: 0,
        caponWholeSaleBirds: 0,
        roastBirds: 0,
        roastAvgKg: 0,
        roastWholeSaleBirds: 0,
        inloonBirds: 3900,
        inloonAvgKg: 0.99,
        inloonWholeSaleBirds: 3900,
      },
    },
    usageMeat: {
      B: {
        BB: 0,
        BIL: 7967,
        FL: 0,
        Wing: 0,
        โครง: 40,
        เครื่องใน: 35,
        ขาซี: 0,
      },
      A: {
        BB: 1680,
        BIL: 4775.6,
        FL: 360,
        Wing: 1620,
        โครง: 2920,
        เครื่องใน: 1125,
        ขาซี: 630,
      },
    },
    plannedTrucks: [
      // กะ A — เบทาโกร (รับจ้างเชือด 7,000 ตัว)
      { id: 'pt-1', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '1', truckPlate: '72-9171', truckType: '10 ล้อ', queueTime: '3:00', weighTime: '3:30', slaughterTime: '4:00', farm: 'เบทาโกร', birds: 3500, avgWeightKg: 2.7, isExternalContract: true },
      { id: 'pt-2', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '2', truckPlate: '73-4780', truckType: '10 ล้อ', queueTime: '3:50', weighTime: '4:20', slaughterTime: '4:50', farm: 'เบทาโกร', birds: 3500, avgWeightKg: 2.7, isExternalContract: true },
      // กะ A — ธนชัย ราตรี Lot 26356 01 (11,900 ตัว)
      { id: 'pt-3', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '3', truckPlate: '72-6951 สบ', truckType: '10 ล้อ', queueTime: '4:40', weighTime: '5:10', slaughterTime: '5:40', lotNo: '26356 01', farm: 'ธนชัย ราตรี (ฐิติรัตน์ฟาร์ม)', batchCode: '3/69-4', ageDays: 42, sex: 'คละ', birds: 2916, avgWeightKg: 3.09, note: 'ขาสั่น 30%' },
      { id: 'pt-4', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '4', truckPlate: '71-0708 รบ', truckType: '10 ล้อ', queueTime: '5:20', weighTime: '5:50', slaughterTime: '6:20', lotNo: '26356 01', farm: 'ธนชัย ราตรี (ฐิติรัตน์ฟาร์ม)', batchCode: '3/69-4', ageDays: 42, sex: 'คละ', birds: 3078, avgWeightKg: 3.09, note: 'ขาสั่น 30%' },
      { id: 'pt-5', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '5', truckPlate: '89-3747 นฐ', truckType: '10 ล้อ', queueTime: '6:00', weighTime: '6:30', slaughterTime: '7:00', lotNo: '26356 01', farm: 'ธนชัย ราตรี (ฐิติรัตน์ฟาร์ม)', batchCode: '3/69-4', ageDays: 42, sex: 'คละ', birds: 3078, avgWeightKg: 3.09, note: 'ขาสั่น 30%' },
      { id: 'pt-6', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '6', truckPlate: '73-2105 สบ', truckType: '10 ล้อ', queueTime: '6:40', weighTime: '7:10', slaughterTime: '7:40', lotNo: '26356 01', farm: 'ธนชัย ราตรี (ฐิติรัตน์ฟาร์ม)', batchCode: '3/69-4', ageDays: 42, sex: 'คละ', birds: 2828, avgWeightKg: 3.09, note: 'ขาสั่น 30%' },
      // กะ A — ธนชัย ราตรี Lot 26356 02 (17,110 ตัว)
      { id: 'pt-7', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '7', truckPlate: '71-0161 รบ', truckType: '6 ล้อ', queueTime: '8:30', weighTime: '9:00', slaughterTime: '9:30', lotNo: '26356 02', farm: 'ธนชัย ราตรี (ฐิติรัตน์ฟาร์ม)', batchCode: '3/69-2', ageDays: 41, sex: 'ม', birds: 2402, avgWeightKg: 2.76, note: 'ขาสั่น 25%' },
      { id: 'pt-8', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '8', truckPlate: '72-8446 นฐ', truckType: '10 ล้อ', queueTime: '9:00', weighTime: '9:30', slaughterTime: '10:00', lotNo: '26356 02', farm: 'ธนชัย ราตรี (ฐิติรัตน์ฟาร์ม)', batchCode: '3/69-2', ageDays: 41, sex: 'ม', birds: 3704, avgWeightKg: 2.76, note: 'ขาสั่น 25%' },
      { id: 'pt-9', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '9', truckPlate: '72-3894 นฐ', truckType: '10 ล้อ', queueTime: '9:50', weighTime: '10:20', slaughterTime: '10:50', lotNo: '26356 02', farm: 'ธนชัย ราตรี (ฐิติรัตน์ฟาร์ม)', batchCode: '3/69-2', ageDays: 41, sex: 'ม', birds: 3704, avgWeightKg: 2.76, note: 'ขาสั่น 25%' },
      { id: 'pt-10', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '10', truckPlate: '73-3667 นฐ', truckType: '10 ล้อ', queueTime: '10:40', weighTime: '11:10', slaughterTime: '11:40', lotNo: '26356 02', farm: 'ธนชัย ราตรี (ฐิติรัตน์ฟาร์ม)', batchCode: '3/69-2', ageDays: 41, sex: 'ม', birds: 3704, avgWeightKg: 2.76, note: 'ขาสั่น 25%' },
      { id: 'pt-11', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '11', truckPlate: '71-0661 รบ', truckType: '10 ล้อ', queueTime: '11:30', weighTime: '12:00', slaughterTime: '12:30', lotNo: '26356 02', farm: 'ธนชัย ราตรี (ฐิติรัตน์ฟาร์ม)', batchCode: '3/69-2', ageDays: 41, sex: 'ม', birds: 3596, avgWeightKg: 2.76, note: 'ขาสั่น 25%' },
      // กะ B — อรรถพร บุญมาก (อัครฟาร์ม) Lot 26356 03 (9,200 ตัว)
      { id: 'pt-12', shift: 'B', chickenType: 'ไก่ตอน', truckNo: '12', truckPlate: '72-2050 นฐ', truckType: '10 ล้อ', queueTime: '15:00', weighTime: '15:30', slaughterTime: '16:00', lotNo: '26356 03', farm: 'อรรถพร บุญมาก (อัครฟาร์ม)', batchCode: '3/69-1', ageDays: 48, sex: 'คละ', birds: 2610, avgWeightKg: 3.58, note: 'ไก่ตอนนำโชค · ขาสั่น 20%' },
      { id: 'pt-13', shift: 'B', chickenType: 'ไก่ตอน', truckNo: '13', truckPlate: '72-8608 สบ', truckType: '10 ล้อ', queueTime: '16:00', weighTime: '16:30', slaughterTime: '17:00', lotNo: '26356 03', farm: 'อรรถพร บุญมาก (อัครฟาร์ม)', batchCode: '3/69-1', ageDays: 48, sex: 'คละ', birds: 2565, avgWeightKg: 3.58, note: 'ไก่ตอนนำโชค · ขาสั่น 20%' },
      { id: 'pt-14', shift: 'B', chickenType: 'ไก่ตอน', truckNo: '14', truckPlate: '72-2240 นฐ', truckType: '10 ล้อ', queueTime: '17:00', weighTime: '17:30', slaughterTime: '18:00', lotNo: '26356 03', farm: 'อรรถพร บุญมาก (อัครฟาร์ม)', batchCode: '3/69-1', ageDays: 48, sex: 'คละ', birds: 2565, avgWeightKg: 3.58, note: 'ไก่ตอนนำโชค · ขาสั่น 20%' },
      { id: 'pt-15', shift: 'B', chickenType: 'ไก่ตอน', truckNo: '15', truckPlate: '72-6362 นฐ', truckType: '6 ล้อ', queueTime: '18:00', weighTime: '18:30', slaughterTime: '19:00', lotNo: '26356 03', farm: 'อรรถพร บุญมาก (อัครฟาร์ม)', batchCode: '3/69-1', ageDays: 48, sex: 'คละ', birds: 1460, avgWeightKg: 3.58, note: 'ไก่ตอนนำโชค · ขาสั่น 20%' },
      // กะ B — อรรถพร บุญมาก (บุญมาก รุ่งเรืองฟาร์ม) Lot 26356 03 (7,560 ตัว)
      { id: 'pt-16', shift: 'B', chickenType: 'ไก่ตอน', truckNo: '16', truckPlate: '71-9681 นฐ', truckType: '10 ล้อ', queueTime: '19:30', weighTime: '20:00', slaughterTime: '20:30', lotNo: '26356 03', farm: 'อรรถพร บุญมาก (บุญมาก รุ่งเรืองฟาร์ม)', batchCode: '6/69-1', ageDays: 47, sex: 'ผ', birds: 2565, avgWeightKg: 4.0, note: 'ไก่ตอนนำโชค · ขาสั่น 20%' },
      { id: 'pt-17', shift: 'B', chickenType: 'ไก่ตอน', truckNo: '17', truckPlate: '72-2498 สบ', truckType: '10 ล้อ', queueTime: '20:30', weighTime: '21:00', slaughterTime: '21:30', lotNo: '26356 03', farm: 'อรรถพร บุญมาก (บุญมาก รุ่งเรืองฟาร์ม)', batchCode: '6/69-1', ageDays: 47, sex: 'ผ', birds: 2430, avgWeightKg: 4.0, note: 'ไก่ตอนนำโชค · ขาสั่น 20%' },
      { id: 'pt-18', shift: 'B', chickenType: 'ไก่ตอน', truckNo: '18', truckPlate: '71-0708 รบ', truckType: '10 ล้อ', queueTime: '21:30', weighTime: '22:00', slaughterTime: '22:30', lotNo: '26356 03', farm: 'อรรถพร บุญมาก (บุญมาก รุ่งเรืองฟาร์ม)', batchCode: '6/69-1', ageDays: 47, sex: 'ผ', birds: 2565, avgWeightKg: 4.0, note: 'ไก่ตอนนำโชค · ขาสั่น 20%' },
      // กะ B — อำนาจ แถมนา (อำนาจฟาร์ม) Lot 26356 05 (7,500 ตัว)
      { id: 'pt-19', shift: 'B', chickenType: 'ไก่ย่าง', truckNo: '19', truckPlate: '72-3344 สบ', truckType: '10 ล้อ', queueTime: '22:30', weighTime: '23:00', slaughterTime: '23:30', lotNo: '26356 05', farm: 'อำนาจ แถมนา (อำนาจฟาร์ม)', batchCode: '4/69', ageDays: 63, sex: 'ผ', birds: 7500, avgWeightKg: 0.946, note: 'ไก่ย่าง K' },
    ],
    liveCatch: [
      { id: 'lc-1', chickenType: 'ไก่เนื้อ', birds: 800, avgWeightKg: 2.89, farm: 'ธนชัย ราตรี 3/69-2 (ฐิติรัตน์ฟาร์ม)', sex: 'ม', customer: 'เฮียไพบูลย์' },
    ],
    actualTrucks: [
      { id: 'at-1', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '8', truckType: '10 ล้อ', farm: 'ฟาร์ม ฐิติรัตน์', birds: 2916, boxes: 486, avgWeightKg: 2.66, catchingTeam: 'เหว่า' },
      { id: 'at-2', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '7', truckType: '10 ล้อ', farm: 'ฟาร์ม ฐิติรัตน์', birds: 3596, boxes: 449, avgWeightKg: 2.65, catchingTeam: 'เหว่า' },
      { id: 'at-3', shift: 'A', chickenType: 'ไก่ชำแหละ', truckNo: '9', truckType: '10 ล้อ', farm: 'ฟาร์ม ฐิติรัตน์', birds: 2282, boxes: 326, avgWeightKg: 2.57, catchingTeam: 'เหว่า' },
    ],
    cutting: {
      thighKgB: 0,
      thighKgA: 2400,
      wingTopKgB: 1500,
      wingTopKgA: 1000,
      wingTipKgB: 1500,
      wingTipKgA: 1000,
      wingMidKgB: 0,
      wingMidKgA: 450,
    },
    dispatchB: {
      FRAME: 8200,
    },
    dispatchA: {
      BB: { หน้าโรง: 3000, สายตลาด: 2000, 'แม็คโคร+เบทเทอร์': 2500, เบทาโกร: 1310, เฟรชเก็ต: 800 },
      FL: { หน้าโรง: 640, สายตลาด: 500, 'แม็คโคร+เบทเทอร์': 500, เบทาโกร: 150, เฟรชเก็ต: 70 },
      WING_TOP: { หน้าโรง: 550, สายตลาด: 330, 'แม็คโคร+เบทเทอร์': 600, เบทาโกร: 460, เฟรชเก็ต: 30 },
      WING_TIP: { หน้าโรง: 400, สายตลาด: 430, 'แม็คโคร+เบทเทอร์': 175, เบทาโกร: 210, เฟรชเก็ต: 30 },
      WING_MID: { หน้าโรง: 150, สายตลาด: 150, 'แม็คโคร+เบทเทอร์': 150 },
      WING_END: { หน้าโรง: 50, สายตลาด: 30, 'แม็คโคร+เบทเทอร์': 25 },
      WING_FULL: { หน้าโรง: 420, สายตลาด: 400, 'แม็คโคร+เบทเทอร์': 350, เบทาโกร: 70, เฟรชเก็ต: 18 },
      DRUM: { หน้าโรง: 400, สายตลาด: 90, 'แม็คโคร+เบทเทอร์': 345, เบทาโกร: 150, เฟรชเก็ต: 100 },
      THIGH: { หน้าโรง: 350, สายตลาด: 600, 'แม็คโคร+เบทเทอร์': 600, เบทาโกร: 470, เฟรชเก็ต: 300 },
      BIL: { หน้าโรง: 400, สายตลาด: 540, 'แม็คโคร+เบทเทอร์': 1600, เบทาโกร: 1800, เฟรชเก็ต: 16 },
      FRAME: { หน้าโรง: 4000, สายตลาด: 3000, 'แม็คโคร+เบทเทอร์': 555, เบทาโกร: 1500, เฟรชเก็ต: 100 },
      FEET: { หน้าโรง: 700, สายตลาด: 350, 'แม็คโคร+เบทเทอร์': 20, เบทาโกร: 200, เฟรชเก็ต: 20 },
      OFFAL: { หน้าโรง: 1020, สายตลาด: 440, 'แม็คโคร+เบทเทอร์': 110 },
    },
    subCustomers: [
      { id: 'sc-1', channel: 'หน้าโรง', skuKey: 'FRAME', customer: 'แฝด', kg: 6000 },
      { id: 'sc-2', channel: 'หน้าโรง', skuKey: 'FRAME', customer: 'แบงค์', kg: 1000 },
      { id: 'sc-3', channel: 'หน้าโรง', skuKey: 'FRAME', customer: 'ฟาเมซ', kg: 700 },
      { id: 'sc-4', channel: 'หน้าโรง', skuKey: 'FRAME', customer: 'ภาสินี', kg: 300 },
      { id: 'sc-5', channel: 'หน้าโรง', skuKey: 'FRAME', customer: 'อรประภา', kg: 100 },
    ],
    yieldConfig: {
      broiler: { ...DEFAULT_YIELD_CONFIG.broiler },
      capon: { ...DEFAULT_YIELD_CONFIG.capon },
      gradeCYieldFactor: DEFAULT_YIELD_CONFIG.gradeCYieldFactor,
      thighCutRatio: DEFAULT_YIELD_CONFIG.thighCutRatio,
      midWingCutRatio: DEFAULT_YIELD_CONFIG.midWingCutRatio,
    },
  };
}

export function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

export function computeShiftMeatFromLiveBirds(
  input: LiveBirdShiftInput,
  yieldConfig: DailyYieldConfig
): {
  broilerLiveKg: number;
  gradeCLiveEquivalentKg: number;
  netBroilerKg: number;
  caponLiveKg: number;
  caponProcessBirds: number;
  netCaponKg: number;
  roastLiveKg: number;
  roastRemainingBirds: number;
  inloonLiveKg: number;
  inloonRemainingBirds: number;
  broilerMeat: Record<DailyCutKey, number>;
  caponMeat: Record<DailyCutKey, number>;
  totalMeat: Record<DailyCutKey, number>;
  totalMeatKg: number;
} {
  const gradeCFactor = Math.max(0.1, Math.min(1, Number(yieldConfig.gradeCYieldFactor) || 0.85));
  const broilerLiveKg = round2((Number(input.broilerBirds) || 0) * (Number(input.broilerAvgKg) || 0));
  const gradeCLiveEquivalentKg = round2((Number(input.gradeCKg) || 0) / gradeCFactor);
  const netBroilerKg = Math.max(0, round2(broilerLiveKg - gradeCLiveEquivalentKg));

  const caponBirds = Number(input.caponBirds) || 0;
  const caponAvgKg = Number(input.caponAvgKg) || 0;
  const caponLiveKg = round2(caponBirds * caponAvgKg);
  const caponProcessBirds = Math.max(0, Math.round(caponBirds - (Number(input.caponWholeSaleBirds) || 0)));
  const netCaponKg = round2(caponProcessBirds * caponAvgKg);

  const roastBirds = Number(input.roastBirds) || 0;
  const roastAvgKg = Number(input.roastAvgKg) || 0;
  const roastLiveKg = round2(roastBirds * roastAvgKg);
  const roastRemainingBirds = Math.max(0, Math.round(roastBirds - (Number(input.roastWholeSaleBirds) || 0)));

  const inloonBirds = Number(input.inloonBirds) || 0;
  const inloonAvgKg = Number(input.inloonAvgKg) || 0;
  const inloonLiveKg = round2(inloonBirds * inloonAvgKg);
  const inloonRemainingBirds = Math.max(0, Math.round(inloonBirds - (Number(input.inloonWholeSaleBirds) || 0)));

  const broilerMeat = createEmptyCutMap();
  const caponMeat = createEmptyCutMap();
  const totalMeat = createEmptyCutMap();

  DAILY_CUT_KEYS.forEach((cut) => {
    const bPct = Math.max(0, Number(yieldConfig.broiler[cut]) || 0) / 100;
    const cPct = Math.max(0, Number(yieldConfig.capon[cut]) || 0) / 100;
    broilerMeat[cut] = Math.round(netBroilerKg * bPct);
    caponMeat[cut] = Math.round(netCaponKg * cPct);
    totalMeat[cut] = broilerMeat[cut] + caponMeat[cut];
  });

  const totalMeatKg = DAILY_CUT_KEYS.reduce((s, c) => s + totalMeat[c], 0);

  return {
    broilerLiveKg,
    gradeCLiveEquivalentKg,
    netBroilerKg,
    caponLiveKg,
    caponProcessBirds,
    netCaponKg,
    roastLiveKg,
    roastRemainingBirds,
    inloonLiveKg,
    inloonRemainingBirds,
    broilerMeat,
    caponMeat,
    totalMeat,
    totalMeatKg,
  };
}

export interface TruckMatchRow {
  key: string;
  truckNo: string;
  shift: ShiftCode;
  chickenType: ChickenType;
  planned: PlannedTruckEntry | null;
  actual: ActualTruckEntry | null;
  planBirds: number;
  planAvgKg: number;
  planWeightKg: number;
  actualBirds: number;
  actualAvgKg: number;
  actualWeightKg: number;
  diffBirds: number;
  diffWeightKg: number;
  status: 'matched' | 'plan-only' | 'actual-only';
}

export interface TruckComparisonSummary {
  rows: TruckMatchRow[];
  totalPlanBirds: number;
  totalPlanWeightKg: number;
  avgPlanWeightKg: number;
  internalPlanBirds: number;
  internalPlanWeightKg: number;
  externalPlanBirds: number;
  externalPlanWeightKg: number;
  totalActualBirds: number;
  totalActualWeightKg: number;
  avgActualWeightKg: number;
  totalActualBoxes: number;
  diffBirds: number;
  diffWeightKg: number;
  diffPct: number;
  byShiftAndType: Record<ShiftCode, Record<ChickenType, { birds: number; weightKg: number; avgKg: number; truckCount: number }>>;
  cutImpactByDiffKg: Record<DailyCutKey, number>;
}

export function normalizeTruckNo(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/คันที่|คัน|\s+/g, '')
    .toLowerCase();
}

function farmMatchesHint(planFarm?: string, actualFarm?: string): boolean {
  const p = String(planFarm || '').replace(/ฟาร์ม|\s+/g, '').toLowerCase();
  const a = String(actualFarm || '').replace(/ฟาร์ม|\s+/g, '').toLowerCase();
  if (!p || !a) return false;
  return p.includes(a) || a.includes(p);
}

export function computeTruckComparison(
  plannedTrucks: PlannedTruckEntry[],
  actualTrucks: ActualTruckEntry[],
  yieldConfig: DailyYieldConfig
): TruckComparisonSummary {
  const usedActualIds = new Set<string>();
  const matchedActualByPlanIdx = new Map<number, ActualTruckEntry>();

  // Pass 1: Match by exact bird count + shift + type (preferring matching farm keyword) — ideal when LINE omits license plates!
  plannedTrucks.forEach((p, idx) => {
    if (p.isExternalContract || p.birds <= 0) return;
    const candidates = actualTrucks.filter(
      (a) =>
        !usedActualIds.has(a.id) &&
        a.shift === p.shift &&
        a.chickenType === p.chickenType &&
        Math.round(a.birds) === Math.round(p.birds)
    );
    if (candidates.length === 0) return;
    const preferred =
      candidates.find((a) => farmMatchesHint(p.farm, a.farm)) ||
      candidates.find(
        (a) =>
          (p.truckPlate && normalizeTruckNo(p.truckPlate) === normalizeTruckNo(a.truckNo)) ||
          (p.truckNo && normalizeTruckNo(p.truckNo) === normalizeTruckNo(a.truckNo))
      ) ||
      candidates[0];
    if (preferred) {
      usedActualIds.add(preferred.id);
      matchedActualByPlanIdx.set(idx, preferred);
    }
  });

  // Pass 2: Match remaining planned trucks by license plate or truckNo
  plannedTrucks.forEach((p, idx) => {
    if (matchedActualByPlanIdx.has(idx)) return;
    const normPlate = normalizeTruckNo(p.truckPlate || '');
    const normNo = normalizeTruckNo(p.truckNo || '');
    if (!normPlate && !normNo) return;

    const matched = actualTrucks.find((a) => {
      if (usedActualIds.has(a.id) || a.shift !== p.shift || a.chickenType !== p.chickenType) {
        return false;
      }
      const normA = normalizeTruckNo(a.truckNo);
      if (!normA) return false;
      if (normPlate && (normPlate === normA || normPlate.includes(normA) || normA.includes(normPlate))) {
        return true;
      }
      // Only fall back to short sequential truckNo when birds are reasonably close (avoid matching #7 queue row to #7 LINE message with different birds!)
      if (normNo && normNo === normA && p.birds > 0 && a.birds > 0) {
        return Math.abs(a.birds - p.birds) / p.birds <= 0.15;
      }
      return false;
    });

    if (matched) {
      usedActualIds.add(matched.id);
      matchedActualByPlanIdx.set(idx, matched);
    }
  });

  const rows: TruckMatchRow[] = [];

  plannedTrucks.forEach((p, idx) => {
    const matchedActual = matchedActualByPlanIdx.get(idx);
    const planWeightKg = round2((Number(p.birds) || 0) * (Number(p.avgWeightKg) || 0));
    const actualWeightKg = matchedActual
      ? round2((Number(matchedActual.birds) || 0) * (Number(matchedActual.avgWeightKg) || 0))
      : 0;

    rows.push({
      key: `p-${p.id}-${idx}`,
      truckNo: p.truckPlate || p.truckNo || matchedActual?.truckNo || '-',
      shift: p.shift,
      chickenType: p.chickenType,
      planned: p,
      actual: matchedActual || null,
      planBirds: Math.round(Number(p.birds) || 0),
      planAvgKg: round2(Number(p.avgWeightKg) || 0),
      planWeightKg,
      actualBirds: matchedActual ? Math.round(Number(matchedActual.birds) || 0) : 0,
      actualAvgKg: matchedActual ? round2(Number(matchedActual.avgWeightKg) || 0) : 0,
      actualWeightKg,
      diffBirds: matchedActual ? Math.round((Number(matchedActual.birds) || 0) - (Number(p.birds) || 0)) : 0,
      diffWeightKg: matchedActual ? round2(actualWeightKg - planWeightKg) : 0,
      status: matchedActual ? 'matched' : 'plan-only',
    });
  });

  // Add unmatched actual trucks
  actualTrucks.forEach((a, idx) => {
    if (usedActualIds.has(a.id)) return;
    const actualWeightKg = round2((Number(a.birds) || 0) * (Number(a.avgWeightKg) || 0));
    rows.push({
      key: `a-${a.id}-${idx}`,
      truckNo: a.truckNo || '-',
      shift: a.shift,
      chickenType: a.chickenType,
      planned: null,
      actual: a,
      planBirds: 0,
      planAvgKg: 0,
      planWeightKg: 0,
      actualBirds: Math.round(Number(a.birds) || 0),
      actualAvgKg: round2(Number(a.avgWeightKg) || 0),
      actualWeightKg,
      diffBirds: Math.round(Number(a.birds) || 0),
      diffWeightKg: actualWeightKg,
      status: 'actual-only',
    });
  });

  const totalPlanBirds = plannedTrucks.reduce((s, p) => s + Math.round(Number(p.birds) || 0), 0);
  const totalPlanWeightKg = round2(
    plannedTrucks.reduce((s, p) => s + (Number(p.birds) || 0) * (Number(p.avgWeightKg) || 0), 0)
  );
  const avgPlanWeightKg = totalPlanBirds > 0 ? round2(totalPlanWeightKg / totalPlanBirds) : 0;

  const internalPlanned = plannedTrucks.filter((p) => !p.isExternalContract);
  const externalPlanned = plannedTrucks.filter((p) => p.isExternalContract);
  const internalPlanBirds = internalPlanned.reduce((s, p) => s + Math.round(Number(p.birds) || 0), 0);
  const internalPlanWeightKg = round2(
    internalPlanned.reduce((s, p) => s + (Number(p.birds) || 0) * (Number(p.avgWeightKg) || 0), 0)
  );
  const externalPlanBirds = externalPlanned.reduce((s, p) => s + Math.round(Number(p.birds) || 0), 0);
  const externalPlanWeightKg = round2(
    externalPlanned.reduce((s, p) => s + (Number(p.birds) || 0) * (Number(p.avgWeightKg) || 0), 0)
  );

  const totalActualBirds = actualTrucks.reduce((s, a) => s + Math.round(Number(a.birds) || 0), 0);
  const totalActualWeightKg = round2(
    actualTrucks.reduce((s, a) => s + (Number(a.birds) || 0) * (Number(a.avgWeightKg) || 0), 0)
  );
  const avgActualWeightKg = totalActualBirds > 0 ? round2(totalActualWeightKg / totalActualBirds) : 0;
  const totalActualBoxes = actualTrucks.reduce((s, a) => s + Math.round(Number(a.boxes) || 0), 0);

  const diffBirds = totalActualBirds - internalPlanBirds;
  const diffWeightKg = round2(totalActualWeightKg - internalPlanWeightKg);
  const diffPct = internalPlanWeightKg > 0 ? round2((diffWeightKg / internalPlanWeightKg) * 100) : 0;

  const makeEmptyTypeMap = () => ({
    ไก่ชำแหละ: { birds: 0, weightKg: 0, avgKg: 0, truckCount: 0 },
    ไก่ตอน: { birds: 0, weightKg: 0, avgKg: 0, truckCount: 0 },
    ไก่ย่าง: { birds: 0, weightKg: 0, avgKg: 0, truckCount: 0 },
    ไก่ย่างอินลุน: { birds: 0, weightKg: 0, avgKg: 0, truckCount: 0 },
  });

  const byShiftAndType: TruckComparisonSummary['byShiftAndType'] = {
    B: makeEmptyTypeMap(),
    A: makeEmptyTypeMap(),
  };

  actualTrucks.forEach((a) => {
    const bucket = byShiftAndType[a.shift]?.[a.chickenType];
    if (!bucket) return;
    const b = Math.round(Number(a.birds) || 0);
    const w = (Number(a.birds) || 0) * (Number(a.avgWeightKg) || 0);
    bucket.birds += b;
    bucket.weightKg = round2(bucket.weightKg + w);
    bucket.truckCount += 1;
    bucket.avgKg = bucket.birds > 0 ? round2(bucket.weightKg / bucket.birds) : 0;
  });

  // Compute meat cut impact from the matched variance (plus any extra broiler/capon weight)
  const cutImpactByDiffKg = createEmptyCutMap();
  rows.forEach((r) => {
    if (r.status === 'plan-only') return;
    if (r.chickenType !== 'ไก่ชำแหละ' && r.chickenType !== 'ไก่ตอน') return;
    const pctMap = r.chickenType === 'ไก่ตอน' ? yieldConfig.capon : yieldConfig.broiler;
    DAILY_CUT_KEYS.forEach((cut) => {
      const deltaMeat = (r.diffWeightKg * (Number(pctMap[cut]) || 0)) / 100;
      cutImpactByDiffKg[cut] = round2(cutImpactByDiffKg[cut] + deltaMeat);
    });
  });

  return {
    rows,
    totalPlanBirds,
    totalPlanWeightKg,
    avgPlanWeightKg,
    internalPlanBirds,
    internalPlanWeightKg,
    externalPlanBirds,
    externalPlanWeightKg,
    totalActualBirds,
    totalActualWeightKg,
    avgActualWeightKg,
    totalActualBoxes,
    diffBirds,
    diffWeightKg,
    diffPct,
    byShiftAndType,
    cutImpactByDiffKg,
  };
}

export interface DailySkuComputedRow {
  meta: DailySkuMeta;
  prodB: number;
  dispatchB: number;
  prodA: number;
  availableTotal: number;
  channels: Record<string, number>;
  subCustomerTotal: number;
  dispatchATotal: number;
  remainingToSell: number;
  warning?: string;
}

export interface DailyControlComputedResult {
  truckSummary: TruckComparisonSummary;
  planShiftB: ReturnType<typeof computeShiftMeatFromLiveBirds>;
  planShiftA: ReturnType<typeof computeShiftMeatFromLiveBirds>;
  actualInputB: LiveBirdShiftInput;
  actualInputA: LiveBirdShiftInput;
  actualShiftB: ReturnType<typeof computeShiftMeatFromLiveBirds>;
  actualShiftA: ReturnType<typeof computeShiftMeatFromLiveBirds>;
  remainingPlanB: Record<DailyCutKey, number>;
  remainingPlanA: Record<DailyCutKey, number>;
  remainingActualB: Record<DailyCutKey, number>;
  remainingActualA: Record<DailyCutKey, number>;
  activeSupplyB: Record<DailyCutKey, number>;
  activeSupplyA: Record<DailyCutKey, number>;
  activeRemainingTotal: Record<DailyCutKey, number>;
  activeTotalKg: number;
  activeTotalMt: number;
  planTotalRemainingKg: number;
  actualTotalRemainingKg: number;
  diffTotalRemainingKg: number;
  cuttingDerived: {
    drumKgB: number;
    drumKgA: number;
    bilDeductB: number;
    bilDeductA: number;
    wingEndKgB: number;
    wingEndKgA: number;
    wingTipRemainB: number;
    wingTipRemainA: number;
    wingFullRemainB: number;
    wingFullRemainA: number;
    bilRemainB: number;
    bilRemainA: number;
  };
  skuRows: DailySkuComputedRow[];
  totalDispatchB: number;
  totalDispatchA: number;
  totalRemainingToSell: number;
  totalRemainingToSellMt: number;
  channelGrandTotals: Record<string, number>;
}

export function computeDailyControlResult(plan: DailyControlPlan): DailyControlComputedResult {
  const yc = plan.yieldConfig;
  const truckSummary = computeTruckComparison(plan.plannedTrucks, plan.actualTrucks, yc);

  // Plan live -> meat
  const planShiftB = computeShiftMeatFromLiveBirds(plan.planning.B, yc);
  const planShiftA = computeShiftMeatFromLiveBirds(plan.planning.A, yc);

  // Build actual live input (use logged actual trucks for types that have actual entries; keep planning for unlogged types)
  const buildActualInput = (shift: ShiftCode): LiveBirdShiftInput => {
    const base = { ...plan.planning[shift] };
    const map = truckSummary.byShiftAndType[shift];
    if (map.ไก่ชำแหละ.truckCount > 0) {
      base.broilerBirds = map.ไก่ชำแหละ.birds;
      base.broilerAvgKg = map.ไก่ชำแหละ.avgKg;
    }
    if (map.ไก่ตอน.truckCount > 0) {
      base.caponBirds = map.ไก่ตอน.birds;
      base.caponAvgKg = map.ไก่ตอน.avgKg;
    }
    if (map.ไก่ย่าง.truckCount > 0) {
      base.roastBirds = map.ไก่ย่าง.birds;
      base.roastAvgKg = map.ไก่ย่าง.avgKg;
    }
    if (map.ไก่ย่างอินลุน.truckCount > 0) {
      base.inloonBirds = map.ไก่ย่างอินลุน.birds;
      base.inloonAvgKg = map.ไก่ย่างอินลุน.avgKg;
    }
    return base;
  };

  const actualInputB = buildActualInput('B');
  const actualInputA = buildActualInput('A');
  const actualShiftB = computeShiftMeatFromLiveBirds(actualInputB, yc);
  const actualShiftA = computeShiftMeatFromLiveBirds(actualInputA, yc);

  // Remaining Meat after Usage Meat (ยอดสั่งศูนย์)
  const remainingPlanB = createEmptyCutMap();
  const remainingPlanA = createEmptyCutMap();
  const remainingActualB = createEmptyCutMap();
  const remainingActualA = createEmptyCutMap();
  const activeSupplyB = createEmptyCutMap();
  const activeSupplyA = createEmptyCutMap();
  const activeRemainingTotal = createEmptyCutMap();

  DAILY_CUT_KEYS.forEach((cut) => {
    const uB = Number(plan.usageMeat.B[cut]) || 0;
    const uA = Number(plan.usageMeat.A[cut]) || 0;
    remainingPlanB[cut] = round2(planShiftB.totalMeat[cut] - uB);
    remainingPlanA[cut] = round2(planShiftA.totalMeat[cut] - uA);
    remainingActualB[cut] = round2(actualShiftB.totalMeat[cut] - uB);
    remainingActualA[cut] = round2(actualShiftA.totalMeat[cut] - uA);

    activeSupplyB[cut] = plan.supplyMode === 'actual' ? remainingActualB[cut] : remainingPlanB[cut];
    activeSupplyA[cut] = plan.supplyMode === 'actual' ? remainingActualA[cut] : remainingPlanA[cut];
    activeRemainingTotal[cut] = round2(activeSupplyB[cut] + activeSupplyA[cut]);
  });

  const planTotalRemainingKg = round2(
    DAILY_CUT_KEYS.reduce((s, c) => s + remainingPlanB[c] + remainingPlanA[c], 0)
  );
  const actualTotalRemainingKg = round2(
    DAILY_CUT_KEYS.reduce((s, c) => s + remainingActualB[c] + remainingActualA[c], 0)
  );
  const activeTotalKg = plan.supplyMode === 'actual' ? actualTotalRemainingKg : planTotalRemainingKg;
  const activeTotalMt = round2(activeTotalKg / 1000);
  const diffTotalRemainingKg = round2(actualTotalRemainingKg - planTotalRemainingKg);

  // Cutting / SKU Conversion Engine (Exact Sheet 2212 formulas)
  const thighRatio = Math.max(0.05, Math.min(0.95, Number(yc.thighCutRatio) || 0.6));
  const drumRatio = 1 - thighRatio;
  const thighKgB = Math.max(0, Number(plan.cutting.thighKgB) || 0);
  const thighKgA = Math.max(0, Number(plan.cutting.thighKgA) || 0);
  const drumKgB = round2((thighKgB * drumRatio) / thighRatio);
  const drumKgA = round2((thighKgA * drumRatio) / thighRatio);
  const bilDeductB = round2(thighKgB + drumKgB);
  const bilDeductA = round2(thighKgA + drumKgA);

  const midWingRatio = Math.max(0.05, Math.min(0.95, Number(yc.midWingCutRatio) || 0.8));
  const wingEndRatio = 1 - midWingRatio;
  const wingTopKgB = Math.max(0, Number(plan.cutting.wingTopKgB) || 0);
  const wingTopKgA = Math.max(0, Number(plan.cutting.wingTopKgA) || 0);
  const wingTipInputB = Math.max(0, Number(plan.cutting.wingTipKgB) || 0);
  const wingTipInputA = Math.max(0, Number(plan.cutting.wingTipKgA) || 0);
  const wingMidKgB = Math.max(0, Number(plan.cutting.wingMidKgB) || 0);
  const wingMidKgA = Math.max(0, Number(plan.cutting.wingMidKgA) || 0);
  const wingEndKgB = round2((wingMidKgB * wingEndRatio) / midWingRatio);
  const wingEndKgA = round2((wingMidKgA * wingEndRatio) / midWingRatio);

  const wingTipRemainB = round2(wingTipInputB - (wingMidKgB + wingEndKgB));
  const wingTipRemainA = round2(wingTipInputA - (wingMidKgA + wingEndKgA));
  const wingFullRemainB = round2(activeSupplyB.Wing - (wingTopKgB + wingTipInputB));
  const wingFullRemainA = round2(activeSupplyA.Wing - (wingTopKgA + wingTipInputA));
  const bilRemainB = round2(activeSupplyB.BIL - bilDeductB);
  const bilRemainA = round2(activeSupplyA.BIL - bilDeductA);

  const skuProdB: Record<DailySkuKey, number> = {
    BB: activeSupplyB.BB,
    FL: activeSupplyB.FL,
    WING_TOP: wingTopKgB,
    WING_TIP: wingTipRemainB,
    WING_MID: wingMidKgB,
    WING_END: wingEndKgB,
    WING_FULL: wingFullRemainB,
    DRUM: drumKgB,
    THIGH: thighKgB,
    BIL: bilRemainB,
    FRAME: activeSupplyB.โครง,
    FEET: activeSupplyB.ขาซี,
    OFFAL: activeSupplyB.เครื่องใน,
  };

  const skuProdA: Record<DailySkuKey, number> = {
    BB: activeSupplyA.BB,
    FL: activeSupplyA.FL,
    WING_TOP: wingTopKgA,
    WING_TIP: wingTipRemainA,
    WING_MID: wingMidKgA,
    WING_END: wingEndKgA,
    WING_FULL: wingFullRemainA,
    DRUM: drumKgA,
    THIGH: thighKgA,
    BIL: bilRemainA,
    FRAME: activeSupplyA.โครง,
    FEET: activeSupplyA.ขาซี,
    OFFAL: activeSupplyA.เครื่องใน,
  };

  const channelGrandTotals: Record<string, number> = {};
  DAILY_DISPATCH_CHANNELS.forEach((ch) => {
    channelGrandTotals[ch] = 0;
  });

  let totalDispatchB = 0;
  let totalDispatchA = 0;
  let totalRemainingToSell = 0;

  const skuRows: DailySkuComputedRow[] = DAILY_SKU_LIST.map((meta) => {
    const prodB = round2(skuProdB[meta.key]);
    const prodA = round2(skuProdA[meta.key]);
    const dispatchB = round2(Number(plan.dispatchB[meta.key]) || 0);
    const availableTotal = round2(prodB - dispatchB + prodA);

    const channels: Record<string, number> = {};
    let dispatchATotal = 0;
    let subCustomerTotal = 0;

    DAILY_DISPATCH_CHANNELS.forEach((ch) => {
      const subRows = plan.subCustomers.filter((s) => s.skuKey === meta.key && s.channel === ch);
      const subSum = round2(subRows.reduce((s, r) => s + (Number(r.kg) || 0), 0));
      const directVal = Number(plan.dispatchA[meta.key]?.[ch]) || 0;
      const effectiveVal = directVal > 0 ? round2(directVal) : subSum;
      channels[ch] = effectiveVal;
      subCustomerTotal = round2(subCustomerTotal + subSum);
      dispatchATotal = round2(dispatchATotal + effectiveVal);
      channelGrandTotals[ch] = round2(channelGrandTotals[ch] + effectiveVal);
    });

    const remainingToSell = round2(availableTotal - dispatchATotal);
    totalDispatchB = round2(totalDispatchB + dispatchB);
    totalDispatchA = round2(totalDispatchA + dispatchATotal);
    totalRemainingToSell = round2(totalRemainingToSell + remainingToSell);

    let warning: string | undefined;
    if (prodB < 0 || prodA < 0) {
      warning = 'ยอดผลิตหลังหักตัดแต่งติดลบ';
    } else if (remainingToSell < 0) {
      warning = `จ่ายเกินยอดผลิต ${Math.abs(remainingToSell).toLocaleString()} กก.`;
    }

    return {
      meta,
      prodB,
      dispatchB,
      prodA,
      availableTotal,
      channels,
      subCustomerTotal,
      dispatchATotal,
      remainingToSell,
      warning,
    };
  });

  return {
    truckSummary,
    planShiftB,
    planShiftA,
    actualInputB,
    actualInputA,
    actualShiftB,
    actualShiftA,
    remainingPlanB,
    remainingPlanA,
    remainingActualB,
    remainingActualA,
    activeSupplyB,
    activeSupplyA,
    activeRemainingTotal,
    activeTotalKg,
    activeTotalMt,
    planTotalRemainingKg,
    actualTotalRemainingKg,
    diffTotalRemainingKg,
    cuttingDerived: {
      drumKgB,
      drumKgA,
      bilDeductB,
      bilDeductA,
      wingEndKgB,
      wingEndKgA,
      wingTipRemainB,
      wingTipRemainA,
      wingFullRemainB,
      wingFullRemainA,
      bilRemainB,
      bilRemainA,
    },
    skuRows,
    totalDispatchB,
    totalDispatchA,
    totalRemainingToSell,
    totalRemainingToSellMt: round2(totalRemainingToSell / 1000),
    channelGrandTotals,
  };
}
