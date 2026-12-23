import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { analyzeDocumentWithGemini, type AnalyzeDocumentPayload } from './server/geminiAnalyzer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.post('/api/ai/analyze', async (req, res) => {
    try {
      const body = req.body as AnalyzeDocumentPayload;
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
      res.json(result);
    } catch (err) {
      console.error('Gemini API analyze error:', err);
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
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
