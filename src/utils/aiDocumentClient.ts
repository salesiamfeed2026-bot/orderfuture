import type {
  ApprovalEvidenceType,
  ApprovalRequestType,
  ChickenType,
  ShiftCode,
  SurplusCondition,
} from '../types';

export interface ProductionExtractionEntry {
  dayIndex: number;
  shift: ShiftCode;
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
  customerContact?: string;
  product: string;
  requestedPrice: number;
  priceItems?: QuoteExtractionItem[];
  expectedQty?: string;
  requestType: ApprovalRequestType;
  dateRange: string;
  reason: string;
  marketSource?: string;
  marketRefPrice?: number;
  marketRefProduct?: string;
  marketRefDate?: string;
  evidenceType?: ApprovalEvidenceType;
  attachmentSummary: string;
}

export interface SurplusExtractionItem {
  product: string;
  remainingKg: number;
  ageDays: number;
  condition: SurplusCondition;
  announcedPrice: number;
  lotCode: string;
  note: string;
}

export interface SurplusExtractionResult {
  summary: string;
  items: SurplusExtractionItem[];
}

export interface ExtractedTruckItem {
  chickenType: ChickenType;
  dateLabel: string;
  shift: ShiftCode;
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
  shift: ShiftCode;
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
  shift: ShiftCode;
  chickenType: ChickenType;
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

export interface PreparedDocumentInput {
  fileName: string;
  mimeType: string;
  base64Data?: string;
  textContent?: string;
  previewDataUrl?: string;
}

const APPROVAL_FILES_KEY = 'siam_poultry_approval_files_v1';

export interface CachedApprovalAttachment {
  name: string;
  mimeType: string;
  dataUrl?: string;
  textSnippet?: string;
}

export function saveLocalApprovalAttachment(
  approvalId: string,
  attachment: CachedApprovalAttachment
): void {
  try {
    const raw = localStorage.getItem(APPROVAL_FILES_KEY);
    const parsed: Record<string, CachedApprovalAttachment> = raw ? JSON.parse(raw) : {};
    const keys = Object.keys(parsed);
    if (keys.length >= 25) {
      delete parsed[keys[0]];
    }
    parsed[approvalId] = {
      name: attachment.name,
      mimeType: attachment.mimeType,
      ...(attachment.dataUrl && attachment.dataUrl.length <= 450_000
        ? { dataUrl: attachment.dataUrl }
        : {}),
      ...(attachment.textSnippet
        ? { textSnippet: attachment.textSnippet.slice(0, 1200) }
        : {}),
    };
    localStorage.setItem(APPROVAL_FILES_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function getLocalApprovalAttachment(approvalId: string): CachedApprovalAttachment | null {
  try {
    const raw = localStorage.getItem(APPROVAL_FILES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, CachedApprovalAttachment>;
    return parsed[approvalId] || null;
  } catch {
    return null;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ที่เลือกได้'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านข้อความจากไฟล์ได้'));
    reader.readAsText(file);
  });
}

function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(reader.result instanceof ArrayBuffer ? reader.result : new ArrayBuffer(0));
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์สเปรดชีตได้'));
    reader.readAsArrayBuffer(file);
  });
}

async function compressImageDataUrl(dataUrl: string): Promise<{ mimeType: string; base64Data: string; previewDataUrl: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1800;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const rawBase64 = dataUrl.split(',')[1] || '';
        resolve({ mimeType: 'image/jpeg', base64Data: rawBase64, previewDataUrl: dataUrl });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outUrl = canvas.toDataURL('image/jpeg', 0.85);
      const base64Data = outUrl.split(',')[1] || '';
      resolve({ mimeType: 'image/jpeg', base64Data, previewDataUrl: outUrl });
    };
    img.onerror = () => {
      const rawBase64 = dataUrl.split(',')[1] || '';
      const mimeMatch = dataUrl.match(/^data:([^;]+);/);
      resolve({
        mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg',
        base64Data: rawBase64,
        previewDataUrl: dataUrl,
      });
    };
    img.src = dataUrl;
  });
}

async function parseAnalyzeResponse<T>(res: Response, fallbackMsg: string): Promise<T> {
  const rawText = await res.text();
  let parsed: (T & { error?: string }) | null = null;
  try {
    parsed = rawText ? (JSON.parse(rawText) as T & { error?: string }) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    if (res.status === 413) {
      throw new Error('ไฟล์มีขนาดใหญ่เกินไป กรุณาครอปภาพหรือลดขนาดไฟล์แล้วลองใหม่');
    }
    throw new Error(parsed?.error || `${fallbackMsg} (HTTP ${res.status})`);
  }
  if (!parsed) {
    throw new Error(fallbackMsg);
  }
  return parsed;
}

export async function listExcelSheetNames(file: File): Promise<string[]> {
  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) return [];
  const buf = await readFileAsArrayBuffer(file);
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(buf, { type: 'array', bookSheets: true });
  return workbook.SheetNames || [];
}

export async function prepareDocumentForAi(
  file: File,
  options?: { preferredSheetName?: string }
): Promise<PreparedDocumentInput> {
  const lowerName = file.name.toLowerCase();
  const mime = file.type || '';

  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    const buf = await readFileAsArrayBuffer(file);
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(buf, { type: 'array' });
    const targetNames =
      options?.preferredSheetName && workbook.SheetNames.includes(options.preferredSheetName)
        ? [options.preferredSheetName]
        : workbook.SheetNames.slice(0, 5);
    const sheetsText = targetNames
      .map((sheetName) => {
        const sheet = workbook.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
        return `[ชีท: ${sheetName}]\n${csv}`;
      })
      .join('\n\n');
    return {
      fileName: file.name,
      mimeType: 'text/csv',
      textContent: sheetsText,
    };
  }

  if (
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.txt') ||
    mime.startsWith('text/')
  ) {
    const textContent = await readFileAsText(file);
    return {
      fileName: file.name,
      mimeType: mime || 'text/plain',
      textContent,
    };
  }

  if (mime.startsWith('image/') || /\.(png|jpe?g|jfif|webp|gif|heic|bmp|avif|tiff?)$/i.test(lowerName)) {
    const rawDataUrl = await readFileAsDataUrl(file);
    const compressed = await compressImageDataUrl(rawDataUrl);
    return {
      fileName: file.name,
      mimeType: compressed.mimeType,
      base64Data: compressed.base64Data,
      previewDataUrl: compressed.previewDataUrl,
    };
  }

  if (mime === 'application/pdf' || lowerName.endsWith('.pdf')) {
    if (file.size > 9 * 1024 * 1024) {
      throw new Error('ไฟล์ PDF ใหญ่เกิน 9 MB กรุณาย่อไฟล์หรือจับภาพหน้าจอส่งแทน');
    }
    const dataUrl = await readFileAsDataUrl(file);
    const base64Data = dataUrl.split(',')[1] || '';
    return {
      fileName: file.name,
      mimeType: 'application/pdf',
      base64Data,
      previewDataUrl: dataUrl,
    };
  }

  throw new Error('รองรับไฟล์ รูปภาพ, PDF, Excel (.xlsx/.xls), CSV และ TXT');
}

export async function analyzeProductionDocument(params: {
  products: string[];
  weekStartDate: string;
  file?: File | null;
  pastedText?: string;
}): Promise<{ result: ProductionExtractionResult; prepared: PreparedDocumentInput | null }> {
  const prepared = params.file ? await prepareDocumentForAi(params.file) : null;
  const combinedText = [prepared?.textContent, params.pastedText?.trim()]
    .filter(Boolean)
    .join('\n\n');

  if (!prepared?.base64Data && !combinedText) {
    throw new Error('กรุณาเลือกไฟล์ รูปภาพ หรือวางข้อความตารางผลิตก่อนให้ AI อ่าน');
  }

  const res = await fetch('/api/ai/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'production',
      products: params.products,
      weekStartDate: params.weekStartDate,
      fileName: prepared?.fileName,
      mimeType: prepared?.mimeType,
      base64Data: prepared?.base64Data,
      textContent: combinedText || undefined,
    }),
  });

  const data = await parseAnalyzeResponse<ProductionExtractionResult>(
    res,
    'AI ไม่สามารถอ่านเอกสารผลิตได้'
  );
  return { result: data, prepared };
}

export async function analyzeQuoteDocument(params: {
  products: string[];
  announcedPrices: Record<string, number>;
  file?: File | null;
  pastedText?: string;
}): Promise<{ result: QuoteExtractionResult; prepared: PreparedDocumentInput | null }> {
  const prepared = params.file ? await prepareDocumentForAi(params.file) : null;
  const combinedText = [prepared?.textContent, params.pastedText?.trim()]
    .filter(Boolean)
    .join('\n\n');

  if (!prepared?.base64Data && !combinedText) {
    throw new Error('กรุณาแนบไฟล์ใบเสนอราคา รูปแชท หรือใส่ข้อความก่อนให้ AI อ่าน');
  }

  const res = await fetch('/api/ai/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'quote',
      products: params.products,
      announcedPrices: params.announcedPrices,
      fileName: prepared?.fileName,
      mimeType: prepared?.mimeType,
      base64Data: prepared?.base64Data,
      textContent: combinedText || undefined,
    }),
  });

  const data = await parseAnalyzeResponse<QuoteExtractionResult>(
    res,
    'AI ไม่สามารถอ่านไฟล์ขอราคาได้'
  );
  return { result: data, prepared };
}

export async function analyzeSurplusDocument(params: {
  products: string[];
  announcedPrices: Record<string, number>;
  file?: File | null;
  pastedText?: string;
}): Promise<{ result: SurplusExtractionResult; prepared: PreparedDocumentInput | null }> {
  const prepared = params.file ? await prepareDocumentForAi(params.file) : null;
  const combinedText = [prepared?.textContent, params.pastedText?.trim()]
    .filter(Boolean)
    .join('\n\n');

  if (!prepared?.base64Data && !combinedText) {
    throw new Error('กรุณาเลือกรูปภาพ ไฟล์ หรือวางข้อความรายการของเหลือก่อนให้ AI อ่าน');
  }

  const res = await fetch('/api/ai/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'surplus',
      products: params.products,
      announcedPrices: params.announcedPrices,
      fileName: prepared?.fileName,
      mimeType: prepared?.mimeType,
      base64Data: prepared?.base64Data,
      textContent: combinedText || undefined,
    }),
  });

  const data = await parseAnalyzeResponse<SurplusExtractionResult>(
    res,
    'AI ไม่สามารถอ่านรูปของเหลือได้'
  );
  return { result: data, prepared };
}

export async function analyzeTruckLineMessages(params: {
  file?: File | null;
  pastedText?: string;
}): Promise<{ result: TruckExtractionResult; prepared: PreparedDocumentInput | null }> {
  const prepared = params.file ? await prepareDocumentForAi(params.file) : null;
  const combinedText = [prepared?.textContent, params.pastedText?.trim()]
    .filter(Boolean)
    .join('\n\n');

  if (!prepared?.base64Data && !combinedText) {
    throw new Error('กรุณาวางข้อความแชท LINE หรือแนบรูปภาพหน้าจอยอดรถไก่ก่อนให้ AI อ่าน');
  }

  const res = await fetch('/api/ai/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'trucks',
      fileName: prepared?.fileName,
      mimeType: prepared?.mimeType,
      base64Data: prepared?.base64Data,
      textContent: combinedText || undefined,
    }),
  });

  const data = await parseAnalyzeResponse<TruckExtractionResult>(
    res,
    'AI ไม่สามารถอ่านข้อมูลรถไก่จากข้อความ/รูปภาพได้'
  );
  return { result: data, prepared };
}

export async function analyzePlanningDocument(params: {
  weekStartDate: string;
  file?: File | null;
  pastedText?: string;
  preferredSheetName?: string;
}): Promise<{ result: PlanningExtractionResult; prepared: PreparedDocumentInput | null }> {
  const prepared = params.file
    ? await prepareDocumentForAi(params.file, { preferredSheetName: params.preferredSheetName })
    : null;
  const combinedText = [prepared?.textContent, params.pastedText?.trim()]
    .filter(Boolean)
    .join('\n\n');

  if (!prepared?.base64Data && !combinedText) {
    throw new Error('กรุณาแนบไฟล์ Excel/รูปภาพ Planning หรือวางข้อความตารางก่อนให้ AI อ่าน');
  }

  const res = await fetch('/api/ai/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'planning',
      weekStartDate: params.weekStartDate,
      fileName: prepared?.fileName,
      mimeType: prepared?.mimeType,
      base64Data: prepared?.base64Data,
      textContent: combinedText || undefined,
    }),
  });

  const data = await parseAnalyzeResponse<PlanningExtractionResult>(
    res,
    'AI ไม่สามารถอ่านไฟล์ Planning ได้'
  );
  return { result: data, prepared };
}

export async function analyzeQueueSheet(params: {
  file?: File | null;
  pastedText?: string;
}): Promise<{ result: QueueExtractionResult; prepared: PreparedDocumentInput | null }> {
  const prepared = params.file ? await prepareDocumentForAi(params.file) : null;
  const combinedText = [prepared?.textContent, params.pastedText?.trim()]
    .filter(Boolean)
    .join('\n\n');

  if (!prepared?.base64Data && !combinedText) {
    throw new Error('กรุณาแนบรูปภาพหรือไฟล์ Excel คิวไก่เข้าเชือดก่อนให้ AI อ่าน');
  }

  const res = await fetch('/api/ai/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'queue',
      fileName: prepared?.fileName,
      mimeType: prepared?.mimeType,
      base64Data: prepared?.base64Data,
      textContent: combinedText || undefined,
    }),
  });

  const data = await parseAnalyzeResponse<QueueExtractionResult>(
    res,
    'AI ไม่สามารถอ่านตารางคิวไก่เข้าเชือดได้'
  );
  return { result: data, prepared };
}

