import React, { useEffect, useMemo, useState } from 'react';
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

const CORE_SURPLUS_DEFAULTS = ['อกไก่', 'น่องติดสะโพก', 'โครงไก่', 'สันใน'];
const COMMON_EXTRA_PARTS: { name: string; defaultPrice: number }[] = [
  { name: 'ปีกกลาง', defaultPrice: 95 },
  { name: 'ปีกบน', defaultPrice: 68 },
  { name: 'ปลายปีก', defaultPrice: 45 },
  { name: 'ตีนไก่', defaultPrice: 72 },
  { name: 'เครื่องใน', defaultPrice: 48 },
  { name: 'ตับไก่', defaultPrice: 52 },
  { name: 'หนังไก่', defaultPrice: 38 },
  { name: 'เอ็นข้อไก่', defaultPrice: 88 },
  { name: 'เนื้อสะโพกล้วน', defaultPrice: 78 },
  { name: 'เนื้อน่องติดหนัง', defaultPrice: 64 },
];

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
    updateSurplusLot,
    deleteSurplusLot,
    addSurplusProduct,
    removeSurplusProduct,
    updateSurplusProductPrice,
    importSaleDaySurplus,
    addSurplusBid,
    removeSurplusBid,
    executeRecommendedPlan,
    totalSurplusRemainingKg,
    optimalSurplusPlan,
  } = useAppStore();

  const coreProductSet = useMemo(
    () => new Set([...CORE_SURPLUS_DEFAULTS, ...state.products]),
    [state.products]
  );

  const productOptions = useMemo(() => {
    const set = new Set<string>([
      ...CORE_SURPLUS_DEFAULTS,
      ...state.products,
      ...(state.surplusProducts || []),
    ]);
    state.surplusLots.forEach((l) => {
      if (l.product) set.add(l.product);
    });
    return Array.from(set);
  }, [state.products, state.surplusProducts, state.surplusLots]);

  const getReferencePrice = (prodName: string): number => {
    if (!prodName) return 60;
    const customPrice = state.surplusPrices?.[prodName];
    if (typeof customPrice === 'number' && customPrice > 0) return customPrice;
    const directAnnounced = state.announcedPrices[prodName];
    if (typeof directAnnounced === 'number' && directAnnounced > 0) return directAnnounced;
    const baseKey = normalizeProductBaseName(prodName);
    const baseAnnounced = state.announcedPrices[baseKey];
    if (typeof baseAnnounced === 'number' && baseAnnounced > 0) return baseAnnounced;
    const preset = COMMON_EXTRA_PARTS.find((p) => p.name === prodName);
    return preset ? preset.defaultPrice : 60;
  };

  // Add surplus lot form
  const [lotProduct, setLotProduct] = useState('อกไก่');
  const [lotKg, setLotKg] = useState('');
  const [lotPrice, setLotPrice] = useState(() => String(getReferencePrice('อกไก่')));
  const [lotBatchText, setLotBatchText] = useState(() => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm} (อายุ 0 วัน)`;
  });
  const [lotCondition, setLotCondition] = useState<SurplusCondition>('ปกติ');
  const [importDayIdx, setImportDayIdx] = useState<number>(1);

  // Add custom surplus item state
  const [showAddProductBox, setShowAddProductBox] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductPrice, setNewProductPrice] = useState('65');
  const [showCatalogManager, setShowCatalogManager] = useState(false);
  const [editingCatalogPrices, setEditingCatalogPrices] = useState<Record<string, string>>({});

  // Lot search & inline lot editor
  const [lotSearch, setLotSearch] = useState('');
  const [editingLotId, setEditingLotId] = useState<string | null>(null);
  const [editingLotKg, setEditingLotKg] = useState('');

  // Add bid form (single or multi-item bundle)
  const [bidCustomer, setBidCustomer] = useState('');
  const [bidProduct, setBidProduct] = useState('อกไก่');
  const [bidKg, setBidKg] = useState('');
  const [bidPrice, setBidPrice] = useState('');
  const [bidNote, setBidNote] = useState('');
  const [bidIsBundle, setBidIsBundle] = useState(false);
  const [draftBidItems, setDraftBidItems] = useState<SurplusBidItem[]>([]);

  const availableByProduct = useMemo(
    () =>
      state.surplusLots.reduce<Record<string, number>>((acc, lot) => {
        acc[lot.product] = (acc[lot.product] || 0) + lot.remainingKg;
        return acc;
      }, {}),
    [state.surplusLots]
  );

  // Keep bidProduct synced with an available stock product when current selection has 0 stock
  useEffect(() => {
    const inStock = Object.entries(availableByProduct)
      .filter(([, rem]) => rem > 0)
      .map(([p]) => p);
    if (inStock.length > 0 && !(availableByProduct[bidProduct] > 0)) {
      setBidProduct(inStock[0]);
    } else if (!productOptions.includes(bidProduct) && productOptions.length > 0) {
      setBidProduct(productOptions[0]);
    }
  }, [availableByProduct, bidProduct, productOptions]);

  // Keep lotPrice synced when user selects another product
  const handleSelectLotProduct = (nextProd: string) => {
    if (nextProd === '__ADD_NEW__') {
      setShowAddProductBox(true);
      return;
    }
    setLotProduct(nextProd);
    setLotPrice(String(getReferencePrice(nextProd)));
  };

  const handleCreateSurplusProduct = (customName?: string, customPrice?: number) => {
    const nameToAdd = (customName ?? newProductName).trim();
    if (!nameToAdd) {
      showToast('กรุณาพิมพ์ชื่อสินค้าที่จะเพิ่ม');
      return;
    }
    const parsedPrice = Number(customPrice ?? newProductPrice);
    const priceVal = Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice) : 60;
    const ok = addSurplusProduct(nameToAdd, priceVal);
    if (ok || productOptions.includes(nameToAdd)) {
      setLotProduct(nameToAdd);
      setLotPrice(String(priceVal));
      if (!customName) {
        setNewProductName('');
        setNewProductPrice('65');
        setShowAddProductBox(false);
      }
    }
  };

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
    if (kg <= 0) {
      showToast('กรุณาระบุจำนวน กก. ที่เหลือ');
      return;
    }
    const ageMatch = lotBatchText.match(/อายุ\s*(\d+)/);
    const ageDays = ageMatch ? Number(ageMatch[1]) : 0;
    const lotCode = `L-${String(new Date().getDate()).padStart(2, '0')}${String(
      new Date().getMonth() + 1
    ).padStart(2, '0')}`;
    const parsedPrice = Number(lotPrice);
    const announcedPrice =
      Number.isFinite(parsedPrice) && parsedPrice > 0
        ? Math.round(parsedPrice)
        : getReferencePrice(lotProduct);

    addSurplusLot({
      product: lotProduct,
      lotCode,
      ageDays,
      condition: lotCondition,
      remainingKg: kg,
      announcedPrice,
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
      const refPrice = getReferencePrice(bidProduct);
      items = [
        {
          product: bidProduct,
          kg: currentKg > 0 ? currentKg : 50,
          pricePerKg: currentPrice > 0 ? currentPrice : Math.max(1, Math.round(refPrice * 0.9)),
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

  const totalSoldTodayKg = useMemo(
    () => state.surplusLots.reduce((s, l) => s + l.soldKg, 0),
    [state.surplusLots]
  );

  const filteredLots = useMemo(() => {
    const q = lotSearch.trim().toLowerCase();
    if (!q) return state.surplusLots;
    return state.surplusLots.filter(
      (l) => l.product.toLowerCase().includes(q) || l.lotCode.toLowerCase().includes(q)
    );
  }, [state.surplusLots, lotSearch]);

  const sortedBidProductOptions = useMemo(() => {
    return [...productOptions].sort((a, b) => {
      const aStock = availableByProduct[a] || 0;
      const bStock = availableByProduct[b] || 0;
      if (aStock > 0 && bStock <= 0) return -1;
      if (bStock > 0 && aStock <= 0) return 1;
      return bStock - aStock;
    });
  }, [productOptions, availableByProduct]);

  const unaddedCommonParts = useMemo(
    () => COMMON_EXTRA_PARTS.filter((part) => !productOptions.includes(part.name)),
    [productOptions]
  );

  const customProductsList = state.surplusProducts || [];

  return (
    <div className="min-h-screen flex flex-col pb-24 md:pb-10 bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Clean White Day / Black Night Header with Desktop 3-Tab Switcher */}
      <header className="sticky top-0 z-30 bg-white dark:bg-[#111318] border-b border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface px-page-margin md:px-gutter-xl py-gutter-sm md:py-gutter-md">
        <div className="max-w-md md:max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => setScreen('home')}
              aria-label="กลับหน้าแรก"
              className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[22px]">arrow_back</span>
            </button>
            <div className="min-w-0">
              <h1 className="font-headline text-title-lg leading-tight truncate">
                ขายของเหลือรายวัน
              </h1>
              <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate tabular-nums">
                {formatThaiDayDate(state.weekStartDate, new Date().getDay())} · {productOptions.length}{' '}
                สินค้า · เหลือ {totalSurplusRemainingKg.toLocaleString()} กก.
              </p>
            </div>
          </div>

          {/* Desktop Inline Tabs */}
          <nav
            aria-label="เมนูขายของเหลือรายวัน"
            className="hidden md:flex items-center gap-1 p-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
            role="tablist"
          >
            {tabs.map((tab) => {
              const active = surplusTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSurplusTab(tab.id)}
                  className={`px-3.5 py-2 rounded-md font-label text-label-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-brand-red text-white'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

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
              className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[22px]">
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-page-margin md:px-gutter-xl py-gutter-lg max-w-md md:max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
        {/* TAB 1: สรุป & ลงของเหลือ */}
        {surplusTab === 'stock' && (
          <section aria-labelledby="tab-stock" className="flex flex-col gap-gutter-lg">
            {/* Add Surplus Form + Quick Custom Item Creator */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    ลงของเหลือเพิ่มภายในวัน
                  </h2>
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    เลือกสินค้าหรือเพิ่มชิ้นส่วนใหม่ได้ทันที พร้อมกำหนดราคาปกติอ้างอิง
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAddProductBox((v) => !v)}
                    className={`min-h-[40px] px-3 rounded-md border font-label text-label-sm flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                      showAddProductBox
                        ? 'bg-brand-red text-white border-brand-red'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant hover:border-brand-red text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {showAddProductBox ? 'close' : 'add'}
                    </span>
                    <span>{showAddProductBox ? 'ปิดช่องเพิ่มสินค้า' : 'เพิ่มตัวสินค้าใหม่'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCatalogManager((v) => !v)}
                    className="min-h-[40px] px-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:border-brand-red font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap shrink-0"
                  >
                    จัดการสินค้า ({productOptions.length})
                  </button>
                </div>
              </div>

              {/* Inline Add Custom Surplus Product Panel */}
              {showAddProductBox && (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm md:p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      เพิ่มตัวสินค้าใหม่สำหรับขายของเหลือรายวัน
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      ไม่กระทบตารางขายล่วงหน้าหลัก
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm">
                    <input
                      type="text"
                      value={newProductName}
                      onChange={(e) => setNewProductName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateSurplusProduct();
                        }
                      }}
                      placeholder="ชื่อสินค้า เช่น ปีกกลาง, ตีนไก่, เครื่องใน"
                      className="sm:col-span-6 min-h-[44px] px-3 rounded-md bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                    />
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={newProductPrice}
                      onChange={(e) => setNewProductPrice(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateSurplusProduct();
                        }
                      }}
                      placeholder="ราคาปกติ (บ./กก.)"
                      className="sm:col-span-3 min-h-[44px] px-3 rounded-md bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => handleCreateSurplusProduct()}
                      className="sm:col-span-3 min-h-[44px] px-4 rounded-md bg-brand-red text-white font-label text-label-md hover:opacity-95 whitespace-nowrap"
                    >
                      บันทึกสินค้าใหม่
                    </button>
                  </div>

                  {unaddedCommonParts.length > 0 && (
                    <div className="flex flex-col gap-1.5 pt-1">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        กดเพิ่มด่วน (ชิ้นส่วนที่มักเหลือในวัน):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {unaddedCommonParts.map((part) => (
                          <button
                            key={part.name}
                            type="button"
                            onClick={() => handleCreateSurplusProduct(part.name, part.defaultPrice)}
                            className="min-h-[34px] px-2.5 py-1 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-white dark:bg-dark-surface-container-low hover:border-brand-red font-label text-label-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-1 whitespace-nowrap tabular-nums transition-colors"
                          >
                            <span>+ {part.name}</span>
                            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              ({part.defaultPrice} บ.)
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Expandable Surplus Catalog & Reference Price Manager */}
              {showCatalogManager && (
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm md:p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      รายการสินค้าขายของเหลือ ({productOptions.length} รายการ)
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      แก้ราคาอ้างอิงเพื่อคำนวณส่วนลดแม่นยำ
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {productOptions.map((prod) => {
                      const isCore = coreProductSet.has(prod);
                      const isRemovable = !isCore && customProductsList.includes(prod);
                      const curRef = getReferencePrice(prod);
                      const draftVal = editingCatalogPrices[prod] ?? String(curRef);
                      return (
                        <div
                          key={prod}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-white dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant"
                        >
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => handleSelectLotProduct(prod)}
                              className="font-body text-body-md text-left text-light-on-surface dark:text-dark-on-surface hover:text-brand-red truncate block w-full"
                              title="คลิกเพื่อเลือกสินค้านี้"
                            >
                              {prod}
                            </button>
                            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {isCore ? 'สินค้าหลัก' : 'เพิ่มเองรายวัน'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="number"
                              min={1}
                              max={10000}
                              aria-label={`ราคาอ้างอิง ${prod}`}
                              value={draftVal}
                              onChange={(e) =>
                                setEditingCatalogPrices((prev) => ({
                                  ...prev,
                                  [prod]: e.target.value,
                                }))
                              }
                              onBlur={() => {
                                const num = Number(editingCatalogPrices[prod]);
                                if (
                                  editingCatalogPrices[prod] !== undefined &&
                                  Number.isFinite(num) &&
                                  num > 0 &&
                                  Math.round(num) !== curRef
                                ) {
                                  updateSurplusProductPrice(prod, num);
                                }
                              }}
                              className="w-16 min-h-[34px] px-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-right tabular-nums"
                            />
                            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              บ.
                            </span>
                            {isRemovable && (
                              <button
                                type="button"
                                onClick={() => removeSurplusProduct(prod)}
                                aria-label={`นำ ${prod} ออกจากรายการ`}
                                className="w-7 h-7 rounded-sm flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/50 transition-colors"
                              >
                                <span className="material-symbols-outlined text-[16px]">close</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Log Surplus Lot Inputs */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-gutter-sm">
                <div className="col-span-2 md:col-span-2 flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    สินค้า
                  </label>
                  <select
                    value={lotProduct}
                    onChange={(e) => handleSelectLotProduct(e.target.value)}
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  >
                    {productOptions.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    <option value="__ADD_NEW__">+ เพิ่มสินค้าใหม่...</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    จำนวน (กก.)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={lotKg}
                    onChange={(e) => setLotKg(e.target.value)}
                    placeholder="เช่น 120"
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ราคาปกติ (บ./กก.)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={lotPrice}
                    onChange={(e) => setLotPrice(e.target.value)}
                    placeholder="60"
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums"
                  />
                </div>

                <div className="col-span-2 md:col-span-1 flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    สภาพสินค้า
                  </label>
                  <select
                    value={lotCondition}
                    onChange={(e) => setLotCondition(e.target.value as SurplusCondition)}
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  >
                    <option value="ปกติ">
                      ปกติ / สินค้าใหม่ (-{state.discountRules.conditionNormalPct ?? 0}%)
                    </option>
                    <option value="ดี">ดี (-{state.discountRules.conditionGoodPct}%)</option>
                    <option value="พอใช้">พอใช้ (-{state.discountRules.conditionFairPct}%)</option>
                    <option value="ควรรีบขาย">
                      ควรรีบขาย (-{state.discountRules.conditionUrgentPct}%)
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-end">
                <div className="sm:col-span-7 flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    วันผลิต / ล็อตและอายุ
                  </label>
                  <input
                    type="text"
                    value={lotBatchText}
                    onChange={(e) => setLotBatchText(e.target.value)}
                    placeholder="เช่น 09/12 (อายุ 0 วัน)"
                    className="min-h-[44px] px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddSurplusLot}
                  className="sm:col-span-5 min-h-[44px] px-5 rounded-md bg-brand-red text-white font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change whitespace-nowrap"
                >
                  บันทึกของเหลือ ({lotProduct})
                </button>
              </div>
            </article>

            {/* Surplus Lots Summary & List */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    สรุปของเหลือวันนี้ ({state.surplusLots.length} ล็อต)
                  </h2>
                  <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    คงเหลือรวม {totalSurplusRemainingKg.toLocaleString()} กก. · ขายแล้ววันนี้{' '}
                    {totalSoldTodayKg.toLocaleString()} กก.
                  </p>
                </div>

                {state.surplusLots.length > 0 && (
                  <div className="relative w-full sm:w-64">
                    <span
                      className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      type="text"
                      value={lotSearch}
                      onChange={(e) => setLotSearch(e.target.value)}
                      placeholder="ค้นหาสินค้าหรือรหัสล็อต..."
                      className="w-full min-h-[40px] pl-9 pr-3 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                    />
                  </div>
                )}
              </div>

              {filteredLots.length === 0 ? (
                <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg text-center flex flex-col items-center gap-2">
                  <span
                    className="material-symbols-outlined text-[32px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    aria-hidden="true"
                  >
                    inventory_2
                  </span>
                  <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {state.surplusLots.length === 0
                      ? 'ยังไม่มีรายการของเหลือวันนี้'
                      : 'ไม่พบสินค้าที่ค้นหา'}
                  </p>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {state.surplusLots.length === 0
                      ? 'ลงรายการของเหลือจากฟอร์มด้านบน หรือกดดึงยอดเหลือจากวันขายล่วงหน้าด้านล่าง'
                      : 'ลองพิมพ์ชื่อสินค้าอื่น หรือล้างคำค้นหา'}
                  </p>
                </article>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                  {filteredLots.map((lot) => {
                    const recPrice = getRecommendedSurplusPrice(lot, state.discountRules);
                    const topBid = highestBidForProduct(lot.product);
                    const isEditing = editingLotId === lot.id;
                    const condTextCls =
                      lot.condition === 'ควรรีบขาย'
                        ? 'text-light-error dark:text-dark-error'
                        : lot.condition === 'พอใช้'
                          ? 'text-warning dark:text-warning-container'
                          : lot.condition === 'ดี'
                            ? 'text-success dark:text-success-container'
                            : 'text-light-on-surface dark:text-dark-on-surface';

                    return (
                      <article
                        key={lot.id}
                        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                                {lot.product}
                              </h3>
                              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                ล็อต {lot.lotCode}
                              </span>
                            </div>
                            <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              อายุ {lot.ageDays} วัน · ปกติ {lot.announcedPrice} บ. · แนะนำ{' '}
                              {recPrice} บ./กก.
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <select
                              aria-label={`เปลี่ยนสภาพ ${lot.product}`}
                              value={lot.condition}
                              onChange={(e) =>
                                updateSurplusLot(lot.id, {
                                  condition: e.target.value as SurplusCondition,
                                })
                              }
                              className={`min-h-[32px] px-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm ${condTextCls}`}
                            >
                              <option value="ปกติ">สภาพ: ปกติ (ใหม่)</option>
                              <option value="ดี">สภาพ: ดี</option>
                              <option value="พอใช้">สภาพ: พอใช้</option>
                              <option value="ควรรีบขาย">สภาพ: ควรรีบขาย</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => deleteSurplusLot(lot.id)}
                              aria-label={`ลบรายการ ${lot.product}`}
                              className="w-8 h-8 rounded-md flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/40 transition-colors"
                            >
                              <span className="material-symbols-outlined text-[18px]">delete</span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md tabular-nums">
                          <div>
                            <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              คงเหลือ
                            </span>
                            {isEditing ? (
                              <div className="flex items-center gap-1 mt-0.5">
                                <input
                                  type="number"
                                  min={0}
                                  value={editingLotKg}
                                  onChange={(e) => setEditingLotKg(e.target.value)}
                                  className="w-20 min-h-[32px] px-1.5 rounded-sm bg-white dark:bg-dark-surface-container border border-brand-red font-mono text-mono-sm tabular-nums"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextRem = Math.max(0, Number(editingLotKg) || 0);
                                    const diff = lot.remainingKg - nextRem;
                                    updateSurplusLot(lot.id, {
                                      remainingKg: nextRem,
                                      soldKg: Math.max(0, lot.soldKg + (diff > 0 ? diff : 0)),
                                    });
                                    setEditingLotId(null);
                                  }}
                                  className="px-2 min-h-[32px] rounded-sm bg-brand-red text-white font-label text-[11px]"
                                >
                                  บันทึก
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLotId(lot.id);
                                  setEditingLotKg(String(lot.remainingKg));
                                }}
                                title="คลิกเพื่อปรับยอดคงเหลือ"
                                className="hover:text-brand-red underline decoration-dotted underline-offset-4 text-left"
                              >
                                {lot.remainingKg.toLocaleString()} กก.
                              </button>
                            )}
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
                              {topBid ? `${topBid} บ.` : `${Math.max(1, recPrice - 1)} บ.`}
                            </span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 1-Tap Import from Sale Day Unsold Balance */}
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-md">ดึงยอดเหลือจากวันขาย (ขายล่วงหน้า)</h3>
                <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary tabular-nums whitespace-nowrap">
                  เหลือ {selectedImportUnsoldTotal.toLocaleString()} กก.
                </span>
              </div>
              <div
                className="grid grid-cols-7 gap-1"
                role="group"
                aria-label="เลือกวันขายที่ต้องการดึงยอดเหลือ"
              >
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
                  ดึงยอดเหลือวันขาย{DAYS_FULL[importDayIdx]}เข้าของเหลือ (
                  {selectedImportUnsoldTotal.toLocaleString()} กก.)
                </span>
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
                  {sortedBidProductOptions.map((p) => {
                    const rem = availableByProduct[p] || 0;
                    return (
                      <option key={p} value={p}>
                        {rem > 0 ? `${p} (เหลือ ${rem.toLocaleString()} กก.)` : `${p} (ยังไม่ลงเหลือ)`}
                      </option>
                    );
                  })}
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
                    const annPrice = getReferencePrice(bidProduct);
                    const matchingLot = state.surplusLots.find((l) => l.product === bidProduct);
                    const recPrice = matchingLot
                      ? getRecommendedSurplusPrice(matchingLot, state.discountRules)
                      : null;
                    return (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBidPrice(String(annPrice))}
                          className="px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline tabular-nums"
                        >
                          ราคาปกติ ({annPrice} บ.)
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
                  <span className="font-label text-label-lg">รับทั้งชุด (All-or-Nothing)</span>
                </label>
                <button
                  type="button"
                  onClick={handleAddDraftBidItem}
                  className="min-h-[36px] px-3 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-primary dark:text-dark-primary flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    add
                  </span>
                  <span>เพิ่มสินค้าในชุด</span>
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
                className="min-h-[48px] w-full rounded-md bg-brand-red text-white font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change"
              >
                {draftBidItems.length > 0
                  ? `บันทึกข้อเสนอทั้งชุด (${
                      draftBidItems.length +
                      ((Number(bidKg) || 0) > 0 && (Number(bidPrice) || 0) > 0 ? 1 : 0)
                    } รายการ)`
                  : 'บันทึกข้อเสนอ'}
              </button>
            </article>

            {/* Recorded Bids */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              {state.surplusBids.map((bid) => {
                const totalKg = bid.items.reduce((s, it) => s + it.kg, 0);
                const totalAmount = Math.round(
                  bid.items.reduce((s, it) => s + it.kg * it.pricePerKg, 0)
                );
                const announcedTotal = bid.items.reduce(
                  (s, it) => s + it.kg * getReferencePrice(it.product),
                  0
                );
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
                      )} บ. (${diffPct}% จากปกติ)`;

                return (
                  <article
                    key={bid.id}
                    className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <h4 className="font-title text-title-md">{bid.customer}</h4>
                        {bid.isBundle && (
                          <span className="font-label text-label-sm text-light-tertiary dark:text-dark-tertiary whitespace-nowrap">
                            · ต้องรับทั้งชุด
                          </span>
                        )}
                        {bid.tag && !bid.isBundle && (
                          <span className="font-label text-label-sm text-light-error dark:text-dark-error whitespace-nowrap">
                            · {bid.tag}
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
                        className="w-8 h-8 rounded-md flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/50 transition-colors"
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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-start">
              {/* Recommended Plan Highlight Card */}
              <article className="lg:col-span-6 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-brand-red p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label text-label-md text-brand-red dark:text-dark-primary flex items-center gap-1.5 whitespace-nowrap">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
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
                  className="min-h-[48px] w-full rounded-md bg-brand-red text-white font-label text-label-lg hover:bg-light-primary active:scale-[0.98] transition-transform duration-state-change"
                >
                  ขายตามแผนนี้
                </button>
              </article>

              {/* Customer Comparison Table */}
              <article className="lg:col-span-6 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <h3 className="font-title text-title-md">เทียบข้อเสนอรายลูกค้า</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <th className="py-2">ลูกค้า</th>
                        <th className="py-2 text-right">เทียบราคาปกติ</th>
                        <th className="py-2 text-right">รวมเงิน</th>
                      </tr>
                    </thead>
                    <tbody className="font-body text-body-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant tabular-nums">
                      {state.surplusBids.map((bid) => {
                        const totalAmount = Math.round(
                          bid.items.reduce((s, it) => s + it.kg * it.pricePerKg, 0)
                        );
                        const announcedTotal = bid.items.reduce(
                          (s, it) => s + it.kg * getReferencePrice(it.product),
                          0
                        );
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
            </div>
          </section>
        )}
      </main>

      {/* Mobile Sticky Bottom 3-Tab Navigation */}
      <nav
        aria-label="เมนูขายของเหลือรายวัน"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant"
      >
        <div role="tablist" className="max-w-md mx-auto grid grid-cols-3 py-1.5">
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
