import React from 'react';
import { CuteChickenSprite, type ChickenVariant } from './CuteChickenSprite';

export interface WorkflowStepItem<T extends string = string> {
  id: T;
  number: number;
  label: string;
  sub: string;
  status?: 'done' | 'warning' | 'pending';
  badgeText?: string;
  chicken?: ChickenVariant;
}

interface WorkflowStepperProps<T extends string = string> {
  steps: WorkflowStepItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  ariaLabel?: string;
}

const DEFAULT_CHICKENS: ChickenVariant[] = ['planning', 'queue', 'truck', 'confirm', 'extra'];

const STEP_PALETTES = [
  {
    idle: 'bg-gradient-to-br from-amber-100/95 via-yellow-50/90 to-orange-100/90 border-amber-300 text-amber-950 dark:from-amber-900/65 dark:via-yellow-900/45 dark:to-orange-950/55 dark:border-amber-400/50 dark:text-amber-100',
    active: 'cta-amber-gradient jewel-selected-shine text-white border-white/90',
    iconBg: 'bg-amber-200/80 dark:bg-amber-500/35',
  },
  {
    idle: 'bg-gradient-to-br from-emerald-100/95 via-green-50/90 to-teal-100/90 border-emerald-300 text-emerald-950 dark:from-emerald-900/65 dark:via-green-900/45 dark:to-teal-950/55 dark:border-emerald-400/50 dark:text-emerald-100',
    active: 'cta-emerald-gradient jewel-selected-shine text-white border-white/90',
    iconBg: 'bg-emerald-200/80 dark:bg-emerald-500/35',
  },
  {
    idle: 'bg-gradient-to-br from-sky-100/95 via-cyan-50/90 to-blue-100/90 border-sky-300 text-sky-950 dark:from-sky-900/65 dark:via-cyan-900/45 dark:to-blue-950/55 dark:border-sky-400/50 dark:text-sky-100',
    active: 'cta-sky-gradient jewel-selected-shine text-white border-white/90',
    iconBg: 'bg-sky-200/80 dark:bg-sky-500/35',
  },
  {
    idle: 'bg-gradient-to-br from-pink-100/95 via-rose-50/90 to-fuchsia-100/90 border-pink-300 text-pink-950 dark:from-pink-900/65 dark:via-rose-900/45 dark:to-fuchsia-950/55 dark:border-pink-400/50 dark:text-pink-100',
    active: 'bg-gradient-to-r from-pink-500 via-rose-500 to-orange-400 shadow-[0_12px_28px_-6px_rgba(236,72,153,0.7)] jewel-selected-shine text-white border-white/90',
    iconBg: 'bg-pink-200/80 dark:bg-pink-500/35',
  },
  {
    idle: 'bg-gradient-to-br from-violet-100/95 via-purple-50/90 to-indigo-100/90 border-violet-300 text-violet-950 dark:from-violet-900/65 dark:via-purple-900/45 dark:to-indigo-950/55 dark:border-violet-400/50 dark:text-violet-100',
    active: 'cta-violet-gradient jewel-selected-shine text-white border-white/90',
    iconBg: 'bg-violet-200/80 dark:bg-violet-500/35',
  },
];

export function WorkflowStepper<T extends string = string>({
  steps,
  activeId,
  onSelect,
  ariaLabel = 'ขั้นตอนการทำงาน',
}: WorkflowStepperProps<T>) {
  return (
    <nav
      aria-label={ariaLabel}
      className="no-print w-full overflow-x-auto pb-1 -mx-1 px-1"
    >
      <ol className="flex items-stretch gap-2.5 min-w-max lg:min-w-0 lg:grid lg:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">
        {steps.map((step, idx) => {
          const active = step.id === activeId;
          const isDone = step.status === 'done';
          const isWarning = step.status === 'warning';
          const chickenVariant = step.chicken || DEFAULT_CHICKENS[idx % DEFAULT_CHICKENS.length];
          const pal = STEP_PALETTES[idx % STEP_PALETTES.length];

          return (
            <li key={step.id} className="flex-1 min-w-[168px] lg:min-w-0">
              <button
                type="button"
                onClick={() => {
                  onSelect(step.id);
                }}
                aria-current={active ? 'step' : undefined}
                className={`jewel-day relative overflow-hidden w-full h-full px-3 py-2.5 rounded-2xl border-2 text-left transition-all duration-200 flex items-center gap-2.5 cursor-pointer hover:-translate-y-1 hover:scale-[1.02] active:scale-[0.97] shadow-sm ${
                  active
                    ? pal.active
                    : isWarning
                      ? 'bg-gradient-to-br from-rose-200/95 via-red-100/90 to-orange-100/90 border-rose-400 text-rose-950 dark:from-rose-900/75 dark:via-red-900/60 dark:to-orange-950/55 dark:border-rose-400/70 dark:text-rose-100'
                      : pal.idle
                }`}
              >
                <span
                  className={`relative z-10 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    active
                      ? 'bg-white/25 border-white/60'
                      : `${pal.iconBg} border-white/80 dark:border-white/20`
                  }`}
                >
                  <CuteChickenSprite variant={chickenVariant} size={28} active={active} />
                </span>

                <span className="relative z-10 min-w-0 flex-1 flex flex-col leading-tight">
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="font-label text-[13px] font-bold truncate">
                      {isDone && !active ? '✓ ' : `${step.number}. `}
                      {step.label}
                    </span>
                    {step.badgeText && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full font-mono text-[10.5px] font-bold tabular-nums shrink-0 ${
                          active
                            ? 'bg-white/30 text-white'
                            : isWarning
                              ? 'bg-rose-600 text-white'
                              : 'bg-white/80 dark:bg-white/20 text-slate-800 dark:text-white'
                        }`}
                      >
                        {step.badgeText}
                      </span>
                    )}
                  </span>
                  <span
                    className={`font-body text-[11.5px] truncate mt-0.5 ${
                      active
                        ? 'text-white/90'
                        : isWarning
                          ? 'text-rose-800 dark:text-rose-200'
                          : 'opacity-80'
                    }`}
                  >
                    {step.sub}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

interface WorkflowStepFooterProps {
  currentStepLabel: string;
  hint?: string;
  prevLabel?: string;
  onPrev?: () => void;
  nextLabel?: string;
  onNext?: () => void;
  scrollToTopOnMove?: boolean;
}

export const WorkflowStepFooter: React.FC<WorkflowStepFooterProps> = ({
  currentStepLabel,
  hint,
  prevLabel,
  onPrev,
  nextLabel,
  onNext,
  scrollToTopOnMove = true,
}) => {
  const handleMove = (fn?: () => void) => {
    if (!fn) return;
    fn();
    if (scrollToTopOnMove && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="no-print mt-3 rounded-2xl glass-panel border-2 border-white/85 dark:border-white/20 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 overflow-hidden">
      <div className="flex items-center gap-3 min-w-0">
        {onPrev && prevLabel ? (
          <button
            type="button"
            onClick={() => handleMove(onPrev)}
            className="h-10 px-4 rounded-xl bg-gradient-to-r from-violet-100 to-sky-100 dark:from-violet-900/60 dark:to-sky-900/60 border border-violet-300 dark:border-violet-400/50 text-violet-900 dark:text-violet-100 font-label text-[13px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-transform hover:-translate-x-0.5 hover:scale-[1.02]"
          >
            ← {prevLabel}
          </button>
        ) : null}

        <div className="min-w-0">
          <p className="font-label text-[13.5px] font-bold bg-gradient-to-r from-rose-600 to-violet-600 dark:from-amber-200 dark:to-pink-300 bg-clip-text text-transparent truncate">
            {currentStepLabel}
          </p>
          {hint && (
            <p className="font-body text-[12px] text-slate-600 dark:text-slate-300 truncate">
              {hint}
            </p>
          )}
        </div>
      </div>

      {onNext && nextLabel && (
        <button
          type="button"
          onClick={() => handleMove(onNext)}
          className="h-10 px-5 rounded-xl cta-animated-gradient jewel-selected-shine text-white font-label text-[13.5px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-transform hover:scale-[1.05] active:scale-[0.96]"
        >
          {nextLabel} →
        </button>
      )}
    </div>
  );
};
