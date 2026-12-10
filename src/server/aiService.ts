import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXTRACTION_JSON_CONTRACT,
  sanitizeRawExtractionPatch
} from '../shared/extractionSanitizer.js';
import { OrderExtractionPatchSchema, type OrderExtractionPatch } from '../shared/schemas.js';
import type { BusinessSettings, CaptureMode, DidacticMode, HelpLevel, OrderState } from '../shared/types.js';
import { buildSystemPrompt } from './prompts.js';

export { sanitizeRawExtractionPatch };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_LOCAL_ENV_PATH = path.resolve(__dirname, '../../.env.local');

let runtimeApiKey: string | null = null;

/**
 * Ausgewogenes Modell-Portfolio für Chat, strukturierte Auftrags-Extraktion und Angebotstexte:
 * - gpt-4.1-mini: stark in Deutsch, Instruktionstreue & JSON-Ausgabe bei moderaten Kosten
 * - gpt-4.1: hochwertiger Fallback bei Modellausfall
 * - gpt-4o-mini: schneller, robuster Ausweich-Fallback
 */
export const DEFAULT_CHAT_MODELS = ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini'];

export function getChatCandidateModels(): string[] {
  const configured = process.env.OPENAI_CHAT_MODEL?.trim();
  const list = configured ? [configured, ...DEFAULT_CHAT_MODELS] : DEFAULT_CHAT_MODELS;
  return Array.from(new Set(list.filter(Boolean)));
}

export function getOpenAiBaseUrl(): string {
  const raw = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim();
  return raw.replace(/\/+$/, '');
}

export function maskApiKey(key: string): string | null {
  const clean = key.trim();
  if (!clean) return null;
  if (clean.length <= 8) return '••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

export function loadLocalApiKey(envPath: string = DEFAULT_LOCAL_ENV_PATH): string {
  try {
    if (!fs.existsSync(envPath)) return '';
    const content = fs.readFileSync(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const match = trimmed.match(/^OPENAI_API_KEY\s*=\s*(.*)$/);
      if (match) {
        let val = match[1].trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        return val.trim();
      }
    }
  } catch {
    // Lesefehler still ignorieren
  }
  return '';
}

export function saveLocalApiKey(
  rawKey: string,
  envPath: string = DEFAULT_LOCAL_ENV_PATH
): { maskedHint: string | null } {
  const clean = rawKey.trim();
  if (!clean || /[\r\n]/.test(clean) || clean.length < 10) {
    throw new Error('Ungültiger API-Key (mindestens 10 Zeichen, keine Zeilenumbrüche).');
  }

  let lines: string[] = [];
  if (fs.existsSync(envPath)) {
    lines = fs
      .readFileSync(envPath, 'utf8')
      .split(/\r?\n/)
      .filter((line) => !/^\s*OPENAI_API_KEY\s*=/.test(line));
  }
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
    lines.pop();
  }
  lines.push(`OPENAI_API_KEY=${clean}`);

  fs.writeFileSync(envPath, `${lines.join('\n')}\n`, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(envPath, 0o600);
  } catch {
    // Ignorieren, falls Plattform chmod nicht unterstützt
  }

  if (envPath === DEFAULT_LOCAL_ENV_PATH) {
    runtimeApiKey = clean;
  }

  return { maskedHint: maskApiKey(clean) };
}

export function clearLocalApiKey(envPath: string = DEFAULT_LOCAL_ENV_PATH): void {
  if (envPath === DEFAULT_LOCAL_ENV_PATH) {
    runtimeApiKey = '';
  }
  if (!fs.existsSync(envPath)) return;

  const remaining = fs
    .readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .filter((line) => !/^\s*OPENAI_API_KEY\s*=/.test(line) && line.trim() !== '');

  if (remaining.length === 0) {
    fs.unlinkSync(envPath);
  } else {
    fs.writeFileSync(envPath, `${remaining.join('\n')}\n`, { encoding: 'utf8', mode: 0o600 });
  }
}

export function getServerApiKey(): string {
  if (runtimeApiKey !== null) {
    return runtimeApiKey || (process.env.OPENAI_API_KEY || '').trim();
  }
  const fromLocal = loadLocalApiKey();
  if (fromLocal) {
    runtimeApiKey = fromLocal;
    return fromLocal;
  }
  return (process.env.OPENAI_API_KEY || '').trim();
}

export function getApiKeyStatus(): { configured: boolean; maskedHint: string | null } {
  const key = getServerApiKey();
  return {
    configured: Boolean(key),
    maskedHint: maskApiKey(key)
  };
}

export function buildCompactOrderSummary(state: OrderState): string {
  const itemsText =
    state.items.length > 0
      ? state.items
          .map(
            (it) =>
              `- ${it.quantity}x ${it.name}${it.variant ? ` (${it.variant})` : ''} [Status: ${it.productionStatus}, Preis: ${it.unitSellingPriceNetEur.value ?? 'unbekannt'} €]`
          )
          .join('\n')
      : 'Noch keine Positionen erfasst.';

  return [
    `Auftrags-ID: ${state.orderInfo.orderId}`,
    `Kunde: ${state.orderInfo.customerName.value ?? 'unbekannt'}`,
    `Termin: ${state.orderInfo.dueDate.value ?? 'unbekannt'} um ${state.orderInfo.dueTime.value ?? 'unbekannt'}`,
    `Übergabe: ${state.orderInfo.fulfillment.value ?? 'unbekannt'} (Lieferkosten: ${state.orderInfo.deliveryCostEur.value ?? 'unbekannt'} €)`,
    `Positionen:\n${itemsText}`
  ].join('\n');
}

export function buildCompactCatalogSummary(settings: BusinessSettings): string {
  const products = settings.products
    .map(
      (p) =>
        `${p.id} (${p.name}): VK ${p.defaultSellingPriceNetEur ?? '?'} €, Zeit ${p.prepMinutesPerUnit} min/Stk`
    )
    .join('; ');
  const ingredients = settings.ingredients
    .map((i) => `${i.name}: ${i.pricePerUnitEur} €/${i.unit}`)
    .join(', ');
  const staff = settings.staffRoles
    .map((s) => `${s.name}: ${s.hourlyCostRateEur} €/h`)
    .join(', ');
  return `Produkte: ${products}\nZutatenpreise: ${ingredients}\nPersonal: ${staff}\nUSt.-Satz: ${settings.taxRatePercent} % (${settings.taxRateConfirmed ? 'bestätigt' : 'Beispielwert'})`;
}

interface OpenAiChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function callOpenAiChatJson(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  messages: OpenAiChatMessage[];
  temperature: number;
  maxCompletionTokens: number;
  timeoutMs: number;
}): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  const startedAt = Date.now();

  try {
    const res = await fetch(`${getOpenAiBaseUrl()}/chat/completions`, {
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
      error?: { message?: string; code?: string };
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
    const elapsedMs = Date.now() - startedAt;
    console.log(`[OpenAI] ${params.model} geantwortet in ${elapsedMs} ms`);
    return JSON.parse(raw);
  } catch (err) {
    const elapsedMs = Date.now() - startedAt;
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[OpenAI] ${params.model} fehlgeschlagen nach ${elapsedMs} ms: ${msg}`);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Timeout nach ${params.timeoutMs} ms (OpenAI ${params.model})`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export interface ChatTurnInput {
  message: string;
  history: Array<{ role: 'user' | 'assistant' | 'system'; text: string }>;
  captureMode: CaptureMode;
  didacticMode: DidacticMode;
  helpLevel: HelpLevel;
  orderSummary: string;
  catalogSummary: string;
  calculationSummary: string;
  missingFields: string[];
}

export async function runStructuredAiChat(
  input: ChatTurnInput
): Promise<{ patch: OrderExtractionPatch; modelUsed: string }> {
  const apiKey = getServerApiKey();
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

  const historyMessages: OpenAiChatMessage[] = input.history
    .slice(-6)
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.text
    }));

  const messages: OpenAiChatMessage[] = [
    ...historyMessages,
    { role: 'user', content: input.message }
  ];

  const candidates = getChatCandidateModels();
  let lastError: unknown = null;

  for (const model of candidates) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const rawParsed = await callOpenAiChatJson({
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
        if (status === 404 || /model_not_found|does not exist|unsupported/i.test(msg)) {
          break;
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('OpenAI Text-API konnte nicht erreicht werden.');
}

export async function generateOfferAccompanyingText(params: {
  orderTitle: string;
  customerName: string | null;
  dueDate: string | null;
  dueTime: string | null;
  fulfillment: 'pickup' | 'delivery' | null;
  positionsSummary: string;
}): Promise<{ introText: string; closingText: string; modelUsed: string }> {
  const apiKey = getServerApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const candidates = getChatCandidateModels();
  let lastError: unknown = null;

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

  for (const model of candidates) {
    try {
      const parsed = (await callOpenAiChatJson({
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

export async function extractOrderPatchFromVoiceTurn(input: {
  userTranscript: string;
  assistantTranscript: string;
  orderSummary: string;
  catalogSummary: string;
}): Promise<{ patch: OrderExtractionPatch; modelUsed: string }> {
  const apiKey = getServerApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const systemInstruction = `Du bist ein präziser Extraktions-Parser für Bäckerei-Aufträge.
Analysiere den letzten Gesprächsbeitrag aus einem Live-Sprachdialog und liefere ausschließlich die strukturierten Änderungen (JSON) am aktuellen Auftrag.

REGELN:
1. LÖSCHUNGEN: Wenn der Benutzer ein Produkt löschen, entfernen, streichen, rausnehmen oder abbestellen möchte (z. B. "die 20 normalen Brötchen bitte löschen"), gib ZWINGEND itemOperations: [{ action: "remove", targetName: "...", productId: "<exakte productId aus AKTUELLER AUFTRAG/KATALOG>" }] aus. Verlasse dich dabei auf die Benutzeraussage und AKTUELLER AUFTRAG, auch wenn der Live-Assistent im Transkript etwas übersehen hat.
2. Übernimm JEDE neue oder geänderte Angabe in orderInfoPatch:
   - Kundenname / Firma (customerName, z. B. "Frederik Dilling (Universität Siegen)" oder "Fräulein Dilling") — auch wenn nur beiläufig erwähnt!
   - Datum (dueDate), Uhrzeit ("8:30 Uhr" -> dueTime: "08:30")
   - Übergabeart ("pickup" vs "delivery") und Lieferkosten (deliveryCostEur, auch bei kurzen Antworten wie "15 Euro", "12,50" oder "kostenlos" -> 0)
   - Sonderwünsche (specialRequirements)
3. Nutze für bekannte Produkte exakt die passende productId aus dem Katalog:
   - normales_broetchen, kaesebroetchen, salamibroetchen, putenwurstbroetchen, belegtes_broetchen, buttercroissant, schokocroissant, laugengebaeck, brot, salat_extra, nudelsalat_portion.
4. Bei Mengenkorrekturen oder neu genannten Gesamtmengen nutze action: "set" (niemals addieren!). Wenn Produkte und Mengen bereits exakt so in AKTUELLER AUFTRAG stehen und der Nutzer sie nicht erneut ändert, musst du sie nicht nochmal überschreiben.
5. Wenn unspezifizierte "belegte Brötchen" nachträglich aufgeteilt werden (z. B. "20 mit Käse und 20 mit Salami"), nutze action: "split" mit targetName "Belegtes Brötchen (unspezifiziert)".
6. Wenn der Nutzer ein Extra ohne Stückzahl nennt (z. B. "noch ein bisschen Salat" auf den Brötchen), füge es in specialRequirements hinzu oder nutze salat_extra, falls eine Portion gemeint ist.
7. Erfinde NIEMALS Daten, Preise oder Mengen, die nicht im Gespräch vorkamen. Wenn nichts am Auftrag zu ändern ist, liefere itemOperations: [].
8. assistantReply kann kurz "OK" sein (wird im Live-Sprachmodus nicht vorgelesen).
${EXTRACTION_JSON_CONTRACT}`;

  const promptText = `AKTUELLER AUFTRAG:
${input.orderSummary}

KATALOG:
${input.catalogSummary}

LETZTER DIALOG-TURN:
Benutzer (Sprache): ${input.userTranscript || '(leer)'}
Assistent (Sprache): ${input.assistantTranscript || '(leer)'}`;

  const candidates = getChatCandidateModels();
  let lastError: unknown = null;

  for (const model of candidates) {
    try {
      const rawParsed = await callOpenAiChatJson({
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
