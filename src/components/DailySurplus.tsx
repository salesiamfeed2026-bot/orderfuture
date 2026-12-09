import React, { useState } from 'react';
import {
  DAYS_FULL,
  DAYS_SHORT,
  formatThaiDayDate,
  getRecommendedSurplusPrice,
  normalizeProductBaseName,
  useAppStore,
} from '../store/useAppStore';
import type { SurplusBidItem, SurplusCondition, SurplusTabId } from '../types';
import { getWeekdayColor } from '../utils/weekdayColors';

export const DailySurplus: React.FC = () => {
  const {
    state,
    setScreen,
    surplusTab,
    setSurplusTab,
    isDark,
    toggleTheme,
    toastMessage,
    showToast,
    getSaleDayInfo,
    addSurplusLot,
    importSaleDaySurplus,
    addSurplusBid,
    removeSurplusBid,
    executeRecommendedPlan,
    totalSurplusRemainingKg,
    optimalSurplusPlan,
  } = useAppStore();

  // Add surplus lot form
  const [lotProduct, setLotProduct] = useState('อกไก่');
  const [lotKg, setLotKg] = useState('');
  const [lotBatchText, setLotBatchText] = useState('02/12 (อายุ 1 วัน)');
  const [lotCondition, setLotCondition] = useState<SurplusCondition>('ดี');
  const [importDayIdx, setImportDayIdx] = useState<number>(1);

  // Add bid form (single or multi-item bundle)
  const [bidCustomer, setBidCustomer] = useState('');
  const [bidProduct, setBidProduct] = useState('อกไก่');
  const [bidKg, setBidKg] = useState('');
  const [bidPrice, setBidPrice] = useState('');
  const [bidNote, setBidNote] = useState('');
  const [bidIsBundle, setBidIsBundle] = useState(false);
  const [draftBidItems, setDraftBidItems] = useState<SurplusBidItem[]>([]);

  const productOptions = Array.from(
    new Set(['อกไก่', 'น่องติดสะโพก', 'โครงไก่', 'สันใน', ...state.products])
  );

  const highestBidForProduct = (prodName: string): number | null => {
    let maxPrice = 0;
    state.surplusBids.forEach((b) => {
      b.items.forEach((it) => {
        if (it.product === prodName && it.pricePerKg > maxPrice) {
          maxPrice = Math.round(it.pricePerKg);
        }
      });
    });
    return maxPrice > 0 ? maxPrice : null;
  };

  const handleAddSurplusLot = () => {
    const kg = Number(lotKg) || 0;
    if (kg <= 0) return;
    const ageMatch = lotBatchText.match(/อายุ\s*(\d+)/);
    const ageDays = ageMatch ? Number(ageMatch[1]) : 1;
    const lotCode = `L-${String(new Date().getDate()).padStart(2, '0')}${String(
      new Date().getMonth() + 1
    ).padStart(2, '0')}`;
    addSurplusLot({
      product: lotProduct,
      lotCode,
      ageDays,
      condition: lotCondition,
      remainingKg: kg,
    });
    setLotKg('');
  };

  const handleAddDraftBidItem = () => {
    const kg = Number(bidKg) || 0;
    const price = Number(bidPrice) || 0;
    if (kg <= 0 || price <= 0) {
      showToast('กรุณาระบุจำนวน กก. และราคาที่เสนอ');
      return;
    }
    setDraftBidItems((prev) => [...prev, { product: bidProduct, kg, pricePerKg: price }]);
    setBidKg('');
    setBidPrice('');
    setBidIsBundle(true);
    showToast(`เพิ่ม ${bidProduct} ${kg} กก. ลงชุดข้อเสนอแล้ว`);
  };

  const handleAddBid = () => {
    const cust = bidCustomer.trim() || 'ลูกค้าใหม่';
    const currentKg = Number(bidKg) || 0;
    const currentPrice = Number(bidPrice) || 0;

    let items: SurplusBidItem[] = [...draftBidItems];
    if (items.length > 0) {
      if (currentKg > 0 && currentPrice > 0) {
        items.push({ product: bidProduct, kg: currentKg, pricePerKg: currentPrice });
      }
    } else {
      items = [
        {
          product: bidProduct,
          kg: currentKg > 0 ? currentKg : 50,
          pricePerKg: currentPrice > 0 ? currentPrice : 55,
        },
      ];
    }

    addSurplusBid({
      customer: cust,
      items,
      isBundle: bidIsBundle || items.length > 1,
      note: bidNote.trim() || undefined,
    });
    setBidCustomer('');
    setBidKg('');
    setBidPrice('');
    setBidNote('');
    setBidIsBundle(false);
    setDraftBidItems([]);
  };

  const handleExecutePlan = () => {
    executeRecommendedPlan();
    setSurplusTab('stock');
  };

  const selectedImportInfo = getSaleDayInfo(importDayIdx);
  const selectedImportUnsoldTotal = selectedImportInfo.isSaleDayClosed
    ? 0
    : selectedImportInfo.rows.reduce((s, r) => s + Math.max(0, r.remainingKg), 0);

  const tabs: { id: SurplusTabId; label: string; icon: string }[] = [
    { id: 'stock', label: 'สรุปของเหลือ', icon: 'inventory' },
    { id: 'bids', label: 'ข้อเสนอลูกค้า', icon: 'request_quote' },
    { id: 'analyze', label: 'ควรขายใคร', icon: 'analytics' },
  ];

  const availableByProduct = state.surplusLots.reduce<Record<string, number>>((acc, lot) => {
    acc[lot.product] = (acc[lot.product] || 0) + lot.remainingKg;
    return acc;
  }, {});

  return (
    <div className="min-h-screen flex flex-col pb-24 bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Clean White Day / Black Night Header */}
      <header className="sticky top-0 z-30 bg-white dark:bg-[#111318] border-b border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface px-page-margin md:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            onClick={() => setScreen('home')}
            aria-label="กลับหน้าแรก"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-title-lg leading-tight truncate">
              ขายของเหลือรายวัน
            </h1>
            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {formatThaiDayDate(state.weekStartDate, new Date().getDay())} • คำนวณอายุ &amp; แผนคุ้มสุด
            </p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-xs shrink-0">
          {toastMessage && (
            <span className="px-2.5 py-1 rounded-md bg-light-surface-container dark:bg-dark-surface-container font-label text-label-sm whitespace-nowrap">
              {toastMessage}
            </span>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="สลับโหมดสว่างหรือมืด"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[22px]">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-gutter-lg max-w-md md:max-w-3xl mx-auto w-full flex flex-col gap-gutter-lg">
        {/* TAB 1: สรุป & ลงของเหลือ */}
        {surplusTab === 'stock' && (
          <section aria-labelledby="tab-stock" className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                สรุปของเหลือวันนี้
              </h2>
              <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary tabular-nums">
                รวม {totalSurplusRemainingKg.toLocaleString()} กก.
              </span>
            </div>

            {/* Surplus Summary Cards */}
            <div className="flex flex-col gap-gutter-sm">
              {state.surplusLots.map((lot) => {
                const recPrice = getRecommendedSurplusPrice(lot, state.discountRules);
                const topBid = highestBidForProduct(lot.product);
                const condBadgeCls =
                  lot.condition === 'ควรรีบขาย'
                    ? 'bg-light-error-container text-light-on-error-container'
                    : lot.condition === 'พอใช้'
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-success-container text-on-success-container';

                return (
                  <article
                    key={lot.id}
                    className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-title text-title-md">
                          {lot.product} • ล็อต {lot.lotCode}
                        </h3>
                        <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          อายุ {lot.ageDays} วัน • ประกาศ {lot.announcedPrice} บ. → แนะนำ {recPrice}{' '}
                          บ./กก.
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm shrink-0 ${condBadgeCls}`}
                      >
                        {lot.condition}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums">
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          คงเหลือ
                        </span>
                        {lot.remainingKg.toLocaleString()} กก.
                      </div>
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          ขายแล้ว
                        </span>
                        {lot.soldKg.toLocaleString()} กก.
                      </div>
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          เสนอสูงสุด
                        </span>
                        <span className="text-light-primary dark:text-dark-primary">
                          {topBid ? `${topBid} บ.` : `${recPrice - 1} บ.`}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* 1-Tap Import from Sale Day Unsold Balance */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-md">ดึงยอดเหลือจากวันขาย (ขายล่วงหน้า)</h3>
                <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap">
                  เหลือ {selectedImportUnsoldTotal.toLocaleString()} กก.
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1" role="group" aria-label="เลือกวันขายที่ต้องการดึงยอดเหลือ">
                {DAYS_SHORT.map((label, idx) => {
                  const dInfo = getSaleDayInfo(idx);
                  const dRem = dInfo.isSaleDayClosed
                    ? 0
                    : dInfo.rows.reduce((s, r) => s + Math.max(0, r.remainingKg), 0);
                  const dayColor = getWeekdayColor(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setImportDayIdx(idx)}
                      className={`min-h-[44px] px-1 py-1 rounded-md border font-label text-label-sm flex flex-col items-center justify-center transition-colors duration-state-change ${
                        importDayIdx === idx
                          ? dayColor.pickerActiveClass
                          : `${dayColor.pickerIdleClass} ${dInfo.isSaleDayClosed ? 'opacity-55' : ''}`
                      }`}
                    >
                      <span className={dInfo.isSaleDayClosed ? 'line-through' : ''}>{label}</span>
                      <span className="text-[10px] leading-none opacity-90 tabular-nums">
                        {dInfo.isSaleDayClosed ? 'หยุด' : `${dRem}`}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={selectedImportUnsoldTotal <= 0}
                onClick={() => importSaleDaySurplus(importDayIdx)}
                className="min-h-[44px] w-full rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red font-label text-label-lg flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  download_for_offline
                </span>
                <span>
                  ดึงยอดเหลือวันขาย{DAYS_FULL[importDayIdx]}เข้าของเหลือ ({selectedImportUnsoldTotal.toLocaleString()} กก.)
                </span>
              </button>
            </article>

            {/* Add Surplus Form */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <h3 className="font-title text-title-md">ลงของเหลือเพิ่ม</h3>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <select
                  value={lotProduct}
                  onChange={(e) => setLotProduct(e.target.value)}
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                >
                  {productOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={lotKg}
                  onChange={(e) => setLotKg(e.target.value)}
                  placeholder="จำนวน (กก.)"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                />
                <input
                  type="text"
                  value={lotBatchText}
                  onChange={(e) => setLotBatchText(e.target.value)}
                  placeholder="วันผลิต / ล็อต"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
                <select
                  value={lotCondition}
                  onChange={(e) => setLotCondition(e.target.value as SurplusCondition)}
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                >
                  <option value="ดี">สภาพ: ดี (-{state.discountRules.conditionGoodPct}%)</option>
                  <option value="พอใช้">สภาพ: พอใช้ (-{state.discountRules.conditionFairPct}%)</option>
                  <option value="ควรรีบขาย">
                    สภาพ: ควรรีบขาย (-{state.discountRules.conditionUrgentPct}%)
                  </option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddSurplusLot}
                className="min-h-[48px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change"
              >
                บันทึกของเหลือ
              </button>
            </article>
          </section>
        )}

        {/* TAB 2: ฟอร์มเดียวบันทึกข้อเสนอลูกค้า */}
        {surplusTab === 'bids' && (
          <section aria-labelledby="tab-bids" className="flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              บันทึกข้อเสนอลูกค้า
            </h2>

            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <div className="grid grid-cols-2 gap-gutter-sm">
                <input
                  type="text"
                  value={bidCustomer}
                  onChange={(e) => setBidCustomer(e.target.value)}
                  placeholder="ชื่อลูกค้า"
                  className="col-span-2 min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
                <select
                  value={bidProduct}
                  onChange={(e) => setBidProduct(e.target.value)}
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                >
                  {Object.entries(availableByProduct).map(([p, rem]) => (
                    <option key={p} value={p}>
                      {p} (เหลือ {rem})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={bidKg}
                  onChange={(e) => setBidKg(e.target.value)}
                  placeholder="จำนวน (กก.)"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                />
                <div className="flex flex-col gap-1">
                  <input
                    type="number"
                    min={1}
                    value={bidPrice}
                    onChange={(e) => setBidPrice(e.target.value)}
                    placeholder="ราคาที่เสนอ (บ./กก.)"
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                  />
                  {(() => {
                    const baseProd = normalizeProductBaseName(bidProduct);
                    const annPrice =
                      state.announcedPrices[bidProduct] || state.announcedPrices[baseProd] || 60;
                    const matchingLot = state.surplusLots.find((l) => l.product === bidProduct);
                    const recPrice = matchingLot
                      ? getRecommendedSurplusPrice(matchingLot, state.discountRules)
                      : null;
                    return (
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setBidPrice(String(annPrice))}
                          className="px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline tabular-nums"
                        >
                          ราคาประกาศ ({annPrice} บ.)
                        </button>
                        {recPrice !== null && (
                          <button
                            type="button"
                            onClick={() => setBidPrice(String(recPrice))}
                            className="px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-success dark:text-success-container hover:underline tabular-nums"
                          >
                            ราคาแนะนำ ({recPrice} บ.)
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <input
                  type="text"
                  value={bidNote}
                  onChange={(e) => setBidNote(e.target.value)}
                  placeholder="โน้ตต่อรอง"
                  className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-gutter-sm cursor-pointer select-none min-h-[40px]">
                  <input
                    type="checkbox"
                    checked={bidIsBundle}
                    onChange={(e) => setBidIsBundle(e.target.checked)}
                    className="w-5 h-5 rounded-sm text-brand-red focus:ring-brand-red border-light-outline"
                  />
                  <span className="font-label text-label-lg">
                    รับทั้งชุด (All-or-Nothing)
                  </span>
                </label>
                <button
                  type="button"
                  onClick={handleAddDraftBidItem}
                  className="min-h-[36px] px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-primary dark:text-dark-primary flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    add
                  </span>
                  <span>+ เพิ่มสินค้าในชุด</span>
                </button>
              </div>

              {draftBidItems.length > 0 && (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-brand-red/40 p-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-brand-red dark:text-dark-primary">
                      สินค้าในชุดข้อเสนอ ({draftBidItems.length} รายการ)
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftBidItems([])}
                      className="font-label text-label-sm text-light-on-surface-variant hover:underline"
                    >
                      ล้างรายการ
                    </button>
                  </div>
                  {draftBidItems.map((it, idx) => (
                    <div
                      key={`${it.product}-${idx}`}
                      className="flex items-center justify-between gap-2 text-body-md font-mono tabular-nums bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-2.5 py-1 rounded-sm"
                    >
                      <span className="font-body truncate">
                        {idx + 1}. {it.product} ({it.kg} กก. @ {it.pricePerKg} บ.)
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span>{Math.round(it.kg * it.pricePerKg).toLocaleString()} บ.</span>
                        <button
                          type="button"
                          aria-label="ลบรายการในชุด"
                          onClick={() =>
                            setDraftBidItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-light-error dark:text-dark-error"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handleAddBid}
                className="min-h-[48px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change"
              >
                {draftBidItems.length > 0
                  ? `บันทึกข้อเสนอทั้งชุด (${draftBidItems.length + ((Number(bidKg) || 0) > 0 && (Number(bidPrice) || 0) > 0 ? 1 : 0)} รายการ)`
                  : 'บันทึกข้อเสนอ'}
              </button>
            </article>

            {/* Recorded Bids */}
            <div className="flex flex-col gap-gutter-sm">
              {state.surplusBids.map((bid) => {
                const totalKg = bid.items.reduce((s, it) => s + it.kg, 0);
                const totalAmount = Math.round(
                  bid.items.reduce((s, it) => s + it.kg * it.pricePerKg, 0)
                );
                const announcedTotal = bid.items.reduce((s, it) => {
                  const baseKey = normalizeProductBaseName(it.product);
                  const basePrice =
                    state.announcedPrices[baseKey] || state.announcedPrices[it.product] || 60;
                  return s + it.kg * basePrice;
                }, 0);
                const avgPrice = totalKg > 0 ? (totalAmount / totalKg).toFixed(1) : '0';
                const diffPct =
                  announcedTotal > 0
                    ? (((totalAmount - announcedTotal) / announcedTotal) * 100).toFixed(1)
                    : '0.0';

                const desc =
                  bid.items.length > 1
                    ? `${bid.items.map((it) => `${it.product} ${it.kg}`).join(' + ')} @ เฉลี่ย ${avgPrice} บ. (${diffPct}%)`
                    : `${bid.items[0].product} ${bid.items[0].kg} กก. @ ${Math.round(
                        bid.items[0].pricePerKg
                      )} บ. (${diffPct}% จากประกาศ)`;

                return (
                  <article
                    key={bid.id}
                    className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-title text-title-md">{bid.customer}</h4>
                        {bid.isBundle && (
                          <span className="px-2 py-0.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container font-label text-label-sm whitespace-nowrap">
                            ต้องรับทั้งชุด
                          </span>
                        )}
                        {bid.tag && !bid.isBundle && (
                          <span className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm whitespace-nowrap">
                            {bid.tag}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {desc}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                        {totalAmount.toLocaleString()} บ.
                      </span>
                      <button
                        type="button"
                        onClick={() => removeSurplusBid(bid.id)}
                        aria-label={`ลบข้อเสนอ ${bid.customer}`}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/50 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 3: ตัววิเคราะห์ "ควรขายใคร" */}
        {surplusTab === 'analyze' && (
          <section aria-labelledby="tab-analyze" className="flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              วิเคราะห์ &ldquo;ควรขายใคร&rdquo;
            </h2>

            {/* Recommended Plan Highlight Card */}
            <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-brand-red p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full bg-brand-red text-light-on-primary-container font-label text-label-sm flex items-center gap-1 whitespace-nowrap">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    auto_awesome
                  </span>
                  <span>แผนที่ได้มูลค่ารวมสูงสุด</span>
                </span>
                <span className="font-mono text-label-sm text-success dark:text-success-container tabular-nums">
                  +{optimalSurplusPlan.gainVsHoldAll.toLocaleString()} บ. ดีกว่าเก็บไว้พรุ่งนี้
                </span>
              </div>

              <div>
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  มูลค่ารวมตามแผนแนะนำ
                </span>
                <p className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {optimalSurplusPlan.totalValue.toLocaleString()} บาท
                </p>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  เงินสดวันนี้ {optimalSurplusPlan.cashToday.toLocaleString()} บ. + เก็บขายพรุ่งนี้{' '}
                  {optimalSurplusPlan.tomorrowValue.toLocaleString()} บ.
                </p>
              </div>

              <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm flex flex-col gap-1 font-body text-body-md tabular-nums">
                {optimalSurplusPlan.steps.length > 0 ? (
                  optimalSurplusPlan.steps.map((step, idx) => (
                    <div key={idx} className="flex justify-between gap-2">
                      <span className="truncate">{step.label}</span>
                      <span className="font-mono shrink-0">{step.amount.toLocaleString()} บ.</span>
                    </div>
                  ))
                ) : (
                  <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ไม่มีของเหลือรอขายในวันนี้
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleExecutePlan}
                className="min-h-[48px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change"
              >
                ขายตามแผนนี้
              </button>
            </article>

            {/* Customer Comparison Table */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <h3 className="font-title text-title-md">เทียบข้อเสนอรายลูกค้า</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <th className="py-2">ลูกค้า</th>
                      <th className="py-2 text-right">ต่ำกว่าประกาศ</th>
                      <th className="py-2 text-right">รวมเงิน</th>
                    </tr>
                  </thead>
                  <tbody className="font-body text-body-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant tabular-nums">
                    {state.surplusBids.map((bid) => {
                      const totalAmount = Math.round(
                        bid.items.reduce((s, it) => s + it.kg * it.pricePerKg, 0)
                      );
                      const announcedTotal = bid.items.reduce((s, it) => {
                        const baseKey = normalizeProductBaseName(it.product);
                        const basePrice =
                          state.announcedPrices[baseKey] || state.announcedPrices[it.product] || 60;
                        return s + it.kg * basePrice;
                      }, 0);
                      const diffNum =
                        announcedTotal > 0
                          ? ((totalAmount - announcedTotal) / announcedTotal) * 100
                          : 0;
                      const diffCls =
                        diffNum <= -20
                          ? 'text-light-error dark:text-dark-error'
                          : diffNum <= -12
                            ? 'text-warning dark:text-warning-container'
                            : 'text-success dark:text-success-container';

                      return (
                        <tr key={bid.id}>
                          <td className="py-2">
                            {bid.customer.split(' ')[0]}{' '}
                            {bid.isBundle && (
                              <span className="text-label-sm text-light-tertiary dark:text-dark-tertiary">
                                (รับทั้งชุด)
                              </span>
                            )}
                            {bid.tag && !bid.isBundle && (
                              <span className="text-label-sm text-light-error dark:text-dark-error">
                                ({bid.tag})
                              </span>
                            )}
                          </td>
                          <td className={`py-2 text-right font-mono ${diffCls}`}>
                            {diffNum.toFixed(1)}%
                          </td>
                          <td className="py-2 text-right font-mono">
                            {totalAmount.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </article>
          </section>
        )}
      </main>

      {/* Sticky Bottom 3-Tab Navigation */}
      <nav
        aria-label="เมนูขายของเหลือรายวัน"
        className="fixed bottom-0 inset-x-0 z-30 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant"
      >
        <div role="tablist" className="max-w-md md:max-w-3xl mx-auto grid grid-cols-3 py-1.5">
          {tabs.map((tab) => {
            const active = surplusTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                onClick={() => setSurplusTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1 min-h-[48px] transition-colors duration-state-change ${
                  active
                    ? 'text-brand-red dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  {tab.icon}
                </span>
                <span className="font-label text-label-sm whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
