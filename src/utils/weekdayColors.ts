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
  /** Vibrant translucent band used for per-day banners and table headers */
  headerBandClass: string;
  /** Vibrant card tint matching the selected Thai weekday */
  dayHeroClass: string;
  pdfBgHex: string;
  pdfTextHex: string;
  pdfSoftBgHex: string;
  pdfSoftTextHex: string;
}

/**
 * Super-Vivid Glossy Jewel-Glass Thai 7-Weekday Color System
 * อา. แดง | จ. เหลือง | อ. ชมพู | พ. เขียว | พฤ. แสด | ศ. ฟ้า | ส. ม่วง
 * Designed to pop vividly in both light & dark modes while keeping exports crisp.
 */
export const WEEKDAY_COLOR_MAP: Record<number, WeekdayColorConfig> = {
  0: {
    dayIndex: 0,
    dayName: 'อาทิตย์',
    dayShort: 'อา.',
    colorNameTh: 'แดง',
    tableCellClass: 'bg-[#DC2626] text-white dark:bg-[#B91C1C] dark:text-white',
    badgeClass:
      'bg-gradient-to-r from-rose-500 to-red-500 text-white border-rose-300 shadow-sm dark:from-rose-600 dark:to-red-600 dark:border-rose-400/60',
    pickerIdleClass:
      'bg-gradient-to-br from-rose-200/95 via-red-100/90 to-pink-200/90 text-rose-900 border-rose-400/80 hover:border-rose-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_18px_-8px_rgba(225,29,72,0.5)] dark:from-rose-900/80 dark:via-red-900/65 dark:to-pink-950/75 dark:text-rose-100 dark:border-rose-400/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_20px_-8px_rgba(244,63,94,0.55)]',
    pickerActiveClass:
      'bg-gradient-to-br from-red-500 via-rose-500 to-pink-500 text-white border-white/90 shadow-[0_14px_30px_-6px_rgba(225,29,72,0.82),0_0_20px_-4px_rgba(251,113,133,0.7),inset_0_1px_1px_rgba(255,255,255,0.8)]',
    dotClass: 'bg-red-500',
    headerBandClass:
      'bg-gradient-to-r from-red-500 via-rose-500 to-pink-500 text-white',
    dayHeroClass:
      'bg-gradient-to-br from-rose-500/18 via-red-400/12 to-pink-500/15 border-rose-400/65 dark:from-rose-600/30 dark:via-red-700/20 dark:to-pink-700/22 dark:border-rose-400/45',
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
    tableCellClass: 'bg-[#FACC15] text-[#422006] dark:bg-[#CA8A04] dark:text-[#FEFCE8]',
    badgeClass:
      'bg-gradient-to-r from-yellow-300 to-amber-400 text-amber-950 border-yellow-200 shadow-sm dark:from-amber-500 dark:to-yellow-500 dark:text-amber-950 dark:border-yellow-300/70',
    pickerIdleClass:
      'bg-gradient-to-br from-yellow-200/95 via-amber-100/92 to-yellow-300/85 text-amber-950 border-amber-400/85 hover:border-amber-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_18px_-8px_rgba(245,158,11,0.52)] dark:from-amber-700/75 dark:via-yellow-800/60 dark:to-amber-900/70 dark:text-yellow-100 dark:border-yellow-400/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_20px_-8px_rgba(250,204,21,0.5)]',
    pickerActiveClass:
      'bg-gradient-to-br from-yellow-300 via-amber-400 to-orange-400 text-amber-950 border-white/95 shadow-[0_14px_30px_-6px_rgba(245,158,11,0.85),0_0_20px_-4px_rgba(253,224,71,0.78),inset_0_1px_1px_rgba(255,255,255,0.95)]',
    dotClass: 'bg-yellow-400',
    headerBandClass:
      'bg-gradient-to-r from-yellow-400 via-amber-400 to-orange-300 text-amber-950',
    dayHeroClass:
      'bg-gradient-to-br from-yellow-400/25 via-amber-300/18 to-orange-300/18 border-amber-400/75 dark:from-amber-500/30 dark:via-yellow-600/20 dark:to-orange-600/18 dark:border-yellow-400/45',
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
    tableCellClass: 'bg-[#F472B6] text-[#500724] dark:bg-[#DB2777] dark:text-white',
    badgeClass:
      'bg-gradient-to-r from-pink-400 to-fuchsia-500 text-white border-pink-300 shadow-sm dark:from-pink-500 dark:to-fuchsia-600 dark:border-pink-400/60',
    pickerIdleClass:
      'bg-gradient-to-br from-pink-200/95 via-pink-100/90 to-fuchsia-200/90 text-pink-950 border-pink-400/80 hover:border-pink-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_8px_18px_-8px_rgba(236,72,153,0.52)] dark:from-pink-900/80 dark:via-fuchsia-900/65 dark:to-pink-950/75 dark:text-pink-100 dark:border-pink-400/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_20px_-8px_rgba(244,114,182,0.55)]',
    pickerActiveClass:
      'bg-gradient-to-br from-pink-400 via-pink-500 to-fuchsia-500 text-white border-white/90 shadow-[0_14px_30px_-6px_rgba(236,72,153,0.84),0_0_20px_-4px_rgba(244,114,182,0.72),inset_0_1px_1px_rgba(255,255,255,0.8)]',
    dotClass: 'bg-pink-500',
    headerBandClass:
      'bg-gradient-to-r from-pink-400 via-pink-500 to-fuchsia-500 text-white',
    dayHeroClass:
      'bg-gradient-to-br from-pink-400/22 via-fuchsia-400/15 to-rose-400/18 border-pink-400/70 dark:from-pink-600/30 dark:via-fuchsia-700/22 dark:to-rose-700/18 dark:border-pink-400/45',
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
    tableCellClass: 'bg-[#34D399] text-[#022C22] dark:bg-[#059669] dark:text-white',
    badgeClass:
      'bg-gradient-to-r from-emerald-500 to-teal-500 text-white border-emerald-300 shadow-sm dark:from-emerald-600 dark:to-teal-600 dark:border-emerald-400/60',
    pickerIdleClass:
      'bg-gradient-to-br from-emerald-200/95 via-green-100/90 to-teal-200/90 text-emerald-950 border-emerald-400/80 hover:border-emerald-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_8px_18px_-8px_rgba(16,185,129,0.52)] dark:from-emerald-900/80 dark:via-teal-900/65 dark:to-green-950/75 dark:text-emerald-100 dark:border-emerald-400/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_20px_-8px_rgba(52,211,153,0.55)]',
    pickerActiveClass:
      'bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-500 text-white border-white/90 shadow-[0_14px_30px_-6px_rgba(16,185,129,0.84),0_0_20px_-4px_rgba(52,211,153,0.72),inset_0_1px_1px_rgba(255,255,255,0.8)]',
    dotClass: 'bg-emerald-500',
    headerBandClass:
      'bg-gradient-to-r from-emerald-500 via-green-500 to-teal-500 text-white',
    dayHeroClass:
      'bg-gradient-to-br from-emerald-400/22 via-green-400/15 to-teal-400/18 border-emerald-400/70 dark:from-emerald-600/30 dark:via-teal-700/22 dark:to-green-700/18 dark:border-emerald-400/45',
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
    tableCellClass: 'bg-[#FB923C] text-[#431407] dark:bg-[#EA580C] dark:text-white',
    badgeClass:
      'bg-gradient-to-r from-orange-400 to-amber-500 text-white border-orange-300 shadow-sm dark:from-orange-500 dark:to-amber-600 dark:border-orange-400/60',
    pickerIdleClass:
      'bg-gradient-to-br from-orange-200/95 via-amber-100/90 to-orange-300/85 text-orange-950 border-orange-400/85 hover:border-orange-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_8px_18px_-8px_rgba(249,115,22,0.52)] dark:from-orange-900/80 dark:via-amber-900/65 dark:to-orange-950/75 dark:text-orange-100 dark:border-orange-400/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_20px_-8px_rgba(251,146,60,0.55)]',
    pickerActiveClass:
      'bg-gradient-to-br from-orange-400 via-orange-500 to-amber-500 text-white border-white/90 shadow-[0_14px_30px_-6px_rgba(249,115,22,0.84),0_0_20px_-4px_rgba(251,146,60,0.72),inset_0_1px_1px_rgba(255,255,255,0.8)]',
    dotClass: 'bg-orange-500',
    headerBandClass:
      'bg-gradient-to-r from-orange-400 via-orange-500 to-amber-500 text-white',
    dayHeroClass:
      'bg-gradient-to-br from-orange-400/22 via-amber-400/15 to-red-400/14 border-orange-400/70 dark:from-orange-600/30 dark:via-amber-700/22 dark:to-red-700/18 dark:border-orange-400/45',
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
    tableCellClass: 'bg-[#38BDF8] text-[#082F49] dark:bg-[#0284C7] dark:text-white',
    badgeClass:
      'bg-gradient-to-r from-sky-400 to-cyan-500 text-white border-sky-300 shadow-sm dark:from-sky-500 dark:to-blue-600 dark:border-sky-400/60',
    pickerIdleClass:
      'bg-gradient-to-br from-sky-200/95 via-cyan-100/90 to-blue-200/88 text-sky-950 border-sky-400/85 hover:border-sky-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_8px_18px_-8px_rgba(14,165,233,0.52)] dark:from-sky-900/80 dark:via-cyan-900/65 dark:to-blue-950/75 dark:text-sky-100 dark:border-sky-400/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_20px_-8px_rgba(56,189,248,0.55)]',
    pickerActiveClass:
      'bg-gradient-to-br from-sky-400 via-cyan-500 to-blue-500 text-white border-white/90 shadow-[0_14px_30px_-6px_rgba(14,165,233,0.84),0_0_20px_-4px_rgba(56,189,248,0.72),inset_0_1px_1px_rgba(255,255,255,0.8)]',
    dotClass: 'bg-sky-500',
    headerBandClass:
      'bg-gradient-to-r from-sky-400 via-cyan-500 to-blue-500 text-white',
    dayHeroClass:
      'bg-gradient-to-br from-sky-400/22 via-cyan-400/15 to-blue-400/18 border-sky-400/70 dark:from-sky-600/30 dark:via-cyan-700/22 dark:to-blue-700/18 dark:border-sky-400/45',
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
    tableCellClass: 'bg-[#C084FC] text-[#3B0764] dark:bg-[#7C3AED] dark:text-white',
    badgeClass:
      'bg-gradient-to-r from-violet-500 to-purple-500 text-white border-violet-300 shadow-sm dark:from-violet-600 dark:to-purple-600 dark:border-violet-400/60',
    pickerIdleClass:
      'bg-gradient-to-br from-violet-200/95 via-purple-100/90 to-fuchsia-200/88 text-violet-950 border-violet-400/85 hover:border-violet-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_8px_18px_-8px_rgba(139,92,246,0.52)] dark:from-violet-900/80 dark:via-purple-900/65 dark:to-fuchsia-950/75 dark:text-violet-100 dark:border-violet-400/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_20px_-8px_rgba(167,139,250,0.55)]',
    pickerActiveClass:
      'bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 text-white border-white/90 shadow-[0_14px_30px_-6px_rgba(139,92,246,0.84),0_0_20px_-4px_rgba(192,132,252,0.72),inset_0_1px_1px_rgba(255,255,255,0.8)]',
    dotClass: 'bg-violet-500',
    headerBandClass:
      'bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500 text-white',
    dayHeroClass:
      'bg-gradient-to-br from-violet-400/22 via-purple-400/15 to-fuchsia-400/18 border-violet-400/70 dark:from-violet-600/30 dark:via-purple-700/22 dark:to-fuchsia-700/18 dark:border-violet-400/45',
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
