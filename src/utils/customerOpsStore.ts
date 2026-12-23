export type CustomerPriority = 'vip' | 'normal' | 'flexible';
export type LineConfirmStep = 'pending' | 'sent' | 'confirmed';

const CUSTOMER_PRIORITY_KEY = 'siam_poultry_customer_priority_v1';
const LINE_CHECKLIST_KEY = 'siam_poultry_line_checklist_v1';
const SAFETY_BUFFER_KEY = 'siam_poultry_safety_buffer_pct_v1';

export const CUSTOMER_PRIORITY_META: Record<
  CustomerPriority,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
    activeBtnClass: string;
  }
> = {
  vip: {
    label: 'ห้ามตัด (ประจำสำคัญ)',
    shortLabel: 'ห้ามตัด',
    description: 'ลูกค้ารายสำคัญ รักษาเต็มยอดก่อนเสมอ',
    badgeClass:
      'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700',
    activeBtnClass: 'bg-rose-600 text-white border-rose-600',
  },
  normal: {
    label: 'ปกติ',
    shortLabel: 'ปกติ',
    description: 'จัดสรรตามคิวปกติ',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
    activeBtnClass: 'bg-slate-700 text-white border-slate-700',
  },
  flexible: {
    label: 'เลื่อน/ลดได้ก่อน',
    shortLabel: 'เลื่อนได้',
    description: 'เวลาไก่เข้าขาด ขอเจรจาเลื่อนกะหรือลดยอดเจ้านี้ก่อน',
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700',
    activeBtnClass: 'bg-amber-500 text-white border-amber-500',
  },
};

export const LINE_CONFIRM_STEP_META: Record<
  LineConfirmStep,
  {
    label: string;
    badgeClass: string;
    activeBtnClass: string;
  }
> = {
  pending: {
    label: 'รอส่ง LINE',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
    activeBtnClass: 'bg-slate-700 text-white border-slate-700',
  },
  sent: {
    label: 'ส่งแล้ว',
    badgeClass:
      'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700',
    activeBtnClass: 'bg-sky-600 text-white border-sky-600',
  },
  confirmed: {
    label: 'ลูกค้าตอบรับแล้ว',
    badgeClass:
      'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700',
    activeBtnClass: 'bg-emerald-600 text-white border-emerald-600',
  },
};

export function normalizeCustomerKey(name: string): string {
  return String(name || '').trim().toLowerCase();
}

export function readCustomerPriorityMap(): Record<string, CustomerPriority> {
  try {
    const raw = localStorage.getItem(CUSTOMER_PRIORITY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CustomerPriority>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeCustomerPriorityMap(map: Record<string, CustomerPriority>): void {
  try {
    localStorage.setItem(CUSTOMER_PRIORITY_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getCustomerPriority(
  name: string,
  map?: Record<string, CustomerPriority>
): CustomerPriority {
  const src = map || readCustomerPriorityMap();
  return src[normalizeCustomerKey(name)] || 'normal';
}

export function setCustomerPriority(
  name: string,
  priority: CustomerPriority
): Record<string, CustomerPriority> {
  const key = normalizeCustomerKey(name);
  const current = readCustomerPriorityMap();
  const next = { ...current };
  if (priority === 'normal') {
    delete next[key];
  } else {
    next[key] = priority;
  }
  writeCustomerPriorityMap(next);
  return next;
}

export function buildLineChecklistKey(weekStartDate: string, customerName: string): string {
  return `${weekStartDate}::${normalizeCustomerKey(customerName)}`;
}

export function readLineChecklistMap(): Record<string, LineConfirmStep> {
  try {
    const raw = localStorage.getItem(LINE_CHECKLIST_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LineConfirmStep>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeLineChecklistMap(map: Record<string, LineConfirmStep>): void {
  try {
    localStorage.setItem(LINE_CHECKLIST_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getLineConfirmStep(
  weekStartDate: string,
  customerName: string,
  map?: Record<string, LineConfirmStep>
): LineConfirmStep {
  const src = map || readLineChecklistMap();
  return src[buildLineChecklistKey(weekStartDate, customerName)] || 'pending';
}

export function setLineConfirmStep(
  weekStartDate: string,
  customerName: string,
  step: LineConfirmStep
): Record<string, LineConfirmStep> {
  const key = buildLineChecklistKey(weekStartDate, customerName);
  const current = readLineChecklistMap();
  const next = { ...current };
  if (step === 'pending') {
    delete next[key];
  } else {
    next[key] = step;
  }
  writeLineChecklistMap(next);
  return next;
}

export function readSafetyBufferPct(): number {
  try {
    const v = Number(localStorage.getItem(SAFETY_BUFFER_KEY));
    return Number.isFinite(v) && v >= 0 && v <= 30 ? v : 5;
  } catch {
    return 5;
  }
}

export function writeSafetyBufferPct(pct: number): void {
  try {
    const clamped = Math.max(0, Math.min(30, Math.round(pct)));
    localStorage.setItem(SAFETY_BUFFER_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
}
