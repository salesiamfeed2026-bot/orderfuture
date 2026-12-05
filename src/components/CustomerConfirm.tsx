import React, { useMemo, useState } from 'react';
import {
  formatCustomerPickupLabel,
  formatThaiWeekRange,
  useAppStore,
} from '../store/useAppStore';

interface DisplayOrderRow {
  key: string;
  label: string;
  kg: number;
  price: number;
  total: number;
  paid: boolean;
}

export const CustomerConfirm: React.FC = () => {
  const {
    state,
    setScreen,
    isDark,
    toggleTheme,
    confirmCustomerOrder,
    showToast,
    selectedConfirmCustomer,
    setSelectedConfirmCustomer,
  } = useAppStore();
  const [viewMode, setViewMode] = useState<'link' | 'line'>('link');

  const customerList = useMemo(() => {
    const names = new Set<string>();
    state.reservations.forEach((r) => {
      if (r.status !== 'ยกเลิก' && r.customer.trim()) {
        names.add(r.customer.trim());
      }
    });
    if (names.size === 0 && state.customerConfirmState.customerName.trim()) {
      names.add(state.customerConfirmState.customerName.trim());
    }
    return Array.from(names);
  }, [state.reservations, state.customerConfirmState.customerName]);

  const activeCustomer = customerList.includes(selectedConfirmCustomer)
    ? selectedConfirmCustomer
    : customerList[0] || '';

  const activeItems = useMemo(
    () =>
      activeCustomer
        ? state.reservations.filter(
            (r) => r.status !== 'ยกเลิก' && r.customer.trim() === activeCustomer
          )
        : [],
    [state.reservations, activeCustomer]
  );

  // Group weekly bulk orders cleanly so 14-shift orders stay scannable in tables & LINE cards
  const displayRows: DisplayOrderRow[] = useMemo(() => {
    if (activeItems.length === 0) return [];
    const batchGroups = new Map<
      string,
      { product: string; price: number; kg: number; count: number; allPaid: boolean }
    >();
    const singles: DisplayOrderRow[] = [];

    activeItems.forEach((r) => {
      if (r.batchId) {
        const gKey = `${r.batchId}__${r.product}__${r.price}`;
        const existing = batchGroups.get(gKey);
        if (existing) {
          existing.kg += r.kg;
          existing.count += 1;
          existing.allPaid = existing.allPaid && !!r.paid;
        } else {
          batchGroups.set(gKey, {
            product: r.product,
            price: r.price,
            kg: r.kg,
            count: 1,
            allPaid: !!r.paid,
          });
        }
      } else {
        const pickupText = formatCustomerPickupLabel(
          r.shiftId,
          r.shiftCode,
          r.shiftLabel,
          state.weekStartDate
        );
        singles.push({
          key: r.id,
          label: `${r.product} (${pickupText})`,
          kg: r.kg,
          price: r.price,
          total: Math.round(r.kg * r.price),
          paid: !!r.paid,
        });
      }
    });

    const groupedRows: DisplayOrderRow[] = Array.from(batchGroups.entries()).map(
      ([gKey, g]) => ({
        key: gKey,
        label: `${g.product} (เหมา ${g.count} รอบรับของ)`,
        kg: g.kg,
        price: g.price,
        total: Math.round(g.kg * g.price),
        paid: g.allPaid,
      })
    );

    return [...groupedRows, ...singles];
  }, [activeItems, state.weekStartDate]);

  const totalKg = useMemo(() => activeItems.reduce((s, r) => s + r.kg, 0), [activeItems]);
  const grandTotal = useMemo(
    () => Math.round(activeItems.reduce((s, r) => s + r.kg * r.price, 0)),
    [activeItems]
  );
  const pendingIds = useMemo(
    () => activeItems.filter((r) => r.status === 'จอง').map((r) => r.id),
    [activeItems]
  );

  const isLegacyCustomer = activeCustomer === state.customerConfirmState.customerName;
  const hasUnreadChange =
    pendingIds.length > 0 || (isLegacyCustomer && state.customerConfirmState.hasUnreadChange);
  const latestChangedNote = activeItems.find((r) => !!r.changedNote)?.changedNote;
  const changeMessage =
    latestChangedNote ||
    (isLegacyCustomer && state.customerConfirmState.changeMessage) ||
    `มี ${pendingIds.length} รายการรอยืนยันยอดจากลูกค้า`;

  const hasShiftBUnpaid = activeItems.some((r) => r.shiftCode === 'B' && !r.paid);
  const allPaid = activeItems.length > 0 && activeItems.every((r) => !!r.paid);
  const weekRangeLabel = formatThaiWeekRange(state.weekStartDate);
  const shiftsSummary = useMemo(() => {
    if (activeItems.length === 0) return 'ยังไม่มีรายการจอง';
    if (activeItems.some((r) => !!r.batchId)) {
      return `เหมาสัปดาห์ ${weekRangeLabel} (${activeItems.length} รอบรับของ)`;
    }
    return Array.from(
      new Set(
        activeItems.map((r) =>
          formatCustomerPickupLabel(r.shiftId, r.shiftCode, r.shiftLabel, state.weekStartDate)
        )
      )
    ).join(', ');
  }, [activeItems, weekRangeLabel, state.weekStartDate]);

  const confirmedLabel =
    isLegacyCustomer && state.customerConfirmState.confirmedAt
      ? state.customerConfirmState.confirmedAt
      : pendingIds.length === 0 && activeItems.length > 0
        ? 'ยืนยันครบแล้ว'
        : 'รอยืนยันจากลูกค้า';

  const handleCopyLink = async () => {
    const url = `${window.location.origin}?confirm=${encodeURIComponent(activeCustomer)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`คัดลอกลิงก์สำหรับ ${activeCustomer} แล้ว`);
    } catch {
      showToast('ไม่สามารถเข้าถึงคลิปบอร์ดได้');
    }
  };

  const handleDownloadLineCard = () => {
    const visibleRows = displayRows.slice(0, 8);
    const hasMore = displayRows.length > 8;
    const rowHeight = 48;
    const itemsHeight = Math.max(1, visibleRows.length) * rowHeight + (hasMore ? 34 : 0);
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 370 + itemsHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Header bar
      ctx.fillStyle = '#D32F2F';
      ctx.fillRect(0, 0, canvas.width, 114);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 20px "Noto Sans Thai", sans-serif';
      ctx.fillText('สรุปยอดสั่งซื้อไก่สด', 36, 44);
      ctx.font = '700 30px "Prompt", sans-serif';
      ctx.fillText(activeCustomer, 36, 88);
      ctx.font = '500 20px "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`รอบ ${weekRangeLabel}`, 724, 68);
      ctx.textAlign = 'left';

      // Shift row
      ctx.fillStyle = '#5B403D';
      ctx.font = '400 21px "Noto Sans Thai", sans-serif';
      ctx.fillText('รอบรับของ', 36, 166);
      ctx.fillStyle = '#271816';
      ctx.font = '600 20px "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(shiftsSummary.slice(0, 38), 724, 166);
      ctx.textAlign = 'left';

      // Divider
      ctx.strokeStyle = '#E4BEBA';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(36, 194);
      ctx.lineTo(724, 194);
      ctx.stroke();

      // Dynamic line items
      let y = 240;
      if (visibleRows.length === 0) {
        ctx.fillStyle = '#5B403D';
        ctx.font = '400 22px "Noto Sans Thai", sans-serif';
        ctx.fillText('ยังไม่มีรายการสั่งจองที่ใช้งานอยู่', 36, y);
        y += rowHeight;
      } else {
        visibleRows.forEach((row, idx) => {
          ctx.fillStyle = '#271816';
          ctx.font = '400 22px "Noto Sans Thai", sans-serif';
          ctx.fillText(
            `${idx + 1}. ${row.label} (${row.kg.toLocaleString()} กก. x ${row.price} บ.)`,
            36,
            y
          );
          ctx.textAlign = 'right';
          ctx.font = '600 22px "Prompt", sans-serif';
          ctx.fillText(`${row.total.toLocaleString()} บ.`, 724, y);
          ctx.textAlign = 'left';
          y += rowHeight;
        });
        if (hasMore) {
          ctx.fillStyle = '#5B403D';
          ctx.font = '400 18px "Noto Sans Thai", sans-serif';
          ctx.fillText(`...และอีก ${displayRows.length - 8} รายการ`, 36, y - 8);
          y += 30;
        }
      }

      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(724, y);
      ctx.stroke();

      // Total
      const totalY = y + 54;
      ctx.fillStyle = '#271816';
      ctx.font = '600 24px "Noto Sans Thai", sans-serif';
      ctx.fillText(`ยอดชำระรวม (${totalKg.toLocaleString()} กก.)`, 36, totalY);
      ctx.fillStyle = '#D32F2F';
      ctx.font = '700 34px "Prompt", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${grandTotal.toLocaleString()} บ.`, 724, totalY + 2);
      ctx.textAlign = 'left';

      // Bottom Notice Box
      const boxY = totalY + 34;
      ctx.fillStyle = hasShiftBUnpaid ? '#FFE8C2' : '#DDF6E4';
      ctx.fillRect(36, boxY, 688, 62);
      ctx.fillStyle = hasShiftBUnpaid ? '#4A2800' : '#0E4E24';
      ctx.font = '600 20px "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        hasShiftBUnpaid
          ? 'รอบรับเช้า (06:00–15:40) โปรดชำระเงินก่อน 16:00 น.'
          : allPaid
            ? 'ชำระเงินครบเรียบร้อยแล้ว ขอบคุณที่ใช้บริการ'
            : 'กรุณาตรวจสอบยอดและกดยืนยันทางลิงก์',
        380,
        boxY + 38
      );
      ctx.textAlign = 'left';

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `order-${activeCustomer}.png`;
      a.click();
    }
    showToast('บันทึกรูปภาพสำหรับส่ง LINE เรียบร้อยแล้ว');
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Red Header */}
      <header className="holo-header sticky top-0 z-30 bg-brand-red text-light-on-primary px-page-margin md:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            onClick={() => setScreen('preorder-hub')}
            aria-label="กลับหน้าขายล่วงหน้า"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-primary transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-title-lg leading-tight text-light-on-primary truncate">
              ใบสรุปยืนยันยอด
            </h1>
            <p className="font-label text-label-sm text-light-on-primary/90 truncate">
              ลิงก์สำหรับลูกค้า • {activeCustomer}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="สลับโหมดสว่างหรือมืด"
          className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-primary transition-colors duration-state-change shrink-0"
        >
          <span className="material-symbols-outlined text-[22px]">
            {isDark ? 'light_mode' : 'dark_mode'}
          </span>
        </button>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-gutter-lg max-w-md md:max-w-2xl mx-auto w-full flex flex-col gap-gutter-md">
        {/* Customer Picker + Copy Link Bar */}
        <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-2">
          <div className="flex-1 min-w-[180px] flex flex-col gap-1">
            <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ลูกค้าที่แสดง ({customerList.length} ราย)
            </label>
            <select
              value={activeCustomer}
              disabled={customerList.length === 0}
              onChange={(e) => setSelectedConfirmCustomer(e.target.value)}
              className="min-h-[40px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md disabled:opacity-60"
            >
              {customerList.length === 0 ? (
                <option value="">ยังไม่มีลูกค้าในระบบ</option>
              ) : (
                customerList.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))
              )}
            </select>
          </div>
          <button
            type="button"
            disabled={!activeCustomer}
            onClick={handleCopyLink}
            className="min-h-[40px] px-3 mt-auto rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              share
            </span>
            <span>คัดลอกลิงก์ลูกค้า</span>
          </button>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 p-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high gap-1">
          <button
            type="button"
            onClick={() => setViewMode('link')}
            className={`min-h-[42px] rounded-sm font-label text-label-lg transition-colors duration-state-change ${
              viewMode === 'link'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            ลิงก์ลูกค้ายืนยัน
          </button>
          <button
            type="button"
            onClick={() => setViewMode('line')}
            className={`min-h-[42px] rounded-sm font-label text-label-lg transition-colors duration-state-change ${
              viewMode === 'line'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary shadow-xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            ตัวอย่างรูปส่ง LINE
          </button>
        </div>

        {/* VIEW 1: CUSTOMER SELF-CONFIRMATION LINK */}
        {viewMode === 'link' && (
          <section className="flex flex-col gap-gutter-md">
            {hasUnreadChange && (
              <div className="rounded-lg bg-warning-container text-on-warning-container p-gutter-md flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-[22px] shrink-0 mt-0.5" aria-hidden="true">
                  notification_important
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-lg">
                    รายการรอการยืนยันยอดจากลูกค้า
                  </span>
                  <span className="font-body text-body-md">{changeMessage}</span>
                </div>
              </div>
            )}

            <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    รอบสัปดาห์ {weekRangeLabel}
                  </span>
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    {activeCustomer}
                  </h2>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${
                    hasUnreadChange
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-success-container text-on-success-container'
                  }`}
                >
                  {hasUnreadChange ? 'รอยืนยันยอด' : 'ยืนยันแล้ว'}
                </span>
              </div>

              <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm flex flex-col gap-1 font-body text-body-md">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-brand-red shrink-0" aria-hidden="true">
                    local_shipping
                  </span>
                  <span>รับของ: {shiftsSummary}</span>
                </div>
                {hasShiftBUnpaid && (
                  <div className="flex items-center gap-2 text-warning dark:text-warning-container">
                    <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                      schedule
                    </span>
                    <span className="font-label text-label-sm">
                      รอบรับเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า
                    </span>
                  </div>
                )}
                {allPaid && (
                  <div className="flex items-center gap-2 text-success dark:text-success-container">
                    <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                      payments
                    </span>
                    <span className="font-label text-label-sm">รับเงินชำระครบทุกรายการแล้ว</span>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <th className="py-2">สินค้า / วัน-เวลารับของ</th>
                      <th className="py-2 text-right">กก.</th>
                      <th className="py-2 text-right">ราคา</th>
                      <th className="py-2 text-right">รวม (บ.)</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-mono-md tabular-nums divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {displayRows.length > 0 ? (
                      displayRows.map((row) => (
                        <tr key={row.key}>
                          <td className="py-2.5 font-body pr-2">{row.label}</td>
                          <td className="py-2.5 text-right">{row.kg.toLocaleString()}</td>
                          <td className="py-2.5 text-right">{row.price}</td>
                          <td className="py-2.5 text-right">{row.total.toLocaleString()}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-6 text-center font-body text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        >
                          ยังไม่มีรายการจองคงค้างสำหรับลูกค้ารายนี้
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-light-outline-variant dark:border-dark-outline-variant font-headline text-title-md tabular-nums">
                      <td className="py-3">ยอดรวมสุทธิ</td>
                      <td className="py-3 text-right">{totalKg.toLocaleString()}</td>
                      <td className="py-3" />
                      <td className="py-3 text-right text-brand-red dark:text-dark-primary">
                        {grandTotal.toLocaleString()}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                สถานะล่าสุด: {confirmedLabel}
              </p>

              <button
                type="button"
                disabled={!hasUnreadChange || activeItems.length === 0}
                onClick={() => confirmCustomerOrder(activeCustomer, pendingIds)}
                className={`min-h-[48px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg transition-transform duration-state-change ${
                  hasUnreadChange && activeItems.length > 0
                    ? 'hover:bg-light-primary active:scale-[0.98]'
                    : 'opacity-60 cursor-not-allowed'
                }`}
              >
                {activeItems.length === 0
                  ? 'ไม่มีรายการรอยืนยัน'
                  : hasUnreadChange
                    ? `กดยืนยันยอดนี้ (${pendingIds.length || activeItems.length} รายการ)`
                    : 'ยืนยันยอดเรียบร้อยแล้ว'}
              </button>
            </article>
          </section>
        )}

        {/* VIEW 2: LINE SUMMARY IMAGE CARD PREVIEW */}
        {viewMode === 'line' && (
          <section className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              ตัวอย่างการ์ดรูปภาพสำหรับส่งให้ {activeCustomer} ทาง LINE (สร้างจากยอดจองจริง)
            </p>

            {/* Clean Shareable Graphic Card */}
            <article className="rounded-xl overflow-hidden bg-light-surface-container-lowest border-2 border-brand-red text-light-on-surface shadow-sm">
              <div className="bg-brand-red text-light-on-primary px-gutter-lg py-gutter-md flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-label text-label-sm block">สรุปยอดสั่งซื้อไก่สด</span>
                  <h3 className="font-headline text-headline-md truncate">{activeCustomer}</h3>
                </div>
                <span className="font-mono text-label-sm px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary tabular-nums whitespace-nowrap shrink-0">
                  รอบ {weekRangeLabel}
                </span>
              </div>
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex justify-between items-center gap-2 text-body-md">
                  <span className="text-light-on-surface-variant shrink-0">รอบรับของ</span>
                  <span className="font-label text-label-lg text-right truncate">{shiftsSummary}</span>
                </div>
                <div className="border-y border-light-outline-variant py-gutter-sm flex flex-col gap-2 font-mono text-mono-md tabular-nums">
                  {displayRows.length > 0 ? (
                    displayRows.map((row, idx) => (
                      <div key={row.key} className="flex justify-between gap-2">
                        <span className="font-body truncate">
                          {idx + 1}. {row.label} ({row.kg.toLocaleString()} กก. x {row.price} บ.)
                        </span>
                        <span className="shrink-0">{row.total.toLocaleString()} บ.</span>
                      </div>
                    ))
                  ) : (
                    <span className="font-body text-light-on-surface-variant">
                      ยังไม่มีรายการสั่งจอง
                    </span>
                  )}
                </div>
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-title text-title-md">
                    ยอดชำระรวม ({totalKg.toLocaleString()} กก.)
                  </span>
                  <span className="font-display text-headline-lg text-brand-red tabular-nums">
                    {grandTotal.toLocaleString()} บ.
                  </span>
                </div>
                {hasShiftBUnpaid ? (
                  <div className="rounded-md bg-warning-container text-on-warning-container px-3 py-2 font-label text-label-sm text-center">
                    รอบรับเช้า (06:00–15:40) กรุณาชำระเงินก่อน 16:00 น. ของวันก่อนรับสินค้า
                  </div>
                ) : (
                  <div className="rounded-md bg-success-container text-on-success-container px-3 py-2 font-label text-label-sm text-center">
                    {allPaid ? 'ชำระเงินครบเรียบร้อยแล้ว' : 'กรุณาตรวจสอบยอดและกดยืนยันทางลิงก์'}
                  </div>
                )}
              </div>
            </article>

            <button
              type="button"
              onClick={handleDownloadLineCard}
              className="min-h-[48px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg flex items-center justify-center gap-2 hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                download
              </span>
              <span>บันทึกรูปภาพส่ง LINE</span>
            </button>
          </section>
        )}
      </main>
    </div>
  );
};
