import { describe, expect, it } from 'vitest';
import { DEFAULT_BUSINESS_SETTINGS, createEmptyOrderState } from '../src/shared/catalog.js';
import { calculateOrderEconomics } from '../src/shared/calculation/engine.js';
import {
  applyOrderPatch,
  parseNaturalLanguageOrderFallback
} from '../src/shared/orderMerge.js';

describe('Tests der Auftragserfassung (Abschnitt 27.2 A–E)', () => {
  it('A: erkennt 20 belegte Brötchen und 10 Croissants und erfindet keine Belagsaufteilung', () => {
    const initial = createEmptyOrderState();
    const patch = parseNaturalLanguageOrderFallback(
      'Ich brauche 20 belegte Brötchen mit Käse und Salami und zehn Croissants.',
      initial,
      DEFAULT_BUSINESS_SETTINGS
    );
    const next = applyOrderPatch(initial, patch, DEFAULT_BUSINESS_SETTINGS);

    const belegte = next.items.find((i) => i.productId === 'belegtes_broetchen');
    const croissants = next.items.find((i) => i.productId === 'buttercroissant');

    expect(belegte?.quantity).toBe(20);
    expect(croissants?.quantity).toBe(10);
    expect(patch.ambiguities.length).toBeGreaterThan(0);
    expect(next.items.find((i) => i.productId === 'kaesebroetchen')).toBeUndefined();
  });

  it('B: teilt die 20 belegten Brötchen bei "Zehn mit Käse und zehn mit Salami" sauber auf', () => {
    const s1 = createEmptyOrderState();
    const p1 = parseNaturalLanguageOrderFallback(
      'Ich brauche 20 belegte Brötchen mit Käse und Salami und zehn Croissants.',
      s1,
      DEFAULT_BUSINESS_SETTINGS
    );
    const s2 = applyOrderPatch(s1, p1, DEFAULT_BUSINESS_SETTINGS);

    const p2 = parseNaturalLanguageOrderFallback(
      'Zehn mit Käse und zehn mit Salami.',
      s2,
      DEFAULT_BUSINESS_SETTINGS
    );
    const s3 = applyOrderPatch(s2, p2, DEFAULT_BUSINESS_SETTINGS);

    expect(s3.items.find((i) => i.productId === 'belegtes_broetchen')).toBeUndefined();
    expect(s3.items.find((i) => i.productId === 'kaesebroetchen')?.quantity).toBe(10);
    expect(s3.items.find((i) => i.productId === 'salamibroetchen')?.quantity).toBe(10);
    expect(s3.items.find((i) => i.productId === 'buttercroissant')?.quantity).toBe(10);
  });

  it('C: aktualisiert die Croissantmenge bei "Mach daraus bitte 15 Croissants" auf 15 statt 25', () => {
    const s1 = createEmptyOrderState();
    const p1 = parseNaturalLanguageOrderFallback(
      '10 Croissants',
      s1,
      DEFAULT_BUSINESS_SETTINGS
    );
    const s2 = applyOrderPatch(s1, p1, DEFAULT_BUSINESS_SETTINGS);
    expect(s2.items.find((i) => i.productId === 'buttercroissant')?.quantity).toBe(10);

    const p2 = parseNaturalLanguageOrderFallback(
      'Mach daraus bitte 15 Croissants.',
      s2,
      DEFAULT_BUSINESS_SETTINGS
    );
    const s3 = applyOrderPatch(s2, p2, DEFAULT_BUSINESS_SETTINGS);
    expect(s3.items.find((i) => i.productId === 'buttercroissant')?.quantity).toBe(15);
  });

  it('D: setzt bei "Die Bestellung wird abgeholt" Selbstabholung und keine Lieferkosten', () => {
    const s1 = createEmptyOrderState();
    const p1 = parseNaturalLanguageOrderFallback(
      'Die Bestellung wird abgeholt.',
      s1,
      DEFAULT_BUSINESS_SETTINGS
    );
    const s2 = applyOrderPatch(s1, p1, DEFAULT_BUSINESS_SETTINGS);

    expect(s2.orderInfo.fulfillment.value).toBe('pickup');
    expect(s2.orderInfo.deliveryCostEur.value).toBe(0);
  });

  it('E: kennzeichnet fehlende Kostenangaben als vorläufig, ohne stille Nullwerte zu erfinden', () => {
    const state = {
      ...createEmptyOrderState(),
      items: [
        {
          id: 'custom-1',
          productId: null,
          name: 'Unbekannte Sondertorte',
          quantity: 2,
          unit: 'stueck' as const,
          productionStatus: 'new_production' as const,
          unitSellingPriceNetEur: { value: 40, source: 'user' as const },
          wastePercent: 0,
          packagingCostPerUnitEur: { value: 1, source: 'user' as const }
        }
      ]
    };

    const res = calculateOrderEconomics(state, DEFAULT_BUSINESS_SETTINGS, null);
    expect(res.materialCostEur).toBeNull();
    expect(res.isProvisional).toBe(true);
    expect(res.missingData.some((m) => m.includes('Unbekannte Sondertorte'))).toBe(true);
  });

  it('korrigiert bestehende Uhrzeit auch ohne "um" (z. B. 8:30 Uhr) und verwechselt "um eine Lieferung" nicht mit 01:00', () => {
    const initial = {
      ...createEmptyOrderState(),
      orderInfo: {
        ...createEmptyOrderState().orderInfo,
        dueDate: { value: 'Montag', source: 'user' as const },
        dueTime: { value: '08:00', source: 'user' as const }
      }
    };

    const pTime = parseNaturalLanguageOrderFallback(
      'und zwar am Montag 8:30 Uhr',
      initial,
      DEFAULT_BUSINESS_SETTINGS
    );
    const sTime = applyOrderPatch(initial, pTime, DEFAULT_BUSINESS_SETTINGS);
    expect(sTime.orderInfo.dueTime.value).toBe('08:30');

    const pDelivery = parseNaturalLanguageOrderFallback(
      'Aha, es handelt sich um eine Lieferung.',
      sTime,
      DEFAULT_BUSINESS_SETTINGS
    );
    const sDelivery = applyOrderPatch(sTime, pDelivery, DEFAULT_BUSINESS_SETTINGS);
    expect(sDelivery.orderInfo.fulfillment.value).toBe('delivery');
    expect(sDelivery.orderInfo.dueTime.value).toBe('08:30');
  });

  it('erkennt neue Sortimentsartikel wie Putenwurst-Brötchen, Nudelsalat und Extra-Salat', () => {
    const initial = createEmptyOrderState();
    const patch = parseNaturalLanguageOrderFallback(
      'Wir brauchen 10 Putenwurst-Brötchen, 5 Portionen Nudelsalat und noch ein bisschen Salat.',
      initial,
      DEFAULT_BUSINESS_SETTINGS
    );
    const next = applyOrderPatch(initial, patch, DEFAULT_BUSINESS_SETTINGS);
    expect(next.items.find((i) => i.productId === 'putenwurstbroetchen')?.quantity).toBe(10);
    expect(next.items.find((i) => i.productId === 'nudelsalat_portion')?.quantity).toBe(5);
    expect(next.orderInfo.specialRequirements).toContain('Zusätzlich mit frischem Salat');
  });

  it('löscht Positionen per remove-Operation, bei Menge 0 sowie per natürlicher Sprache', () => {
    const initial = createEmptyOrderState();
    const setupPatch = parseNaturalLanguageOrderFallback(
      '20 normale Brötchen und 10 Käsebrötchen und 5 Croissants',
      initial,
      DEFAULT_BUSINESS_SETTINGS
    );
    const withItems = applyOrderPatch(initial, setupPatch, DEFAULT_BUSINESS_SETTINGS);
    expect(withItems.items).toHaveLength(3);

    // 1. Natürliche Sprache: "die 20 normalen Brötchen bitte löschen, entfernen"
    const delPatch = parseNaturalLanguageOrderFallback(
      'Nee, gerne noch diese 20 normalen Brötchen, die du hast, bitte löschen, entfernen.',
      withItems,
      DEFAULT_BUSINESS_SETTINGS
    );
    const afterDelete = applyOrderPatch(withItems, delPatch, DEFAULT_BUSINESS_SETTINGS);
    expect(afterDelete.items.find((i) => i.productId === 'normales_broetchen')).toBeUndefined();
    expect(afterDelete.items.find((i) => i.productId === 'kaesebroetchen')?.quantity).toBe(10);

    // 2. action: 'set' mit quantity: 0 entfernt ebenfalls
    const zeroPatch = {
      itemOperations: [
        { action: 'set' as const, targetName: 'Buttercroissant', quantity: 0 }
      ],
      ambiguities: [],
      missingInfo: [],
      conflicts: [],
      unconfirmedSuggestions: [],
      assistantReply: 'OK'
    };
    const afterZero = applyOrderPatch(afterDelete, zeroPatch, DEFAULT_BUSINESS_SETTINGS);
    expect(afterZero.items.find((i) => i.productId === 'buttercroissant')).toBeUndefined();
    expect(afterZero.items).toHaveLength(1);
  });

  it('fragt bei Lieferung nach den Lieferkosten und übernimmt genannte Beträge automatisch', () => {
    const initial = createEmptyOrderState();
    const p1 = parseNaturalLanguageOrderFallback(
      'Wir brauchen 30 normale Brötchen morgen um 9 Uhr, bitte liefern.',
      initial,
      DEFAULT_BUSINESS_SETTINGS
    );
    const s1 = applyOrderPatch(initial, p1, DEFAULT_BUSINESS_SETTINGS);

    expect(s1.orderInfo.fulfillment.value).toBe('delivery');
    expect(s1.orderInfo.deliveryCostEur.value).toBeNull();
    expect(p1.missingInfo).toContain('Höhe der Lieferkosten (in €)');
    expect(p1.assistantReply.toLowerCase()).toContain('lieferkosten');

    // Folgeantwort mit Betrag "15 Euro"
    const p2 = parseNaturalLanguageOrderFallback(
      '15 Euro',
      s1,
      DEFAULT_BUSINESS_SETTINGS
    );
    const s2 = applyOrderPatch(s1, p2, DEFAULT_BUSINESS_SETTINGS);
    expect(s2.orderInfo.deliveryCostEur.value).toBe(15);

    // Explizite Nennung mit Dezimalzahl & "kostenlose Lieferung"
    const sFresh = createEmptyOrderState();
    const pExplicit = parseNaturalLanguageOrderFallback(
      'Lieferung, Lieferkosten 12,50 Euro',
      sFresh,
      DEFAULT_BUSINESS_SETTINGS
    );
    const sExplicit = applyOrderPatch(sFresh, pExplicit, DEFAULT_BUSINESS_SETTINGS);
    expect(sExplicit.orderInfo.fulfillment.value).toBe('delivery');
    expect(sExplicit.orderInfo.deliveryCostEur.value).toBe(12.5);

    const pFree = parseNaturalLanguageOrderFallback(
      'Kostenlose Lieferung',
      sFresh,
      DEFAULT_BUSINESS_SETTINGS
    );
    const sFree = applyOrderPatch(sFresh, pFree, DEFAULT_BUSINESS_SETTINGS);
    expect(sFree.orderInfo.fulfillment.value).toBe('delivery');
    expect(sFree.orderInfo.deliveryCostEur.value).toBe(0);
  });
});
