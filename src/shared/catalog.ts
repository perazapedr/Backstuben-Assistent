import type {
  BusinessSettings,
  CatalogProduct,
  Ingredient,
  OrderState,
  StaffRole,
  StaffVariantConfig
} from './types.js';

export const DEMO_INGREDIENTS: Ingredient[] = [
  { id: 'mehl', name: 'Weizenmehl Type 550', unit: 'kg', pricePerUnitEur: 1.4, isDemoData: true },
  { id: 'wasser', name: 'Trinkwasser', unit: 'l', pricePerUnitEur: 0.01, isDemoData: true },
  { id: 'hefe', name: 'Frischhefe', unit: 'kg', pricePerUnitEur: 6.5, isDemoData: true },
  { id: 'salz', name: 'Speisesalz', unit: 'kg', pricePerUnitEur: 0.8, isDemoData: true },
  { id: 'butter', name: 'Markenbutter', unit: 'kg', pricePerUnitEur: 9.2, isDemoData: true },
  { id: 'kaese', name: 'Schnittkäse (Gouda)', unit: 'kg', pricePerUnitEur: 10.0, isDemoData: true },
  { id: 'salami', name: 'Edelsalami', unit: 'kg', pricePerUnitEur: 14.0, isDemoData: true },
  { id: 'salat', name: 'Salatblätter', unit: 'kg', pricePerUnitEur: 4.5, isDemoData: true },
  { id: 'tomaten', name: 'Tomaten', unit: 'kg', pricePerUnitEur: 3.8, isDemoData: true },
  { id: 'gurken', name: 'Salatgurke', unit: 'kg', pricePerUnitEur: 2.4, isDemoData: true },
  { id: 'putenwurst', name: 'Putenbrust-Aufschnitt', unit: 'kg', pricePerUnitEur: 15.5, isDemoData: true },
  { id: 'nudelsalat_basis', name: 'Nudelsalat (hausgemacht)', unit: 'kg', pricePerUnitEur: 7.2, isDemoData: true }
];

export const DEMO_PRODUCTS: CatalogProduct[] = [
  {
    id: 'normales_broetchen',
    name: 'Normales Brötchen',
    category: 'Broetchen',
    defaultUnit: 'stueck',
    recipe: [
      { ingredientId: 'mehl', quantityPerUnit: 50, unit: 'g' },
      { ingredientId: 'wasser', quantityPerUnit: 30, unit: 'ml' },
      { ingredientId: 'hefe', quantityPerUnit: 1.5, unit: 'g' },
      { ingredientId: 'salz', quantityPerUnit: 1, unit: 'g' }
    ],
    prepMinutesPerUnit: 0.15,
    defaultSellingPriceNetEur: 0.5,
    packagingCostPerUnitEur: 0.03,
    defaultTaxRatePercent: 7,
    requiredQualification: 1,
    inStock: true,
    isDemoData: true
  },
  {
    id: 'kaesebroetchen',
    name: 'Käsebrötchen (belegt)',
    category: 'Belegtes',
    defaultUnit: 'stueck',
    recipe: [
      { ingredientId: 'mehl', quantityPerUnit: 50, unit: 'g' },
      { ingredientId: 'wasser', quantityPerUnit: 30, unit: 'ml' },
      { ingredientId: 'hefe', quantityPerUnit: 1.5, unit: 'g' },
      { ingredientId: 'salz', quantityPerUnit: 1, unit: 'g' },
      { ingredientId: 'butter', quantityPerUnit: 10, unit: 'g' },
      { ingredientId: 'kaese', quantityPerUnit: 30, unit: 'g' },
      { ingredientId: 'salat', quantityPerUnit: 10, unit: 'g' },
      { ingredientId: 'gurken', quantityPerUnit: 12, unit: 'g' }
    ],
    prepMinutesPerUnit: 1.2,
    defaultSellingPriceNetEur: 3.4,
    packagingCostPerUnitEur: 0.12,
    defaultTaxRatePercent: 7,
    requiredQualification: 1,
    inStock: false,
    isDemoData: true
  },
  {
    id: 'salamibroetchen',
    name: 'Salamibrötchen (belegt)',
    category: 'Belegtes',
    defaultUnit: 'stueck',
    recipe: [
      { ingredientId: 'mehl', quantityPerUnit: 50, unit: 'g' },
      { ingredientId: 'wasser', quantityPerUnit: 30, unit: 'ml' },
      { ingredientId: 'hefe', quantityPerUnit: 1.5, unit: 'g' },
      { ingredientId: 'salz', quantityPerUnit: 1, unit: 'g' },
      { ingredientId: 'butter', quantityPerUnit: 10, unit: 'g' },
      { ingredientId: 'salami', quantityPerUnit: 30, unit: 'g' },
      { ingredientId: 'salat', quantityPerUnit: 10, unit: 'g' },
      { ingredientId: 'tomaten', quantityPerUnit: 15, unit: 'g' }
    ],
    prepMinutesPerUnit: 1.2,
    defaultSellingPriceNetEur: 3.6,
    packagingCostPerUnitEur: 0.12,
    defaultTaxRatePercent: 7,
    requiredQualification: 1,
    inStock: false,
    isDemoData: true
  },
  {
    id: 'putenwurstbroetchen',
    name: 'Putenwurst-Brötchen (belegt)',
    category: 'Belegtes',
    defaultUnit: 'stueck',
    recipe: [
      { ingredientId: 'mehl', quantityPerUnit: 50, unit: 'g' },
      { ingredientId: 'wasser', quantityPerUnit: 30, unit: 'ml' },
      { ingredientId: 'hefe', quantityPerUnit: 1.5, unit: 'g' },
      { ingredientId: 'salz', quantityPerUnit: 1, unit: 'g' },
      { ingredientId: 'butter', quantityPerUnit: 10, unit: 'g' },
      { ingredientId: 'putenwurst', quantityPerUnit: 30, unit: 'g' },
      { ingredientId: 'salat', quantityPerUnit: 10, unit: 'g' }
    ],
    prepMinutesPerUnit: 1.2,
    defaultSellingPriceNetEur: 3.7,
    packagingCostPerUnitEur: 0.12,
    defaultTaxRatePercent: 7,
    requiredQualification: 1,
    inStock: false,
    isDemoData: true
  },
  {
    id: 'belegtes_broetchen',
    name: 'Belegtes Brötchen (unspezifiziert)',
    category: 'Belegtes',
    defaultUnit: 'stueck',
    recipe: [
      { ingredientId: 'mehl', quantityPerUnit: 50, unit: 'g' },
      { ingredientId: 'wasser', quantityPerUnit: 30, unit: 'ml' },
      { ingredientId: 'butter', quantityPerUnit: 10, unit: 'g' },
      { ingredientId: 'salat', quantityPerUnit: 10, unit: 'g' }
    ],
    prepMinutesPerUnit: 1.2,
    defaultSellingPriceNetEur: 3.5,
    packagingCostPerUnitEur: 0.12,
    defaultTaxRatePercent: 7,
    requiredQualification: 1,
    requiresToppingsClarification: true,
    inStock: false,
    isDemoData: true
  },
  {
    id: 'buttercroissant',
    name: 'Buttercroissant',
    category: 'Feingebaeck',
    defaultUnit: 'stueck',
    recipe: [
      { ingredientId: 'mehl', quantityPerUnit: 45, unit: 'g' },
      { ingredientId: 'butter', quantityPerUnit: 22, unit: 'g' },
      { ingredientId: 'wasser', quantityPerUnit: 20, unit: 'ml' },
      { ingredientId: 'hefe', quantityPerUnit: 2, unit: 'g' },
      { ingredientId: 'salz', quantityPerUnit: 0.8, unit: 'g' }
    ],
    prepMinutesPerUnit: 0.6,
    defaultSellingPriceNetEur: 2.1,
    packagingCostPerUnitEur: 0.06,
    defaultTaxRatePercent: 7,
    requiredQualification: 2,
    inStock: true,
    isDemoData: true
  },
  {
    id: 'schokocroissant',
    name: 'Schokocroissant',
    category: 'Feingebaeck',
    defaultUnit: 'stueck',
    recipe: [
      { ingredientId: 'mehl', quantityPerUnit: 45, unit: 'g' },
      { ingredientId: 'butter', quantityPerUnit: 22, unit: 'g' },
      { ingredientId: 'wasser', quantityPerUnit: 20, unit: 'ml' },
      { ingredientId: 'hefe', quantityPerUnit: 2, unit: 'g' },
      { ingredientId: 'salz', quantityPerUnit: 0.8, unit: 'g' }
    ],
    prepMinutesPerUnit: 0.7,
    defaultSellingPriceNetEur: 2.3,
    packagingCostPerUnitEur: 0.06,
    defaultTaxRatePercent: 7,
    requiredQualification: 2,
    inStock: true,
    isDemoData: true
  },
  {
    id: 'laugengebaeck',
    name: 'Laugengebäck (Brezel / Stange)',
    category: 'Laugen',
    defaultUnit: 'stueck',
    recipe: [
      { ingredientId: 'mehl', quantityPerUnit: 65, unit: 'g' },
      { ingredientId: 'wasser', quantityPerUnit: 32, unit: 'ml' },
      { ingredientId: 'butter', quantityPerUnit: 5, unit: 'g' },
      { ingredientId: 'hefe', quantityPerUnit: 2, unit: 'g' },
      { ingredientId: 'salz', quantityPerUnit: 1.5, unit: 'g' }
    ],
    prepMinutesPerUnit: 0.45,
    defaultSellingPriceNetEur: 1.4,
    packagingCostPerUnitEur: 0.04,
    defaultTaxRatePercent: 7,
    requiredQualification: 2,
    inStock: true,
    isDemoData: true
  },
  {
    id: 'brot',
    name: 'Handwerksbrot (750 g Laib)',
    category: 'Brot',
    defaultUnit: 'stueck',
    recipe: [
      { ingredientId: 'mehl', quantityPerUnit: 520, unit: 'g' },
      { ingredientId: 'wasser', quantityPerUnit: 340, unit: 'ml' },
      { ingredientId: 'hefe', quantityPerUnit: 6, unit: 'g' },
      { ingredientId: 'salz', quantityPerUnit: 11, unit: 'g' }
    ],
    prepMinutesPerUnit: 2.0,
    defaultSellingPriceNetEur: 4.8,
    packagingCostPerUnitEur: 0.1,
    defaultTaxRatePercent: 7,
    requiredQualification: 2,
    inStock: true,
    isDemoData: true
  },
  {
    id: 'salat_extra',
    name: 'Frischer Salat (Extra-Belag)',
    category: 'Extras',
    defaultUnit: 'stueck',
    recipe: [
      { ingredientId: 'salat', quantityPerUnit: 25, unit: 'g' },
      { ingredientId: 'gurken', quantityPerUnit: 15, unit: 'g' },
      { ingredientId: 'tomaten', quantityPerUnit: 15, unit: 'g' }
    ],
    prepMinutesPerUnit: 0.2,
    defaultSellingPriceNetEur: 0.7,
    packagingCostPerUnitEur: 0.02,
    defaultTaxRatePercent: 7,
    requiredQualification: 1,
    inStock: true,
    isDemoData: true
  },
  {
    id: 'nudelsalat_portion',
    name: 'Nudelsalat (Portion 200 g)',
    category: 'Extras',
    defaultUnit: 'stueck',
    recipe: [{ ingredientId: 'nudelsalat_basis', quantityPerUnit: 200, unit: 'g' }],
    prepMinutesPerUnit: 0.4,
    defaultSellingPriceNetEur: 3.2,
    packagingCostPerUnitEur: 0.18,
    defaultTaxRatePercent: 7,
    requiredQualification: 1,
    inStock: true,
    isDemoData: true
  }
];

export const DEMO_STAFF_ROLES: StaffRole[] = [
  {
    id: 'azubi',
    name: 'Auszubildender (2. Lehrjahr)',
    roleType: 'apprentice',
    qualificationLevel: 1,
    hourlyCostRateEur: 15.0,
    isEmployerCostIncluded: false, // Vereinfachter Näherungswert ohne vollständige Lohnnebenkosten
    speedFactor: 0.65,
    requiresSupervision: true,
    supervisionRatio: 0.15,
    supervisorRoleId: 'meister',
    available: true,
    maxAvailableMinutes: 180,
    trainingValueNote: 'Hoher Lernwert bei strukturierter Begleitung durch Geselle/Meister.'
  },
  {
    id: 'geselle',
    name: 'Bäckergeselle/-in',
    roleType: 'journeyman',
    qualificationLevel: 2,
    hourlyCostRateEur: 26.0,
    isEmployerCostIncluded: true,
    speedFactor: 1.0,
    requiresSupervision: false,
    supervisionRatio: 0,
    available: true,
    maxAvailableMinutes: 180,
    trainingValueNote: 'Routinierte Fertigung, kann einfache Teilschritte anleiten.'
  },
  {
    id: 'meister',
    name: 'Bäckermeister/-in',
    roleType: 'master',
    qualificationLevel: 3,
    hourlyCostRateEur: 35.0,
    isEmployerCostIncluded: true,
    speedFactor: 1.45,
    requiresSupervision: false,
    supervisionRatio: 0,
    available: true,
    maxAvailableMinutes: 120,
    trainingValueNote: 'Ideal für komplexe Schritte, Qualitätskontrolle und gezielte Ausbildung.'
  }
];

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  bakeryName: 'Musterbäckerei Siegerland (Demodaten)',
  bakeryAddress: 'Backstubenweg 12, 57072 Siegen',
  bakeryEmail: 'info@musterbaeckerei-demo.example',
  bakeryPhone: '0271 / 000000-0 (Demo)',
  ingredients: DEMO_INGREDIENTS,
  products: DEMO_PRODUCTS,
  staffRoles: DEMO_STAFF_ROLES,
  overheadRatePercent: 12,
  overheadIncludesEnergy: true,
  energyCostFlatEur: 3.5,
  defaultTargetMarginPercent: 20,
  taxRatePercent: 7,
  taxRateConfirmed: false,
  isDemoData: true
};

export interface ExampleScenario {
  id: string;
  label: string;
  summary: string;
  createOrder: () => OrderState;
}

export function createEmptyOrderState(): OrderState {
  return {
    orderInfo: {
      orderId: `AUF-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-01`,
      title: 'Neuer Backstuben-Auftrag',
      customerName: { value: null, source: 'unknown' },
      dueDate: { value: null, source: 'unknown' },
      dueTime: { value: null, source: 'unknown' },
      fulfillment: { value: null, source: 'unknown' },
      deliveryCostEur: { value: null, source: 'unknown' },
      specialRequirements: [],
      notes: ''
    },
    items: [],
    activeVariantId: 'variant_kombi',
    customVariants: [],
    pricingMode: 'item_prices',
    manualNetTotalEur: null,
    targetMarginPercent: 20,
    additionalFixedCostsEur: 0,
    includeOverhead: true,
    includeEnergyCost: false,
    materialCostScaleFactor: 1,
    staffTimeScaleFactor: 1,
    staffRateOverrideEur: null,
    captureMode: 'interview',
    didacticMode: 'assist',
    helpLevel: 0,
    messages: [],
    conflicts: [],
    unconfirmedSuggestions: [],
    missingInfoHints: [],
    offerDraftOverrides: {}
  };
}

export const EXAMPLE_SCENARIOS: ExampleScenario[] = [
  {
    id: 'firmenbestellung_standard',
    label: 'Firmenbestellung (Basisbeispiel)',
    summary: '10 Käsebrötchen, 10 Salamibrötchen, 10 Buttercroissants · Abholung 09:00 Uhr',
    createOrder: () => ({
      ...createEmptyOrderState(),
      orderInfo: {
        orderId: 'AUF-DEMO-001',
        title: 'Firmenbestellung Besprechungsfrühstück (Demo)',
        customerName: { value: 'Musterfirma Siegen GmbH (Demo)', source: 'user' },
        dueDate: { value: 'Morgen', source: 'user' },
        dueTime: { value: '09:00', source: 'user' },
        fulfillment: { value: 'pickup', source: 'user' },
        deliveryCostEur: { value: 0, source: 'user', note: 'Selbstabholung bestätigt' },
        specialRequirements: ['Bitte frisch belegt in Transportkisten bereithalten'],
        notes: 'Fiktiver Beispielauftrag zur Demonstration von Kalkulation und Personalvergleich.'
      },
      items: [
        {
          id: 'item-kaese',
          productId: 'kaesebroetchen',
          name: 'Käsebrötchen (belegt)',
          quantity: 10,
          unit: 'stueck',
          variant: 'Gouda, Salat, Gurke',
          toppings: ['Käse'],
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 3.2, source: 'catalog' },
          wastePercent: 3,
          packagingCostPerUnitEur: { value: 0.12, source: 'catalog' }
        },
        {
          id: 'item-salami',
          productId: 'salamibroetchen',
          name: 'Salamibrötchen (belegt)',
          quantity: 10,
          unit: 'stueck',
          variant: 'Salami, Salat, Tomate',
          toppings: ['Salami'],
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 3.4, source: 'catalog' },
          wastePercent: 3,
          packagingCostPerUnitEur: { value: 0.12, source: 'catalog' }
        },
        {
          id: 'item-croissant',
          productId: 'buttercroissant',
          name: 'Buttercroissant',
          quantity: 10,
          unit: 'stueck',
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 1.9, source: 'catalog' },
          wastePercent: 2,
          packagingCostPerUnitEur: { value: 0.06, source: 'catalog' }
        }
      ],
      activeVariantId: 'variant_kombi'
    })
  },
  {
    id: 'grosse_firmenbestellung',
    label: 'Größere Firmenbestellung (80 Teile)',
    summary: '30 normale Brötchen, 15 Käse-, 15 Salamibrötchen, 20 Buttercroissants · Lieferung',
    createOrder: () => ({
      ...createEmptyOrderState(),
      orderInfo: {
        orderId: 'AUF-DEMO-002',
        title: 'Tagungs-Catering (80 Gebäckteile, Demo)',
        customerName: { value: 'Werkstatt-Verbund Südwestfalen (Demo)', source: 'user' },
        dueDate: { value: 'Freitag', source: 'user' },
        dueTime: { value: '10:00', source: 'user' },
        fulfillment: { value: 'delivery', source: 'user' },
        deliveryCostEur: { value: 14.5, source: 'estimated', note: 'Geschätzte Anfahrtspauschale' },
        specialRequirements: ['Getrennt nach vegetarisch (Käse) und Wurst verpacken'],
        notes: 'Größeres Volumen zur Veranschaulichung von Material- und Gemeinkosteneffekten.'
      },
      items: [
        {
          id: 'item-normal',
          productId: 'normales_broetchen',
          name: 'Normales Brötchen',
          quantity: 30,
          unit: 'stueck',
          productionStatus: 'in_stock',
          unitSellingPriceNetEur: { value: 0.45, source: 'catalog' },
          wastePercent: 0,
          packagingCostPerUnitEur: { value: 0.03, source: 'catalog' }
        },
        {
          id: 'item-kaese-2',
          productId: 'kaesebroetchen',
          name: 'Käsebrötchen (belegt)',
          quantity: 15,
          unit: 'stueck',
          toppings: ['Käse'],
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 3.2, source: 'catalog' },
          wastePercent: 3,
          packagingCostPerUnitEur: { value: 0.12, source: 'catalog' }
        },
        {
          id: 'item-salami-2',
          productId: 'salamibroetchen',
          name: 'Salamibrötchen (belegt)',
          quantity: 15,
          unit: 'stueck',
          toppings: ['Salami'],
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 3.4, source: 'catalog' },
          wastePercent: 3,
          packagingCostPerUnitEur: { value: 0.12, source: 'catalog' }
        },
        {
          id: 'item-croissant-2',
          productId: 'buttercroissant',
          name: 'Buttercroissant',
          quantity: 20,
          unit: 'stueck',
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 1.9, source: 'catalog' },
          wastePercent: 2,
          packagingCostPerUnitEur: { value: 0.06, source: 'catalog' }
        }
      ],
      activeVariantId: 'variant_kombi'
    })
  },
  {
    id: 'eilauftrag_zeitfenster',
    label: 'Kurzfristiger Eilauftrag (Zeitdruck)',
    summary: '25 belegte Brötchen + 15 Laugengebäck · Enges Zeitfenster',
    createOrder: () => ({
      ...createEmptyOrderState(),
      orderInfo: {
        orderId: 'AUF-DEMO-003',
        title: 'Kurzfristige Nachbestellung (Demo)',
        customerName: { value: 'Autohaus Beispiel (Demo)', source: 'user' },
        dueDate: { value: 'Heute', source: 'user' },
        dueTime: { value: 'In 60 Minuten', source: 'user' },
        fulfillment: { value: 'pickup', source: 'user' },
        deliveryCostEur: { value: 0, source: 'user' },
        specialRequirements: ['Enges Zeitfenster – Parallelisierung prüfen'],
        notes: 'Demonstriert, dass der langsamere Azubi allein den Termin nicht schafft.'
      },
      items: [
        {
          id: 'item-kaese-3',
          productId: 'kaesebroetchen',
          name: 'Käsebrötchen (belegt)',
          quantity: 15,
          unit: 'stueck',
          toppings: ['Käse'],
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 3.2, source: 'catalog' },
          wastePercent: 4,
          packagingCostPerUnitEur: { value: 0.12, source: 'catalog' }
        },
        {
          id: 'item-salami-3',
          productId: 'salamibroetchen',
          name: 'Salamibrötchen (belegt)',
          quantity: 10,
          unit: 'stueck',
          toppings: ['Salami'],
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 3.4, source: 'catalog' },
          wastePercent: 4,
          packagingCostPerUnitEur: { value: 0.12, source: 'catalog' }
        },
        {
          id: 'item-laugen-3',
          productId: 'laugengebaeck',
          name: 'Laugengebäck (Brezel / Stange)',
          quantity: 15,
          unit: 'stueck',
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: 1.3, source: 'catalog' },
          wastePercent: 2,
          packagingCostPerUnitEur: { value: 0.04, source: 'catalog' }
        }
      ],
      activeVariantId: 'variant_meister'
    })
  }
];

export const DEFAULT_CUSTOM_VARIANT_TEMPLATE: StaffVariantConfig = {
  id: 'variant_custom',
  name: 'Individuelle Besetzung',
  description: 'Frei konfigurierbare Zuordnung von Arbeitsschritten.',
  assignments: [
    {
      stepName: 'Vorbereitung & Belegen',
      roleId: 'azubi',
      minutes: 35,
      execution: 'parallel',
      requiredQualification: 1
    },
    {
      stepName: 'Backen & Qualitätskontrolle',
      roleId: 'geselle',
      minutes: 25,
      execution: 'parallel',
      requiredQualification: 2
    }
  ],
  trainingValue: 'hoch',
  trainingNote: 'Benutzerdefinierte Aufteilung zwischen Ausbildung und Routine.'
};
