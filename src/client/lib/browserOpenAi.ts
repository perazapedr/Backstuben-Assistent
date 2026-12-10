import { EXTRACTION_JSON_CONTRACT, sanitizeRawExtractionPatch } from '@shared/extractionSanitizer';
import { buildSystemPrompt } from '@shared/prompts';
import { OrderExtractionPatchSchema, type OrderExtractionPatch } from '@shared/schemas';
import type { CaptureMode, DidacticMode, HelpLevel } from '@shared/types';

export const BROWSER_API_KEY_STORAGE = 'backstuben_openai_api_key_v1';
export const BROWSER_CHAT_MODELS = ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini'];
export const BROWSER_LIVE_MODELS = ['gpt-realtime', 'gpt-realtime-mini', 'gpt-4o-mini-realtime-preview'];

export function maskBrowserApiKey(key: string): string | null {
  const clean = key.trim();
  if (!clean) return null;
  if (clean.length <= 8) return '••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

export function getBrowserApiKey(): string {
  try {
    return (localStorage.getItem(BROWSER_API_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function saveBrowserApiKey(rawKey: string): { maskedHint: string | null } {
  const clean = rawKey.trim();
  if (!clean || /[\r\n]/.test(clean) || clean.length < 10) {
    throw new Error('Ungültiger API-Key (mindestens 10 Zeichen, keine Zeilenumbrüche).');
  }
  localStorage.setItem(BROWSER_API_KEY_STORAGE, clean);
  return { maskedHint: maskBrowserApiKey(clean) };
}

export function clearBrowserApiKey(): void {
  try {
    localStorage.removeItem(BROWSER_API_KEY_STORAGE);
  } catch {
    // Ignorieren
  }
}

interface ChatMessagePayload {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function callBrowserOpenAiJson(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  messages: ChatMessagePayload[];
  temperature: number;
  maxCompletionTokens: number;
  timeoutMs: number;
}): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`
      },
      body: JSON.stringify({
        model: params.model,
        temperature: params.temperature,
        max_completion_tokens: params.maxCompletionTokens,
        messages: [
          { role: 'system', content: params.systemInstruction },
          ...params.messages
        ],
        response_format: { type: 'json_object' }
      }),
      signal: controller.signal
    });

    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      choices?: Array<{ message?: { content?: string | null } }>;
    };

    if (!res.ok) {
      const apiMsg = data.error?.message || `HTTP ${res.status}`;
      const err = new Error(apiMsg) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }

    const raw = data.choices?.[0]?.message?.content?.trim();
    if (!raw) {
      throw new Error('Leere Modellantwort von OpenAI erhalten.');
    }
    return JSON.parse(raw);
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Timeout nach ${params.timeoutMs} ms (OpenAI ${params.model})`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function runBrowserStructuredAiChat(input: {
  message: string;
  history: Array<{ role: 'user' | 'assistant' | 'system'; text: string }>;
  captureMode: CaptureMode;
  didacticMode: DidacticMode;
  helpLevel: HelpLevel;
  orderSummary: string;
  catalogSummary: string;
  calculationSummary: string;
  missingFields: string[];
}): Promise<{ patch: OrderExtractionPatch; modelUsed: string }> {
  const apiKey = getBrowserApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const baseSystem = buildSystemPrompt({
    captureMode: input.captureMode,
    didacticMode: input.didacticMode,
    helpLevel: input.helpLevel,
    isLiveVoice: false,
    orderSummary: input.orderSummary,
    catalogSummary: input.catalogSummary,
    calculationSummary: input.calculationSummary,
    missingFields: input.missingFields
  });
  const systemInstruction = `${baseSystem}\n${EXTRACTION_JSON_CONTRACT}`;

  const historyMessages: ChatMessagePayload[] = input.history
    .slice(-6)
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.text
    }));

  const messages: ChatMessagePayload[] = [
    ...historyMessages,
    { role: 'user', content: input.message }
  ];

  let lastError: unknown = null;
  for (const model of BROWSER_CHAT_MODELS) {
    try {
      const rawParsed = await callBrowserOpenAiJson({
        apiKey,
        model,
        systemInstruction,
        messages,
        temperature: 0.2,
        maxCompletionTokens: 500,
        timeoutMs: 12000
      });
      const sanitized = sanitizeRawExtractionPatch(rawParsed);
      const validated = OrderExtractionPatchSchema.parse(sanitized);
      return { patch: validated, modelUsed: model };
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number }).status;
      const msg = err instanceof Error ? err.message : String(err);
      if (status === 401 || status === 403 || /invalid_api_key|incorrect api key/i.test(msg)) {
        throw new Error('Authentifizierung mit dem OpenAI API-Key fehlgeschlagen.');
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('OpenAI Text-API konnte nicht erreicht werden.');
}

export async function generateBrowserOfferAccompanyingText(params: {
  orderTitle: string;
  customerName: string | null;
  dueDate: string | null;
  dueTime: string | null;
  fulfillment: 'pickup' | 'delivery' | null;
  positionsSummary: string;
}): Promise<{ introText: string; closingText: string; modelUsed: string }> {
  const apiKey = getBrowserApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const prompt = `Formuliere einen professionellen, freundlichen deutschen Begleittext (Anrede-Einleitung und Schlusssatz) für einen unverbindlichen Angebotsentwurf einer Handwerksbäckerei.
Regeln:
- Keine erfundenen Preise, Summen, Rabatte, Lieferzusagen, AGB oder Allergengarantien.
- Keine internen Kalkulationsbegriffe (kein Stundenlohn, keine Marge, keine Gemeinkosten).
- Gib ausschließlich JSON mit "introText" und "closingText" zurück.

Kontext:
Anfrage: ${params.orderTitle}
Kunde: ${params.customerName ?? 'nicht angegeben'}
Termin: ${params.dueDate ?? 'offen'} ${params.dueTime ?? ''}
Übergabe: ${params.fulfillment === 'pickup' ? 'Abholung' : params.fulfillment === 'delivery' ? 'Lieferung' : 'offen'}
Positionen: ${params.positionsSummary}`;

  let lastError: unknown = null;
  for (const model of BROWSER_CHAT_MODELS) {
    try {
      const parsed = (await callBrowserOpenAiJson({
        apiKey,
        model,
        systemInstruction:
          'Du formulierst präzise, freundliche deutsche Angebotstexte für eine Handwerksbäckerei. Antworte ausschließlich als JSON-Objekt mit "introText" und "closingText".',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.4,
        maxCompletionTokens: 350,
        timeoutMs: 12000
      })) as { introText?: unknown; closingText?: unknown };

      if (typeof parsed.introText === 'string' && typeof parsed.closingText === 'string') {
        return {
          introText: parsed.introText.trim(),
          closingText: parsed.closingText.trim(),
          modelUsed: model
        };
      }
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number }).status;
      if (status === 401 || status === 403) {
        throw new Error('Authentifizierung mit dem OpenAI API-Key fehlgeschlagen.');
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Angebotsbegleittext konnte nicht generiert werden.');
}

export async function extractBrowserOrderPatchFromVoiceTurn(input: {
  userTranscript: string;
  assistantTranscript: string;
  orderSummary: string;
  catalogSummary: string;
}): Promise<{ patch: OrderExtractionPatch; modelUsed: string }> {
  const apiKey = getBrowserApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const systemInstruction = `Du bist ein präziser Extraktions-Parser für Bäckerei-Aufträge.
Analysiere den letzten Gesprächsbeitrag aus einem Live-Sprachdialog und liefere ausschließlich die strukturierten Änderungen (JSON) am aktuellen Auftrag.

REGELN:
1. LÖSCHUNGEN: Wenn der Benutzer ein Produkt löschen, entfernen, streichen, rausnehmen oder abbestellen möchte, gib ZWINGEND itemOperations: [{ action: "remove", targetName: "...", productId: "<exakte productId>" }] aus.
2. Übernimm JEDE neue oder geänderte Angabe in orderInfoPatch: Kundenname/Firma (customerName), Datum (dueDate), Uhrzeit ("08:30"), Übergabeart ("pickup" vs "delivery"), Lieferkosten (deliveryCostEur), Sonderwünsche.
3. Nutze für bekannte Produkte exakt die passende productId: normales_broetchen, kaesebroetchen, salamibroetchen, putenwurstbroetchen, belegtes_broetchen, buttercroissant, schokocroissant, laugengebaeck, brot, salat_extra, nudelsalat_portion.
4. Bei Mengenkorrekturen oder neu genannten Gesamtmengen nutze action: "set" (niemals addieren!). Wenn Produkte und Mengen bereits exakt so in AKTUELLER AUFTRAG stehen, musst du sie nicht nochmal überschreiben.
5. Wenn unspezifizierte "belegte Brötchen" nachträglich aufgeteilt werden, nutze action: "split" mit targetName "Belegtes Brötchen (unspezifiziert)".
6. Erfinde NIEMALS Daten, Preise oder Mengen. assistantReply kann kurz "OK" sein.
${EXTRACTION_JSON_CONTRACT}`;

  const promptText = `AKTUELLER AUFTRAG:
${input.orderSummary}

KATALOG:
${input.catalogSummary}

LETZTER DIALOG-TURN:
Benutzer (Sprache): ${input.userTranscript || '(leer)'}
Assistent (Sprache): ${input.assistantTranscript || '(leer)'}`;

  let lastError: unknown = null;
  for (const model of BROWSER_CHAT_MODELS) {
    try {
      const rawParsed = await callBrowserOpenAiJson({
        apiKey,
        model,
        systemInstruction,
        messages: [{ role: 'user', content: promptText }],
        temperature: 0,
        maxCompletionTokens: 400,
        timeoutMs: 8000
      });
      const sanitized = sanitizeRawExtractionPatch(rawParsed);
      const validated = OrderExtractionPatchSchema.parse(sanitized);
      return { patch: validated, modelUsed: model };
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number }).status;
      if (status === 401 || status === 403) {
        throw new Error('Authentifizierung mit dem OpenAI API-Key fehlgeschlagen.');
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Live-Transkript-Extraktion fehlgeschlagen.');
}
