export const EXTRACTION_JSON_CONTRACT = `
ANTWORTE AUSSCHLIESSLICH ALS VALIDES JSON-OBJEKT mit folgender Struktur (optionale Felder einfach weglassen, statt null zu setzen):
{
  "orderInfoPatch": {
    "title": "string (optional)",
    "customerName": "string | null (optional)",
    "dueDate": "string | null (optional)",
    "dueTime": "HH:MM | null (optional)",
    "fulfillment": "pickup | delivery | null (optional)",
    "deliveryCostEur": "number >= 0 | null (optional)",
    "specialRequirements": ["string (optional)"],
    "notes": "string (optional)"
  },
  "itemOperations": [
    {
      "action": "set | add | remove | split",
      "targetName": "string",
      "productId": "string | null (optional, Katalog-ID)",
      "quantity": "number >= 0 (optional)",
      "variant": "string (optional)",
      "toppings": ["string (optional)"],
      "productionStatus": "new_production | in_stock | unknown (optional)",
      "unitSellingPriceNetEur": "number >= 0 | null (optional)",
      "splitInto": [{ "name": "string", "productId": "string | null", "quantity": "number > 0", "variant": "string", "toppings": ["string"] }],
      "notes": "string (optional)"
    }
  ],
  "ambiguities": ["string"],
  "missingInfo": ["string"],
  "conflicts": [{ "field": "string", "description": "string", "options": ["string"] }],
  "unconfirmedSuggestions": ["string"],
  "assistantReply": "string (Pflichtfeld: deutsche Antwort an die bearbeitende Person)",
  "didacticPhase": "string (optional)",
  "suggestedNextQuestion": "string (optional)"
}`;

/**
 * Normalisiert null-Werte in optionalen (nicht-nullable) Feldern von LLM-JSON-Antworten,
 * damit Zod keine unnötigen Retry-Schleifen auslöst.
 */
export function sanitizeRawExtractionPatch(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return raw;
  }
  const obj = { ...(raw as Record<string, unknown>) };

  if (
    obj.orderInfoPatch === null ||
    typeof obj.orderInfoPatch !== 'object' ||
    Array.isArray(obj.orderInfoPatch)
  ) {
    delete obj.orderInfoPatch;
  } else {
    const info = { ...(obj.orderInfoPatch as Record<string, unknown>) };
    if (info.title === null || typeof info.title !== 'string') delete info.title;
    if (info.notes === null || typeof info.notes !== 'string') delete info.notes;
    if (Array.isArray(info.specialRequirements)) {
      info.specialRequirements = info.specialRequirements.filter(
        (s): s is string => typeof s === 'string' && s.trim().length > 0
      );
    } else {
      delete info.specialRequirements;
    }
    if (
      info.fulfillment !== 'pickup' &&
      info.fulfillment !== 'delivery' &&
      info.fulfillment !== null
    ) {
      delete info.fulfillment;
    }
    if (
      info.deliveryCostEur !== null &&
      info.deliveryCostEur !== undefined &&
      (typeof info.deliveryCostEur !== 'number' ||
        !Number.isFinite(info.deliveryCostEur) ||
        info.deliveryCostEur < 0)
    ) {
      delete info.deliveryCostEur;
    }
    obj.orderInfoPatch = info;
  }

  const sanitizeStringArray = (val: unknown): string[] =>
    Array.isArray(val) ? val.filter((s): s is string => typeof s === 'string') : [];

  obj.ambiguities = sanitizeStringArray(obj.ambiguities);
  obj.missingInfo = sanitizeStringArray(obj.missingInfo);
  obj.unconfirmedSuggestions = sanitizeStringArray(obj.unconfirmedSuggestions);

  if (Array.isArray(obj.conflicts)) {
    obj.conflicts = obj.conflicts.filter(
      (c): c is Record<string, unknown> =>
        Boolean(c && typeof c === 'object' && !Array.isArray(c))
    );
  } else {
    obj.conflicts = [];
  }

  if (Array.isArray(obj.itemOperations)) {
    obj.itemOperations = obj.itemOperations
      .filter(
        (op): op is Record<string, unknown> =>
          Boolean(op && typeof op === 'object' && !Array.isArray(op))
      )
      .map((op) => {
        const clean = { ...op };
        if (
          clean.quantity === null ||
          typeof clean.quantity !== 'number' ||
          !Number.isFinite(clean.quantity)
        ) {
          delete clean.quantity;
        }
        if (clean.variant === null || typeof clean.variant !== 'string') delete clean.variant;
        if (clean.notes === null || typeof clean.notes !== 'string') delete clean.notes;
        if (Array.isArray(clean.toppings)) {
          clean.toppings = clean.toppings.filter((t): t is string => typeof t === 'string');
        } else {
          delete clean.toppings;
        }
        if (
          clean.productionStatus !== 'new_production' &&
          clean.productionStatus !== 'in_stock' &&
          clean.productionStatus !== 'unknown'
        ) {
          delete clean.productionStatus;
        }
        if (
          clean.unitSellingPriceNetEur !== null &&
          clean.unitSellingPriceNetEur !== undefined &&
          (typeof clean.unitSellingPriceNetEur !== 'number' ||
            !Number.isFinite(clean.unitSellingPriceNetEur))
        ) {
          delete clean.unitSellingPriceNetEur;
        }
        if (Array.isArray(clean.splitInto)) {
          clean.splitInto = clean.splitInto
            .filter(
              (sub): sub is Record<string, unknown> =>
                Boolean(sub && typeof sub === 'object' && !Array.isArray(sub))
            )
            .map((sub) => {
              const cleanSub = { ...sub };
              if (cleanSub.variant === null || typeof cleanSub.variant !== 'string') {
                delete cleanSub.variant;
              }
              if (Array.isArray(cleanSub.toppings)) {
                cleanSub.toppings = cleanSub.toppings.filter(
                  (t): t is string => typeof t === 'string'
                );
              } else {
                delete cleanSub.toppings;
              }
              return cleanSub;
            });
        } else {
          delete clean.splitInto;
        }
        return clean;
      });
  } else {
    obj.itemOperations = [];
  }

  if (obj.didacticPhase === null || typeof obj.didacticPhase !== 'string') {
    delete obj.didacticPhase;
  }
  if (obj.suggestedNextQuestion === null || typeof obj.suggestedNextQuestion !== 'string') {
    delete obj.suggestedNextQuestion;
  }

  return obj;
}
