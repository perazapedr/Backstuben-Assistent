import { describe, expect, it } from 'vitest';
import { DEFAULT_BUSINESS_SETTINGS, EXAMPLE_SCENARIOS } from '../src/shared/catalog.js';
import {
  SIMULATOR_LESSONS,
  SIMULATOR_PRESETS,
  calculateSimulation,
  createSimulatorStateFromOrder,
  createSimulatorStateFromOrderItem,
  generateCorrelationCurve,
  generateQuantityCurve,
  generateSensitivityAnalysis
} from '../src/shared/calculation/simulator.js';

describe('Backstuben-Regler Simulations-Engine', () => {
  it('berechnet Ofensprung korrekt (120 vs. 125 Brötchen bei Ofenkapazität 120)', () => {
    const oneBatch = calculateSimulation({
      ...SIMULATOR_PRESETS.weizenbroetchen,
      zielStueck: 120,
      ofenKapazitaet: 120,
      ausschussPct: 0
    });
    const twoBatches = calculateSimulation({
      ...SIMULATOR_PRESETS.weizenbroetchen,
      zielStueck: 125,
      ofenKapazitaet: 120,
      ausschussPct: 0
    });

    expect(oneBatch.backgaenge).toBe(1);
    expect(twoBatches.backgaenge).toBe(2);
    expect(twoBatches.energiekosten).toBeCloseTo(oneBatch.energiekosten * 2, 4);
    expect(twoBatches.energieProStueck).toBeGreaterThan(oneBatch.energieProStueck);
  });

  it('berechnet Ausschuss-Mehrkosten realistisch (0 % vs. 15 % Ausschuss beim Croissant)', () => {
    const lesson = SIMULATOR_LESSONS.find((l) => l.id === 'ausschuss')!;
    const res = calculateSimulation({
      ...SIMULATOR_PRESETS.buttercroissant,
      ...lesson.patch
    });
    expect(res.teiglinge).toBeGreaterThan(res.verkaufsfaehigeStueck);
    expect(res.ausschussStueck).toBe(res.teiglinge - res.verkaufsfaehigeStueck);
    expect(res.ausschussMehrkosten).toBeGreaterThan(0);
  });

  it('berechnet Teigausbeute (TA) und Mengenrabatt auf Mehl korrekt', () => {
    const res = calculateSimulation({
      ...SIMULATOR_PRESETS.roggenmischbrot,
      zielStueck: 50,
      staffelpreisAktiv: true
    });
    expect(res.taNetto).toBeCloseTo(172, 1);
    expect(res.mehlKg).toBeGreaterThan(25);
    expect(res.mehlRabattPct).toBe(6);
  });

  it('ermittelt Break-Even-Stückzahl, Mengenkurve, Korrelation und Sensitivitäts-Tornado', () => {
    const base = SIMULATOR_PRESETS.weizenbroetchen;
    const simRes = calculateSimulation(base);
    expect(simRes.breakEvenStueck).not.toBeNull();
    expect(simRes.breakEvenStueck!).toBeGreaterThan(0);

    const qty = generateQuantityCurve(base);
    expect(qty.points.length).toBeGreaterThan(10);
    // Bei 120 Ofenkapazität und 4 % Ausschuss liegt der Ofensprung bei 115 -> 116 verkaufsfähigen Stück
    const beforeJump = qty.points.find((p) => p.n === 115);
    const afterJump = qty.points.find((p) => p.n === 116);
    expect(beforeJump?.backgaenge).toBe(1);
    expect(afterJump?.backgaenge).toBe(2);

    const corr = generateCorrelationCurve(base, 'wasserPct', 'taBrutto');
    expect(corr.points.length).toBeGreaterThan(10);
    expect(corr.points[corr.points.length - 1].y).toBeGreaterThan(corr.points[0].y);

    const sens = generateSensitivityAnalysis(base);
    expect(sens.items.length).toBe(7);
    expect(sens.items[0].spanPct).toBeGreaterThanOrEqual(sens.items[1].spanPct);
  });

  it('kann Eckdaten aus einem bestehenden Auftrag übernehmen', () => {
    const order = EXAMPLE_SCENARIOS[0].createOrder();
    const derived = createSimulatorStateFromOrder(order, DEFAULT_BUSINESS_SETTINGS);
    expect(derived.zielStueck).toBe(10);
    expect(derived.label).toContain('aus Auftrag');
  });

  it('erstellt exakte Simulator-Zustände für konkrete Auftragsprodukte (Brot, Käsebrötchen, Nudelsalat)', () => {
    const brotState = createSimulatorStateFromOrderItem(
      {
        id: 'i-brot',
        productId: 'brot',
        name: 'Handwerksbrot (750 g Laib)',
        quantity: 13,
        unit: 'stueck',
        productionStatus: 'new_production',
        unitSellingPriceNetEur: { value: 4.8, source: 'catalog' },
        wastePercent: 0,
        packagingCostPerUnitEur: { value: 0.1, source: 'catalog' }
      },
      DEFAULT_BUSINESS_SETTINGS
    );
    expect(brotState.label).toBe('Handwerksbrot (750 g Laib)');
    expect(brotState.zielStueck).toBe(13);
    expect(brotState.ofenKapazitaet).toBe(24);
    const brotSim = calculateSimulation(brotState);
    expect(brotSim.verkaufsfaehigeStueck).toBe(13);
    expect(brotSim.rohstoffkosten).toBeGreaterThan(0);

    const kaeseState = createSimulatorStateFromOrderItem(
      {
        id: 'i-kaese',
        productId: 'kaesebroetchen',
        name: 'Käsebrötchen (belegt)',
        quantity: 10,
        unit: 'stueck',
        productionStatus: 'new_production',
        unitSellingPriceNetEur: { value: 3.2, source: 'catalog' },
        wastePercent: 0,
        packagingCostPerUnitEur: { value: 0.12, source: 'catalog' }
      },
      DEFAULT_BUSINESS_SETTINGS
    );
    const kaeseSim = calculateSimulation(kaeseState);
    // 10 Käsebrötchen * 30g Gouda = 0,3 kg * 10 € = 3,00 € nur für Käse
    const gouda = kaeseSim.zutatenBerechnet.find((z) => z.id === 'kaese');
    expect(gouda?.mengeKg).toBeCloseTo(0.3, 3);
    expect(gouda?.kosten).toBeCloseTo(3.0, 2);

    const salatState = createSimulatorStateFromOrderItem(
      {
        id: 'i-salat',
        productId: 'nudelsalat_portion',
        name: 'Nudelsalat (Portion 200 g)',
        quantity: 5,
        unit: 'stueck',
        productionStatus: 'new_production',
        unitSellingPriceNetEur: { value: 2.9, source: 'catalog' },
        wastePercent: 0,
        packagingCostPerUnitEur: { value: 0.18, source: 'catalog' }
      },
      DEFAULT_BUSINESS_SETTINGS
    );
    const salatSim = calculateSimulation(salatState);
    expect(salatSim.energiekosten).toBe(0);
    // 5 * 200g = 1,0 kg Nudelsalat * 7,20 €/kg = 7,20 €
    expect(salatSim.rohstoffkosten).toBeCloseTo(7.2, 2);
  });
});
