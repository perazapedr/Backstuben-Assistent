import type { OrderExtractionPatch } from './schemas.js';
import type { BusinessSettings, OrderConflict, OrderItem, OrderState } from './types.js';

const GERMAN_NUMBER_WORDS: Record<string, number> = {
  eins: 1,
  ein: 1,
  eine: 1,
  einen: 1,
  zwei: 2,
  zwo: 2,
  drei: 3,
  vier: 4,
  fuenf: 5,
  'fünf': 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
  zehn: 10,
  elf: 11,
  zwoelf: 12,
  'zwölf': 12,
  dreizehn: 13,
  vierzehn: 14,
  fuenfzehn: 15,
  'fünfzehn': 15,
  sechzehn: 16,
  siebzehn: 17,
  achtzehn: 18,
  neunzehn: 19,
  zwanzig: 20,
  fuenfundzwanzig: 25,
  'fünfundzwanzig': 25,
  dreissig: 30,
  'dreißig': 30,
  vierzig: 40,
  fuenfzig: 50,
  'fünfzig': 50
};

function normalizeGermanWords(text: string): string {
  let out = text.toLowerCase();
  for (const [word, num] of Object.entries(GERMAN_NUMBER_WORDS)) {
    const re = new RegExp(`\\b${word}\\b`, 'gi');
    out = out.replace(re, String(num));
  }
  return out;
}

function findProductByText(rawName: string, settings: BusinessSettings) {
  const q = rawName.toLowerCase();
  if (/putenwurst|pute/.test(q)) {
    return settings.products.find((p) => p.id === 'putenwurstbroetchen') ?? null;
  }
  if (/nudelsalat/.test(q)) {
    return settings.products.find((p) => p.id === 'nudelsalat_portion') ?? null;
  }
  if (/salat\b/.test(q) && !/br[öo]tchen/.test(q)) {
    return settings.products.find((p) => p.id === 'salat_extra') ?? null;
  }
  if (/k[äa]sebr[öo]tchen|mit k[äa]se/.test(q)) {
    return settings.products.find((p) => p.id === 'kaesebroetchen') ?? null;
  }
  if (/salamibr[öo]tchen|mit salami/.test(q)) {
    return settings.products.find((p) => p.id === 'salamibroetchen') ?? null;
  }
  if (/belegte[sn]?\s+br[öo]tchen/.test(q)) {
    return settings.products.find((p) => p.id === 'belegtes_broetchen') ?? null;
  }
  if (/schoko\s*croissant/.test(q)) {
    return settings.products.find((p) => p.id === 'schokocroissant') ?? null;
  }
  if (/butter\s*croissant|croissant/.test(q)) {
    return settings.products.find((p) => p.id === 'buttercroissant') ?? null;
  }
  if (/laugen|brezel|laugenstange/.test(q)) {
    return settings.products.find((p) => p.id === 'laugengebaeck') ?? null;
  }
  if (/normale[sn]?\s+br[öo]tchen|\bbr[öo]tchen\b/.test(q)) {
    return settings.products.find((p) => p.id === 'normales_broetchen') ?? null;
  }
  if (/\bbrot\b|laib/.test(q)) {
    return settings.products.find((p) => p.id === 'brot') ?? null;
  }
  return null;
}

function createOrderItemFromCatalog(
  name: string,
  quantity: number,
  settings: BusinessSettings,
  options?: {
    productId?: string | null;
    variant?: string;
    toppings?: string[];
    productionStatus?: 'new_production' | 'in_stock' | 'unknown';
    unitSellingPriceNetEur?: number | null;
    notes?: string;
  }
): OrderItem {
  const catalogProduct =
    (options?.productId ? settings.products.find((p) => p.id === options.productId) : null) ||
    findProductByText(name, settings);

  return {
    id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productId: catalogProduct?.id ?? options?.productId ?? null,
    name: catalogProduct?.name ?? name,
    quantity: Math.max(0, quantity),
    unit: 'stueck',
    variant: options?.variant,
    toppings: options?.toppings,
    productionStatus: options?.productionStatus ?? 'new_production',
    unitSellingPriceNetEur:
      options?.unitSellingPriceNetEur !== undefined && options.unitSellingPriceNetEur !== null
        ? { value: options.unitSellingPriceNetEur, source: 'user' }
        : catalogProduct?.defaultSellingPriceNetEur !== null &&
            catalogProduct?.defaultSellingPriceNetEur !== undefined
          ? { value: catalogProduct.defaultSellingPriceNetEur, source: 'catalog' }
          : { value: null, source: 'unknown' },
    wastePercent: 3,
    packagingCostPerUnitEur: catalogProduct
      ? { value: catalogProduct.packagingCostPerUnitEur, source: 'catalog' }
      : { value: null, source: 'unknown' },
    notes: options?.notes
  };
}

/**
 * Wendet ein validiertes OrderExtractionPatch deterministisch auf den Auftragszustand an.
 * - 'set' ersetzt Mengen statt sie zu addieren (z. B. Korrektur 20 -> 25).
 * - 'split' ersetzt eine unspezifizierte Position durch konkrete Varianten.
 * - Verhindert stille Überschreibung bestätigter Nutzerdaten bei Konflikten.
 */
export function applyOrderPatch(
  prevState: OrderState,
  patch: OrderExtractionPatch,
  settings: BusinessSettings
): OrderState {
  let nextInfo = { ...prevState.orderInfo };
  let nextItems = prevState.items.map((item) => ({ ...item }));
  const nextConflicts: OrderConflict[] = [...prevState.conflicts];

  if (patch.orderInfoPatch) {
    const p = patch.orderInfoPatch;
    if (p.title) nextInfo.title = p.title;
    if (p.customerName !== undefined && p.customerName !== null) {
      nextInfo.customerName = { value: p.customerName, source: 'user' };
    }
    if (p.dueDate !== undefined && p.dueDate !== null) {
      nextInfo.dueDate = { value: p.dueDate, source: 'user' };
    }
    if (p.dueTime !== undefined && p.dueTime !== null) {
      nextInfo.dueTime = { value: p.dueTime, source: 'user' };
    }
    if (p.fulfillment !== undefined && p.fulfillment !== null) {
      nextInfo.fulfillment = { value: p.fulfillment, source: 'user' };
      if (p.fulfillment === 'pickup') {
        nextInfo.deliveryCostEur = {
          value: 0,
          source: 'user',
          note: 'Selbstabholung – keine Lieferkosten angesetzt'
        };
      }
    }
    if (p.deliveryCostEur !== undefined && p.deliveryCostEur !== null) {
      if (nextInfo.fulfillment.value === 'pickup' && p.deliveryCostEur > 0) {
        nextConflicts.push({
          id: `conflict-delivery-${Date.now()}`,
          field: 'fulfillment',
          description: `Lieferkosten (${p.deliveryCostEur} €) genannt, obwohl Selbstabholung eingetragen ist.`,
          options: ['Selbstabholung beibehalten (0 €)', 'Auf Lieferung umstellen'],
          resolved: false
        });
      } else {
        nextInfo.deliveryCostEur = { value: p.deliveryCostEur, source: 'user' };
      }
    }
    if (p.specialRequirements && p.specialRequirements.length > 0) {
      const merged = new Set([...nextInfo.specialRequirements, ...p.specialRequirements]);
      nextInfo.specialRequirements = Array.from(merged);
    }
    if (p.notes) {
      nextInfo.notes = p.notes;
    }
  }

  for (const op of patch.itemOperations) {
    const fallbackProduct = op.productId
      ? null
      : findProductByText(op.targetName, settings);
    const resolvedProductId = op.productId ?? fallbackProduct?.id ?? null;

    const matchIdx = nextItems.findIndex(
      (it) =>
        (resolvedProductId && it.productId === resolvedProductId) ||
        it.name.toLowerCase() === op.targetName.toLowerCase() ||
        it.name.toLowerCase().includes(op.targetName.toLowerCase()) ||
        op.targetName.toLowerCase().includes(it.name.toLowerCase())
    );

    if (op.action === 'remove') {
      if (matchIdx >= 0) {
        nextItems.splice(matchIdx, 1);
      }
      continue;
    }

    if (op.action === 'split' && op.splitInto && op.splitInto.length > 0) {
      const filtered =
        matchIdx >= 0 ? nextItems.filter((_, idx) => idx !== matchIdx) : nextItems;
      for (const sub of op.splitInto) {
        const subItem = createOrderItemFromCatalog(sub.name, sub.quantity, settings, {
          productId: sub.productId,
          variant: sub.variant,
          toppings: sub.toppings
        });
        const existingSubIdx = filtered.findIndex(
          (it) => it.productId && subItem.productId && it.productId === subItem.productId
        );
        if (existingSubIdx >= 0) {
          filtered[existingSubIdx] = {
            ...filtered[existingSubIdx],
            quantity: sub.quantity
          };
        } else {
          filtered.push(subItem);
        }
      }
      nextItems = filtered;
      continue;
    }

    const qty = op.quantity ?? 0;
    if (op.action === 'set') {
      if (qty <= 0) {
        if (matchIdx >= 0) {
          nextItems.splice(matchIdx, 1);
        }
      } else if (matchIdx >= 0) {
        nextItems[matchIdx] = {
          ...nextItems[matchIdx],
          quantity: qty,
          variant: op.variant ?? nextItems[matchIdx].variant,
          toppings: op.toppings ?? nextItems[matchIdx].toppings,
          productionStatus: op.productionStatus ?? nextItems[matchIdx].productionStatus,
          unitSellingPriceNetEur:
            op.unitSellingPriceNetEur !== undefined
              ? { value: op.unitSellingPriceNetEur, source: 'user' }
              : nextItems[matchIdx].unitSellingPriceNetEur,
          notes: op.notes ?? nextItems[matchIdx].notes
        };
      } else {
        nextItems.push(
          createOrderItemFromCatalog(op.targetName, qty, settings, {
            productId: resolvedProductId,
            variant: op.variant,
            toppings: op.toppings,
            productionStatus: op.productionStatus,
            unitSellingPriceNetEur: op.unitSellingPriceNetEur,
            notes: op.notes
          })
        );
      }
    } else if (op.action === 'add') {
      if (matchIdx >= 0) {
        nextItems[matchIdx] = {
          ...nextItems[matchIdx],
          quantity: nextItems[matchIdx].quantity + qty
        };
      } else if (qty > 0) {
        nextItems.push(
          createOrderItemFromCatalog(op.targetName, qty, settings, {
            productId: op.productId,
            variant: op.variant,
            toppings: op.toppings,
            productionStatus: op.productionStatus,
            unitSellingPriceNetEur: op.unitSellingPriceNetEur,
            notes: op.notes
          })
        );
      }
    }
  }

  for (const c of patch.conflicts) {
    if (!nextConflicts.some((existing) => existing.description === c.description && !existing.resolved)) {
      nextConflicts.push({
        id: `conflict-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        field: c.field,
        description: c.description,
        options: c.options,
        resolved: false
      });
    }
  }

  return {
    ...prevState,
    orderInfo: nextInfo,
    items: nextItems,
    conflicts: nextConflicts,
    unconfirmedSuggestions: Array.from(
      new Set([...prevState.unconfirmedSuggestions, ...patch.unconfirmedSuggestions])
    ),
    missingInfoHints: patch.missingInfo
  };
}

/**
 * Deterministischer lokaler Parser für den Demomodus (und als sichere Offline-Unterstützung).
 * Erkennt deutsche Zahlenwörter, Korrekturen ("mach daraus 15"), unklare Belagsverteilungen
 * ("20 belegte Brötchen mit Käse und Salami"), Aufteilungen ("10 mit Käse und 10 mit Salami")
 * sowie Abholung/Lieferung und Terminangaben.
 */
export function parseNaturalLanguageOrderFallback(
  rawInput: string,
  currentState: OrderState,
  _settings: BusinessSettings
): OrderExtractionPatch {
  const normalized = normalizeGermanWords(rawInput);
  const itemOperations: OrderExtractionPatch['itemOperations'] = [];
  const ambiguities: string[] = [];
  const missingInfo: string[] = [];
  const orderInfoPatch: NonNullable<OrderExtractionPatch['orderInfoPatch']> = {};

  // 1. Abholung / Lieferung erkennen
  if (/\b(abgeholt|abholung|selbstabholung|holen\s+(?:sie|wir|die)\s+(?:selbst\s+)?ab)\b/i.test(normalized)) {
    orderInfoPatch.fulfillment = 'pickup';
  } else if (/\b(geliefert|lieferung|anlieferung|liefern)\b/i.test(normalized)) {
    orderInfoPatch.fulfillment = 'delivery';
  }

  // 1b. Lieferkosten erkennen (explizit, kostenlos oder als direkte Folgeantwort auf die Rückfrage)
  const explicitDeliveryCostMatch =
    normalized.match(
      /(?:lieferkosten|lieferpauschale|anfahrt(?:skosten|spauschale)?|liefergeb[üu]hr)\s*(?:von|betragen|sind|w[äa]ren|liegen\s+bei|:)?\s*(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euro)?\b/i
    ) ??
    normalized.match(
      /(?:lieferung|anlieferung)\s+(?:kostet|f[üu]r)\s*(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euro)?\b/i
    ) ??
    normalized.match(
      /(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euro)\s*(?:f[üu]r\s+(?:die\s+)?)?(?:lieferung|lieferkosten|lieferpauschale|anfahrt)\b/i
    );

  if (explicitDeliveryCostMatch) {
    const parsedCost = parseFloat(explicitDeliveryCostMatch[1].replace(',', '.'));
    if (Number.isFinite(parsedCost) && parsedCost >= 0) {
      orderInfoPatch.deliveryCostEur = parsedCost;
      if (currentState.orderInfo.fulfillment.value !== 'pickup') {
        orderInfoPatch.fulfillment = 'delivery';
      }
    }
  } else if (
    (orderInfoPatch.fulfillment === 'delivery' ||
      currentState.orderInfo.fulfillment.value === 'delivery') &&
    /\b(?:kostenlos\w*|gratis|umsonst|frei\s+haus|keine\s+lieferkosten|lieferung\s+frei|0\s*(?:€|eur|euro))\b/i.test(
      normalized
    )
  ) {
    orderInfoPatch.deliveryCostEur = 0;
  }

  // 2. Datum & Uhrzeit erkennen
  if (/\bmorgen\s+fr[üu]h\b/i.test(normalized)) {
    orderInfoPatch.dueDate = 'Morgen';
    if (!orderInfoPatch.dueTime && !currentState.orderInfo.dueTime.value) {
      missingInfo.push('Genaue Uhrzeit für morgen früh noch klären.');
    }
  } else if (/\bmorgen\b/i.test(normalized)) {
    orderInfoPatch.dueDate = 'Morgen';
  } else if (/\bheute\b/i.test(normalized)) {
    orderInfoPatch.dueDate = 'Heute';
  } else if (/\b(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/i.test(normalized)) {
    const dayMatch = normalized.match(/\b(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/i);
    if (dayMatch) {
      orderInfoPatch.dueDate = dayMatch[1].charAt(0).toUpperCase() + dayMatch[1].slice(1);
    }
  }

  // Uhrzeit robust erkennen (auch ohne "um", z. B. "8:30 Uhr", "08:30", "8 Uhr 30", "um 9 Uhr")
  // Wichtig: "um eine Lieferung" -> nach Wortnormalisierung "um 1 lieferung" darf NICHT als 01:00 gematcht werden!
  const explicitColonTime = normalized.match(/\b(\d{1,2})[:.](\d{2})\s*(?:uhr)?\b/i);
  const explicitUhrTime = normalized.match(/\b(\d{1,2})\s+uhr(?:\s+(\d{1,2}))?\b/i);
  const halfHourMatch = normalized.match(/\bhalb\s+(\d{1,2})\b/i);

  if (explicitColonTime) {
    const hhNum = parseInt(explicitColonTime[1], 10);
    const mmNum = parseInt(explicitColonTime[2], 10);
    if (hhNum >= 0 && hhNum <= 23 && mmNum >= 0 && mmNum <= 59) {
      orderInfoPatch.dueTime = `${String(hhNum).padStart(2, '0')}:${String(mmNum).padStart(2, '0')}`;
    }
  } else if (explicitUhrTime) {
    const hhNum = parseInt(explicitUhrTime[1], 10);
    const mmNum = explicitUhrTime[2] ? parseInt(explicitUhrTime[2], 10) : 0;
    if (hhNum >= 0 && hhNum <= 23 && mmNum >= 0 && mmNum <= 59) {
      orderInfoPatch.dueTime = `${String(hhNum).padStart(2, '0')}:${String(mmNum).padStart(2, '0')}`;
    }
  } else if (halfHourMatch) {
    const nextHour = parseInt(halfHourMatch[1], 10);
    if (nextHour >= 1 && nextHour <= 24) {
      const hhNum = (nextHour - 1 + 24) % 24;
      orderInfoPatch.dueTime = `${String(hhNum).padStart(2, '0')}:30`;
    }
  }

  // 3. Prüfung auf Aufteilung vorhandener unspezifizierter belegter Brötchen:
  // z. B. "Zehn mit Käse und zehn mit Salami" oder "20 mit Käse, 20 mit Salami"
  const splitKaese = normalized.match(/(\d+)\s+(?:davon\s+)?(?:mit\s+)?k[äa]se\b/i);
  const splitSalami = normalized.match(/(\d+)\s+(?:davon\s+)?(?:mit\s+)?salami\b/i);
  const hasUnspecBelegte = currentState.items.some((i) => i.productId === 'belegtes_broetchen');

  if (splitKaese && splitSalami && !/belegte/.test(normalized)) {
    const qK = parseInt(splitKaese[1], 10);
    const qS = parseInt(splitSalami[1], 10);
    if (hasUnspecBelegte) {
      itemOperations.push({
        action: 'split',
        targetName: 'Belegtes Brötchen (unspezifiziert)',
        splitInto: [
          { name: 'Käsebrötchen (belegt)', productId: 'kaesebroetchen', quantity: qK, toppings: ['Käse'] },
          { name: 'Salamibrötchen (belegt)', productId: 'salamibroetchen', quantity: qS, toppings: ['Salami'] }
        ]
      });
    } else {
      itemOperations.push({
        action: 'set',
        targetName: 'Käsebrötchen (belegt)',
        productId: 'kaesebroetchen',
        quantity: qK,
        toppings: ['Käse']
      });
      itemOperations.push({
        action: 'set',
        targetName: 'Salamibrötchen (belegt)',
        productId: 'salamibroetchen',
        quantity: qS,
        toppings: ['Salami']
      });
    }
  } else {
    // 4. Unklare "X belegte Brötchen mit Käse und Salami" erkennen (ohne Aufteilung!)
    const unspecWithBothMatch = normalized.match(
      /(\d+)\s+belegte[sn]?\s+br[öo]tchen\s+(?:mit\s+)?(?:k[äa]se\s+und\s+salami|salami\s+und\s+k[äa]se)/i
    );
    if (unspecWithBothMatch) {
      const qty = parseInt(unspecWithBothMatch[1], 10);
      itemOperations.push({
        action: 'set',
        targetName: 'Belegtes Brötchen (unspezifiziert)',
        productId: 'belegtes_broetchen',
        quantity: qty,
        notes: 'Verteilung zwischen Käse und Salami noch offen'
      });
      ambiguities.push(
        `Wie sollen die ${qty} belegten Brötchen genau zwischen Käse und Salami aufgeteilt werden (oder sollen alle beide Beläge enthalten)?`
      );
    }

    // 5. Löschbefehle oder Produkt-Mengen-Paare erkennen
    const isDeleteCommand =
      /\b(l[öo]sch\w*|entfern\w*|streich\w*|rausnehm\w*|wegnehm\w*|stornier\w*|abbestell\w*|doch\s+nicht|kein[e]?\s+mehr)\b/i.test(
        normalized
      );

    const patterns: Array<{ regex: RegExp; nameRegex: RegExp; productId: string; name: string }> = [
      {
        regex: /(\d+)\s+(?:butter\s*)?croissants?/gi,
        nameRegex: /(?:butter\s*)?croissants?/i,
        productId: 'buttercroissant',
        name: 'Buttercroissant'
      },
      {
        regex: /(\d+)\s+schoko\s*croissants?/gi,
        nameRegex: /schoko\s*croissants?/i,
        productId: 'schokocroissant',
        name: 'Schokocroissant'
      },
      {
        regex: /(\d+)\s+k[äa]se\s*br[öo]tchen/gi,
        nameRegex: /k[äa]se\s*br[öo]tchen/i,
        productId: 'kaesebroetchen',
        name: 'Käsebrötchen (belegt)'
      },
      {
        regex: /(\d+)\s+salami\s*br[öo]tchen/gi,
        nameRegex: /salami\s*br[öo]tchen/i,
        productId: 'salamibroetchen',
        name: 'Salamibrötchen (belegt)'
      },
      {
        regex: /(\d+)\s+putenwurst[-\s]*br[öo]tchen/gi,
        nameRegex: /putenwurst[-\s]*br[öo]tchen/i,
        productId: 'putenwurstbroetchen',
        name: 'Putenwurst-Brötchen (belegt)'
      },
      {
        regex: /(\d+)\s+normale[sn]?\s+br[öo]tchen/gi,
        nameRegex: /normale[sn]?\s+br[öo]tchen/i,
        productId: 'normales_broetchen',
        name: 'Normales Brötchen'
      },
      {
        regex: /(\d+)\s+(?:laugen\w*|brezeln?)/gi,
        nameRegex: /(?:laugen\w*|brezeln?)/i,
        productId: 'laugengebaeck',
        name: 'Laugengebäck (Brezel / Stange)'
      },
      {
        regex: /(\d+)\s+(?:handwerks)?brote?\b/gi,
        nameRegex: /(?:handwerks)?brote?\b/i,
        productId: 'brot',
        name: 'Handwerksbrot (750 g Laib)'
      },
      {
        regex: /(\d+)\s+(?:portion(?:en)?\s+)?nudelsalat/gi,
        nameRegex: /nudelsalat/i,
        productId: 'nudelsalat_portion',
        name: 'Nudelsalat (Portion 200 g)'
      }
    ];

    if (isDeleteCommand) {
      for (const pat of patterns) {
        if (pat.nameRegex.test(normalized)) {
          itemOperations.push({
            action: 'remove',
            targetName: pat.name,
            productId: pat.productId
          });
        }
      }
      if (/belegte[sn]?\s+br[öo]tchen/i.test(normalized)) {
        itemOperations.push({
          action: 'remove',
          targetName: 'Belegtes Brötchen (unspezifiziert)',
          productId: 'belegtes_broetchen'
        });
      }
      if (/\bsalat\b/i.test(normalized) && !/nudelsalat/i.test(normalized)) {
        itemOperations.push({
          action: 'remove',
          targetName: 'Frischer Salat (Extra-Belag)',
          productId: 'salat_extra'
        });
      }
    } else {
      for (const pat of patterns) {
        let match: RegExpExecArray | null;
        while ((match = pat.regex.exec(normalized)) !== null) {
          const qty = parseInt(match[1], 10);
          if (!Number.isNaN(qty)) {
            itemOperations.push({
              action: 'set',
              targetName: pat.name,
              productId: pat.productId,
              quantity: qty
            });
          }
        }
      }

      // Generische "15 belegte Brötchen" ohne "mit Käse und Salami"
      if (!unspecWithBothMatch) {
        const genericBelegt = normalized.match(/(\d+)\s+belegte[sn]?\s+br[öo]tchen/i);
        if (genericBelegt) {
          const qty = parseInt(genericBelegt[1], 10);
          itemOperations.push({
            action: 'set',
            targetName: 'Belegtes Brötchen (unspezifiziert)',
            productId: 'belegtes_broetchen',
            quantity: qty
          });
          ambiguities.push(`Welche Beläge sollen für die ${qty} belegten Brötchen verwendet werden?`);
        }
      }

      // Extra Salat erkennen (auch ohne konkrete Stückzahl wie "noch ein bisschen Salat")
      const explicitSalatCount = normalized.match(/(\d+)\s*(?:x\s*)?(?:frische[nr]?\s+)?salat\b/i);
      if (explicitSalatCount && !/nudelsalat/i.test(normalized)) {
        itemOperations.push({
          action: 'set',
          targetName: 'Frischer Salat (Extra-Belag)',
          productId: 'salat_extra',
          quantity: parseInt(explicitSalatCount[1], 10)
        });
      } else if (/(?:bisschen|extra|mit)\s+salat\b/i.test(normalized)) {
        orderInfoPatch.specialRequirements = ['Zusätzlich mit frischem Salat'];
      }
    }
  }

  // 5b. Kontextbezogene Lieferkosten-Antwort (z. B. "15 Euro" oder "12,50" auf Nachfrage)
  const deliveryActive =
    orderInfoPatch.fulfillment === 'delivery' ||
    currentState.orderInfo.fulfillment.value === 'delivery';
  if (
    deliveryActive &&
    orderInfoPatch.deliveryCostEur === undefined &&
    currentState.orderInfo.deliveryCostEur.value === null &&
    itemOperations.length === 0 &&
    !orderInfoPatch.dueTime
  ) {
    const standaloneCostMatch = normalized.match(
      /^\s*(?:ca\.?\s*|etwa\s*|rund\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euro)?\s*[.!]?\s*$/i
    );
    if (standaloneCostMatch) {
      const parsedCost = parseFloat(standaloneCostMatch[1].replace(',', '.'));
      if (Number.isFinite(parsedCost) && parsedCost >= 0) {
        orderInfoPatch.deliveryCostEur = parsedCost;
      }
    }
  }

  // Prüfe fehlende Rahmeninfos auf Basis von aktuellem Stand + Patch
  const effectiveDueDate = orderInfoPatch.dueDate ?? currentState.orderInfo.dueDate.value;
  const effectiveDueTime = orderInfoPatch.dueTime ?? currentState.orderInfo.dueTime.value;
  const effectiveFulfillment = orderInfoPatch.fulfillment ?? currentState.orderInfo.fulfillment.value;
  const effectiveDeliveryCost =
    orderInfoPatch.deliveryCostEur ??
    (orderInfoPatch.fulfillment === 'pickup' ? 0 : currentState.orderInfo.deliveryCostEur.value);

  if (effectiveFulfillment === 'delivery' && effectiveDeliveryCost === null) {
    missingInfo.push('Höhe der Lieferkosten (in €)');
  }
  if (!effectiveDueDate) missingInfo.push('Gewünschter Fertigstellungstag');
  if (!effectiveDueTime) missingInfo.push('Gewünschte Uhrzeit');
  if (!effectiveFulfillment) missingInfo.push('Abholung oder Lieferung');

  // Antwort-Text formulieren (unterscheidet Lernmodus vs. Assistenzmodus)
  const parts: string[] = [];
  if (itemOperations.length > 0) {
    parts.push('Ich habe die erkannten Produktmengen in den Auftrag übernommen.');
  }
  if (orderInfoPatch.fulfillment === 'pickup') {
    parts.push('Selbstabholung ist vermerkt (keine Lieferkosten angesetzt).');
  } else if (orderInfoPatch.fulfillment === 'delivery') {
    if (orderInfoPatch.deliveryCostEur !== undefined && orderInfoPatch.deliveryCostEur !== null) {
      parts.push(
        `Lieferung mit ${orderInfoPatch.deliveryCostEur.toFixed(2).replace('.', ',')} € Lieferkosten ist vermerkt.`
      );
    } else if (effectiveDeliveryCost === null) {
      parts.push('Lieferung ist vermerkt.');
    }
  } else if (orderInfoPatch.deliveryCostEur !== undefined && orderInfoPatch.deliveryCostEur !== null) {
    parts.push(
      `Lieferkosten von ${orderInfoPatch.deliveryCostEur.toFixed(2).replace('.', ',')} € habe ich automatisch eingetragen.`
    );
  }

  const deliveryCostQuestion =
    effectiveFulfillment === 'delivery' && effectiveDeliveryCost === null
      ? 'Wie hoch sollen die Lieferkosten bzw. die Lieferpauschale in Euro sein?'
      : null;

  let assistantReply = '';
  if (currentState.didacticMode === 'learn') {
    const question =
      ambiguities[0] ??
      deliveryCostQuestion ??
      (missingInfo.length > 0
        ? `Welche Information fehlt uns jetzt noch für eine belastbare Kalkulation (z. B. ${missingInfo[0]})?`
        : 'Welche Zutatenmengen und Arbeitsschritte musst du als Nächstes für deine Kalkulation bestimmen?');
    assistantReply = `${parts.join(' ')} ${question}`.trim();
  } else {
    const nextQ =
      ambiguities[0] ??
      deliveryCostQuestion ??
      (missingInfo[0] ? `Kannst du noch angeben: ${missingInfo[0]}?` : '');
    assistantReply =
      parts.length > 0
        ? `${parts.join(' ')} ${nextQ}`.trim()
        : nextQ || 'Ich habe deine Eingabe geprüft. Ergänze gern Produkte, Mengen oder den Fertigstellungstermin.';
  }

  return {
    orderInfoPatch: Object.keys(orderInfoPatch).length > 0 ? orderInfoPatch : undefined,
    itemOperations,
    ambiguities,
    missingInfo,
    conflicts: [],
    unconfirmedSuggestions: [],
    assistantReply,
    suggestedNextQuestion: ambiguities[0] ?? deliveryCostQuestion ?? missingInfo[0]
  };
}
