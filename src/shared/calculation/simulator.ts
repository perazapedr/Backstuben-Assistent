import type { BusinessSettings, OrderItem, OrderState } from '../types.js';
import { convertUnit } from './money.js';

export type IngredientType = 'mehl' | 'wasser' | 'sonstiges';

export interface SimulatorIngredient {
  id: string;
  name: string;
  pct: number;
  preisPerKg: number;
  typ: IngredientType;
}

export interface SimulatorState {
  presetId: string;
  label: string;
  teigeinlageG: number;
  wasserPct: number;
  backverlustPct: number;
  ausschussPct: number;
  zielStueck: number;
  ofenKapazitaet: number;
  energieProBackgang: number;
  ruestzeitMin: number;
  stueckzeitSek: number;
  stundensatz: number;
  vkBrutto: number;
  mwstPct: number;
  rohstoffFaktorPct: number;
  staffelpreisAktiv: boolean;
  zutaten: SimulatorIngredient[];
}

export interface SimulatorIngredientResult {
  id: string;
  name: string;
  typ: IngredientType;
  pct: number;
  baeckerPctAufMehl: number;
  mengeKg: number;
  mengeG: number;
  effektiverPreisPerKg: number;
  kosten: number;
}

export interface SimulatorResult {
  teigeinlageG: number;
  endgewichtG: number;
  backverlustPct: number;
  ausschussPct: number;
  wasserPct: number;
  taNetto: number;
  taBrutto: number;
  verkaufsfaehigeStueck: number;
  teiglinge: number;
  ausschussStueck: number;
  gesamtTeigKg: number;
  mehlKg: number;
  mehlRabattPct: number;
  zutatenBerechnet: SimulatorIngredientResult[];
  rohstoffkosten: number;
  personalkosten: number;
  energiekosten: number;
  gesamtkosten: number;
  backgaenge: number;
  ofenKapazitaet: number;
  ofenAuslastungPct: number;
  freiePlaetzeImOfen: number;
  ruestzeitMin: number;
  stueckzeitMin: number;
  arbeitszeitMin: number;
  stueckkosten: number;
  rohstoffProStueck: number;
  personalProStueck: number;
  energieProStueck: number;
  vkBrutto: number;
  vkNetto: number;
  mwstPct: number;
  umsatzNetto: number;
  gewinn: number;
  gewinnProStueck: number;
  margePct: number;
  ausschussMehrkosten: number;
  breakEvenStueck: number | null;
  breakEvenSprungUnsicher: boolean;
}

export interface SimulatorLesson {
  id: string;
  titel: string;
  kurz: string;
  hinweis: string;
  patch: Partial<SimulatorState>;
}

export interface SimulatorSkillProfile {
  id: string;
  label: string;
  ausschussPct: number;
  zeitFaktor: number;
  stundensatz: number;
}

export const SIMULATOR_PRESETS: Record<string, SimulatorState> = {
  weizenbroetchen: {
    presetId: 'weizenbroetchen',
    label: 'Weizenbrötchen (Standard)',
    teigeinlageG: 58,
    wasserPct: 58,
    backverlustPct: 14,
    ausschussPct: 4,
    zielStueck: 180,
    ofenKapazitaet: 120,
    energieProBackgang: 4.8,
    ruestzeitMin: 25,
    stueckzeitSek: 6,
    stundensatz: 34,
    vkBrutto: 0.55,
    mwstPct: 7,
    rohstoffFaktorPct: 0,
    staffelpreisAktiv: false,
    zutaten: [
      { id: 'mehl550', name: 'Weizenmehl Type 550', pct: 100, preisPerKg: 0.92, typ: 'mehl' },
      { id: 'wasser', name: 'Wasser', pct: 58, preisPerKg: 0.005, typ: 'wasser' },
      { id: 'hefe', name: 'Frischhefe', pct: 3.0, preisPerKg: 3.4, typ: 'sonstiges' },
      { id: 'salz', name: 'Salz', pct: 2.0, preisPerKg: 0.45, typ: 'sonstiges' },
      { id: 'backmittel', name: 'Backmittel / Malz', pct: 2.0, preisPerKg: 4.8, typ: 'sonstiges' },
      { id: 'fett', name: 'Backfett / Margarine', pct: 2.0, preisPerKg: 3.1, typ: 'sonstiges' }
    ]
  },
  roggenmischbrot: {
    presetId: 'roggenmischbrot',
    label: 'Roggenmischbrot 70/30',
    teigeinlageG: 1150,
    wasserPct: 72,
    backverlustPct: 13,
    ausschussPct: 3,
    zielStueck: 40,
    ofenKapazitaet: 24,
    energieProBackgang: 7.5,
    ruestzeitMin: 35,
    stueckzeitSek: 38,
    stundensatz: 36,
    vkBrutto: 4.6,
    mwstPct: 7,
    rohstoffFaktorPct: 0,
    staffelpreisAktiv: false,
    zutaten: [
      { id: 'roggen1150', name: 'Roggenmehl Type 1150', pct: 70, preisPerKg: 0.98, typ: 'mehl' },
      { id: 'weizen1050', name: 'Weizenmehl Type 1050', pct: 30, preisPerKg: 0.95, typ: 'mehl' },
      { id: 'wasser', name: 'Wasser (inkl. Sauerteig)', pct: 72, preisPerKg: 0.005, typ: 'wasser' },
      { id: 'salz', name: 'Salz', pct: 2.1, preisPerKg: 0.45, typ: 'sonstiges' },
      { id: 'hefe', name: 'Frischhefe', pct: 1.2, preisPerKg: 3.4, typ: 'sonstiges' },
      { id: 'gewuerz', name: 'Brotgewürz', pct: 0.5, preisPerKg: 14.0, typ: 'sonstiges' }
    ]
  },
  buttercroissant: {
    presetId: 'buttercroissant',
    label: 'Buttercroissant (Plunder)',
    teigeinlageG: 75,
    wasserPct: 48,
    backverlustPct: 12,
    ausschussPct: 8,
    zielStueck: 96,
    ofenKapazitaet: 48,
    energieProBackgang: 4.2,
    ruestzeitMin: 45,
    stueckzeitSek: 18,
    stundensatz: 36,
    vkBrutto: 2.1,
    mwstPct: 7,
    rohstoffFaktorPct: 0,
    staffelpreisAktiv: false,
    zutaten: [
      { id: 'mehl550', name: 'Weizenmehl Type 550', pct: 100, preisPerKg: 0.92, typ: 'mehl' },
      { id: 'milchwasser', name: 'Milch / Wasser', pct: 48, preisPerKg: 0.65, typ: 'wasser' },
      { id: 'tourierbutter', name: 'Butter zum Tourieren', pct: 45, preisPerKg: 8.9, typ: 'sonstiges' },
      { id: 'zucker', name: 'Zucker', pct: 10, preisPerKg: 1.25, typ: 'sonstiges' },
      { id: 'hefe', name: 'Frischhefe', pct: 4.5, preisPerKg: 3.4, typ: 'sonstiges' },
      { id: 'salz', name: 'Salz', pct: 2.0, preisPerKg: 0.45, typ: 'sonstiges' },
      { id: 'ei', name: 'Ei', pct: 8.0, preisPerKg: 4.2, typ: 'sonstiges' }
    ]
  },
  dinkelvollkorn: {
    presetId: 'dinkelvollkorn',
    label: 'Dinkel-Vollkornbrot (Kasten)',
    teigeinlageG: 900,
    wasserPct: 82,
    backverlustPct: 11,
    ausschussPct: 2,
    zielStueck: 32,
    ofenKapazitaet: 20,
    energieProBackgang: 6.9,
    ruestzeitMin: 30,
    stueckzeitSek: 24,
    stundensatz: 35,
    vkBrutto: 4.95,
    mwstPct: 7,
    rohstoffFaktorPct: 0,
    staffelpreisAktiv: false,
    zutaten: [
      { id: 'dinkelvk', name: 'Dinkel-Vollkornmehl', pct: 100, preisPerKg: 1.85, typ: 'mehl' },
      { id: 'wasser', name: 'Wasser (Quellstück)', pct: 82, preisPerKg: 0.005, typ: 'wasser' },
      { id: 'saaten', name: 'Körner (Leinsaat/Sonnenbl.)', pct: 15, preisPerKg: 3.2, typ: 'sonstiges' },
      { id: 'salz', name: 'Salz', pct: 2.2, preisPerKg: 0.45, typ: 'sonstiges' },
      { id: 'hefe', name: 'Frischhefe', pct: 2.0, preisPerKg: 3.4, typ: 'sonstiges' },
      { id: 'honig', name: 'Honig / Sirup', pct: 2.0, preisPerKg: 5.5, typ: 'sonstiges' }
    ]
  }
};

export const SIMULATOR_LESSONS: SimulatorLesson[] = [
  {
    id: 'ofensprung',
    titel: '2. Backgang',
    kurz: '120 vs. 125 Brötchen',
    hinweis:
      'Schon 5 Brötchen mehr brauchen einen zweiten Backgang. Dadurch springen die Ofenkosten pro Stück plötzlich nach oben.',
    patch: {
      ...SIMULATOR_PRESETS.weizenbroetchen,
      zielStueck: 125,
      ofenKapazitaet: 120,
      ausschussPct: 0
    }
  },
  {
    id: 'ausschuss',
    titel: 'Viel Ausschuss',
    kurz: '15 % kaputt beim Croissant',
    hinweis:
      'Kaputte Stücke kosten trotzdem teure Butter, Backgang und Arbeitszeit – der Break-Even rückt deutlich nach hinten.',
    patch: {
      ...SIMULATOR_PRESETS.buttercroissant,
      zielStueck: 96,
      ausschussPct: 15,
      stueckzeitSek: 28,
      stundensatz: 10.5
    }
  },
  {
    id: 'ta_effekt',
    titel: 'Mehr Wasser (TA)',
    kurz: 'TA 172 vs. TA 180 beim Brot',
    hinweis:
      'Mehr Wasser im Teig ergibt mehr Teig aus derselben Mehlmenge und senkt die Rohstoffkosten pro Stück.',
    patch: {
      ...SIMULATOR_PRESETS.roggenmischbrot,
      wasserPct: 80,
      zielStueck: 48
    }
  },
  {
    id: 'kleinserie',
    titel: 'Kleine Menge',
    kurz: 'Nur 20 Brote backen',
    hinweis:
      'Vorbereiten und Putzen dauern immer gleich lang. Bei nur 20 Broten wird jedes einzelne Brot deutlich teurer.',
    patch: {
      ...SIMULATOR_PRESETS.roggenmischbrot,
      zielStueck: 20,
      ausschussPct: 2
    }
  }
];

export const SIMULATOR_SKILL_PROFILES: SimulatorSkillProfile[] = [
  { id: 'meister', label: 'Meister / Geselle (34 €/h)', ausschussPct: 2, zeitFaktor: 1.0, stundensatz: 34 },
  { id: 'azubi2', label: 'Azubi 2./3. Jahr (15 €/h)', ausschussPct: 6, zeitFaktor: 1.35, stundensatz: 15 },
  { id: 'azubi1', label: 'Azubi 1. Jahr (10 €/h)', ausschussPct: 12, zeitFaktor: 1.8, stundensatz: 10 }
];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function getMehlStaffelRabattPct(mehlKg: number, active: boolean): number {
  if (!active) return 0;
  if (mehlKg >= 100) return 14;
  if (mehlKg >= 25) return 6;
  return 0;
}

function applyWaterPctToZutaten(
  zutaten: SimulatorIngredient[],
  wasserPct: number
): SimulatorIngredient[] {
  const list = zutaten.map((z) => ({ ...z }));
  const waterItems = list.filter((z) => z.typ === 'wasser');
  if (waterItems.length === 0) return list;
  const currentSum = waterItems.reduce((acc, z) => acc + z.pct, 0);
  if (waterItems.length === 1 || currentSum <= 0) {
    waterItems[0].pct = wasserPct;
    for (let i = 1; i < waterItems.length; i++) waterItems[i].pct = 0;
  } else {
    const factor = wasserPct / currentSum;
    for (const z of waterItems) {
      z.pct = Math.round(z.pct * factor * 10) / 10;
    }
  }
  return list;
}

function calculateBase(state: SimulatorState, overrideAusschussPct?: number): Omit<
  SimulatorResult,
  'ausschussMehrkosten' | 'breakEvenStueck' | 'breakEvenSprungUnsicher'
> {
  const teigeinlageG = clamp(Number(state.teigeinlageG) || 50, 10, 5000);
  const backverlustPct = clamp(Number(state.backverlustPct) || 0, 0, 50);
  const ausschussPct = clamp(
    overrideAusschussPct !== undefined ? overrideAusschussPct : Number(state.ausschussPct) || 0,
    0,
    70
  );
  const wasserPct = clamp(Number(state.wasserPct) || 0, 0, 200);
  const ofenKapazitaet = Math.max(1, Math.round(Number(state.ofenKapazitaet) || 1));
  const energieProBackgang = Math.max(0, Number(state.energieProBackgang) || 0);
  const ruestzeitMin = Math.max(0, Number(state.ruestzeitMin) || 0);
  const stueckzeitSek = Math.max(0, Number(state.stueckzeitSek) || 0);
  const stundensatz = Math.max(0, Number(state.stundensatz) || 0);
  const vkBrutto = Math.max(0, Number(state.vkBrutto) || 0);
  const mwstPct = clamp(Number(state.mwstPct) || 0, 0, 30);
  const rohstoffFaktorPct = clamp(Number(state.rohstoffFaktorPct) || 0, -50, 150);

  const zutaten = applyWaterPctToZutaten(state.zutaten, wasserPct);
  let sumFlourPct = 0;
  let sumWaterPct = 0;
  let sumAllPct = 0;

  for (const z of zutaten) {
    sumAllPct += z.pct;
    if (z.typ === 'mehl') sumFlourPct += z.pct;
    if (z.typ === 'wasser') sumWaterPct += z.pct;
  }
  if (sumFlourPct <= 0) sumFlourPct = 100;
  if (sumAllPct <= 0) sumAllPct = 100;

  const taNetto = ((sumFlourPct + sumWaterPct) / sumFlourPct) * 100;
  const taBrutto = (sumAllPct / sumFlourPct) * 100;

  const verkaufsfaehigeStueck = Math.max(1, Math.round(Number(state.zielStueck) || 1));
  const goodRatio = Math.max(0.05, 1 - ausschussPct / 100);
  const teiglinge = Math.ceil(verkaufsfaehigeStueck / goodRatio);
  const ausschussStueck = teiglinge - verkaufsfaehigeStueck;
  const gesamtTeigKg = (teiglinge * teigeinlageG) / 1000;
  const mehlKg = gesamtTeigKg * (sumFlourPct / sumAllPct);

  const endgewichtG = teigeinlageG * (1 - backverlustPct / 100);
  const mehlRabattPct = getMehlStaffelRabattPct(mehlKg, state.staffelpreisAktiv);
  const rohstoffMult = 1 + rohstoffFaktorPct / 100;

  let rohstoffkosten = 0;
  const zutatenBerechnet: SimulatorIngredientResult[] = zutaten.map((z) => {
    const mengeKg = gesamtTeigKg * (z.pct / sumAllPct);
    const rabatt = z.typ === 'mehl' ? 1 - mehlRabattPct / 100 : 1;
    const effektiverPreisPerKg = z.preisPerKg * rohstoffMult * rabatt;
    const kosten = mengeKg * effektiverPreisPerKg;
    rohstoffkosten += kosten;
    return {
      id: z.id,
      name: z.name,
      typ: z.typ,
      pct: z.pct,
      baeckerPctAufMehl: (z.pct / sumFlourPct) * 100,
      mengeKg,
      mengeG: mengeKg * 1000,
      effektiverPreisPerKg,
      kosten
    };
  });

  const backgaenge = teiglinge > 0 ? Math.ceil(teiglinge / ofenKapazitaet) : 0;
  const ofenKapazitaetGesamt = backgaenge * ofenKapazitaet;
  const ofenAuslastungPct =
    ofenKapazitaetGesamt > 0 ? (teiglinge / ofenKapazitaetGesamt) * 100 : 0;
  const freiePlaetzeImOfen = Math.max(0, ofenKapazitaetGesamt - teiglinge);
  const energiekosten = backgaenge * energieProBackgang;

  const stueckzeitMin = (teiglinge * stueckzeitSek) / 60;
  const arbeitszeitMin = ruestzeitMin + stueckzeitMin;
  const personalkosten = (arbeitszeitMin / 60) * stundensatz;

  const gesamtkosten = rohstoffkosten + personalkosten + energiekosten;

  const stueckkosten = gesamtkosten / verkaufsfaehigeStueck;
  const rohstoffProStueck = rohstoffkosten / verkaufsfaehigeStueck;
  const personalProStueck = personalkosten / verkaufsfaehigeStueck;
  const energieProStueck = energiekosten / verkaufsfaehigeStueck;

  const vkNetto = vkBrutto / (1 + mwstPct / 100);
  const umsatzNetto = verkaufsfaehigeStueck * vkNetto;
  const gewinn = umsatzNetto - gesamtkosten;
  const gewinnProStueck = vkNetto - stueckkosten;
  const margePct = umsatzNetto > 0 ? (gewinn / umsatzNetto) * 100 : 0;

  return {
    teigeinlageG,
    endgewichtG,
    backverlustPct,
    ausschussPct,
    wasserPct,
    taNetto,
    taBrutto,
    verkaufsfaehigeStueck,
    teiglinge,
    ausschussStueck,
    gesamtTeigKg,
    mehlKg,
    mehlRabattPct,
    zutatenBerechnet,
    rohstoffkosten,
    personalkosten,
    energiekosten,
    gesamtkosten,
    backgaenge,
    ofenKapazitaet,
    ofenAuslastungPct,
    freiePlaetzeImOfen,
    ruestzeitMin,
    stueckzeitMin,
    arbeitszeitMin,
    stueckkosten,
    rohstoffProStueck,
    personalProStueck,
    energieProStueck,
    vkBrutto,
    vkNetto,
    mwstPct,
    umsatzNetto,
    gewinn,
    gewinnProStueck,
    margePct
  };
}

export function findBreakEven(
  state: SimulatorState,
  maxScan = 2500
): { breakEvenStueck: number | null; sprungUnsicher: boolean } {
  let firstPositive: number | null = null;
  let lastNegativeAfterPositive = false;

  for (let n = 1; n <= maxScan; n++) {
    const res = calculateBase({ ...state, zielStueck: n });
    if (res.gewinn >= 0 && firstPositive === null) {
      firstPositive = n;
    } else if (firstPositive !== null && res.gewinn < 0) {
      lastNegativeAfterPositive = true;
    }
  }

  return { breakEvenStueck: firstPositive, sprungUnsicher: lastNegativeAfterPositive };
}

export function calculateSimulation(state: SimulatorState): SimulatorResult {
  const base = calculateBase(state);
  let ausschussMehrkosten = 0;
  if (base.ausschussPct > 0 && base.verkaufsfaehigeStueck > 0) {
    const zeroWaste = calculateBase(state, 0);
    ausschussMehrkosten = Math.max(0, base.gesamtkosten - zeroWaste.gesamtkosten);
  }
  const be = findBreakEven(state);
  return {
    ...base,
    ausschussMehrkosten,
    breakEvenStueck: be.breakEvenStueck,
    breakEvenSprungUnsicher: be.sprungUnsicher
  };
}

export interface QuantityCurvePoint {
  n: number;
  stueckkosten: number;
  rohstoffProStueck: number;
  personalProStueck: number;
  energieProStueck: number;
  vkNetto: number;
  gewinn: number;
  backgaenge: number;
}

export function generateQuantityCurve(state: SimulatorState): {
  points: QuantityCurvePoint[];
  currentN: number;
  upperN: number;
  vkNetto: number;
} {
  const currentRes = calculateBase(state);
  const currentN = currentRes.verkaufsfaehigeStueck;
  const upper = Math.max(Math.ceil(currentN * 2.0), currentRes.ofenKapazitaet * 3, 60);
  const step = Math.max(1, Math.floor(upper / 120));

  const targetValues = new Set<number>();
  for (let n = Math.max(5, step); n <= upper; n += step) {
    targetValues.add(n);
  }
  targetValues.add(currentN);

  const goodRatio = Math.max(0.05, 1 - currentRes.ausschussPct / 100);
  for (let k = 1; k <= 5; k++) {
    const capTeiglinge = k * currentRes.ofenKapazitaet;
    const capGood = Math.floor(capTeiglinge * goodRatio);
    if (capGood >= 1 && capGood <= upper) {
      targetValues.add(capGood);
      if (capGood + 1 <= upper) targetValues.add(capGood + 1);
    }
  }

  const sortedN = Array.from(targetValues).sort((a, b) => a - b);
  const points: QuantityCurvePoint[] = sortedN.map((n) => {
    const r = calculateBase({ ...state, zielStueck: n });
    return {
      n,
      stueckkosten: r.stueckkosten,
      rohstoffProStueck: r.rohstoffProStueck,
      personalProStueck: r.personalProStueck,
      energieProStueck: r.energieProStueck,
      vkNetto: r.vkNetto,
      gewinn: r.gewinn,
      backgaenge: r.backgaenge
    };
  });

  return { points, currentN, upperN: upper, vkNetto: currentRes.vkNetto };
}

export type CorrelationXKey =
  | 'zielStueck'
  | 'wasserPct'
  | 'ausschussPct'
  | 'stueckzeitSek'
  | 'rohstoffFaktorPct'
  | 'ruestzeitMin'
  | 'vkBrutto';

export type CorrelationYKey =
  | 'stueckkosten'
  | 'gewinn'
  | 'gewinnProStueck'
  | 'margePct'
  | 'taBrutto';

export const CORRELATION_X_META: Record<
  CorrelationXKey,
  { label: string; unit: string; min: number; max: number; steps: number }
> = {
  zielStueck: { label: 'Verkaufs-Menge', unit: 'Stk', min: 10, max: 400, steps: 50 },
  wasserPct: { label: 'Wasser im Teig', unit: '%', min: 40, max: 105, steps: 40 },
  ausschussPct: { label: 'Ausschuss', unit: '%', min: 0, max: 30, steps: 30 },
  stueckzeitSek: { label: 'Formzeit pro Stück', unit: 'Sek', min: 2, max: 60, steps: 40 },
  rohstoffFaktorPct: { label: 'Zutatenpreise', unit: '%', min: -30, max: 80, steps: 40 },
  ruestzeitMin: { label: 'Vorbereiten & Putzen', unit: 'Min', min: 5, max: 90, steps: 40 },
  vkBrutto: { label: 'Ladenpreis (brutto)', unit: '€', min: 0.25, max: 8.0, steps: 45 }
};

export const CORRELATION_Y_META: Record<
  CorrelationYKey,
  { label: string; unit: string; decimals: number }
> = {
  stueckkosten: { label: 'Kosten pro Stück', unit: '€', decimals: 2 },
  gewinn: { label: 'Gewinn gesamt (Netto)', unit: '€', decimals: 2 },
  gewinnProStueck: { label: 'Gewinn pro Stück', unit: '€', decimals: 2 },
  margePct: { label: 'Gewinn-Marge', unit: '%', decimals: 1 },
  taBrutto: { label: 'Teigausbeute (TA)', unit: 'TA', decimals: 1 }
};

export function generateCorrelationCurve(
  state: SimulatorState,
  xKey: CorrelationXKey,
  yKey: CorrelationYKey
) {
  const xMeta = CORRELATION_X_META[xKey];
  const yMeta = CORRELATION_Y_META[yKey];

  let minVal = xMeta.min;
  let maxVal = xMeta.max;
  if (xKey === 'zielStueck') {
    minVal = 10;
    maxVal = Math.max(280, state.zielStueck * 2);
  } else if (xKey === 'vkBrutto') {
    minVal = Math.max(0.2, Math.round(state.vkBrutto * 0.5 * 100) / 100);
    maxVal = Math.max(1.2, Math.round(state.vkBrutto * 1.8 * 100) / 100);
  }

  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= xMeta.steps; i++) {
    const xVal = minVal + ((maxVal - minVal) * i) / xMeta.steps;
    const sim: SimulatorState = {
      ...state,
      [xKey]: xKey === 'zielStueck' ? Math.round(xVal) : xVal
    };
    const res = calculateBase(sim);
    points.push({ x: xVal, y: res[yKey] });
  }

  const curRes = calculateBase(state);
  return {
    xKey,
    yKey,
    xMeta,
    yMeta,
    points,
    currentPoint: { x: state[xKey], y: curRes[yKey] }
  };
}

export interface SensitivityLeverResult {
  key: string;
  label: string;
  minDeltaPct: number;
  maxDeltaPct: number;
  spanPct: number;
}

export function generateSensitivityAnalysis(state: SimulatorState): {
  baseStueckkosten: number;
  items: SensitivityLeverResult[];
} {
  const base = calculateBase(state);
  const baseCost = base.stueckkosten || 0.0001;

  const levers: Array<{
    key: string;
    label: string;
    lowPatch: Partial<SimulatorState>;
    highPatch: Partial<SimulatorState>;
  }> = [
    {
      key: 'stueckzeitSek',
      label: 'Tempo beim Formen (±25 %)',
      lowPatch: { stueckzeitSek: Math.max(1, state.stueckzeitSek * 0.75) },
      highPatch: { stueckzeitSek: state.stueckzeitSek * 1.25 }
    },
    {
      key: 'ausschussPct',
      label: 'Ausschuss (±5 %-Punkte)',
      lowPatch: { ausschussPct: Math.max(0, state.ausschussPct - 5) },
      highPatch: { ausschussPct: Math.min(60, state.ausschussPct + 5) }
    },
    {
      key: 'rohstoffFaktorPct',
      label: 'Zutatenpreise (±20 %)',
      lowPatch: { rohstoffFaktorPct: state.rohstoffFaktorPct - 20 },
      highPatch: { rohstoffFaktorPct: state.rohstoffFaktorPct + 20 }
    },
    {
      key: 'zielStueck',
      label: 'Stückzahl / Menge (±30 %)',
      lowPatch: { zielStueck: Math.max(5, Math.round(state.zielStueck * 0.7)) },
      highPatch: { zielStueck: Math.round(state.zielStueck * 1.3) }
    },
    {
      key: 'wasserPct',
      label: 'Wasser im Teig (±8 %-Punkte)',
      lowPatch: { wasserPct: Math.max(30, state.wasserPct - 8) },
      highPatch: { wasserPct: Math.min(130, state.wasserPct + 8) }
    },
    {
      key: 'energieProBackgang',
      label: 'Strom pro Backgang (±25 %)',
      lowPatch: { energieProBackgang: Math.max(0, state.energieProBackgang * 0.75) },
      highPatch: { energieProBackgang: state.energieProBackgang * 1.25 }
    },
    {
      key: 'ruestzeitMin',
      label: 'Vorbereiten & Putzen (±25 %)',
      lowPatch: { ruestzeitMin: Math.max(0, state.ruestzeitMin * 0.75) },
      highPatch: { ruestzeitMin: state.ruestzeitMin * 1.25 }
    }
  ];

  const items: SensitivityLeverResult[] = levers
    .map((lever) => {
      const lowRes = calculateBase({ ...state, ...lever.lowPatch });
      const highRes = calculateBase({ ...state, ...lever.highPatch });
      const lowDeltaPct = ((lowRes.stueckkosten - baseCost) / baseCost) * 100;
      const highDeltaPct = ((highRes.stueckkosten - baseCost) / baseCost) * 100;
      const minDeltaPct = Math.min(lowDeltaPct, highDeltaPct);
      const maxDeltaPct = Math.max(lowDeltaPct, highDeltaPct);
      return {
        key: lever.key,
        label: lever.label,
        minDeltaPct,
        maxDeltaPct,
        spanPct: maxDeltaPct - minDeltaPct
      };
    })
    .sort((a, b) => b.spanPct - a.spanPct);

  return { baseStueckkosten: base.stueckkosten, items };
}

/**
 * Erzeugt einen SimulatorState exakt passend zu einer konkreten Auftragsposition
 * (inkl. echter Katalog-Rezeptur, Verkaufspreis, Menge, Ausschuss & Back-Parametern).
 */
export function createSimulatorStateFromOrderItem(
  item: OrderItem,
  settings: BusinessSettings
): SimulatorState {
  const catalogProduct = item.productId
    ? settings.products.find((p) => p.id === item.productId) ?? null
    : null;

  const isColdExtra =
    catalogProduct?.category === 'Extras' ||
    (/salat/i.test(item.name) && !/salami/i.test(item.name));
  const isBrot = catalogProduct?.category === 'Brot' || /brot/i.test(item.name);
  const isCroissant =
    catalogProduct?.category === 'Feingebaeck' || /croissant/i.test(item.name);
  const isBelegtes = catalogProduct?.category === 'Belegtes';

  const fallbackBase = isCroissant
    ? SIMULATOR_PRESETS.buttercroissant
    : isBrot
      ? SIMULATOR_PRESETS.roggenmischbrot
      : SIMULATOR_PRESETS.weizenbroetchen;

  let ofenKapazitaet = 120;
  let energieProBackgang = 4.8;
  let backverlustPct = 14;
  let ruestzeitMin = 20;

  if (isColdExtra) {
    ofenKapazitaet = 200;
    energieProBackgang = 0;
    backverlustPct = 0;
    ruestzeitMin = 10;
  } else if (isBrot) {
    ofenKapazitaet = 24;
    energieProBackgang = 7.5;
    backverlustPct = 13;
    ruestzeitMin = 30;
  } else if (isCroissant) {
    ofenKapazitaet = 48;
    energieProBackgang = 4.2;
    backverlustPct = 12;
    ruestzeitMin = 35;
  } else if (isBelegtes) {
    ofenKapazitaet = 120;
    energieProBackgang = 4.8;
    backverlustPct = 10;
    ruestzeitMin = 20;
  }

  let zutaten: SimulatorIngredient[] = fallbackBase.zutaten.map((z) => ({ ...z }));
  let teigeinlageG = fallbackBase.teigeinlageG;
  let wasserPct = fallbackBase.wasserPct;

  if (catalogProduct && catalogProduct.recipe.length > 0) {
    const rawIngredients: Array<{
      id: string;
      name: string;
      grams: number;
      preisPerKg: number;
      typ: IngredientType;
    }> = [];

    for (const comp of catalogProduct.recipe) {
      const ing = settings.ingredients.find((i) => i.id === comp.ingredientId);
      if (!ing) continue;
      const baseUnitQty = convertUnit(comp.quantityPerUnit, comp.unit, ing.unit);
      const grams = baseUnitQty * 1000;
      const typ: IngredientType =
        ing.id === 'mehl' || /mehl/i.test(ing.name)
          ? 'mehl'
          : ing.id === 'wasser' || /wasser/i.test(ing.name)
            ? 'wasser'
            : 'sonstiges';
      rawIngredients.push({
        id: ing.id,
        name: ing.name,
        grams,
        preisPerKg: ing.pricePerUnitEur,
        typ
      });
    }

    const totalGrams = rawIngredients.reduce((s, r) => s + r.grams, 0);
    if (totalGrams > 0) {
      const flourGrams = rawIngredients
        .filter((r) => r.typ === 'mehl')
        .reduce((s, r) => s + r.grams, 0);
      const waterGrams = rawIngredients
        .filter((r) => r.typ === 'wasser')
        .reduce((s, r) => s + r.grams, 0);
      const scale = flourGrams > 0 ? 100 / flourGrams : 1;

      zutaten = rawIngredients.map((r) => ({
        id: r.id,
        name: r.name,
        pct: Math.round(r.grams * scale * 1000) / 1000,
        preisPerKg: r.preisPerKg,
        typ: r.typ
      }));
      teigeinlageG = Math.max(10, Math.round(totalGrams * 100) / 100);
      wasserPct = waterGrams > 0 ? Math.round(waterGrams * scale * 10) / 10 : 0;
    }
  } else if (
    item.materialCostOverrideEur &&
    item.materialCostOverrideEur.value !== null &&
    item.materialCostOverrideEur.value >= 0
  ) {
    teigeinlageG = 100;
    wasserPct = 0;
    zutaten = [
      {
        id: 'custom_material',
        name: `${item.name} (Zutaten)`,
        pct: 100,
        preisPerKg: item.materialCostOverrideEur.value * 10,
        typ: 'sonstiges'
      }
    ];
  }

  const netPrice = item.unitSellingPriceNetEur.value;
  const vkBrutto =
    netPrice !== null
      ? Math.round(netPrice * (1 + settings.taxRatePercent / 100) * 100) / 100
      : fallbackBase.vkBrutto;

  const statusFactor = item.productionStatus === 'in_stock' ? 0.35 : 1;
  const stueckzeitSek = catalogProduct
    ? Math.max(4, Math.round(catalogProduct.prepMinutesPerUnit * 60 * statusFactor))
    : fallbackBase.stueckzeitSek;

  return {
    presetId: item.id,
    label: item.name,
    teigeinlageG,
    wasserPct,
    backverlustPct,
    ausschussPct: item.wastePercent ?? 3,
    zielStueck: Math.max(1, item.quantity || 1),
    ofenKapazitaet,
    energieProBackgang,
    ruestzeitMin,
    stueckzeitSek,
    stundensatz: 34,
    vkBrutto,
    mwstPct: settings.taxRatePercent,
    rohstoffFaktorPct: 0,
    staffelpreisAktiv: false,
    zutaten
  };
}

/**
 * Übernimmt Eckdaten aus einem bestehenden Auftrag als Startpunkt für den Backstuben-Regler.
 */
export function createSimulatorStateFromOrder(
  orderState: OrderState,
  settings: BusinessSettings
): SimulatorState {
  const first = orderState.items[0];
  if (!first) return { ...SIMULATOR_PRESETS.weizenbroetchen };
  const derived = createSimulatorStateFromOrderItem(first, settings);
  return {
    ...derived,
    label: `${first.name} (aus Auftrag)`
  };
}
