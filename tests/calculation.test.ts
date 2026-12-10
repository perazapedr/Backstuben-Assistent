import { describe, expect, it } from 'vitest';
import { DEFAULT_BUSINESS_SETTINGS, createEmptyOrderState } from '../src/shared/catalog.js';
import {
  calculateItemBreakdown,
  calculateOrderEconomics,
  calculateStaffCost,
  calculateTargetNetPrice
} from '../src/shared/calculation/engine.js';
import { convertUnit, parseGermanNumber, roundCents } from '../src/shared/calculation/money.js';
import {
  calculateBreakEvenMinutes,
  evaluateStaffVariants
} from '../src/shared/calculation/variants.js';
import type { OrderState } from '../src/shared/types.js';

describe('Einheiten, deutsches Zahlenformat und Cent-Rundung', () => {
  it('rechnet Gramm in Kilogramm und Milliliter in Liter korrekt um', () => {
    expect(convertUnit(300, 'g', 'kg')).toBe(0.3);
    expect(convertUnit(250, 'ml', 'l')).toBe(0.25);
    expect(() => convertUnit(100, 'g', 'l')).toThrow();
  });

  it('parst deutsche Dezimalzahlen und lehnt ungültige Eingaben ab', () => {
    expect(parseGermanNumber('12,50')).toBe(12.5);
    expect(parseGermanNumber('1.250,75')).toBe(1250.75);
    expect(parseGermanNumber('abc')).toBeNull();
    expect(parseGermanNumber(Number.NaN)).toBeNull();
  });

  it('rundet Geldbeträge kaufmännisch ohne IEEE-754-Artefakte', () => {
    expect(roundCents(0.1 + 0.2)).toBe(0.3);
    expect(roundCents(14.583333)).toBe(14.58);
  });
});

describe('Material- und Personalkosten (inkl. Referenzfall Abschnitt 27.1)', () => {
  it('berechnet 10 Käsebrötchen mit je 30 g Käse bei 10 €/kg exakt (3,00 € Käseanteil)', () => {
    const item = {
      id: 'k1',
      productId: 'kaesebroetchen',
      name: 'Käsebrötchen (belegt)',
      quantity: 10,
      unit: 'stueck' as const,
      productionStatus: 'new_production' as const,
      unitSellingPriceNetEur: { value: 3.2, source: 'catalog' as const },
      wastePercent: 0,
      packagingCostPerUnitEur: { value: 0.12, source: 'catalog' as const }
    };
    const breakdown = calculateItemBreakdown(item, DEFAULT_BUSINESS_SETTINGS);
    const cheeseLine = breakdown.ingredientLines.find((l) => l.ingredientName.includes('Schnittkäse'));
    expect(cheeseLine?.totalQuantity).toBe(0.3);
    expect(cheeseLine?.unit).toBe('kg');
    expect(cheeseLine?.costEur).toBe(3.0);
  });

  it('erfüllt den exakten Referenzfall (Material 32 €, Azubi 15€/h 60m vs. Meister 35€/h 25m bei 95 € Netto)', () => {
    const azubiCost = calculateStaffCost(60, 15);
    const meisterCost = calculateStaffCost(25, 35);
    expect(azubiCost).toBe(15.0);
    expect(meisterCost).toBe(14.58);
    expect(roundCents(azubiCost - meisterCost)).toBe(0.42);

    const baseState: OrderState = {
      ...createEmptyOrderState(),
      orderInfo: {
        ...createEmptyOrderState().orderInfo,
        fulfillment: { value: 'pickup', source: 'user' },
        deliveryCostEur: { value: 0, source: 'user' }
      },
      items: [
        {
          id: 'ref-item',
          productId: null,
          name: 'Referenz-Auftragsposten',
          quantity: 1,
          unit: 'stueck',
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 95, source: 'user' },
          materialCostOverrideEur: { value: 32, source: 'user' },
          wastePercent: 0,
          packagingCostPerUnitEur: { value: 0, source: 'user' }
        }
      ],
      pricingMode: 'manual_net_total',
      manualNetTotalEur: 95,
      includeOverhead: false,
      includeEnergyCost: false
    };

    const azubiVariant = {
      variantId: 'azubi',
      name: 'Azubi',
      description: '',
      rolesInvolved: ['Auszubildender'],
      totalPersonMinutes: 60,
      elapsedProductionMinutes: 60,
      laborCostEur: azubiCost,
      supervisionCostEur: 0,
      totalStaffCostEur: azubiCost,
      usesSimplifiedWage: true,
      totalOrderCostsEur: 47,
      contributionMarginEur: 48,
      calculatedResultEur: 48,
      marginPercent: 50.53,
      feasibility: 'feasible' as const,
      feasibilityReasons: [],
      trainingValue: 'hoch' as const,
      trainingNote: '',
      assumptions: [],
      recommended: false,
      recommendationReason: ''
    };

    const meisterVariant = {
      ...azubiVariant,
      variantId: 'meister',
      name: 'Meister',
      totalPersonMinutes: 25,
      elapsedProductionMinutes: 25,
      laborCostEur: meisterCost,
      totalStaffCostEur: meisterCost,
      usesSimplifiedWage: false,
      totalOrderCostsEur: 46.58,
      contributionMarginEur: 48.42,
      calculatedResultEur: 48.42
    };

    const resAzubi = calculateOrderEconomics(baseState, DEFAULT_BUSINESS_SETTINGS, azubiVariant);
    const resMeister = calculateOrderEconomics(baseState, DEFAULT_BUSINESS_SETTINGS, meisterVariant);

    expect(resAzubi.totalStaffCostEur).toBe(15.0);
    expect(resAzubi.calculatedResultEur).toBe(48.0);
    expect(resMeister.totalStaffCostEur).toBe(14.58);
    expect(resMeister.calculatedResultEur).toBe(48.42);
  });

  it('lehnt negative Arbeitszeiten und negative Stundensätze ab', () => {
    expect(() => calculateStaffCost(-10, 20)).toThrow();
    expect(() => calculateStaffCost(10, -5)).toThrow();
  });
});

describe('Margen-, Aufschlags-, Zielpreis- und Steuerlogik', () => {
  it('berechnet Ziel-Nettoverkaufspreis korrekt: 100 € / (1 - 0,20) = 125,00 €', () => {
    const res = calculateTargetNetPrice(100, 20);
    expect(res.error).toBeNull();
    expect(res.targetNetPriceEur).toBe(125.0);
  });

  it('verhindert Zielmarge >= 100 % und negative Zielmargen', () => {
    expect(calculateTargetNetPrice(100, 100).targetNetPriceEur).toBeNull();
    expect(calculateTargetNetPrice(100, 100).error).toBeTruthy();
    expect(calculateTargetNetPrice(100, 120).targetNetPriceEur).toBeNull();
    expect(calculateTargetNetPrice(100, -5).targetNetPriceEur).toBeNull();
  });

  it('behandelt Nettoerlös = 0 ohne NaN/Infinity bei der Marge', () => {
    const state = {
      ...createEmptyOrderState(),
      items: [
        {
          id: 'p1',
          productId: 'normales_broetchen',
          name: 'Normales Brötchen',
          quantity: 10,
          unit: 'stueck' as const,
          productionStatus: 'new_production' as const,
          unitSellingPriceNetEur: { value: 0, source: 'user' as const },
          wastePercent: 0,
          packagingCostPerUnitEur: { value: 0, source: 'user' as const }
        }
      ],
      pricingMode: 'manual_net_total' as const,
      manualNetTotalEur: 0
    };
    const res = calculateOrderEconomics(state, DEFAULT_BUSINESS_SETTINGS, null);
    expect(res.marginPercent).toBeNull();
    expect(res.warnings.some((w) => w.includes('0,00 €'))).toBe(true);
  });

  it('verhindert Doppelzählung von Energie, wenn Energie bereits in Gemeinkosten enthalten ist', () => {
    const state = {
      ...createEmptyOrderState(),
      includeOverhead: true,
      includeEnergyCost: true
    };
    const res = calculateOrderEconomics(state, DEFAULT_BUSINESS_SETTINGS, null);
    expect(res.energyCostEur).toBe(0);
    expect(res.warnings.some((w) => w.includes('Doppelzählungsschutz'))).toBe(true);
  });

  it('berechnet Break-Even-Zeitpunkt korrekt', () => {
    const be = calculateBreakEvenMinutes(60, 15, 35);
    expect(be.breakEvenMinutes).toBeCloseTo(25.7, 1);
  });

  it('unterscheidet Personenarbeitszeit vs. verstrichene Zeit bei paralleler Team-Variante', () => {
    const state = {
      ...createEmptyOrderState(),
      items: [
        {
          id: 'k1',
          productId: 'kaesebroetchen',
          name: 'Käsebrötchen (belegt)',
          quantity: 20,
          unit: 'stueck' as const,
          productionStatus: 'new_production' as const,
          unitSellingPriceNetEur: { value: 3.2, source: 'catalog' as const },
          wastePercent: 3,
          packagingCostPerUnitEur: { value: 0.12, source: 'catalog' as const }
        }
      ]
    };
    const variants = evaluateStaffVariants(state, DEFAULT_BUSINESS_SETTINGS, 12, 2.4, 0, 64);
    const kombi = variants.find((v) => v.variantId === 'variant_kombi');
    expect(kombi).toBeDefined();
    expect(kombi!.totalPersonMinutes).toBeGreaterThan(kombi!.elapsedProductionMinutes);
  });

  it('empfiehlt niemals eine unzulässige oder zu späte Variante', () => {
    const state = {
      ...createEmptyOrderState(),
      orderInfo: {
        ...createEmptyOrderState().orderInfo,
        dueTime: { value: 'In 25 min', source: 'user' as const }
      },
      items: [
        {
          id: 'c1',
          productId: 'buttercroissant',
          name: 'Buttercroissant',
          quantity: 20,
          unit: 'stueck' as const,
          productionStatus: 'new_production' as const,
          unitSellingPriceNetEur: { value: 1.9, source: 'catalog' as const },
          wastePercent: 2,
          packagingCostPerUnitEur: { value: 0.06, source: 'catalog' as const }
        }
      ]
    };
    const variants = evaluateStaffVariants(state, DEFAULT_BUSINESS_SETTINGS, 10, 1.2, 0, 38);
    const azubi = variants.find((v) => v.variantId === 'variant_azubi');
    expect(azubi?.feasibility).toBe('infeasible');
    expect(azubi?.recommended).toBe(false);
    for (const v of variants) {
      if (v.recommended) {
        expect(v.feasibility).toBe('feasible');
      }
    }
  });

  it('ergibt bei typischen Bäckereibestellungen (inkl. Lieferung) einen realistischen Gewinn statt Dauerverlust', () => {
    const order: OrderState = {
      ...createEmptyOrderState(),
      orderInfo: {
        ...createEmptyOrderState().orderInfo,
        fulfillment: { value: 'delivery', source: 'user' },
        deliveryCostEur: { value: 40, source: 'user' }
      },
      items: [
        {
          id: 'b1',
          productId: 'normales_broetchen',
          name: 'Normales Brötchen',
          quantity: 20,
          unit: 'stueck',
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 0.5, source: 'catalog' },
          wastePercent: 3,
          packagingCostPerUnitEur: { value: 0.03, source: 'catalog' }
        },
        {
          id: 'k1',
          productId: 'kaesebroetchen',
          name: 'Käsebrötchen (belegt)',
          quantity: 10,
          unit: 'stueck',
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 3.4, source: 'catalog' },
          wastePercent: 3,
          packagingCostPerUnitEur: { value: 0.12, source: 'catalog' }
        },
        {
          id: 'c1',
          productId: 'buttercroissant',
          name: 'Buttercroissant',
          quantity: 5,
          unit: 'stueck',
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 2.1, source: 'catalog' },
          wastePercent: 2,
          packagingCostPerUnitEur: { value: 0.06, source: 'catalog' }
        }
      ]
    };

    const base = calculateOrderEconomics(order, DEFAULT_BUSINESS_SETTINGS, null);
    const variants = evaluateStaffVariants(
      order,
      DEFAULT_BUSINESS_SETTINGS,
      base.materialCostEur,
      base.packagingCostEur,
      base.deliveryCostEur,
      base.netRevenueEur
    );
    const active = variants.find((v) => v.variantId === 'variant_kombi') ?? variants[0];
    const res = calculateOrderEconomics(order, DEFAULT_BUSINESS_SETTINGS, active);

    // 20*0,50 + 10*3,40 + 5*2,10 + 40 Lieferung = 10 + 34 + 10,50 + 40 = 94,50 € Netto
    expect(res.netRevenueEur).toBe(94.5);
    expect(res.calculatedResultEur).not.toBeNull();
    expect(res.calculatedResultEur!).toBeGreaterThan(15);
    expect(res.marginPercent!).toBeGreaterThan(15);
  });
});
