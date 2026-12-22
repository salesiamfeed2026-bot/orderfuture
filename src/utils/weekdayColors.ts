export interface WeekdayColorConfig {
  dayIndex: number;
  dayName: string;
  dayShort: string;
  colorNameTh: string;
  tableCellClass: string;
  badgeClass: string;
  pickerIdleClass: string;
  pickerActiveClass: string;
  dotClass: string;
  pdfBgHex: string;
  pdfTextHex: string;
  pdfSoftBgHex: string;
  pdfSoftTextHex: string;
}

/**
 * Jewel-Glass Glossy Thai 7-Weekday Color System
 * Soft translucent jewel gradients at rest + luminous glowing gradient pills when selected.
 * PDF hex tokens remain crisp solid colors for reliable printing/exports.
 */
export const WEEKDAY_COLOR_MAP: Record<number, WeekdayColorConfig> = {
  0: {
    dayIndex: 0,
    dayName: 'อาทิตย์',
    dayShort: 'อา.',
    colorNameTh: 'แดง',
    tableCellClass: 'bg-[#DC2626] text-white dark:bg-[#991B1B] dark:text-[#FEE2E2]',
    badgeClass:
      'bg-gradient-to-r from-rose-100 to-red-100 text-rose-800 border-rose-300/80 dark:from-rose-950/75 dark:to-red-950/75 dark:text-rose-200 dark:border-rose-500/45',
    pickerIdleClass:
      'bg-gradient-to-br from-rose-50/90 via-white/80 to-red-100/85 text-rose-800 border-rose-200/90 hover:border-rose-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_16px_-10px_rgba(225,29,72,0.45)] dark:from-rose-950/65 dark:via-rose-900/35 dark:to-red-950/55 dark:text-rose-200 dark:border-rose-500/35 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    pickerActiveClass:
      'bg-gradient-to-br from-rose-500 via-red-500 to-pink-500 text-white border-rose-300/90 shadow-[0_12px_28px_-8px_rgba(225,29,72,0.78),inset_0_1px_1px_rgba(255,255,255,0.65)]',
    dotClass: 'bg-rose-500',
    pdfBgHex: '#DC2626',
    pdfTextHex: '#FFFFFF',
    pdfSoftBgHex: '#FEE2E2',
    pdfSoftTextHex: '#991B1B',
  },
  1: {
    dayIndex: 1,
    dayName: 'จันทร์',
    dayShort: 'จ.',
    colorNameTh: 'เหลือง',
    tableCellClass: 'bg-[#FEF08A] text-[#713F12] dark:bg-[#854D0E] dark:text-[#FEF9C3]',
    badgeClass:
      'bg-gradient-to-r from-amber-100 to-yellow-100 text-amber-900 border-amber-300/80 dark:from-amber-950/75 dark:to-yellow-950/75 dark:text-amber-200 dark:border-amber-400/45',
    pickerIdleClass:
      'bg-gradient-to-br from-amber-50/95 via-white/80 to-yellow-100/90 text-amber-900 border-amber-200/95 hover:border-amber-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_16px_-10px_rgba(245,158,11,0.45)] dark:from-amber-950/65 dark:via-yellow-900/35 dark:to-amber-950/55 dark:text-amber-200 dark:border-amber-400/35 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    pickerActiveClass:
      'bg-gradient-to-br from-yellow-300 via-amber-400 to-orange-300 text-amber-950 border-yellow-200/95 shadow-[0_12px_28px_-8px_rgba(245,158,11,0.75),inset_0_1px_1px_rgba(255,255,255,0.85)]',
    dotClass: 'bg-amber-400',
    pdfBgHex: '#FEF08A',
    pdfTextHex: '#713F12',
    pdfSoftBgHex: '#FEF9C3',
    pdfSoftTextHex: '#713F12',
  },
  2: {
    dayIndex: 2,
    dayName: 'อังคาร',
    dayShort: 'อ.',
    colorNameTh: 'ชมพู',
    tableCellClass: 'bg-[#FBCFE8] text-[#831843] dark:bg-[#9D174D] dark:text-[#FCE7F3]',
    badgeClass:
      'bg-gradient-to-r from-pink-100 to-fuchsia-100 text-pink-800 border-pink-300/80 dark:from-pink-950/75 dark:to-fuchsia-950/75 dark:text-pink-200 dark:border-pink-400/45',
    pickerIdleClass:
      'bg-gradient-to-br from-pink-50/90 via-white/80 to-fuchsia-100/85 text-pink-800 border-pink-200/90 hover:border-pink-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_16px_-10px_rgba(236,72,153,0.45)] dark:from-pink-950/65 dark:via-fuchsia-900/35 dark:to-pink-950/55 dark:text-pink-200 dark:border-pink-400/35 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    pickerActiveClass:
      'bg-gradient-to-br from-pink-400 via-pink-500 to-fuchsia-500 text-white border-pink-200/90 shadow-[0_12px_28px_-8px_rgba(236,72,153,0.78),inset_0_1px_1px_rgba(255,255,255,0.65)]',
    dotClass: 'bg-pink-500',
    pdfBgHex: '#FBCFE8',
    pdfTextHex: '#831843',
    pdfSoftBgHex: '#FCE7F3',
    pdfSoftTextHex: '#831843',
  },
  3: {
    dayIndex: 3,
    dayName: 'พุธ',
    dayShort: 'พ.',
    colorNameTh: 'เขียว',
    tableCellClass: 'bg-[#BBF7D0] text-[#14532D] dark:bg-[#166534] dark:text-[#DCFCE7]',
    badgeClass:
      'bg-gradient-to-r from-emerald-100 to-teal-100 text-emerald-900 border-emerald-300/80 dark:from-emerald-950/75 dark:to-teal-950/75 dark:text-emerald-200 dark:border-emerald-400/45',
    pickerIdleClass:
      'bg-gradient-to-br from-emerald-50/90 via-white/80 to-teal-100/85 text-emerald-900 border-emerald-200/90 hover:border-emerald-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_16px_-10px_rgba(16,185,129,0.45)] dark:from-emerald-950/65 dark:via-teal-900/35 dark:to-emerald-950/55 dark:text-emerald-200 dark:border-emerald-400/35 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    pickerActiveClass:
      'bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-500 text-white border-emerald-200/90 shadow-[0_12px_28px_-8px_rgba(16,185,129,0.78),inset_0_1px_1px_rgba(255,255,255,0.65)]',
    dotClass: 'bg-emerald-500',
    pdfBgHex: '#BBF7D0',
    pdfTextHex: '#14532D',
    pdfSoftBgHex: '#DCFCE7',
    pdfSoftTextHex: '#14532D',
  },
  4: {
    dayIndex: 4,
    dayName: 'พฤหัสบดี',
    dayShort: 'พฤ.',
    colorNameTh: 'แสด',
    tableCellClass: 'bg-[#FED7AA] text-[#7C2D12] dark:bg-[#9A3412] dark:text-[#FFEDD5]',
    badgeClass:
      'bg-gradient-to-r from-orange-100 to-amber-100 text-orange-900 border-orange-300/80 dark:from-orange-950/75 dark:to-amber-950/75 dark:text-orange-200 dark:border-orange-400/45',
    pickerIdleClass:
      'bg-gradient-to-br from-orange-50/90 via-white/80 to-amber-100/85 text-orange-900 border-orange-200/90 hover:border-orange-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_16px_-10px_rgba(249,115,22,0.45)] dark:from-orange-950/65 dark:via-amber-900/35 dark:to-orange-950/55 dark:text-orange-200 dark:border-orange-400/35 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    pickerActiveClass:
      'bg-gradient-to-br from-orange-400 via-orange-500 to-amber-500 text-white border-orange-200/90 shadow-[0_12px_28px_-8px_rgba(249,115,22,0.78),inset_0_1px_1px_rgba(255,255,255,0.65)]',
    dotClass: 'bg-orange-500',
    pdfBgHex: '#FED7AA',
    pdfTextHex: '#7C2D12',
    pdfSoftBgHex: '#FFEDD5',
    pdfSoftTextHex: '#7C2D12',
  },
  5: {
    dayIndex: 5,
    dayName: 'ศุกร์',
    dayShort: 'ศ.',
    colorNameTh: 'ฟ้า',
    tableCellClass: 'bg-[#BAE6FD] text-[#0C4A6E] dark:bg-[#075985] dark:text-[#E0F2FE]',
    badgeClass:
      'bg-gradient-to-r from-sky-100 to-cyan-100 text-sky-900 border-sky-300/80 dark:from-sky-950/75 dark:to-cyan-950/75 dark:text-sky-200 dark:border-sky-400/45',
    pickerIdleClass:
      'bg-gradient-to-br from-sky-50/90 via-white/80 to-cyan-100/85 text-sky-900 border-sky-200/90 hover:border-sky-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_16px_-10px_rgba(14,165,233,0.45)] dark:from-sky-950/65 dark:via-cyan-900/35 dark:to-sky-950/55 dark:text-sky-200 dark:border-sky-400/35 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    pickerActiveClass:
      'bg-gradient-to-br from-sky-400 via-cyan-500 to-blue-500 text-white border-sky-200/90 shadow-[0_12px_28px_-8px_rgba(14,165,233,0.78),inset_0_1px_1px_rgba(255,255,255,0.65)]',
    dotClass: 'bg-sky-500',
    pdfBgHex: '#BAE6FD',
    pdfTextHex: '#0C4A6E',
    pdfSoftBgHex: '#E0F2FE',
    pdfSoftTextHex: '#0C4A6E',
  },
  6: {
    dayIndex: 6,
    dayName: 'เสาร์',
    dayShort: 'ส.',
    colorNameTh: 'ม่วง',
    tableCellClass: 'bg-[#E9D5FF] text-[#581C87] dark:bg-[#6B21A8] dark:text-[#F3E8FF]',
    badgeClass:
      'bg-gradient-to-r from-violet-100 to-purple-100 text-violet-900 border-violet-300/80 dark:from-violet-950/75 dark:to-purple-950/75 dark:text-violet-200 dark:border-violet-400/45',
    pickerIdleClass:
      'bg-gradient-to-br from-violet-50/90 via-white/80 to-purple-100/85 text-violet-900 border-violet-200/90 hover:border-violet-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_16px_-10px_rgba(139,92,246,0.45)] dark:from-violet-950/65 dark:via-purple-900/35 dark:to-violet-950/55 dark:text-violet-200 dark:border-violet-400/35 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    pickerActiveClass:
      'bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 text-white border-violet-200/90 shadow-[0_12px_28px_-8px_rgba(139,92,246,0.78),inset_0_1px_1px_rgba(255,255,255,0.65)]',
    dotClass: 'bg-violet-500',
    pdfBgHex: '#E9D5FF',
    pdfTextHex: '#581C87',
    pdfSoftBgHex: '#F3E8FF',
    pdfSoftTextHex: '#581C87',
  },
};

export function getWeekdayColor(dayIndex: number): WeekdayColorConfig {
  const normalized = ((Math.round(dayIndex) % 7) + 7) % 7;
  return WEEKDAY_COLOR_MAP[normalized] || WEEKDAY_COLOR_MAP[0];
}
