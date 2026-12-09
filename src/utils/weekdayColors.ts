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

export const WEEKDAY_COLOR_MAP: Record<number, WeekdayColorConfig> = {
  0: {
    dayIndex: 0,
    dayName: 'อาทิตย์',
    dayShort: 'อา.',
    colorNameTh: 'แดง',
    tableCellClass: 'bg-[#DC2626] text-white dark:bg-[#991B1B] dark:text-[#FEE2E2]',
    badgeClass:
      'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5] dark:bg-[#7F1D1D]/75 dark:text-[#FECACA] dark:border-[#991B1B]',
    pickerIdleClass:
      'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA] hover:border-[#DC2626] dark:bg-[#450A0A]/70 dark:text-[#FECACA] dark:border-[#991B1B]',
    pickerActiveClass:
      'bg-[#DC2626] text-white border-[#991B1B] ring-2 ring-[#DC2626]/45 font-bold dark:bg-[#DC2626] dark:text-white dark:border-[#FCA5A5]',
    dotClass: 'bg-[#DC2626]',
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
      'bg-[#FEF9C3] text-[#713F12] border-[#FDE047] dark:bg-[#713F12]/75 dark:text-[#FEF08A] dark:border-[#A16207]',
    pickerIdleClass:
      'bg-[#FEFCE8] text-[#713F12] border-[#FDE047] hover:border-[#CA8A04] dark:bg-[#422006]/70 dark:text-[#FEF08A] dark:border-[#A16207]',
    pickerActiveClass:
      'bg-[#FACC15] text-[#422006] border-[#A16207] ring-2 ring-[#EAB308]/55 font-bold dark:bg-[#EAB308] dark:text-[#1C1917] dark:border-[#FEF08A]',
    dotClass: 'bg-[#EAB308]',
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
      'bg-[#FCE7F3] text-[#831843] border-[#F9A8D4] dark:bg-[#831843]/75 dark:text-[#FBCFE8] dark:border-[#BE185D]',
    pickerIdleClass:
      'bg-[#FDF2F8] text-[#831843] border-[#F9A8D4] hover:border-[#DB2777] dark:bg-[#500724]/70 dark:text-[#FBCFE8] dark:border-[#BE185D]',
    pickerActiveClass:
      'bg-[#EC4899] text-white border-[#BE185D] ring-2 ring-[#EC4899]/45 font-bold dark:bg-[#DB2777] dark:text-white dark:border-[#F9A8D4]',
    dotClass: 'bg-[#EC4899]',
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
      'bg-[#DCFCE7] text-[#14532D] border-[#86EFAC] dark:bg-[#14532D]/75 dark:text-[#BBF7D0] dark:border-[#15803D]',
    pickerIdleClass:
      'bg-[#F0FDF4] text-[#14532D] border-[#86EFAC] hover:border-[#16A34A] dark:bg-[#052E16]/70 dark:text-[#BBF7D0] dark:border-[#15803D]',
    pickerActiveClass:
      'bg-[#16A34A] text-white border-[#15803D] ring-2 ring-[#16A34A]/45 font-bold dark:bg-[#16A34A] dark:text-white dark:border-[#86EFAC]',
    dotClass: 'bg-[#16A34A]',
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
      'bg-[#FFEDD5] text-[#7C2D12] border-[#FDBA74] dark:bg-[#7C2D12]/75 dark:text-[#FED7AA] dark:border-[#C2410C]',
    pickerIdleClass:
      'bg-[#FFF7ED] text-[#7C2D12] border-[#FDBA74] hover:border-[#EA580C] dark:bg-[#431407]/70 dark:text-[#FED7AA] dark:border-[#C2410C]',
    pickerActiveClass:
      'bg-[#EA580C] text-white border-[#C2410C] ring-2 ring-[#EA580C]/45 font-bold dark:bg-[#EA580C] dark:text-white dark:border-[#FDBA74]',
    dotClass: 'bg-[#EA580C]',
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
      'bg-[#E0F2FE] text-[#0C4A6E] border-[#7DD3FC] dark:bg-[#0C4A6E]/75 dark:text-[#BAE6FD] dark:border-[#0369A1]',
    pickerIdleClass:
      'bg-[#F0F9FF] text-[#0C4A6E] border-[#7DD3FC] hover:border-[#0284C7] dark:bg-[#082F49]/70 dark:text-[#BAE6FD] dark:border-[#0369A1]',
    pickerActiveClass:
      'bg-[#0284C7] text-white border-[#0369A1] ring-2 ring-[#0284C7]/45 font-bold dark:bg-[#0284C7] dark:text-white dark:border-[#7DD3FC]',
    dotClass: 'bg-[#0284C7]',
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
      'bg-[#F3E8FF] text-[#581C87] border-[#D8B4FE] dark:bg-[#581C87]/75 dark:text-[#E9D5FF] dark:border-[#7E22CE]',
    pickerIdleClass:
      'bg-[#FAF5FF] text-[#581C87] border-[#D8B4FE] hover:border-[#9333EA] dark:bg-[#3B0764]/70 dark:text-[#E9D5FF] dark:border-[#7E22CE]',
    pickerActiveClass:
      'bg-[#9333EA] text-white border-[#7E22CE] ring-2 ring-[#9333EA]/45 font-bold dark:bg-[#9333EA] dark:text-white dark:border-[#D8B4FE]',
    dotClass: 'bg-[#9333EA]',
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
