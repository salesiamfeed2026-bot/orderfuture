import { analyzeDocumentWithGemini, type AnalyzeDocumentPayload } from '../../server/geminiAnalyzer.js';

interface VercelReq {
  method?: string;
  body?: unknown;
}

interface VercelRes {
  status: (code: number) => { json: (data: unknown) => void };
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as AnalyzeDocumentPayload;
    if (
      !body ||
      (body.mode !== 'production' &&
        body.mode !== 'quote' &&
        body.mode !== 'surplus' &&
        body.mode !== 'trucks' &&
        body.mode !== 'planning' &&
        body.mode !== 'queue')
    ) {
      res.status(400).json({ error: 'Invalid analyze mode' });
      return;
    }
    if (!body.base64Data && (!body.textContent || !body.textContent.trim())) {
      res.status(400).json({ error: 'กรุณาแนบไฟล์ รูปภาพ หรือข้อความก่อนวิเคราะห์' });
      return;
    }
    const result = await analyzeDocumentWithGemini(body);
    res.status(200).json(result);
  } catch (err) {
    console.error('Vercel Gemini API analyze error:', err);
    const rawMsg = err instanceof Error ? err.message : 'ไม่สามารถวิเคราะห์เอกสารได้';
    const status =
      rawMsg.includes('GEMINI_API_KEY')
        ? 500
        : rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429') || /rate limit/i.test(rawMsg)
          ? 429
          : rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('API_KEY_INVALID')
            ? 403
            : 500;
    const clientMsg =
      status === 429
        ? 'โควตาอ่านรูป AI เต็มชั่วคราว กรุณารอสักครู่แล้วลองใหม่ หรือตรวจสอบคีย์ที่ Settings > Secrets'
        : status === 403
          ? 'คีย์ Gemini API ใช้งานไม่ได้ กรุณาตรวจสอบที่ Settings > Secrets'
          : rawMsg;
    res.status(status).json({ error: clientMsg });
  }
}
