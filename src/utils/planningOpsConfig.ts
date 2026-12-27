import type { DailyCutKey } from '../types';

export type MainCategoryKey = 'BB' | 'FRAME' | 'BIL' | 'FL' | 'WING';

export interface ProductCategoryConfig {
  key: MainCategoryKey;
  name: string;
  cutKey: DailyCutKey;
  yieldPct: number;
  subItems: string[];
}

export interface PlanningTrustRules {
  /** Diff in bird count (%) still considered reliable (green) */
  greenBirdPct: number;
  /** Diff in bird count (%) still considered caution (yellow); above is red */
  yellowBirdPct: number;
  /** Diff in average weight (kg/bird) still considered reliable (green) */
  greenAvgDiffKg: number;
  /** Diff in average weight (kg/bird) still considered caution (yellow); above is red */
  yellowAvgDiffKg: number;
}

export interface TrustVerdict {
  tone: 'waiting' | 'ok' | 'close' | 'mismatch';
  label: string;
  shortLabel: string;
  detail: string;
  diffBirds: number;
  diffBirdsPct: number;
  diffAvgKg: number;
}

export interface ActualPlanStatus {
  tone: 'waiting' | 'ok' | 'close' | 'short' | 'over';
  headline: string;
  detail: string;
  diffWeightKg: number;
  diffBirds: number;
  diffPct: number;
  estimatedCutDiffs: {
    key: MainCategoryKey;
    name: string;
    yieldPct: number;
    diffKg: number;
  }[];
}

const TRUST_RULES_KEY = 'siam_poultry_plan_trust_rules_v1';
const CATEGORY_CONFIG_KEY = 'siam_poultry_product_categories_v1';

export const DEFAULT_MAIN_PRODUCT_NAMES = [
  'อกคู่',
  'โครงไก่',
  'น่องติดสะโพก',
  'สันใน',
  'ปีก',
] as const;

export const DEFAULT_PLANNING_TRUST_RULES: PlanningTrustRules = {
  greenBirdPct: 2,
  yellowBirdPct: 5,
  greenAvgDiffKg: 0.05,
  yellowAvgDiffKg: 0.1,
};

export const DEFAULT_PRODUCT_CATEGORIES: ProductCategoryConfig[] = [
  {
    key: 'BB',
    name: 'อกคู่',
    cutKey: 'BB',
    yieldPct: 23.19,
    subItems: ['อกคู่มีหนัง', 'อกคู่ลอกหนัง'],
  },
  {
    key: 'FRAME',
    name: 'โครงไก่',
    cutKey: 'โครง',
    yieldPct: 20.6,
    subItems: ['โครงเต็ม', 'โครงบด'],
  },
  {
    key: 'BIL',
    name: 'น่องติดสะโพก',
    cutKey: 'BIL',
    yieldPct: 22.08,
    subItems: ['น่องติดสะโพก', 'น่อง', 'สะโพก'],
  },
  {
    key: 'FL',
    name: 'สันใน',
    cutKey: 'FL',
    yieldPct: 3.91,
    subItems: ['สันใน'],
  },
  {
    key: 'WING',
    name: 'ปีก',
    cutKey: 'Wing',
    yieldPct: 6.9,
    subItems: ['ปีกเต็ม', 'ปีกบน', 'ปีกกลาง', 'ปีกปลาย'],
  },
];

function clampNum(v: unknown, fallback: number, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function readPlanningTrustRules(): PlanningTrustRules {
  try {
    const raw = localStorage.getItem(TRUST_RULES_KEY);
    if (!raw) return DEFAULT_PLANNING_TRUST_RULES;
    const p = JSON.parse(raw) as Partial<PlanningTrustRules>;
    const greenBirdPct = clampNum(p.greenBirdPct, DEFAULT_PLANNING_TRUST_RULES.greenBirdPct, 0.1, 20);
    const yellowBirdPct = clampNum(
      p.yellowBirdPct,
      Math.max(greenBirdPct + 0.5, DEFAULT_PLANNING_TRUST_RULES.yellowBirdPct),
      greenBirdPct,
      30
    );
    const greenAvgDiffKg = clampNum(
      p.greenAvgDiffKg,
      DEFAULT_PLANNING_TRUST_RULES.greenAvgDiffKg,
      0.01,
      0.5
    );
    const yellowAvgDiffKg = clampNum(
      p.yellowAvgDiffKg,
      Math.max(greenAvgDiffKg + 0.01, DEFAULT_PLANNING_TRUST_RULES.yellowAvgDiffKg),
      greenAvgDiffKg,
      1
    );
    return {
      greenBirdPct: Math.round(greenBirdPct * 10) / 10,
      yellowBirdPct: Math.round(yellowBirdPct * 10) / 10,
      greenAvgDiffKg: Math.round(greenAvgDiffKg * 100) / 100,
      yellowAvgDiffKg: Math.round(yellowAvgDiffKg * 100) / 100,
    };
  } catch {
    return DEFAULT_PLANNING_TRUST_RULES;
  }
}

export function writePlanningTrustRules(rules: PlanningTrustRules): void {
  try {
    localStorage.setItem(TRUST_RULES_KEY, JSON.stringify(rules));
  } catch {
    // ignore storage errors
  }
}

export function readProductCategories(): ProductCategoryConfig[] {
  try {
    const raw = localStorage.getItem(CATEGORY_CONFIG_KEY);
    if (!raw) return DEFAULT_PRODUCT_CATEGORIES.map((c) => ({ ...c, subItems: [...c.subItems] }));
    const parsed = JSON.parse(raw) as Partial<ProductCategoryConfig>[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_PRODUCT_CATEGORIES.map((c) => ({ ...c, subItems: [...c.subItems] }));
    }
    return DEFAULT_PRODUCT_CATEGORIES.map((def) => {
      const found = parsed.find((x) => x && x.key === def.key);
      if (!found) return { ...def, subItems: [...def.subItems] };
      const subs = Array.isArray(found.subItems)
        ? found.subItems.map((s) => String(s || '').trim()).filter(Boolean)
        : def.subItems;
      return {
        ...def,
        name: typeof found.name === 'string' && found.name.trim() ? found.name.trim() : def.name,
        yieldPct: Math.round(clampNum(found.yieldPct, def.yieldPct, 0, 100) * 100) / 100,
        subItems: subs,
      };
    });
  } catch {
    return DEFAULT_PRODUCT_CATEGORIES.map((c) => ({ ...c, subItems: [...c.subItems] }));
  }
}

export function writeProductCategories(list: ProductCategoryConfig[]): void {
  try {
    localStorage.setItem(CATEGORY_CONFIG_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('th-TH');
}

/**
 * Compares Shift A/B queue totals against the Planning file basis using the 3-color trust rule:
 * Green: bird count diff <= ±greenBirdPct% AND avg weight diff <= ±greenAvgDiffKg
 * Yellow: bird count diff <= ±yellowBirdPct% AND avg weight diff <= ±yellowAvgDiffKg
 * Red: exceeds yellow thresholds
 */
export function evaluatePlanTrust(
  queueBirds: number,
  queueAvgKg: number,
  planBirds: number,
  planAvgKg: number,
  rules: PlanningTrustRules = DEFAULT_PLANNING_TRUST_RULES
): TrustVerdict {
  if (queueBirds <= 0 && planBirds <= 0) {
    return {
      tone: 'waiting',
      label: 'รอข้อมูลคิวรถ',
      shortLabel: 'รอข้อมูล',
      detail: 'กรอกคิวรถกะ A/B หรือแนบไฟล์แพลนนิ่งเพื่อตรวจอัตโนมัติ',
      diffBirds: 0,
      diffBirdsPct: 0,
      diffAvgKg: 0,
    };
  }
  if (planBirds <= 0) {
    return {
      tone: 'waiting',
      label: 'ยังไม่มีเลขแพลนนิ่ง',
      shortLabel: 'รอแพลนนิ่ง',
      detail: 'มีคิวรถแล้ว กดใช้ยอดคิวรถเป็นฐานแพลนนิ่งได้เลย',
      diffBirds: 0,
      diffBirdsPct: 0,
      diffAvgKg: 0,
    };
  }
  if (queueBirds <= 0) {
    return {
      tone: 'waiting',
      label: 'ยังไม่ได้ลงคิวรถ',
      shortLabel: 'รอคิวรถ',
      detail: 'เพิ่มรถเข้าคิวกะ A/B เพื่อตรวจว่าเลขแพลนนิ่งเชื่อถือได้ไหม',
      diffBirds: 0,
      diffBirdsPct: 0,
      diffAvgKg: 0,
    };
  }

  const diffBirds = queueBirds - planBirds;
  const diffBirdsPct = planBirds > 0 ? (diffBirds / planBirds) * 100 : 0;
  const diffAvgKg = queueAvgKg > 0 && planAvgKg > 0 ? queueAvgKg - planAvgKg : 0;

  const absPct = Math.abs(diffBirdsPct);
  const absAvg = Math.abs(diffAvgKg);

  const isGreen = absPct <= rules.greenBirdPct && absAvg <= rules.greenAvgDiffKg;
  const isYellow = !isGreen && absPct <= rules.yellowBirdPct && absAvg <= rules.yellowAvgDiffKg;

  const parts: string[] = [];
  if (diffBirds !== 0) {
    parts.push(
      `จำนวนตัว ${diffBirds > 0 ? '+' : ''}${fmtInt(diffBirds)} ตัว (${diffBirdsPct > 0 ? '+' : ''}${diffBirdsPct.toFixed(1)}%)`
    );
  } else {
    parts.push('จำนวนตัวตรงเป๊ะ');
  }
  if (queueAvgKg > 0 && planAvgKg > 0) {
    if (absAvg >= 0.005) {
      const grams = Math.round(diffAvgKg * 1000);
      parts.push(`นน.เฉลี่ย ${diffAvgKg > 0 ? '+' : ''}${diffAvgKg.toFixed(2)} กก. (${grams > 0 ? '+' : ''}${grams} กรัม)`);
    } else {
      parts.push('นน.เฉลี่ยตรงเป๊ะ');
    }
  }

  if (isGreen) {
    return {
      tone: 'ok',
      label: 'ตรงแพลนนิ่ง · เชื่อถือได้ ✓',
      shortLabel: 'แพลนนิ่งเชื่อถือได้',
      detail: `${parts.join(' · ')} (อยู่ในเกณฑ์ ±${rules.greenBirdPct}% / ±${rules.greenAvgDiffKg.toFixed(2)} กก.)`,
      diffBirds,
      diffBirdsPct,
      diffAvgKg,
    };
  }
  if (isYellow) {
    return {
      tone: 'close',
      label: 'ใกล้เคียงแพลนนิ่ง · เฝ้าระวัง',
      shortLabel: 'แพลนนิ่งใกล้เคียง',
      detail: `${parts.join(' · ')} — ขายต่อได้แต่ควรกันยอดเผื่อเล็กน้อย`,
      diffBirds,
      diffBirdsPct,
      diffAvgKg,
    };
  }
  return {
    tone: 'mismatch',
    label: 'ไม่ตรงแพลนนิ่ง · ควรเช็กใหม่',
    shortLabel: 'ไม่ตรงแพลนนิ่ง',
    detail: `${parts.join(' · ')} — แนะนำสอบถามแพลนนิ่ง/ไก่ประกันก่อนรับจองเพิ่ม`,
    diffBirds,
    diffBirdsPct,
    diffAvgKg,
  };
}

/**
 * Simple headline status for Sales pages (Home): "ไก่วันนี้มาตามแพลน ✓" vs "ไม่ตามแพลน"
 * plus estimated cut impacts calculated from the user's Planning Yield %.
 */
export function evaluateActualVsPlan(
  actualBirds: number,
  actualWeightKg: number,
  planBirds: number,
  planWeightKg: number,
  categories: ProductCategoryConfig[] = DEFAULT_PRODUCT_CATEGORIES,
  rules: PlanningTrustRules = DEFAULT_PLANNING_TRUST_RULES
): ActualPlanStatus {
  const emptyCuts = categories.map((c) => ({
    key: c.key,
    name: c.name,
    yieldPct: c.yieldPct,
    diffKg: 0,
  }));

  if (planBirds <= 0 && actualBirds <= 0) {
    return {
      tone: 'waiting',
      headline: 'ยังไม่ได้ลงข้อมูลรถไก่วันนี้',
      detail: 'เข้าไปลงคิวหรือรถเข้าจริงที่เมนู “ข้อมูลคิวรถ” ด้านข้าง',
      diffWeightKg: 0,
      diffBirds: 0,
      diffPct: 0,
      estimatedCutDiffs: emptyCuts,
    };
  }

  if (actualBirds <= 0) {
    return {
      tone: 'waiting',
      headline: `มีคิวรอเข้า ${fmtInt(planBirds)} ตัว · รอลงรถจริง`,
      detail: 'เมื่อมีข้อความรถเข้าเชือดจริง ลงที่เมนู “ข้อมูลคิวรถ” เพื่อเทียบสถานะทันที',
      diffWeightKg: 0,
      diffBirds: 0,
      diffPct: 0,
      estimatedCutDiffs: emptyCuts,
    };
  }

  if (planBirds <= 0 || planWeightKg <= 0) {
    return {
      tone: 'ok',
      headline: `ลงรถจริงแล้ว ${fmtInt(actualBirds)} ตัว (${fmtInt(actualWeightKg)} กก.)`,
      detail: 'ยังไม่มีฐานแพลนนิ่งของวันนี้ให้เทียบ — เพิ่มได้ในเมนู “ข้อมูลคิวรถ”',
      diffWeightKg: 0,
      diffBirds: 0,
      diffPct: 0,
      estimatedCutDiffs: emptyCuts,
    };
  }

  const diffBirds = actualBirds - planBirds;
  const diffWeightKg = actualWeightKg - planWeightKg;
  const diffPct = planWeightKg > 0 ? (diffWeightKg / planWeightKg) * 100 : 0;
  const absPct = Math.abs(diffPct);

  const estimatedCutDiffs = categories.map((c) => ({
    key: c.key,
    name: c.name,
    yieldPct: c.yieldPct,
    diffKg: Math.round(diffWeightKg * (c.yieldPct / 100)),
  }));

  if (absPct <= rules.greenBirdPct) {
    return {
      tone: 'ok',
      headline: 'ไก่วันนี้มาตามแพลน ✓',
      detail: `ต่างจากแพลน ${diffWeightKg >= 0 ? '+' : ''}${fmtInt(diffWeightKg)} กก. (${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}%) · ขายได้ตามแผนปกติ`,
      diffWeightKg,
      diffBirds,
      diffPct,
      estimatedCutDiffs,
    };
  }

  if (absPct <= rules.yellowBirdPct) {
    return {
      tone: 'close',
      headline:
        diffWeightKg < 0
          ? `ใกล้เคียงแพลน · ขาด ${fmtInt(Math.abs(diffWeightKg))} กก.`
          : `ใกล้เคียงแพลน · เกิน +${fmtInt(diffWeightKg)} กก.`,
      detail: `ต่าง ${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}% · ดูประมาณการผลกระทบชิ้นส่วนหรือกดดูข้อมูลคิวรถ`,
      diffWeightKg,
      diffBirds,
      diffPct,
      estimatedCutDiffs,
    };
  }

  if (diffWeightKg < 0) {
    return {
      tone: 'short',
      headline: `ไม่ตามแพลน · ขาด ${fmtInt(Math.abs(diffWeightKg))} กก. (${diffPct.toFixed(1)}%)`,
      detail: 'ควรระวังของขาดและเตรียมปรับยอดลูกค้ากลุ่มที่เลื่อนได้',
      diffWeightKg,
      diffBirds,
      diffPct,
      estimatedCutDiffs,
    };
  }

  return {
    tone: 'over',
    headline: `เกินแพลน · +${fmtInt(diffWeightKg)} กก. (+${diffPct.toFixed(1)}%)`,
    detail: 'มีของเพิ่มจากแพลน สามารถเปิดขายหรือแจ้งลูกค้าจองล่วงหน้าเพิ่มได้',
    diffWeightKg,
    diffBirds,
    diffPct,
    estimatedCutDiffs,
  };
}
