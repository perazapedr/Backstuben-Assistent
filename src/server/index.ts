import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  clearLocalApiKey,
  extractOrderPatchFromVoiceTurn,
  generateOfferAccompanyingText,
  getApiKeyStatus,
  getChatCandidateModels,
  getServerApiKey,
  runStructuredAiChat,
  saveLocalApiKey
} from './aiService.js';
import { attachLiveWebSocketProxy, getLiveCandidateModels } from './liveProxy.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant', 'system']),
        text: z.string()
      })
    )
    .default([]),
  captureMode: z.enum(['free', 'interview']),
  didacticMode: z.enum(['assist', 'learn']),
  helpLevel: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  orderSummary: z.string(),
  catalogSummary: z.string(),
  calculationSummary: z.string(),
  missingFields: z.array(z.string()).default([])
});

const OfferTextRequestSchema = z.object({
  orderTitle: z.string(),
  customerName: z.string().nullable(),
  dueDate: z.string().nullable(),
  dueTime: z.string().nullable(),
  fulfillment: z.enum(['pickup', 'delivery']).nullable(),
  positionsSummary: z.string()
});

const VoiceExtractRequestSchema = z.object({
  userTranscript: z.string().max(4000).default(''),
  assistantTranscript: z.string().max(4000).default(''),
  orderSummary: z.string(),
  catalogSummary: z.string()
});

const ApiKeyRequestSchema = z.object({
  apiKey: z.string().min(10).max(256)
});

app.get('/api/health', (_req, res) => {
  const keyStatus = getApiKeyStatus();
  res.json({
    ok: true,
    aiConfigured: keyStatus.configured,
    demoMode: !keyStatus.configured,
    keyHint: keyStatus.maskedHint,
    chatModels: getChatCandidateModels(),
    liveModels: getLiveCandidateModels()
  });
});

app.post('/api/config/api-key', (req, res) => {
  const parsed = ApiKeyRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Bitte gib einen gültigen API-Key (mindestens 10 Zeichen) ein.'
    });
    return;
  }

  try {
    const { maskedHint } = saveLocalApiKey(parsed.data.apiKey);
    res.json({
      ok: true,
      aiConfigured: true,
      demoMode: false,
      keyHint: maskedHint
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'API-Key konnte nicht lokal gespeichert werden.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/config/api-key', (_req, res) => {
  clearLocalApiKey();
  const keyStatus = getApiKeyStatus();
  res.json({
    ok: true,
    aiConfigured: keyStatus.configured,
    demoMode: !keyStatus.configured,
    keyHint: keyStatus.maskedHint
  });
});

app.post('/api/ai/chat', async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Ungültige Anfrageparameter.',
      details: parsed.error.issues.map((i) => i.message)
    });
    return;
  }

  if (!getServerApiKey()) {
    res.status(503).json({
      error: 'Kein serverseitiger OPENAI_API_KEY konfiguriert (Demomodus aktiv).',
      code: 'NO_API_KEY'
    });
    return;
  }

  try {
    const result = await runStructuredAiChat(parsed.data);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unbekannter KI-Fehler';
    res.status(502).json({ error: msg });
  }
});

app.post('/api/ai/offer-text', async (req, res) => {
  const parsed = OfferTextRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Ungültige Angebotsdaten.' });
    return;
  }

  if (!getServerApiKey()) {
    res.status(503).json({
      error: 'Kein serverseitiger OPENAI_API_KEY konfiguriert (Demomodus aktiv).',
      code: 'NO_API_KEY'
    });
    return;
  }

  try {
    const result = await generateOfferAccompanyingText(parsed.data);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unbekannter KI-Fehler';
    res.status(502).json({ error: msg });
  }
});

app.post('/api/ai/extract', async (req, res) => {
  const parsed = VoiceExtractRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Ungültige Extraktionsdaten.' });
    return;
  }

  if (!getServerApiKey()) {
    res.status(503).json({
      error: 'Kein serverseitiger OPENAI_API_KEY konfiguriert (Demomodus aktiv).',
      code: 'NO_API_KEY'
    });
    return;
  }

  try {
    const result = await extractOrderPatchFromVoiceTurn(parsed.data);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unbekannter Extraktionsfehler';
    res.status(502).json({ error: msg });
  }
});

// Im Produktionsmodus gebautes Frontend ausliefern, falls vorhanden
const distClientPath = path.resolve(__dirname, '../../dist');
if (fs.existsSync(distClientPath)) {
  app.use(express.static(distClientPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distClientPath, 'index.html'));
  });
}

const server = http.createServer(app);
attachLiveWebSocketProxy(server);

const port = Number(process.env.PORT || 3001);
server.listen(port, '127.0.0.1', () => {
  const aiStatus = getServerApiKey() ? 'OpenAI API-Key konfiguriert' : 'Demomodus (kein OPENAI_API_KEY)';
  console.log(`[Backstuben-Assistent] Server läuft auf http://127.0.0.1:${port} (${aiStatus})`);
});
