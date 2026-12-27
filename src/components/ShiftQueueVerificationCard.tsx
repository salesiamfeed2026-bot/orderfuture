import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { ChickenType, LiveBirdShiftInput, PlannedTruckEntry, ShiftCode } from '../types';
import { CHICKEN_TYPES } from '../utils/dailyControlEngine';
import {
  evaluatePlanTrust,
  readPlanningTrustRules,
} from '../utils/planningOpsConfig';


interface ShiftQueueVerificationCardProps {
  shiftALabel: string;
  shiftBLabel: string;
  plannedTrucks: PlannedTruckEntry[];
  planningShiftA: LiveBirdShiftInput;
  planningShiftB: LiveBirdShiftInput;
  onAddTruck: (entry: PlannedTruckEntry) => void;
  onRemoveTruck: (id: string) => void;
  onApplyQueueToPlanning: () => void;
}

interface ShiftTotals {
  truckCount: number;
  birds: number;
  totalWeightKg: number;
  avgWeightKg: number;
}

function summarizeTrucks(trucks: PlannedTruckEntry[]): ShiftTotals {
  const birds = trucks.reduce((sum, t) => sum + Math.round(Number(t.birds) || 0), 0);
  const totalWeightKg = trucks.reduce(
    (sum, t) => sum + (Number(t.birds) || 0) * (Number(t.avgWeightKg) || 0),
    0
  );
  return {
    truckCount: trucks.length,
    birds,
    totalWeightKg: Math.round(totalWeightKg),
    avgWeightKg: birds > 0 ? totalWeightKg / birds : 0,
  };
}

function summarizePlanningBasis(input: LiveBirdShiftInput): { birds: number; avgWeightKg: number } {
  const pairs: [number, number][] = [
    [Number(input.broilerBirds) || 0, Number(input.broilerAvgKg) || 0],
    [Number(input.caponBirds) || 0, Number(input.caponAvgKg) || 0],
    [Number(input.roastBirds) || 0, Number(input.roastAvgKg) || 0],
    [Number(input.inloonBirds) || 0, Number(input.inloonAvgKg) || 0],
  ];
  const birds = pairs.reduce((s, [b]) => s + Math.round(b), 0);
  const liveKg = pairs.reduce((s, [b, w]) => s + b * w, 0);
  return {
    birds,
    avgWeightKg: birds > 0 ? liveKg / birds : 0,
  };
}

function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('th-TH');
}

function fmtAvg(n: number): string {
  return n > 0 ? n.toFixed(2) : '—';
}

export const ShiftQueueVerificationCard: React.FC<ShiftQueueVerificationCardProps> = ({
  shiftALabel,
  shiftBLabel,
  plannedTrucks,
  planningShiftA,
  planningShiftB,
  onAddTruck,
  onRemoveTruck,
  onApplyQueueToPlanning,
}) => {
  const [shift, setShift] = useState<ShiftCode>('A');
  const [chickenType, setChickenType] = useState<ChickenType>('ไก่ชำแหละ');
  const [birdsInput, setBirdsInput] = useState('');
  const [totalWeightInput, setTotalWeightInput] = useState('');
  const [avgWeightInput, setAvgWeightInput] = useState('');
  const [labelInput, setLabelInput] = useState('');

  const internalTrucks = useMemo(
    () => plannedTrucks.filter((t) => !t.isExternalContract),
    [plannedTrucks]
  );

  const trucksA = useMemo(() => internalTrucks.filter((t) => t.shift === 'A'), [internalTrucks]);
  const trucksB = useMemo(() => internalTrucks.filter((t) => t.shift === 'B'), [internalTrucks]);

  const sumA = useMemo(() => summarizeTrucks(trucksA), [trucksA]);
  const sumB = useMemo(() => summarizeTrucks(trucksB), [trucksB]);
  const sumAll = useMemo(() => summarizeTrucks(internalTrucks), [internalTrucks]);

  const planA = useMemo(() => summarizePlanningBasis(planningShiftA), [planningShiftA]);
  const planB = useMemo(() => summarizePlanningBasis(planningShiftB), [planningShiftB]);
  const planAll = useMemo(() => {
    const birds = planA.birds + planB.birds;
    const liveKg = planA.birds * planA.avgWeightKg + planB.birds * planB.avgWeightKg;
    return { birds, avgWeightKg: birds > 0 ? liveKg / birds : 0 };
  }, [planA, planB]);

  const trustRules = useMemo(() => readPlanningTrustRules(), []);
  const verdict = useMemo(
    () =>
      evaluatePlanTrust(
        sumAll.birds,
        sumAll.avgWeightKg,
        planAll.birds,
        planAll.avgWeightKg,
        trustRules
      ),
    [sumAll, planAll, trustRules]
  );

  // Live bidirectional sync: birds + totalWeight <-> avgWeight
  const handleBirdsChange = (val: string) => {
    setBirdsInput(val);
    const b = Number(val) || 0;
    const tw = Number(totalWeightInput) || 0;
    const avg = Number(avgWeightInput) || 0;
    if (b > 0 && tw > 0) {
      setAvgWeightInput((tw / b).toFixed(2));
    } else if (b > 0 && avg > 0) {
      setTotalWeightInput(String(Math.round(b * avg)));
    }
  };

  const handleTotalWeightChange = (val: string) => {
    setTotalWeightInput(val);
    const b = Number(birdsInput) || 0;
    const tw = Number(val) || 0;
    if (b > 0 && tw > 0) {
      setAvgWeightInput((tw / b).toFixed(2));
    } else if (!val) {
      setAvgWeightInput('');
    }
  };

  const handleAvgWeightChange = (val: string) => {
    setAvgWeightInput(val);
    const b = Number(birdsInput) || 0;
    const avg = Number(val) || 0;
    if (b > 0 && avg > 0) {
      setTotalWeightInput(String(Math.round(b * avg)));
    } else if (!val) {
      setTotalWeightInput('');
    }
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const birds = Math.round(Number(birdsInput) || 0);
    if (birds <= 0) return;

    const totalW = Number(totalWeightInput) || 0;
    const avgW = Number(avgWeightInput) || (totalW > 0 ? totalW / birds : 0);
    const nextIdx = (shift === 'A' ? trucksA.length : trucksB.length) + 1;

    onAddTruck({
      id: `pt-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      shift,
      chickenType,
      truckNo: labelInput.trim() || `คัน ${shift}${nextIdx}`,
      birds,
      avgWeightKg: Math.round(avgW * 100) / 100,
    });

    setBirdsInput('');
    setTotalWeightInput('');
    setAvgWeightInput('');
    setLabelInput('');
  };

  const toneStyles = {
    waiting:
      'bg-slate-50/90 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200',
    ok: 'bg-emerald-50/95 dark:bg-emerald-950/45 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100',
    close:
      'bg-amber-50/95 dark:bg-amber-950/45 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100',
    mismatch:
      'bg-rose-50/95 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100',
  }[verdict.tone];

  const toneBadge = {
    waiting: 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200',
    ok: 'bg-emerald-600 text-white',
    close: 'bg-amber-500 text-white',
    mismatch: 'bg-rose-600 text-white',
  }[verdict.tone];

  return (
    <section className="rounded-xl p-4 sm:p-5 flex flex-col gap-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a]">
      {/* Clean Business Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[17px] font-bold text-slate-900 dark:text-white">
            สรุปคิวรถ กะ A / กะ B และรวม (เทียบแพลนนิ่ง)
          </h2>
          <p className="font-body text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
            กรอกจำนวนตัว + น้ำหนักรวม (หรือน้ำหนักเฉลี่ย) ของแต่ละคัน ระบบจะคำนวณรวมและเทียบกับไฟล์แพลนนิ่งให้อัตโนมัติ
          </p>
        </div>
      </div>

      {/* 3 Big Readable Summary Cards: Shift A | Shift B | Total A+B */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          {
            key: 'A',
            title: `กะ A (เช้า · ${shiftALabel})`,
            accent: 'border-sky-200 dark:border-sky-800 bg-sky-50/75 dark:bg-sky-950/30',
            tag: 'text-sky-700 dark:text-sky-300',
            data: sumA,
            plan: planA,
          },
          {
            key: 'B',
            title: `กะ B (ค่ำ · ${shiftBLabel})`,
            accent: 'border-violet-200 dark:border-violet-800 bg-violet-50/75 dark:bg-violet-950/30',
            tag: 'text-violet-700 dark:text-violet-300',
            data: sumB,
            plan: planB,
          },
          {
            key: 'ALL',
            title: 'รวมทั้งวัน (กะ A + กะ B)',
            accent: 'border-rose-200 dark:border-rose-800 bg-rose-50/75 dark:bg-rose-950/30',
            tag: 'text-rose-700 dark:text-rose-300',
            data: sumAll,
            plan: planAll,
          },
        ].map((card) => (
          <div
            key={card.key}
            className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col gap-2 ${card.accent}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`font-display text-[13.5px] font-bold ${card.tag}`}>
                {card.title}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-white/85 dark:bg-slate-900/70 font-mono text-[12px] font-bold tabular-nums">
                {card.data.truckCount} คัน
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-0.5">
              <div>
                <p className="font-label text-[11px] text-slate-500 dark:text-slate-400">จำนวนไก่</p>
                <p className="font-mono text-[16px] font-bold tabular-nums">
                  {card.data.birds > 0 ? fmtInt(card.data.birds) : '0'}
                  <span className="font-body text-[11px] font-normal ml-0.5">ตัว</span>
                </p>
              </div>
              <div>
                <p className="font-label text-[11px] text-slate-500 dark:text-slate-400">นน.รวม</p>
                <p className="font-mono text-[15px] font-bold tabular-nums">
                  {card.data.totalWeightKg > 0 ? fmtInt(card.data.totalWeightKg) : '0'}
                  <span className="font-body text-[11px] font-normal ml-0.5">กก.</span>
                </p>
              </div>
              <div>
                <p className="font-label text-[11px] text-slate-500 dark:text-slate-400">เฉลี่ย/ตัว</p>
                <p className="font-mono text-[16px] font-bold tabular-nums">
                  {fmtAvg(card.data.avgWeightKg)}
                  {card.data.avgWeightKg > 0 && (
                    <span className="font-body text-[11px] font-normal ml-0.5">กก.</span>
                  )}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-black/5 dark:border-white/10 font-body text-[12px] text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
              <span>ในไฟล์แพลนนิ่ง:</span>
              <span className="font-mono font-semibold tabular-nums">
                {card.plan.birds > 0
                  ? `${fmtInt(card.plan.birds)} ตัว · ${fmtAvg(card.plan.avgWeightKg)} กก.`
                  : 'ยังไม่ได้กรอก'}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Clear Verification Strip */}
      <div
        className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${toneStyles}`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`px-2.5 py-1 rounded-xl font-label text-[12px] font-bold ${toneBadge}`}>
            {verdict.label}
          </span>
          <span className="font-body text-[13px] font-medium">{verdict.detail}</span>
        </div>

        {sumAll.birds > 0 && (
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            onClick={onApplyQueueToPlanning}
            className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-label text-[12.5px] font-bold whitespace-nowrap cursor-pointer"
          >
            ใช้ยอดคิวรถเป็นฐานแพลนนิ่ง
          </motion.button>
        )}
      </div>

      {/* Ultra-Simple Quick Add Truck Form (auto-calculates Total <-> Avg weight!) */}
      <form
        onSubmit={handleQuickAdd}
        className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 p-3.5 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-label text-[12.5px] font-bold text-slate-700 dark:text-slate-200 mr-1">
            เพิ่มรถเข้าคิว:
          </span>
          {(['A', 'B'] as ShiftCode[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setShift(code)}
              className={`h-8 px-3 rounded-xl font-label text-[12.5px] font-bold transition-colors cursor-pointer ${
                shift === code
                  ? code === 'A'
                    ? 'bg-sky-600 text-white'
                    : 'bg-violet-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              กะ {code} ({code === 'A' ? 'เช้า' : 'ค่ำ'})
            </button>
          ))}
          <select
            value={chickenType}
            onChange={(e) => setChickenType(e.target.value as ChickenType)}
            className="h-8 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-label text-[12.5px]"
          >
            {CHICKEN_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11.5px] text-slate-600 dark:text-slate-300">
              เบอร์คัน / ฟาร์ม (ไม่ใส่ก็ได้)
            </span>
            <input
              type="text"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              placeholder={`คัน ${shift}${(shift === 'A' ? trucksA.length : trucksB.length) + 1}`}
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[13.5px]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11.5px] font-bold text-slate-700 dark:text-slate-200">
              จำนวนไก่ (ตัว) *
            </span>
            <input
              type="number"
              min={1}
              value={birdsInput}
              onChange={(e) => handleBirdsChange(e.target.value)}
              placeholder="เช่น 3500"
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-[14px] tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11.5px] text-slate-600 dark:text-slate-300">
              น้ำหนักรวม (กก.)
            </span>
            <input
              type="number"
              min={0}
              step="1"
              value={totalWeightInput}
              onChange={(e) => handleTotalWeightChange(e.target.value)}
              placeholder="คำนวณให้อัตโนมัติ"
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-[14px] tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11.5px] text-slate-600 dark:text-slate-300">
              นน.เฉลี่ย/ตัว (กก.)
            </span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={avgWeightInput}
              onChange={(e) => handleAvgWeightChange(e.target.value)}
              placeholder="เช่น 2.85"
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-[14px] tabular-nums"
            />
          </label>
          <button
            type="submit"
            disabled={!(Number(birdsInput) > 0)}
            className="col-span-2 sm:col-span-1 h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-label text-[13.5px] font-bold disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            + เพิ่มรถ
          </button>
        </div>
      </form>

      {/* Simple Removable Chips Split by Shift A & Shift B */}
      {(trucksA.length > 0 || trucksB.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {([
            { code: 'A', label: 'รายการรถ กะ A (เช้า)', list: trucksA, cls: 'bg-sky-50 border-sky-200 dark:bg-sky-950/35 dark:border-sky-800' },
            { code: 'B', label: 'รายการรถ กะ B (ค่ำ)', list: trucksB, cls: 'bg-violet-50 border-violet-200 dark:bg-violet-950/35 dark:border-violet-800' },
          ] as const).map((grp) => (
            <div key={grp.code} className="flex flex-col gap-1.5">
              <p className="font-label text-[12px] font-bold text-slate-600 dark:text-slate-300">
                {grp.label} ({grp.list.length} คัน)
              </p>
              {grp.list.length === 0 ? (
                <p className="font-body text-[12px] text-slate-400">ยังไม่มีรถในกะนี้</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {grp.list.map((t) => (
                    <span
                      key={t.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border font-mono text-[12px] tabular-nums ${grp.cls}`}
                    >
                      <span className="font-label font-bold">{t.truckNo}</span>
                      <span>{fmtInt(t.birds)} ตัว</span>
                      {t.avgWeightKg > 0 && (
                        <span className="text-slate-500 dark:text-slate-400">
                          · {t.avgWeightKg.toFixed(2)} กก.
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveTruck(t.id)}
                        aria-label={`ลบ ${t.truckNo}`}
                        className="ml-0.5 w-4 h-4 rounded-full hover:bg-rose-500 hover:text-white flex items-center justify-center text-[11px] leading-none cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
