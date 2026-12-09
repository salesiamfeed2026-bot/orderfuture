import React, { useEffect, useState } from 'react';

interface SignedNumberInputProps {
  value: number;
  disabled?: boolean;
  onCommit: (nextValue: number) => void;
  ariaLabel?: string;
  compact?: boolean;
  excelCell?: boolean;
  className?: string;
}

export const SignedNumberInput: React.FC<SignedNumberInputProps> = ({
  value,
  disabled = false,
  onCommit,
  ariaLabel,
  compact = false,
  excelCell = false,
  className = '',
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => String(value));

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const isNegative = (focused ? Number(draft) : value) < 0 || draft.startsWith('-');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\s+/g, '');
    if (raw === '' || raw === '-') {
      setDraft(raw);
      return;
    }
    if (!/^-?\d+$/.test(raw)) {
      return;
    }
    const normalized = raw.replace(/^(-?)0+(\d)/, '$1$2');
    setDraft(normalized);
    const parsed = Number(normalized);
    if (Number.isFinite(parsed)) {
      onCommit(Math.round(parsed));
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (draft === '' || draft === '-') {
      const fallback = 0;
      setDraft('0');
      if (value !== 0) onCommit(fallback);
      return;
    }
    const parsed = Math.round(Number(draft) || 0);
    setDraft(String(parsed));
    if (parsed !== value) {
      onCommit(parsed);
    }
  };

  const handleToggleSign = () => {
    if (disabled) return;
    if (focused) {
      if (draft === '' || draft === '0') {
        setDraft('-');
        return;
      }
      if (draft === '-') {
        setDraft('');
        return;
      }
      const next = -Math.round(Number(draft) || 0);
      setDraft(String(next));
      onCommit(next);
      return;
    }
    const next = value === 0 ? 0 : -value;
    setDraft(String(next));
    onCommit(next);
  };

  if (excelCell) {
    const formattedDisplay =
      focused || draft === '-'
        ? draft
        : value === 0
          ? '0'
          : value.toLocaleString();

    return (
      <div className={`group inline-flex items-center justify-end gap-1 ${className}`}>
        {(focused || isNegative) && !disabled && (
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleToggleSign}
            title="สลับค่าบวก/ลบ (+/-)"
            aria-label={`สลับค่าบวกหรือลบ${ariaLabel ? ` ${ariaLabel}` : ''}`}
            className={`w-6 h-6 rounded-sm text-[11px] font-mono font-semibold flex items-center justify-center shrink-0 transition-colors ${
              isNegative
                ? 'bg-light-error-container text-light-error dark:text-dark-error'
                : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            ±
          </button>
        )}
        <input
          type="text"
          inputMode="numeric"
          placeholder="0"
          aria-label={ariaLabel}
          disabled={disabled}
          value={formattedDisplay}
          onFocus={(e) => {
            setFocused(true);
            setDraft(value === 0 ? '' : String(value));
            e.currentTarget.select();
          }}
          onChange={handleChange}
          onBlur={handleBlur}
          className={`w-[88px] py-1 px-2 rounded-sm text-right font-mono text-[13px] tabular-nums transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
            isNegative
              ? 'bg-light-error-container/25 text-light-error dark:text-dark-error font-semibold border border-light-error/50'
              : focused
                ? 'bg-white dark:bg-[#181B22] text-light-on-surface dark:text-dark-on-surface border border-brand-red outline-none'
                : value === 0
                  ? 'bg-transparent text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/60 border border-transparent hover:border-light-outline-variant dark:hover:border-dark-outline-variant'
                  : 'bg-transparent text-light-on-surface dark:text-dark-on-surface font-medium border border-transparent hover:border-light-outline-variant dark:hover:border-dark-outline-variant'
          }`}
        />
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-1 ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleToggleSign}
        title="สลับค่าบวก/ลบ (+/-)"
        aria-label={`สลับค่าบวกหรือลบ${ariaLabel ? ` ${ariaLabel}` : ''}`}
        className={`${
          compact ? 'min-h-[32px] w-7 text-label-sm' : 'min-h-[44px] w-9 text-title-md'
        } rounded-md border font-mono font-semibold flex items-center justify-center shrink-0 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
          isNegative
            ? 'bg-light-error-container text-light-error dark:text-dark-error border-light-error dark:border-dark-error'
            : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red'
        }`}
      >
        ±
      </button>
      <input
        type="text"
        inputMode="numeric"
        placeholder="0"
        aria-label={ariaLabel}
        disabled={disabled}
        value={draft}
        onFocus={(e) => {
          setFocused(true);
          setDraft(value === 0 ? '' : String(value));
          e.currentTarget.select();
        }}
        onChange={handleChange}
        onBlur={handleBlur}
        className={`${
          compact ? 'w-20 py-1.5 px-2 rounded-sm' : 'w-24 min-h-[44px] px-3 rounded-md'
        } text-right border font-mono text-mono-md tabular-nums disabled:opacity-50 disabled:cursor-not-allowed ${
          isNegative
            ? 'bg-light-error-container/30 text-light-error dark:text-dark-error border-light-error dark:border-dark-error font-semibold'
            : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
        }`}
      />
    </div>
  );
};
