import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clearLocalApiKey,
  loadLocalApiKey,
  maskApiKey,
  sanitizeRawExtractionPatch,
  saveLocalApiKey
} from '../src/server/aiService.js';
import { OrderExtractionPatchSchema } from '../src/shared/schemas.js';

describe('Lokale API-Key-Speicherung (.env.local)', () => {
  it('maskiert API-Keys sicher ohne Offenlegung des vollständigen Schlüssels', () => {
    expect(maskApiKey('')).toBeNull();
    expect(maskApiKey('sk-proj-Test1234567890ABCD')).toBe('sk-p••••ABCD');
    expect(maskApiKey('sk-proj-Test1234567890ABCD')).not.toContain('Test1234567890');
  });

  it('speichert, liest und löscht den Key ausschließlich in der lokalen Zieldatei unter Erhalt anderer Zeilen', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstuben-keytest-'));
    const envFile = path.join(tmpDir, '.env.local');
    fs.writeFileSync(envFile, 'PORT=3001\n', 'utf8');

    const dummyKey = 'sk-proj-DummyLocalTestKey9876';
    const { maskedHint } = saveLocalApiKey(dummyKey, envFile);
    expect(maskedHint).toBe('sk-p••••9876');
    expect(loadLocalApiKey(envFile)).toBe(dummyKey);

    const written = fs.readFileSync(envFile, 'utf8');
    expect(written).toContain('PORT=3001');
    expect(written).toContain(`OPENAI_API_KEY=${dummyKey}`);

    clearLocalApiKey(envFile);
    expect(loadLocalApiKey(envFile)).toBe('');
    expect(fs.readFileSync(envFile, 'utf8')).toBe('PORT=3001\n');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('lehnt ungültige oder mehrzeilige Keys ab', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'backstuben-keytest-bad-'));
    const envFile = path.join(tmpDir, '.env.local');
    expect(() => saveLocalApiKey('short', envFile)).toThrow();
    expect(() => saveLocalApiKey('sk-Line1\nOTHER=bad', envFile)).toThrow();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('normalisiert null-Werte in optionalen Feldern einer OpenAI-JSON-Antwort ohne Zod-Fehler', () => {
    const rawFromLlm = {
      orderInfoPatch: {
        title: null,
        customerName: null,
        dueDate: 'Morgen',
        dueTime: null,
        fulfillment: null,
        deliveryCostEur: null,
        specialRequirements: null,
        notes: null
      },
      itemOperations: [
        {
          action: 'set',
          targetName: 'Buttercroissant',
          productId: 'buttercroissant',
          quantity: 2,
          variant: null,
          toppings: null,
          productionStatus: null,
          unitSellingPriceNetEur: null,
          splitInto: null,
          notes: null
        }
      ],
      ambiguities: null,
      missingInfo: ['Abholung oder Lieferung'],
      conflicts: null,
      unconfirmedSuggestions: null,
      assistantReply: 'Ich habe 2 Buttercroissants ergänzt.',
      didacticPhase: null,
      suggestedNextQuestion: null
    };

    const sanitized = sanitizeRawExtractionPatch(rawFromLlm);
    const parsed = OrderExtractionPatchSchema.parse(sanitized);
    expect(parsed.itemOperations).toHaveLength(1);
    expect(parsed.itemOperations[0].quantity).toBe(2);
    expect(parsed.orderInfoPatch?.dueDate).toBe('Morgen');
    expect(parsed.assistantReply).toContain('Buttercroissants');
  });
});
