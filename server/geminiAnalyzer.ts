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

export interface ExtractedTruckItem {
  chickenType: 'ไก่ชำแหละ' | 'ไก่ตอน' | 'ไก่ย่าง' | 'ไก่ย่างอินลุน';
  dateLabel: string;
  shift: 'A' | 'B';
  truckNo: string;
  truckType: string;
  farm: string;
  birds: number;
  boxes: number;
  avgWeightKg: number;
  totalWeightKg: number;
  catchingTeam: string;
  note: string;
}

export interface TruckExtractionResult {
  summary: string;
  trucks: ExtractedTruckItem[];
}

export interface ExtractedPlanningDay {
  dateLabel: string;
  dayIndex: number;
  shift: 'A' | 'B';
  broilerBirds: number;
  broilerAvgKg: number;
  gradeCKg: number;
  caponBirds: number;
  caponAvgKg: number;
  caponWholeSaleBirds: number;
  roastBirds: number;
  roastAvgKg: number;
  roastWholeSaleBirds: number;
  inloonBirds: number;
  inloonAvgKg: number;
  inloonWholeSaleBirds: number;
  usageBB: number;
  usageBIL: number;
  usageFL: number;
  usageWing: number;
  usageFrame: number;
  usageOffal: number;
  usageFeet: number;
  remBB?: number;
  remBIL?: number;
  remFL?: number;
  remWing?: number;
  remFrame?: number;
  remOffal?: number;
  remFeet?: number;
}

export interface PlanningExtractionResult {
  summary: string;
  days: ExtractedPlanningDay[];
}

export interface ExtractedQueueTruckItem {
  shift: 'A' | 'B';
  chickenType: 'ไก่ชำแหละ' | 'ไก่ตอน' | 'ไก่ย่าง' | 'ไก่ย่างอินลุน';
  queueTime: string;
  weighTime: string;
  slaughterTime: string;
  truckPlate: string;
  truckType: string;
  lotNo: string;
  farm: string;
  batchCode: string;
  ageDays: number;
  sex: string;
  birds: number;
  avgWeightKg: number;
  isExternalContract: boolean;
  note: string;
}

export interface ExtractedLiveCatchItem {
  chickenType: string;
  birds: number;
  avgWeightKg: number;
  farm: string;
  sex: string;
  customer: string;
  note: string;
}

export interface QueueExtractionResult {
  dateLabel: string;
  summary: string;
  trucks: ExtractedQueueTruckItem[];
  liveCatch: ExtractedLiveCatchItem[];
}

export interface AnalyzeDocumentPayload {
  mode: 'production' | 'quote' | 'surplus' | 'trucks' | 'planning' | 'queue';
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

function buildInteractionInput(payload: AnalyzeDocumentPayload, promptText: string) {
  const input: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: string; data: string }
  > = [];

  if (payload.base64Data && payload.mimeType) {
    const rawMime = String(payload.mimeType).trim().toLowerCase();
    const cleanMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (ALLOWED_INLINE_MIMES.has(rawMime) && payload.base64Data.length <= 14_000_000) {
      if (cleanMime === 'application/pdf') {
        input.push({ type: 'document', mime_type: cleanMime, data: payload.base64Data });
      } else {
        input.push({ type: 'image', mime_type: cleanMime, data: payload.base64Data });
      }
    }
  }

  let combinedText = promptText;
  if (payload.fileName) {
    combinedText += `\n\nชื่อไฟล์ที่แนบ: ${String(payload.fileName).slice(0, 120)}`;
  }
  if (payload.textContent && payload.textContent.trim()) {
    combinedText += `\n\nเนื้อหาจากไฟล์/ข้อความ:\n${String(payload.textContent).slice(0, 45000)}`;
  }

  input.push({ type: 'text', text: combinedText });
  return input;
}

export async function analyzeDocumentWithGemini(
  payload: AnalyzeDocumentPayload
): Promise<
  | ProductionExtractionResult
  | QuoteExtractionResult
  | SurplusExtractionResult
  | TruckExtractionResult
  | PlanningExtractionResult
  | QueueExtractionResult
> {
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

  if (payload.mode === 'trucks') {
    const truckPrompt = [
      'กรุณาอ่านข้อความแชท LINE (เช่น กลุ่ม S & F ยอดไก่เชือด) หรือรูปภาพใบชั่ง/หน้าจอแชท และสกัดรายการรถไก่เป็นทุกคันที่ปรากฏ',
      'ตัวอย่างรูปแบบข้อความที่พบจริง:',
      '  เชือดไก่ชำแหละ 22/12/69',
      '  กะ A คันที่ 7 (10 ล้อ)',
      '  ฟาร์ม ฐิติรัตน์',
      '  จำนวน 3,596 ตัว',
      '  449 กล่อง',
      '  น้ำหนัก 2.65',
      '  ทีมจับ เหว่า ค่ะ',
      'กติกาการแปลง:',
      '- chickenType: เลือกหนึ่งใน "ไก่ชำแหละ", "ไก่ตอน", "ไก่ย่าง", "ไก่ย่างอินลุน"',
      '- shift: "A" หรือ "B" (หากไม่ระบุให้ใช้ "A")',
      '- truckNo: หมายเลขคัน เช่น "7", "8", "9" หรือทะเบียนรถ',
      '- truckType: เช่น "10 ล้อ", "6 ล้อ" ถ้าไม่มีใส่ ""',
      '- farm: ชื่อฟาร์ม เช่น "ฟาร์ม ฐิติรัตน์"',
      '- birds: จำนวนตัวไก่ (ตัว)',
      '- boxes: จำนวนกล่อง/สุ่ม (ถ้าไม่มีใส่ 0)',
      '- avgWeightKg: น้ำหนักเฉลี่ยต่อตัว (กก./ตัว เช่น 2.65) หากระบุเป็นน้ำหนักรวม (เช่น 9,529 กก.) ให้หารด้วยจำนวนตัวเพื่อหาน้ำหนักเฉลี่ย',
      '- totalWeightKg: จำนวนตัว × น้ำหนักเฉลี่ย หรือน้ำหนักรวมตามเอกสาร (กก.)',
      '- catchingTeam: ชื่อทีมจับ เช่น "เหว่า"',
      '- dateLabel: วันที่ในข้อความ เช่น "22/12/69"',
      '- note: หมายเหตุอื่น ๆ ถ้ามี',
      '- ห้ามเดาตัวเลขที่ไม่มีในข้อความ/รูปภาพ และต้องสกัดทุกคันที่พบให้ครบ',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: buildInteractionInput(payload, truckPrompt),
      system_instruction:
        'คุณเป็นผู้ช่วยฝ่ายขายโรงงานไก่สด SIAM FEED & FOOD อ่านข้อความและภาพแชท LINE กลุ่มแจ้งยอดรถไก่เชือดภาษาไทย สกัดเป็น JSON อย่างแม่นยำครบทุกคัน',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: 'สรุปสั้น ๆ ว่าอ่านได้กี่คัน รวมกี่ตัว กี่กก.' },
            trucks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  chickenType: { type: 'string' },
                  dateLabel: { type: 'string' },
                  shift: { type: 'string' },
                  truckNo: { type: 'string' },
                  truckType: { type: 'string' },
                  farm: { type: 'string' },
                  birds: { type: 'integer' },
                  boxes: { type: 'integer' },
                  avgWeightKg: { type: 'number' },
                  totalWeightKg: { type: 'number' },
                  catchingTeam: { type: 'string' },
                  note: { type: 'string' },
                },
                required: [
                  'chickenType',
                  'dateLabel',
                  'shift',
                  'truckNo',
                  'truckType',
                  'farm',
                  'birds',
                  'boxes',
                  'avgWeightKg',
                  'totalWeightKg',
                  'catchingTeam',
                  'note',
                ],
              },
            },
          },
          required: ['summary', 'trucks'],
        },
      },
    });

    const parsed = safeParseGeminiJson<Partial<TruckExtractionResult>>(interaction.output_text);
    const normalizeType = (raw: unknown): ExtractedTruckItem['chickenType'] => {
      const s = String(raw || '').trim();
      if (s.includes('อินลุน')) return 'ไก่ย่างอินลุน';
      if (s.includes('ย่าง')) return 'ไก่ย่าง';
      if (s.includes('ตอน')) return 'ไก่ตอน';
      return 'ไก่ชำแหละ';
    };

    const trucks: ExtractedTruckItem[] = Array.isArray(parsed.trucks)
      ? parsed.trucks
          .slice(0, 80)
          .map((t) => {
            const birds = Math.max(0, Math.round(Number(t.birds) || 0));
            let avg = Math.max(0, Number(t.avgWeightKg) || 0);
            let total = Math.max(0, Number(t.totalWeightKg) || 0);
            if (avg > 15 && birds > 0) {
              // Model accidentally put total weight into avgWeightKg
              total = avg;
              avg = Math.round((total / birds) * 100) / 100;
            } else if (avg > 0 && birds > 0 && total <= 0) {
              total = Math.round(birds * avg * 100) / 100;
            } else if (total > 0 && birds > 0 && avg <= 0) {
              avg = Math.round((total / birds) * 100) / 100;
            }
            return {
              chickenType: normalizeType(t.chickenType),
              dateLabel: String(t.dateLabel || '').trim().slice(0, 30),
              shift: String(t.shift || '').toUpperCase().includes('B') ? ('B' as const) : ('A' as const),
              truckNo: String(t.truckNo || '').trim().slice(0, 40),
              truckType: String(t.truckType || '').trim().slice(0, 30),
              farm: String(t.farm || '').trim().slice(0, 80),
              birds,
              boxes: Math.max(0, Math.round(Number(t.boxes) || 0)),
              avgWeightKg: Math.round(avg * 100) / 100,
              totalWeightKg: Math.round(total * 100) / 100,
              catchingTeam: String(t.catchingTeam || '').trim().slice(0, 50),
              note: String(t.note || '').trim().slice(0, 120),
            };
          })
          .filter((t) => t.birds > 0 || t.totalWeightKg > 0)
      : [];

    const totalBirds = trucks.reduce((s, t) => s + t.birds, 0);
    const totalKg = Math.round(trucks.reduce((s, t) => s + t.totalWeightKg, 0) * 100) / 100;
    return {
      summary: String(
        parsed.summary || `อ่านพบรถไก่จริง ${trucks.length} คัน (รวม ${totalBirds.toLocaleString()} ตัว · ${totalKg.toLocaleString()} กก.)`
      ).slice(0, 300),
      trucks,
    };
  }

  if (payload.mode === 'planning') {
    const planPrompt = [
      'กรุณาอ่านไฟล์ Excel/CSV/รูปภาพแผนการผลิตไก่เป็นจากฝ่าย Planning และสกัดข้อมูลรายวัน/รายกะ (กะ B และกะ A)',
      `สัปดาห์อ้างอิง: ${String(payload.weekStartDate || '').slice(0, 30)}`,
      'สกัดรายการที่อยู่ในตารางจริง (ถ้าไม่มีข้อมูลในช่องใดให้ใส่ 0):',
      '- dateLabel: วันที่ในหัวตาราง เช่น "21/12/2026" หรือ "22/12"',
      '- dayIndex: 0=อาทิตย์, 1=จันทร์, 2=อังคาร, 3=พุธ, 4=พฤหัส, 5=ศุกร์, 6=เสาร์',
      '- shift: "B" หรือ "A"',
      '- broilerBirds, broilerAvgKg, gradeCKg (น้ำหนักไก่ C)',
      '- caponBirds, caponAvgKg, caponWholeSaleBirds (ประมาณการขายไก่ตอนเป็นตัว)',
      '- roastBirds, roastAvgKg, roastWholeSaleBirds (ประมาณการขายไก่ย่างเป็นตัว)',
      '- inloonBirds, inloonAvgKg, inloonWholeSaleBirds (ประมาณการขายไก่ย่างอินลุนเป็นตัว)',
      '- usageBB, usageBIL, usageFL, usageWing, usageFrame (โครง), usageOffal (เครื่องใน), usageFeet (ขาซี) จากแถว Usage Meat / ยอดสั่งศูนย์ (ถ้ามี)',
      '- สำคัญมาก! อ่านโซนด้านล่าง "Plan ขาย / Remaining Meat ไก่ชำแหละ" (ยอดที่หักศูนย์กระจายสินค้าแล้วพร้อมขาย): remBB, remBIL, remFL, remWing, remFrame (โครง), remOffal (เครื่องใน), remFeet (ขาซี)',
      '- ห้ามเดาตัวเลขที่ไม่มีในเอกสาร',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: buildInteractionInput(payload, planPrompt),
      system_instruction:
        'คุณเป็นผู้ช่วยฝ่าย Planning โรงงานไก่สด SIAM FEED & FOOD อ่านไฟล์ตาราง Excel แผนเชือดไก่เป็นและยอดสั่งศูนย์ (Usage Meat) สกัดเป็น JSON ที่แม่นยำ',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            days: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  dateLabel: { type: 'string' },
                  dayIndex: { type: 'integer' },
                  shift: { type: 'string' },
                  broilerBirds: { type: 'number' },
                  broilerAvgKg: { type: 'number' },
                  gradeCKg: { type: 'number' },
                  caponBirds: { type: 'number' },
                  caponAvgKg: { type: 'number' },
                  caponWholeSaleBirds: { type: 'number' },
                  roastBirds: { type: 'number' },
                  roastAvgKg: { type: 'number' },
                  roastWholeSaleBirds: { type: 'number' },
                  inloonBirds: { type: 'number' },
                  inloonAvgKg: { type: 'number' },
                  inloonWholeSaleBirds: { type: 'number' },
                  usageBB: { type: 'number' },
                  usageBIL: { type: 'number' },
                  usageFL: { type: 'number' },
                  usageWing: { type: 'number' },
                  usageFrame: { type: 'number' },
                  usageOffal: { type: 'number' },
                  usageFeet: { type: 'number' },
                  remBB: { type: 'number' },
                  remBIL: { type: 'number' },
                  remFL: { type: 'number' },
                  remWing: { type: 'number' },
                  remFrame: { type: 'number' },
                  remOffal: { type: 'number' },
                  remFeet: { type: 'number' },
                },
                required: ['dateLabel', 'dayIndex', 'shift'],
              },
            },
          },
          required: ['summary', 'days'],
        },
      },
    });

    const parsed = safeParseGeminiJson<Partial<PlanningExtractionResult>>(interaction.output_text);
    const num = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
    };
    const days: ExtractedPlanningDay[] = Array.isArray(parsed.days)
      ? parsed.days.slice(0, 20).map((d) => ({
          dateLabel: String(d.dateLabel || '').trim().slice(0, 30),
          dayIndex: ((Math.round(Number(d.dayIndex) || 0) % 7) + 7) % 7,
          shift: String(d.shift || '').toUpperCase().includes('B') ? 'B' : 'A',
          broilerBirds: Math.round(num(d.broilerBirds)),
          broilerAvgKg: num(d.broilerAvgKg),
          gradeCKg: num(d.gradeCKg),
          caponBirds: Math.round(num(d.caponBirds)),
          caponAvgKg: num(d.caponAvgKg),
          caponWholeSaleBirds: Math.round(num(d.caponWholeSaleBirds)),
          roastBirds: Math.round(num(d.roastBirds)),
          roastAvgKg: num(d.roastAvgKg),
          roastWholeSaleBirds: Math.round(num(d.roastWholeSaleBirds)),
          inloonBirds: Math.round(num(d.inloonBirds)),
          inloonAvgKg: num(d.inloonAvgKg),
          inloonWholeSaleBirds: Math.round(num(d.inloonWholeSaleBirds)),
          usageBB: num(d.usageBB),
          usageBIL: num(d.usageBIL),
          usageFL: num(d.usageFL),
          usageWing: num(d.usageWing),
          usageFrame: num(d.usageFrame),
          usageOffal: num(d.usageOffal),
          usageFeet: num(d.usageFeet),
          remBB: num(d.remBB),
          remBIL: num(d.remBIL),
          remFL: num(d.remFL),
          remWing: num(d.remWing),
          remFrame: num(d.remFrame),
          remOffal: num(d.remOffal),
          remFeet: num(d.remFeet),
        }))
      : [];

    return {
      summary: String(parsed.summary || `อ่านแผน Planning ได้ ${days.length} กะ`).slice(0, 300),
      days,
    };
  }

  if (payload.mode === 'queue') {
    const queuePrompt = [
      'กรุณาอ่านรูปภาพหรือไฟล์ตาราง "คิวไก่เข้าเชือด" และตาราง "จับไก่ขน" (ถ้ามีด้านขวา) แล้วสกัดข้อมูลเป็น JSON ให้ครบทุกแถว',
      'รายละเอียดคอลัมน์ในตารางคิวไก่เข้าเชือด:',
      '- dateLabel: วันที่ในตาราง เช่น "22/12/26"',
      '- shift: "A" หรือ "B" (สังเกตแถวที่อยู่ใต้กลุ่ม กะ A หรือ กะ B ให้แม่นยำ แม้เซลล์จะ Merge ไว้)',
      '- queueTime, weighTime, slaughterTime: เวลาคิว / เวลาชั่ง / เวลาเชือด เช่น "4:40"',
      '- truckPlate: ทะเบียนรถ เช่น "72-6951 สบ"',
      '- truckType: เช่น "10 ล้อ", "6 ล้อ"',
      '- chickenType: แปลงเป็น 1 ใน 4 ค่านี้เท่านั้น: "ไก่ชำแหละ", "ไก่ตอน" (รวมไก่ตอนนำโชค/พรีเมียม), "ไก่ย่าง" (รวมไก่ย่าง K), "ไก่ย่างอินลุน"',
      '- lotNo: เลข Lot การผลิต เช่น "26356 01"',
      '- farm: ชื่อฟาร์ม (เช่น "เบทาโกร", "ธนชัย ราตรี (ฐิติรัตน์ฟาร์ม)")',
      '- batchCode: รุ่น เช่น "3/69-4"',
      '- ageDays: อายุเป็นตัวเลขวัน (ไม่มีใส่ 0)',
      '- sex: เพศ เช่น "คละ", "ม", "ผ"',
      '- birds: จำนวนตัวไก่ (ไม่เอาแถวรวมทั้งหมด)',
      '- avgWeightKg: น.น.ไก่เป็นเฉลี่ยต่อตัว (กก. เช่น 3.09, 2.76, 0.946)',
      '- isExternalContract: true ถ้าเป็นแถวรับจ้างเชือดภายนอก เช่น ชื่อฟาร์ม "เบทาโกร" (แถวสีเหลืองที่ไม่มี Lot การผลิต), นอกนั้น false',
      '- note: หมายเหตุ เช่น "ขาสั่น 30%"',
      'ตาราง "จับไก่ขน" ด้านขวา (ถ้ามี):',
      '- chickenType (เช่น "ไก่เนื้อ"), birds, avgWeightKg, farm, sex, customer (เช่น "เฮียไพบูลย์"), note',
      '- ห้ามเดาตัวเลขและห้ามนับแถว "รวมทั้งหมด" หรือ "พักเบรค" เป็นรายการรถ',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: buildInteractionInput(payload, queuePrompt),
      system_instruction:
        'คุณเป็นผู้ช่วยฝ่ายผลิตและฝ่ายขายโรงงานไก่สด SIAM FEED & FOOD อ่านตารางคิวไก่เข้าเชือดและจับไก่ขนภาษาไทยอย่างแม่นยำครบทุกคัน โดยไม่พลาดการอ่านเซลล์ Merge',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            dateLabel: { type: 'string' },
            summary: { type: 'string' },
            trucks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  shift: { type: 'string' },
                  chickenType: { type: 'string' },
                  queueTime: { type: 'string' },
                  weighTime: { type: 'string' },
                  slaughterTime: { type: 'string' },
                  truckPlate: { type: 'string' },
                  truckType: { type: 'string' },
                  lotNo: { type: 'string' },
                  farm: { type: 'string' },
                  batchCode: { type: 'string' },
                  ageDays: { type: 'integer' },
                  sex: { type: 'string' },
                  birds: { type: 'integer' },
                  avgWeightKg: { type: 'number' },
                  isExternalContract: { type: 'boolean' },
                  note: { type: 'string' },
                },
                required: [
                  'shift',
                  'chickenType',
                  'queueTime',
                  'weighTime',
                  'slaughterTime',
                  'truckPlate',
                  'truckType',
                  'lotNo',
                  'farm',
                  'batchCode',
                  'ageDays',
                  'sex',
                  'birds',
                  'avgWeightKg',
                  'isExternalContract',
                  'note',
                ],
              },
            },
            liveCatch: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  chickenType: { type: 'string' },
                  birds: { type: 'integer' },
                  avgWeightKg: { type: 'number' },
                  farm: { type: 'string' },
                  sex: { type: 'string' },
                  customer: { type: 'string' },
                  note: { type: 'string' },
                },
                required: ['chickenType', 'birds', 'avgWeightKg', 'farm', 'sex', 'customer', 'note'],
              },
            },
          },
          required: ['dateLabel', 'summary', 'trucks', 'liveCatch'],
        },
      },
    });

    const parsed = safeParseGeminiJson<Partial<QueueExtractionResult>>(interaction.output_text);
    const normalizeType = (raw: unknown): ExtractedQueueTruckItem['chickenType'] => {
      const s = String(raw || '').trim();
      if (s.includes('อินลุน')) return 'ไก่ย่างอินลุน';
      if (s.includes('ย่าง')) return 'ไก่ย่าง';
      if (s.includes('ตอน')) return 'ไก่ตอน';
      return 'ไก่ชำแหละ';
    };

    const trucks: ExtractedQueueTruckItem[] = Array.isArray(parsed.trucks)
      ? parsed.trucks
          .slice(0, 80)
          .map((t) => ({
            shift: String(t.shift || '').toUpperCase().includes('B') ? ('B' as const) : ('A' as const),
            chickenType: normalizeType(t.chickenType),
            queueTime: String(t.queueTime || '').trim().slice(0, 16),
            weighTime: String(t.weighTime || '').trim().slice(0, 16),
            slaughterTime: String(t.slaughterTime || '').trim().slice(0, 16),
            truckPlate: String(t.truckPlate || '').trim().slice(0, 40),
            truckType: String(t.truckType || '').trim().slice(0, 30),
            lotNo: String(t.lotNo || '').trim().slice(0, 30),
            farm: String(t.farm || '').trim().slice(0, 80),
            batchCode: String(t.batchCode || '').trim().slice(0, 30),
            ageDays: Math.max(0, Math.round(Number(t.ageDays) || 0)),
            sex: String(t.sex || '').trim().slice(0, 16),
            birds: Math.max(0, Math.round(Number(t.birds) || 0)),
            avgWeightKg: Math.max(0, Math.round((Number(t.avgWeightKg) || 0) * 1000) / 1000),
            isExternalContract: Boolean(t.isExternalContract),
            note: String(t.note || '').trim().slice(0, 120),
          }))
          .filter((t) => t.birds > 0)
      : [];

    const liveCatch: ExtractedLiveCatchItem[] = Array.isArray(parsed.liveCatch)
      ? parsed.liveCatch
          .slice(0, 40)
          .map((c) => ({
            chickenType: String(c.chickenType || 'ไก่เนื้อ').trim().slice(0, 40),
            birds: Math.max(0, Math.round(Number(c.birds) || 0)),
            avgWeightKg: Math.max(0, Math.round((Number(c.avgWeightKg) || 0) * 1000) / 1000),
            farm: String(c.farm || '').trim().slice(0, 100),
            sex: String(c.sex || '').trim().slice(0, 16),
            customer: String(c.customer || '').trim().slice(0, 60),
            note: String(c.note || '').trim().slice(0, 120),
          }))
          .filter((c) => c.birds > 0)
      : [];

    const totalBirds = trucks.reduce((s, t) => s + t.birds, 0);
    return {
      dateLabel: String(parsed.dateLabel || '').trim().slice(0, 30),
      summary: String(
        parsed.summary ||
          `อ่านตารางคิวไก่ได้ ${trucks.length} คัน (${totalBirds.toLocaleString()} ตัว)${liveCatch.length > 0 ? ` และจับไก่ขน ${liveCatch.length} รายการ` : ''}`
      ).slice(0, 300),
      trucks,
      liveCatch,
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
