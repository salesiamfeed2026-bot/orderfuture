import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface ProductionExtractionEntry {
  dayIndex: number;
  shift: 'A' | 'B';
  saleDayIndex: number;
  product: string;
  kg: number;
  isClosed: boolean;
  note: string;
}

export interface ProductionExtractionResult {
  summary: string;
  entries: ProductionExtractionEntry[];
}

export interface QuoteExtractionItem {
  product: string;
  customerTargetPrice: number;
  requestedPrice: number;
}

export interface QuoteExtractionResult {
  customer: string;
  customerContact: string;
  product: string;
  requestedPrice: number;
  priceItems: QuoteExtractionItem[];
  expectedQty: string;
  requestType: 'ขอยืนราคาเดิม' | 'ขอราคาต่ำกว่าราคาประกาศ' | 'อื่น ๆ';
  dateRange: string;
  reason: string;
  marketSource: string;
  marketRefPrice: number;
  marketRefProduct: string;
  marketRefDate: string;
  evidenceType: 'quotation' | 'chat' | 'other' | 'none';
  attachmentSummary: string;
}

export interface SurplusExtractionItem {
  product: string;
  remainingKg: number;
  ageDays: number;
  condition: 'ปกติ' | 'ดี' | 'พอใช้' | 'ควรรีบขาย';
  announcedPrice: number;
  lotCode: string;
  note: string;
}

export interface SurplusExtractionResult {
  summary: string;
  items: SurplusExtractionItem[];
}

export interface AnalyzeDocumentPayload {
  mode: 'production' | 'quote' | 'surplus';
  products?: string[];
  announcedPrices?: Record<string, number>;
  weekStartDate?: string;
  fileName?: string;
  mimeType?: string;
  base64Data?: string;
  textContent?: string;
}

const ALLOWED_INLINE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'application/pdf',
]);

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Environment (Settings > Secrets หรือ Vercel Environment Variables)'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildContentParts(payload: AnalyzeDocumentPayload, promptText: string) {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (payload.base64Data && payload.mimeType) {
    const rawMime = String(payload.mimeType).trim().toLowerCase();
    const cleanMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (ALLOWED_INLINE_MIMES.has(rawMime) && payload.base64Data.length <= 14_000_000) {
      parts.push({
        inlineData: {
          mimeType: cleanMime,
          data: payload.base64Data,
        },
      });
    }
  }

  let combinedText = promptText;
  if (payload.fileName) {
    combinedText += `\n\nชื่อไฟล์ที่แนบ: ${String(payload.fileName).slice(0, 120)}`;
  }
  if (payload.textContent && payload.textContent.trim()) {
    combinedText += `\n\nเนื้อหาจากไฟล์:\n${String(payload.textContent).slice(0, 40000)}`;
  }

  parts.push({ text: combinedText });
  return { parts };
}

function safeParseGeminiJson<T>(rawText: string | undefined): T {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    throw new Error('AI ไม่ส่งข้อมูลกลับมา กรุณาลองกดอ่านใหม่อีกครั้ง');
  }
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error('รูปแบบข้อมูลที่ AI ส่งกลับอ่านไม่ได้ กรุณาลองใหม่อีกครั้ง');
  }
}

export async function analyzeDocumentWithGemini(
  payload: AnalyzeDocumentPayload
): Promise<ProductionExtractionResult | QuoteExtractionResult | SurplusExtractionResult> {
  const ai = getAiClient();
  const productList =
    Array.isArray(payload.products) && payload.products.length > 0
      ? payload.products.slice(0, 60).map((p) => String(p).slice(0, 60))
      : ['อกไก่', 'น่องติดสะโพก', 'โครงไก่', 'สันใน'];

  if (payload.mode === 'production') {
    const promptText = [
      'กรุณาอ่านไฟล์/รูปภาพแผนการผลิตไก่สดนี้ และสกัดยอดผลิตเป็นรายวันและรายกะทั้งหมด',
      `สัปดาห์เริ่มวันอาทิตย์ที่: ${String(payload.weekStartDate || 'สัปดาห์ปัจจุบัน').slice(0, 40)}`,
      `รายการสินค้าในระบบ (ต้องแมปชื่อสินค้าให้ตรงรายการนี้มากที่สุด): ${productList.join(', ')}`,
      'กติกาการแปลง:',
      '- dayIndex: 0=อาทิตย์, 1=จันทร์, 2=อังคาร, 3=พุธ, 4=พฤหัสบดี, 5=ศุกร์, 6=เสาร์',
      '- shift: "B" คือกะ B (20:00-04:00 เริ่มผลิตก่อน) และ "A" คือกะ A (06:00-15:40 ผลิตต่อเช้า)',
      '- saleDayIndex: กะ B คืนก่อนหน้า + กะ A เช้าวันขาย = วันขาย (เช่น อาทิตย์ 0 กะ B และ จันทร์ 1 กะ A ต่างมี saleDayIndex = 1)',
      '- ถ้าเอกสารระบุเป็น "วันขาย" โดยไม่แยกกะ B/A ให้แบ่งลงกะ B และ A ตามสัดส่วนที่เหมาะสมหรือใส่หมายเหตุใน note',
      '- แปลงหน่วย "ตัน" เป็น "กิโลกรัม" (1 ตัน = 1000 กก.) เสมอ',
      '- ถ้าวันไหนหรือกะไหนระบุว่า "หยุด" หรือ "ปิด" หรือ "งดเชือด" ให้ตั้ง isClosed = true และ kg = 0',
      '- ถ้าตัวเลขในตารางติดลบ (เช่น -204) ให้เก็บค่าติดลบไว้ตามจริง ห้ามตัดเครื่องหมายลบออก',
      '- จับคู่ชื่อสินค้าใกล้เคียง (เช่น อกไก่/อกล้วน -> อก, โครงไก่ -> โครง, น่องสะโพก -> น่องติดสะโพก)',
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: buildContentParts(payload, promptText),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'คุณเป็นผู้ช่วยอ่านเอกสารตารางผลิตโรงงานไก่สดภาษาไทย สกัดข้อมูลเป็น JSON ที่ถูกต้องแม่นยำ ห้ามเดาตัวเลขที่ไม่มีในเอกสาร',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'สรุปสั้น ๆ เป็นภาษาไทยว่าอ่านข้อมูลได้กี่วัน กี่กะ และมีหมายเหตุสำคัญอะไรบ้าง',
            },
            entries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayIndex: { type: Type.INTEGER, description: '0=อา..6=ส ของกะผลิตนั้น' },
                  shift: { type: Type.STRING, description: 'B หรือ A' },
                  saleDayIndex: { type: Type.INTEGER, description: '0=อา..6=ส ของวันขายที่ได้ของจากกะนี้' },
                  product: { type: Type.STRING, description: 'ชื่อสินค้าที่ตรงกับระบบ' },
                  kg: { type: Type.NUMBER, description: 'น้ำหนักเป็นกิโลกรัม (กก.)' },
                  isClosed: { type: Type.BOOLEAN, description: 'true ถ้ากะนี้หยุด/ปิด' },
                  note: { type: Type.STRING, description: 'หมายเหตุสั้น ๆ เช่น ระบุจากเดิมหรือหน่วยต้นฉบับ' },
                },
                required: ['dayIndex', 'shift', 'saleDayIndex', 'product', 'kg', 'isClosed', 'note'],
              },
            },
          },
          required: ['summary', 'entries'],
        },
      },
    });

    const parsed = safeParseGeminiJson<Partial<ProductionExtractionResult>>(response.text);
    const entries = Array.isArray(parsed.entries)
      ? parsed.entries
          .map((e) => {
            const dIdx = ((Math.round(Number(e.dayIndex) || 0) % 7) + 7) % 7;
            const sc: 'A' | 'B' = e.shift === 'A' ? 'A' : 'B';
            const computedSaleDay = sc === 'B' ? (dIdx + 1) % 7 : dIdx;
            return {
              dayIndex: dIdx,
              shift: sc,
              saleDayIndex:
                typeof e.saleDayIndex === 'number'
                  ? ((Math.round(e.saleDayIndex) % 7) + 7) % 7
                  : computedSaleDay,
              product: String(e.product || productList[0]).trim().slice(0, 60),
              kg: Number.isFinite(Number(e.kg)) ? Math.round(Number(e.kg)) : 0,
              isClosed: Boolean(e.isClosed),
              note: String(e.note || '').slice(0, 120),
            };
          })
          .slice(0, 200)
      : [];

    return {
      summary: String(parsed.summary || `อ่านได้ ${entries.length} รายการ`).slice(0, 300),
      entries,
    };
  }

  if (payload.mode === 'surplus') {
    const surplusPriceContext = Object.entries(payload.announcedPrices || {})
      .slice(0, 60)
      .map(([k, v]) => `${String(k).slice(0, 40)}: ${Number(v) || 0} บ.`)
      .join(', ');

    const surplusPrompt = [
      'กรุณาอ่านรูปภาพ ตารางสต็อก กระดานจดยอด หรือข้อความสรุปของเหลือประจำวัน (ไก่สด/ชิ้นส่วนไก่) และสกัดรายการสินค้าที่เหลือทั้งหมดพร้อมน้ำหนัก (กก.)',
      `รายการสินค้าที่มีในระบบ (หากตรงหรือใกล้เคียงให้แมปชื่อให้ตรง): ${productList.join(', ')}`,
      `ราคาอ้างอิงในระบบ: ${surplusPriceContext || 'ใช้ตามเอกสารหรือระบุ 0'}`,
      'กติกาการอ่านและแปลงข้อมูล:',
      '- อ่านเฉพาะรายการที่ยังมียอดคงเหลือ (remainingKg > 0) หากรายการใดเหลือ 0 หมดแล้ว หรือถูกขีดฆ่า/ขายหมด ไม่ต้องนำมา',
      '- ชื่อสินค้า (product): ถ้าตรงกับรายการในระบบให้ใช้ชื่อในระบบ (เช่น อก/อกล้วน -> อกไก่ ถ้าในรายการมี อกไก่, โครง -> โครงไก่, นส./น่องสะโพก -> น่องติดสะโพก) แต่ถ้าเป็นชิ้นส่วนอื่นที่ไม่อยู่ในรายการ (เช่น ปีกกลาง, ปีกบน, ตีนไก่, ตับไก่, เอ็นข้อไก่, หนังไก่, ข้อสั้น, เศษ BL, สะโพก) ให้ใช้ชื่อชิ้นส่วนนั้นตามจริงจากรูปอย่างชัดเจน',
      '- จำนวนที่เหลือ (remainingKg): แปลงเป็นกิโลกรัมเสมอ (1 ตัน = 1,000 กก. เช่น 1.5 ตัน = 1500, หรือถ้าเป็นลัง/ถุงที่มีน้ำหนักต่อหน่วยระบุชัดเจนเช่น 10 ลัง x 12 กก. ให้คูณเป็น 120 และอธิบายใน note)',
      '- สภาพสินค้า (condition): เลือกหนึ่งใน "ปกติ", "ดี", "พอใช้", "ควรรีบขาย" (หากระบุตกเกรด/ช้ำ/ค้างหลายวัน/ต้องรีบปล่อย/เร่งระบาย -> "ควรรีบขาย", หากระบุพอใช้/นิ่ม -> "พอใช้", หากระบุดี -> "ดี", นอกนั้น -> "ปกติ")',
      '- อายุสินค้า (ageDays): จำนวนวันค้าง (เช่น "ค้าง 1 วัน"=1, "2 วัน"=2, "เมื่อวาน"=1, ของใหม่/วันนี้=0)',
      '- ราคาปกติ/ราคาอ้างอิง (announcedPrice): ถ้าระบุราคาต่อกก. ในรูป (เช่น @58, 62.-, ราคา 45) ให้ใส่ตัวเลขนั้น ถ้าไม่มีให้ใส่ 0',
      '- รหัสล็อต/วันที่ (lotCode): รหัสล็อตหรือวันที่ผลิตจากรูป (เช่น "12/12", "กะ B", "L-1212") ถ้าไม่มีให้เว้นว่าง ""',
      '- หมายเหตุ (note): รายละเอียดเพิ่มเติมสั้น ๆ จากรูป เช่น จำนวนถุง/ลัง เกรด หรือข้อความต้นฉบับ',
      '- ห้ามเดาตัวเลขที่ไม่มีในรูปภาพหรือข้อความเด็ดขาด',
    ].join('\n');

    const surplusResponse = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: buildContentParts(payload, surplusPrompt),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'คุณเป็นผู้ช่วยฝ่ายขายโรงงานไก่สด อ่านรูปภาพใบเช็กสต็อก กระดานไวท์บอร์ด ภาพตาราง Excel หรือแชท LINE สรุปของเหลือรายวันภาษาไทย แล้วสกัดเป็นรายการ JSON ที่ครบถ้วนและแม่นยำ',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'สรุปสั้น ๆ เป็นภาษาไทยว่าอ่านพบของเหลือกี่รายการ รวมกี่กิโลกรัม และมีข้อสังเกตอะไรบ้าง',
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  product: { type: Type.STRING, description: 'ชื่อชิ้นส่วนสินค้า' },
                  remainingKg: { type: Type.NUMBER, description: 'น้ำหนักที่เหลือเป็นกิโลกรัม' },
                  ageDays: { type: Type.INTEGER, description: 'อายุของเหลือ (จำนวนวัน เช่น 0, 1, 2)' },
                  condition: {
                    type: Type.STRING,
                    description: 'สภาพสินค้า: ปกติ, ดี, พอใช้, หรือ ควรรีบขาย',
                  },
                  announcedPrice: {
                    type: Type.NUMBER,
                    description: 'ราคาปกติ/อ้างอิงต่อ กก. ถ้าระบุในภาพ (ไม่มีใส่ 0)',
                  },
                  lotCode: { type: Type.STRING, description: 'รหัสล็อตหรือวันที่ผลิต (ถ้ามี)' },
                  note: { type: Type.STRING, description: 'หมายเหตุสั้น ๆ เช่น จำนวนลัง หรือรายละเอียดเกรด' },
                },
                required: [
                  'product',
                  'remainingKg',
                  'ageDays',
                  'condition',
                  'announcedPrice',
                  'lotCode',
                  'note',
                ],
              },
            },
          },
          required: ['summary', 'items'],
        },
      },
    });

    const sParsed = safeParseGeminiJson<Partial<SurplusExtractionResult>>(surplusResponse.text);
    const normalizeCondition = (rawCond: unknown): SurplusExtractionItem['condition'] => {
      const txt = String(rawCond || '').trim();
      if (txt.includes('รีบ') || txt.includes('ตกเกรด') || txt.includes('เร่ง') || txt.includes('ช้ำ')) {
        return 'ควรรีบขาย';
      }
      if (txt.includes('พอใช้')) return 'พอใช้';
      if (txt.includes('ดี')) return 'ดี';
      return 'ปกติ';
    };

    const items: SurplusExtractionItem[] = Array.isArray(sParsed.items)
      ? sParsed.items
          .slice(0, 60)
          .map((it) => {
            const rawKg = Number(it.remainingKg) || 0;
            const remainingKg = Math.max(0, Math.round(rawKg * 100) / 100);
            const rawPrice = Number(it.announcedPrice) || 0;
            const announcedPrice =
              Number.isFinite(rawPrice) && rawPrice > 0
                ? Math.min(10000, Math.round(rawPrice))
                : 0;
            const rawAge = Number(it.ageDays);
            const ageDays = Number.isFinite(rawAge) && rawAge >= 0 ? Math.min(30, Math.round(rawAge)) : 0;
            return {
              product: String(it.product || '').trim().slice(0, 80),
              remainingKg,
              ageDays,
              condition: normalizeCondition(it.condition),
              announcedPrice,
              lotCode: String(it.lotCode || '').trim().slice(0, 40),
              note: String(it.note || '').trim().slice(0, 120),
            };
          })
          .filter((it) => it.product && it.remainingKg > 0)
      : [];

    const totalKg = Math.round(items.reduce((s, it) => s + it.remainingKg, 0) * 100) / 100;
    return {
      summary: String(
        sParsed.summary || `อ่านพบของเหลือ ${items.length} รายการ (รวม ${totalKg.toLocaleString()} กก.)`
      ).slice(0, 300),
      items,
    };
  }

  // Quote / Official S&F-SPA Special Price Approval extraction mode
  const priceContext = Object.entries(payload.announcedPrices || {})
    .slice(0, 30)
    .map(([k, v]) => `${String(k).slice(0, 40)}: ${Number(v) || 0} บ./กก.`)
    .join(', ');

  const quotePrompt = [
    'กรุณาอ่านไฟล์/รูปภาพใบเสนอราคา แชทลูกค้า หรือเอกสารขอราคาพิเศษนี้ เพื่อกรอกแบบฟอร์มบันทึกข้อความ S&F-SPA ของบริษัท SIAM FEED & FOOD',
    `รายการสินค้าในระบบ: ${productList.join(', ')}`,
    `ราคาประกาศปัจจุบัน: ${priceContext || 'ไม่ระบุ'}`,
    'สกัดรายละเอียด (หากข้อมูลส่วนใดไม่มีในเอกสารให้เว้นว่าง "" หรือ 0 ห้ามเดา):',
    '- customer: ชื่อลูกค้าหรือร้านค้า/บริษัท',
    '- customerContact: รหัสลูกค้า หรือเบอร์โทร/ช่องทางติดต่อ (ถ้ามี)',
    '- product: สินค้าหลักที่ขอราคา (แมปให้ตรงกับรายการสินค้าในระบบ)',
    '- requestedPrice: ราคาที่เสนอขออนุมัติหลัก (บาท/กก.)',
    '- priceItems: รายการสินค้าและราคาทั้งหมดในเอกสาร (สูงสุด 10 รายการ) แต่ละรายการมี product, customerTargetPrice (ราคาที่ลูกค้าต้องการ), requestedPrice (ราคาที่เสนอขออนุมัติ)',
    '- expectedQty: ปริมาณที่คาดว่าจะซื้อ เช่น "500 กก./สัปดาห์" หรือ "2 ตัน/เดือน"',
    '- requestType: เลือก "ขอยืนราคาเดิม" ถ้าเป็นการขอยืนราคา/ล็อกราคาเดิมทั้งสัปดาห์, "ขอราคาต่ำกว่าราคาประกาศ" ถ้าขอราคาพิเศษ/ลดราคา, หรือ "อื่น ๆ"',
    '- dateRange: ช่วงเวลาที่ขอใช้ราคา เช่น "ทั้งสัปดาห์" หรือวันที่ระบุ',
    '- reason: เหตุผลโดยย่อ (เช่น ขอยืนราคาเดิม / สู้ราคาคู่แข่ง / รักษาฐานลูกค้า / เพิ่มปริมาณซื้อ)',
    '- marketSource: ชื่อคู่แข่งหรือแหล่งข้อมูลอ้างอิงในตลาด (ถ้ามี)',
    '- marketRefPrice: ราคาคู่แข่ง/อ้างอิง (บาท/กก. หรือ 0 ถ้าไม่มี)',
    '- marketRefProduct: สเปก/สินค้าคู่แข่งที่เปรียบเทียบ (ถ้ามี)',
    '- marketRefDate: วันที่ได้รับข้อมูลราคาตลาด (ถ้ามี)',
    '- evidenceType: "quotation" (ใบเสนอราคา), "chat" (ภาพแชต), "other" (เอกสารอื่น ๆ), หรือ "none"',
    '- attachmentSummary: สรุปรายละเอียดสินค้า ราคา และเงื่อนไขทั้งหมดจากไฟล์แนบแบบกระชับ (ไม่เกิน 220 ตัวอักษร)',
  ].join('\n');

  const quoteResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: buildContentParts(payload, quotePrompt),
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'คุณเป็นผู้ช่วยฝ่ายขายบริษัท SIAM FEED & FOOD อ่านใบเสนอราคาและแชทลูกค้าภาษาไทย เพื่อกรอกแบบฟอร์มบันทึกข้อความ S&F-SPA ส่งคุณนรินทร์ ยุรยาตร์สัมพันธ์ อย่างถูกต้องแม่นยำ',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          customer: { type: Type.STRING },
          customerContact: { type: Type.STRING },
          product: { type: Type.STRING },
          requestedPrice: { type: Type.NUMBER },
          priceItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                product: { type: Type.STRING },
                customerTargetPrice: { type: Type.NUMBER },
                requestedPrice: { type: Type.NUMBER },
              },
              required: ['product', 'customerTargetPrice', 'requestedPrice'],
            },
          },
          expectedQty: { type: Type.STRING },
          requestType: { type: Type.STRING },
          dateRange: { type: Type.STRING },
          reason: { type: Type.STRING },
          marketSource: { type: Type.STRING },
          marketRefPrice: { type: Type.NUMBER },
          marketRefProduct: { type: Type.STRING },
          marketRefDate: { type: Type.STRING },
          evidenceType: { type: Type.STRING },
          attachmentSummary: { type: Type.STRING },
        },
        required: [
          'customer',
          'product',
          'requestedPrice',
          'requestType',
          'dateRange',
          'reason',
          'attachmentSummary',
        ],
      },
    },
  });

  const qParsed = safeParseGeminiJson<Partial<QuoteExtractionResult>>(quoteResponse.text);
  const normalizedItems: QuoteExtractionItem[] = Array.isArray(qParsed.priceItems)
    ? qParsed.priceItems
        .slice(0, 10)
        .map((it) => ({
          product: String(it.product || qParsed.product || productList[0]).slice(0, 60),
          customerTargetPrice: Math.max(0, Math.round((Number(it.customerTargetPrice) || 0) * 100) / 100),
          requestedPrice: Math.max(0, Math.round((Number(it.requestedPrice) || 0) * 100) / 100),
        }))
        .filter((it) => it.product)
    : [];

  const mainProduct = String(
    qParsed.product || normalizedItems[0]?.product || productList[0]
  ).slice(0, 80);
  const mainReqPrice =
    Math.max(0, Math.round((Number(qParsed.requestedPrice) || normalizedItems[0]?.requestedPrice || 0) * 100) / 100);

  const reqTypeRaw = String(qParsed.requestType || '');
  const normalizedReqType: QuoteExtractionResult['requestType'] =
    reqTypeRaw.includes('ยืนราคา')
      ? 'ขอยืนราคาเดิม'
      : reqTypeRaw.includes('อื่น')
        ? 'อื่น ๆ'
        : 'ขอราคาต่ำกว่าราคาประกาศ';

  const evRaw = String(qParsed.evidenceType || '').toLowerCase();
  const normalizedEvidence: QuoteExtractionResult['evidenceType'] =
    evRaw === 'quotation' || evRaw === 'chat' || evRaw === 'other' || evRaw === 'none'
      ? evRaw
      : payload.mimeType?.startsWith('image/')
        ? 'chat'
        : payload.mimeType === 'application/pdf'
          ? 'quotation'
          : 'other';

  return {
    customer: String(qParsed.customer || '').slice(0, 120),
    customerContact: String(qParsed.customerContact || '').slice(0, 80),
    product: mainProduct,
    requestedPrice: mainReqPrice,
    priceItems:
      normalizedItems.length > 0
        ? normalizedItems
        : [{ product: mainProduct, customerTargetPrice: mainReqPrice, requestedPrice: mainReqPrice }],
    expectedQty: String(qParsed.expectedQty || '').slice(0, 80),
    requestType: normalizedReqType,
    dateRange: String(qParsed.dateRange || 'ทั้งสัปดาห์').slice(0, 100),
    reason: String(qParsed.reason || 'ลูกค้าขอเสนอราคาจากเอกสารแนบ').slice(0, 240),
    marketSource: String(qParsed.marketSource || '').slice(0, 100),
    marketRefPrice: Math.max(0, Math.round((Number(qParsed.marketRefPrice) || 0) * 100) / 100),
    marketRefProduct: String(qParsed.marketRefProduct || '').slice(0, 80),
    marketRefDate: String(qParsed.marketRefDate || '').slice(0, 40),
    evidenceType: normalizedEvidence,
    attachmentSummary: String(qParsed.attachmentSummary || '').slice(0, 240),
  };
}
