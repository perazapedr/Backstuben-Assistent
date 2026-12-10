export type ValueSource = 'user' | 'catalog' | 'ai_suggested' | 'estimated' | 'unknown';

export interface TrackedValue<T> {
  value: T | null;
  source: ValueSource;
  note?: string;
}

export type Unit = 'g' | 'kg' | 'ml' | 'l' | 'stueck';
export type PurchaseUnit = 'kg' | 'l' | 'stueck';

export type CaptureMode = 'free' | 'interview';
export type DidacticMode = 'assist' | 'learn';
export type HelpLevel = 0 | 1 | 2 | 3 | 4;

export type LiveSessionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'muted'
  | 'reconnecting'
  | 'ended'
  | 'error';

export interface Ingredient {
  id: string;
  name: string;
  unit: PurchaseUnit;
  pricePerUnitEur: number;
  isDemoData: boolean;
}

export interface RecipeComponent {
  ingredientId: string;
  quantityPerUnit: number;
  unit: Unit;
}

export interface CatalogProduct {
  id: string;
  name: string;
  category: 'Broetchen' | 'Belegtes' | 'Feingebaeck' | 'Laugen' | 'Brot' | 'Extras';
  defaultUnit: 'stueck';
  recipe: RecipeComponent[];
  prepMinutesPerUnit: number;
  defaultSellingPriceNetEur: number | null;
  packagingCostPerUnitEur: number;
  defaultTaxRatePercent: number;
  requiredQualification: 1 | 2 | 3;
  requiresToppingsClarification?: boolean;
  inStock?: boolean;
  isDemoData: boolean;
}

export type ProductionStatus = 'new_production' | 'in_stock' | 'unknown';

export interface OrderItem {
  id: string;
  productId: string | null;
  name: string;
  quantity: number;
  unit: 'stueck';
  variant?: string;
  toppings?: string[];
  productionStatus: ProductionStatus;
  unitSellingPriceNetEur: TrackedValue<number>;
  materialCostOverrideEur?: TrackedValue<number>;
  prepMinutesPerUnitOverride?: TrackedValue<number>;
  wastePercent: number;
  packagingCostPerUnitEur: TrackedValue<number>;
  notes?: string;
}

export interface OrderInfo {
  orderId: string;
  title: string;
  customerName: TrackedValue<string>;
  dueDate: TrackedValue<string>;
  dueTime: TrackedValue<string>;
  fulfillment: TrackedValue<'pickup' | 'delivery'>;
  deliveryCostEur: TrackedValue<number>;
  specialRequirements: string[];
  notes: string;
}

export interface StaffRole {
  id: string;
  name: string;
  roleType: 'apprentice' | 'journeyman' | 'master' | 'custom';
  qualificationLevel: 1 | 2 | 3;
  hourlyCostRateEur: number;
  isEmployerCostIncluded: boolean;
  speedFactor: number;
  requiresSupervision: boolean;
  supervisionRatio: number; // z. B. 0.2 = 20 % der Zeit Aufsicht durch Ausbilder/Meister
  supervisorRoleId?: string;
  available: boolean;
  maxAvailableMinutes: number | null;
  trainingValueNote?: string;
}

export interface StaffStepAssignment {
  stepName: string;
  roleId: string;
  minutes: number;
  execution: 'sequential' | 'parallel';
  requiredQualification: 1 | 2 | 3;
}

export interface StaffVariantConfig {
  id: string;
  name: string;
  description: string;
  assignments: StaffStepAssignment[];
  trainingValue: 'hoch' | 'mittel' | 'gering';
  trainingNote: string;
}

export interface BusinessSettings {
  bakeryName: string;
  bakeryAddress: string;
  bakeryEmail: string;
  bakeryPhone: string;
  ingredients: Ingredient[];
  products: CatalogProduct[];
  staffRoles: StaffRole[];
  overheadRatePercent: number;
  overheadIncludesEnergy: boolean;
  energyCostFlatEur: number;
  defaultTargetMarginPercent: number;
  taxRatePercent: number;
  taxRateConfirmed: boolean;
  isDemoData: boolean;
}

export interface OrderConflict {
  id: string;
  field: string;
  description: string;
  options: string[];
  resolved: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: number;
  source: 'text' | 'voice';
  helpLevel?: HelpLevel;
}

export interface OfferDraftOverrides {
  offerNumber?: string;
  validUntil?: string;
  introText?: string;
  closingText?: string;
  confirmedAgreements?: string;
}

export type PricingMode = 'item_prices' | 'target_margin' | 'manual_net_total';

export interface OrderState {
  orderInfo: OrderInfo;
  items: OrderItem[];
  activeVariantId: string;
  customVariants: StaffVariantConfig[];
  pricingMode: PricingMode;
  manualNetTotalEur: number | null;
  targetMarginPercent: number;
  additionalFixedCostsEur: number;
  includeOverhead: boolean;
  includeEnergyCost: boolean;
  materialCostScaleFactor: number; // Interaktiver Regler (1.0 = 100 %)
  staffTimeScaleFactor: number; // Interaktiver Regler (1.0 = 100 %)
  staffRateOverrideEur: number | null; // Optionaler direkter Override für den Regler
  captureMode: CaptureMode;
  didacticMode: DidacticMode;
  helpLevel: HelpLevel;
  messages: ChatMessage[];
  conflicts: OrderConflict[];
  unconfirmedSuggestions: string[];
  missingInfoHints: string[];
  offerDraftOverrides: OfferDraftOverrides;
}

export interface ItemMaterialBreakdown {
  itemId: string;
  itemName: string;
  quantity: number;
  materialCostEur: number | null;
  packagingCostEur: number | null;
  revenueNetEur: number | null;
  prepMinutesTotal: number | null;
  ingredientLines: Array<{
    ingredientName: string;
    totalQuantity: number;
    unit: PurchaseUnit;
    costEur: number | null;
  }>;
  missingReasons: string[];
}

export interface OrderEconomicsResult {
  netRevenueEur: number | null;
  materialCostEur: number | null;
  laborCostEur: number | null;
  supervisionCostEur: number | null;
  totalStaffCostEur: number | null;
  packagingCostEur: number;
  deliveryCostEur: number | null;
  energyCostEur: number;
  additionalFixedCostsEur: number;
  overheadCostEur: number | null;
  variableCostsEur: number | null;
  totalCostsEur: number | null;
  contributionMarginEur: number | null; // Deckungsbeitrag
  calculatedResultEur: number | null; // Kalkuliertes Auftragsergebnis
  marginPercent: number | null; // Ergebnis / Nettoerlös * 100
  markupPercent: number | null; // Ergebnis / Kosten * 100
  variablePriceFloorEur: number | null;
  fullCostPriceFloorEur: number | null;
  targetNetPriceEur: number | null;
  targetNetPriceError: string | null;
  taxRatePercent: number;
  taxAmountEur: number | null;
  grossTotalEur: number | null;
  taxRateConfirmed: boolean;
  isProvisional: boolean;
  provisionalReasons: string[];
  missingData: string[];
  warnings: string[];
  itemBreakdowns: ItemMaterialBreakdown[];
}

export interface StaffVariantEvaluation {
  variantId: string;
  name: string;
  description: string;
  rolesInvolved: string[];
  totalPersonMinutes: number;
  elapsedProductionMinutes: number;
  laborCostEur: number;
  supervisionCostEur: number;
  totalStaffCostEur: number;
  usesSimplifiedWage: boolean;
  totalOrderCostsEur: number | null;
  contributionMarginEur: number | null;
  calculatedResultEur: number | null;
  marginPercent: number | null;
  feasibility: 'feasible' | 'infeasible' | 'uncertain';
  feasibilityReasons: string[];
  trainingValue: 'hoch' | 'mittel' | 'gering';
  trainingNote: string;
  assumptions: string[];
  recommended: boolean;
  recommendationReason: string;
}

export interface CustomerOfferPosition {
  id: string;
  name: string;
  variant?: string;
  quantity: number;
  unit: string;
  unitPriceNetEur: number | null;
  totalPriceNetEur: number | null;
  notes?: string;
}

export interface CustomerOffer {
  bakeryName: string;
  bakeryAddress: string;
  bakeryEmail: string;
  bakeryPhone: string;
  offerNumber: string;
  dateIso: string;
  validUntil: string;
  customerName: string | null;
  orderTitle: string;
  dueDate: string | null;
  dueTime: string | null;
  fulfillment: 'pickup' | 'delivery' | null;
  deliveryCostEur: number | null;
  positions: CustomerOfferPosition[];
  netTotalEur: number | null;
  taxRatePercent: number;
  taxAmountEur: number | null;
  grossTotalEur: number | null;
  taxRateConfirmed: boolean;
  introText: string;
  closingText: string;
  confirmedAgreements: string;
  completeness: {
    isComplete: boolean;
    missingFields: string[];
    warnings: string[];
  };
}
