import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BUSINESS_SETTINGS,
  EXAMPLE_SCENARIOS
} from '../src/shared/catalog.js';
import { calculateOrderEconomics } from '../src/shared/calculation/engine.js';
import { buildCustomerOffer } from '../src/shared/calculation/offer.js';
import { evaluateStaffVariants } from '../src/shared/calculation/variants.js';
import { applyOrderPatch, parseNaturalLanguageOrderFallback } from '../src/shared/orderMerge.js';

describe('Angebotsisolation und Prüfstatus (Abschnitt 27.5)', () => {
  it('enthält im externen Kundenangebot keine internen Löhne, Margen, Gemeinkosten oder Personalvergleiche', () => {
    const order = EXAMPLE_SCENARIOS[0].createOrder();
    const base = calculateOrderEconomics(order, DEFAULT_BUSINESS_SETTINGS, null);
    const variants = evaluateStaffVariants(
      order,
      DEFAULT_BUSINESS_SETTINGS,
      base.materialCostEur,
      base.packagingCostEur,
      base.deliveryCostEur,
      base.netRevenueEur
    );
    const economics = calculateOrderEconomics(order, DEFAULT_BUSINESS_SETTINGS, variants[0]);
    const offer = buildCustomerOffer(order, DEFAULT_BUSINESS_SETTINGS, economics);

    const serialized = JSON.stringify(offer);
    expect(serialized).not.toContain('hourlyCostRateEur');
    expect(serialized).not.toContain('laborCostEur');
    expect(serialized).not.toContain('marginPercent');
    expect(serialized).not.toContain('overheadCostEur');
    expect(serialized).not.toContain('supervisionCostEur');

    // Summen stimmen überein: 10*3,20 + 10*3,40 + 10*1,90 = 32 + 34 + 19 = 85,00 €
    expect(offer.netTotalEur).toBe(85.0);
    expect(offer.taxAmountEur).toBe(5.95);
    expect(offer.grossTotalEur).toBe(90.95);
    // Unbestätigter Steuersatz muss als fehlende Pflichtprüfung markiert sein
    expect(offer.completeness.isComplete).toBe(false);
    expect(offer.completeness.missingFields.some((f) => f.includes('Umsatzsteuersatz'))).toBe(true);
  });

  it('wird formal vollständig, sobald alle Pflichtangaben und Steuer bestätigt sind', () => {
    const order = EXAMPLE_SCENARIOS[0].createOrder();
    const confirmedSettings = { ...DEFAULT_BUSINESS_SETTINGS, taxRateConfirmed: true };
    const economics = calculateOrderEconomics(order, confirmedSettings, null);
    const offer = buildCustomerOffer(order, confirmedSettings, economics);

    expect(offer.completeness.isComplete).toBe(true);
    expect(offer.completeness.missingFields).toHaveLength(0);
  });
});

describe('Moduswechsel ohne Datenverlust (Abschnitt 27.3)', () => {
  it('erhält alle bestätigten Auftragsdaten beim Wechsel zwischen Erfassungs- und Didaktikmodi', () => {
    let state = EXAMPLE_SCENARIOS[0].createOrder();
    state = { ...state, captureMode: 'interview', didacticMode: 'learn', helpLevel: 2 };

    const patch = parseNaturalLanguageOrderFallback(
      'Mach daraus bitte 15 Buttercroissants.',
      state,
      DEFAULT_BUSINESS_SETTINGS
    );
    state = applyOrderPatch(state, patch, DEFAULT_BUSINESS_SETTINGS);

    // Wechsel zurück auf Freie Eingabe + Assistenzmodus
    state = { ...state, captureMode: 'free', didacticMode: 'assist', helpLevel: 0 };

    expect(state.items.find((i) => i.productId === 'buttercroissant')?.quantity).toBe(15);
    expect(state.items.find((i) => i.productId === 'kaesebroetchen')?.quantity).toBe(10);
    expect(state.orderInfo.dueTime.value).toBe('09:00');
    expect(state.orderInfo.fulfillment.value).toBe('pickup');
  });
});
