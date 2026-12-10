import type {
  BusinessSettings,
  ItemMaterialBreakdown,
  OrderEconomicsResult,
  OrderItem,
  OrderState,
  StaffVariantEvaluation
} from '../types.js';
import { addEur, convertUnit, fromCents, minutesToHours, roundCents, subtractEur, toCents } from './money.js';

export function calculateStaffCost(minutes: number, hourlyRateEur: number): number {
  if (!Number.isFinite(minutes) || minutes < 0) {
    throw new Error(`Negative oder ungültige Arbeitszeit: ${minutes}`);
  }
  if (!Number.isFinite(hourlyRateEur) || hourlyRateEur < 0) {
    throw new Error(`Negativer oder ungültiger Stundensatz: ${hourlyRateEur}`);
  }
  return roundCents(minutesToHours(minutes) * hourlyRateEur);
}

/**
 * Ziel-Nettoverkaufspreis = angesetzte Kosten / (1 - m)
 */
export function calculateTargetNetPrice(
  totalCostEur: number,
  targetMarginPercent: number
): { targetNetPriceEur: number | null; error: string | null } {
  if (!Number.isFinite(totalCostEur) || totalCostEur < 0) {
    return { targetNetPriceEur: null, error: 'Kostenbasis ist ungültig oder negativ.' };
  }
  if (!Number.isFinite(targetMarginPercent)) {
    return { targetNetPriceEur: null, error: 'Zielmarge ist keine gültige Zahl.' };
  }
  if (targetMarginPercent < 0) {
    return { targetNetPriceEur: null, error: 'Zielmarge darf nicht negativ sein.' };
  }
  if (targetMarginPercent >= 100) {
    return {
      targetNetPriceEur: null,
      error: 'Zielmarge muss unter 100 % liegen (bei >= 100 % ist Kosten / (1 - m) mathematisch nicht sinnvoll).'
    };
  }
  const marginFactor = 1 - targetMarginPercent / 100;
  return {
    targetNetPriceEur: roundCents(totalCostEur / marginFactor),
    error: null
  };
}

export function calculateItemBreakdown(
  item: OrderItem,
  settings: BusinessSettings,
  materialCostScaleFactor = 1
): ItemMaterialBreakdown {
  const missingReasons: string[] = [];
  if (!Number.isFinite(item.quantity) || item.quantity < 0) {
    missingReasons.push(`Ungültige Menge bei "${item.name}".`);
  }
  if (!Number.isFinite(item.wastePercent) || item.wastePercent < 0) {
    missingReasons.push(`Ungültiger Ausschussanteil bei "${item.name}".`);
  }

  const catalogProduct = item.productId
    ? settings.products.find((p) => p.id === item.productId) ?? null
    : null;

  // 1. Materialkosten
  let materialCostEur: number | null = null;
  const ingredientLines: ItemMaterialBreakdown['ingredientLines'] = [];

  if (
    item.materialCostOverrideEur &&
    item.materialCostOverrideEur.value !== null &&
    item.materialCostOverrideEur.source !== 'unknown'
  ) {
    materialCostEur = roundCents(
      item.materialCostOverrideEur.value * item.quantity * materialCostScaleFactor
    );
  } else if (catalogProduct && catalogProduct.recipe.length > 0) {
    const wasteMultiplier = 1 + Math.max(0, item.wastePercent) / 100;
    let totalCents = 0;
    let missingIngredientPrice = false;

    for (const comp of catalogProduct.recipe) {
      const ing = settings.ingredients.find((i) => i.id === comp.ingredientId);
      if (!ing) {
        missingReasons.push(
          `Zutat "${comp.ingredientId}" für "${item.name}" fehlt in den Betriebseinstellungen.`
        );
        missingIngredientPrice = true;
        continue;
      }
      if (!Number.isFinite(ing.pricePerUnitEur) || ing.pricePerUnitEur < 0) {
        missingReasons.push(`Ungültiger Preis für Zutat "${ing.name}".`);
        missingIngredientPrice = true;
        continue;
      }
      const convertedPerUnit = convertUnit(comp.quantityPerUnit, comp.unit, ing.unit);
      const totalIngredientQty = item.quantity * convertedPerUnit * wasteMultiplier;
      const lineCost = roundCents(
        totalIngredientQty * ing.pricePerUnitEur * materialCostScaleFactor
      );
      totalCents += toCents(lineCost);
      ingredientLines.push({
        ingredientName: ing.name,
        totalQuantity: Math.round(totalIngredientQty * 1000) / 1000,
        unit: ing.unit,
        costEur: lineCost
      });
    }

    materialCostEur = missingIngredientPrice ? null : fromCents(totalCents);
  } else {
    missingReasons.push(
      `Keine Rezeptur oder Materialkosten für "${item.name}" hinterlegt.`
    );
  }

  if (catalogProduct?.requiresToppingsClarification) {
    missingReasons.push(
      `Belagsverteilung für "${item.name}" ist noch unklar (Materialkosten vorläufig).`
    );
  }

  // 2. Verpackungskosten
  let packagingCostEur: number | null = null;
  if (
    item.packagingCostPerUnitEur.value !== null &&
    item.packagingCostPerUnitEur.source !== 'unknown'
  ) {
    packagingCostEur = roundCents(item.packagingCostPerUnitEur.value * item.quantity);
  } else if (catalogProduct) {
    packagingCostEur = roundCents(catalogProduct.packagingCostPerUnitEur * item.quantity);
  }

  // 3. Nettoerlös der Position
  let revenueNetEur: number | null = null;
  if (
    item.unitSellingPriceNetEur.value !== null &&
    item.unitSellingPriceNetEur.source !== 'unknown'
  ) {
    revenueNetEur = roundCents(item.unitSellingPriceNetEur.value * item.quantity);
  } else {
    missingReasons.push(`Verkaufspreis für "${item.name}" fehlt.`);
  }

  // 4. Zeitbedarf
  let prepMinutesTotal: number | null = null;
  if (
    item.prepMinutesPerUnitOverride &&
    item.prepMinutesPerUnitOverride.value !== null
  ) {
    prepMinutesTotal = item.prepMinutesPerUnitOverride.value * item.quantity;
  } else if (catalogProduct) {
    const baseMinutes = catalogProduct.prepMinutesPerUnit;
    // Bereits vorproduzierte Ware spart die eigentliche Back-/Teigzeit (nur ca. 35 % für Ausgabe/Belegen/Prüfung)
    const statusFactor = item.productionStatus === 'in_stock' ? 0.35 : 1;
    prepMinutesTotal = Math.round(baseMinutes * item.quantity * statusFactor * 100) / 100;
  }

  return {
    itemId: item.id,
    itemName: item.name,
    quantity: item.quantity,
    materialCostEur,
    packagingCostEur,
    revenueNetEur,
    prepMinutesTotal,
    ingredientLines,
    missingReasons
  };
}

export function calculateOrderEconomics(
  state: OrderState,
  settings: BusinessSettings,
  activeVariant: StaffVariantEvaluation | null
): OrderEconomicsResult {
  const missingData: string[] = [];
  const provisionalReasons: string[] = [];
  const warnings: string[] = [];

  if (state.items.length === 0) {
    missingData.push('Noch keine Produktpositionen im Auftrag.');
  }

  const itemBreakdowns = state.items.map((item) =>
    calculateItemBreakdown(item, settings, state.materialCostScaleFactor)
  );

  // Materialkosten summieren (nur wenn alle Positionen berechenbar sind)
  let materialCents = 0;
  let materialComplete = itemBreakdowns.length > 0;
  for (const b of itemBreakdowns) {
    for (const reason of b.missingReasons) {
      missingData.push(reason);
    }
    if (b.materialCostEur === null) {
      materialComplete = false;
    } else {
      materialCents += toCents(b.materialCostEur);
    }
  }
  const materialCostEur = materialComplete ? fromCents(materialCents) : null;
  if (!materialComplete && state.items.length > 0) {
    provisionalReasons.push('Mindestens eine Position hat keine bestätigten Materialkosten.');
  }

  if (state.items.some((i) => i.productionStatus === 'in_stock')) {
    warnings.push(
      'Mindestens eine Position ist als Lagerbestand markiert: Arbeitszeit reduziert, Materialkosten bleiben als Vollkosten-Referenz ausgewiesen.'
    );
  }

  // Verpackung
  const packagingCostEur = fromCents(
    itemBreakdowns.reduce((sum, b) => sum + toCents(b.packagingCostEur ?? 0), 0)
  );

  // Lieferung (strikt getrennt von Abholung!)
  let deliveryCostEur: number | null = 0;
  if (state.orderInfo.fulfillment.value === 'delivery') {
    if (
      state.orderInfo.deliveryCostEur.value === null ||
      state.orderInfo.deliveryCostEur.source === 'unknown'
    ) {
      deliveryCostEur = null;
      missingData.push('Lieferkosten fehlen trotz gewählter Lieferung.');
      provisionalReasons.push('Lieferkosten noch unbekannt.');
    } else {
      deliveryCostEur = roundCents(state.orderInfo.deliveryCostEur.value);
    }
  } else if (state.orderInfo.fulfillment.value === null) {
    deliveryCostEur = 0;
    missingData.push('Abholung oder Lieferung noch nicht geklärt.');
  }

  // Energie (Doppelzählungsschutz!)
  let energyCostEur = 0;
  if (state.includeEnergyCost) {
    if (state.includeOverhead && settings.overheadIncludesEnergy) {
      energyCostEur = 0;
      warnings.push(
        'Doppelzählungsschutz aktiv: Energiekosten sind bereits im Gemeinkostenzuschlag enthalten und werden nicht zusätzlich addiert.'
      );
    } else {
      energyCostEur = roundCents(Math.max(0, settings.energyCostFlatEur));
    }
  }

  // Personalkosten aus aktiver Variante
  const laborCostEur = activeVariant ? activeVariant.laborCostEur : null;
  const supervisionCostEur = activeVariant ? activeVariant.supervisionCostEur : null;
  const totalStaffCostEur = activeVariant ? activeVariant.totalStaffCostEur : null;

  if (!activeVariant) {
    missingData.push('Keine Personalvariante ausgewählt.');
  } else if (activeVariant.usesSimplifiedWage) {
    provisionalReasons.push(
      'Stundensatz einer Rolle ohne vollständige Arbeitgeber-Lohnnebenkosten (Näherungswert).'
    );
  }

  const additionalFixedCostsEur = roundCents(Math.max(0, state.additionalFixedCostsEur));

  // Variable Kosten = Material + Verpackung + direkte Personalkosten + Lieferung
  const variableCostsEur =
    materialCostEur !== null && laborCostEur !== null && deliveryCostEur !== null
      ? addEur(materialCostEur, packagingCostEur, laborCostEur, deliveryCostEur)
      : null;

  // Basis für Gemeinkosten: Material + Gesamtpersonal + Verpackung
  let overheadCostEur: number | null = 0;
  if (state.includeOverhead) {
    if (materialCostEur !== null && totalStaffCostEur !== null) {
      const base = addEur(materialCostEur, totalStaffCostEur, packagingCostEur);
      overheadCostEur = roundCents(base * (Math.max(0, settings.overheadRatePercent) / 100));
    } else {
      overheadCostEur = null;
    }
  }

  const totalCostsEur =
    materialCostEur !== null &&
    totalStaffCostEur !== null &&
    deliveryCostEur !== null &&
    overheadCostEur !== null
      ? addEur(
          materialCostEur,
          totalStaffCostEur,
          packagingCostEur,
          deliveryCostEur,
          energyCostEur,
          additionalFixedCostsEur,
          overheadCostEur
        )
      : null;

  // Ziel-Nettoverkaufspreis berechnen
  const targetRes =
    totalCostsEur !== null
      ? calculateTargetNetPrice(totalCostsEur, state.targetMarginPercent)
      : { targetNetPriceEur: null, error: null };

  if (targetRes.error) {
    warnings.push(targetRes.error);
  }

  // Nettoerlös bestimmen
  let netRevenueEur: number | null = null;
  if (state.pricingMode === 'manual_net_total') {
    if (state.manualNetTotalEur !== null && Number.isFinite(state.manualNetTotalEur) && state.manualNetTotalEur >= 0) {
      netRevenueEur = roundCents(state.manualNetTotalEur);
    } else {
      missingData.push('Manueller Netto-Gesamtpreis fehlt oder ist ungültig.');
    }
  } else if (state.pricingMode === 'target_margin') {
    netRevenueEur = targetRes.targetNetPriceEur;
  } else {
    // item_prices (inkl. weiterberechneter Lieferpauschale bei Lieferung, analog zum Kundenangebot)
    const deliveryRevenue =
      state.orderInfo.fulfillment.value === 'delivery' && deliveryCostEur !== null
        ? deliveryCostEur
        : 0;
    const allHavePrice =
      itemBreakdowns.length > 0 && itemBreakdowns.every((b) => b.revenueNetEur !== null);
    if (allHavePrice) {
      netRevenueEur = addEur(
        fromCents(
          itemBreakdowns.reduce((sum, b) => sum + toCents(b.revenueNetEur ?? 0), 0)
        ),
        deliveryRevenue
      );
    } else if (itemBreakdowns.some((b) => b.revenueNetEur !== null)) {
      netRevenueEur = addEur(
        fromCents(
          itemBreakdowns.reduce((sum, b) => sum + toCents(b.revenueNetEur ?? 0), 0)
        ),
        deliveryRevenue
      );
      provisionalReasons.push('Einzelne Positionen haben noch keinen Verkaufspreis.');
    }
  }

  if (netRevenueEur === 0) {
    warnings.push('Netto-Auftragswert beträgt 0,00 € – eine prozentuale Marge ist nicht definiert.');
  }

  const contributionMarginEur =
    netRevenueEur !== null && variableCostsEur !== null
      ? subtractEur(netRevenueEur, variableCostsEur)
      : null;

  const calculatedResultEur =
    netRevenueEur !== null && totalCostsEur !== null
      ? subtractEur(netRevenueEur, totalCostsEur)
      : null;

  const marginPercent =
    netRevenueEur !== null && netRevenueEur > 0 && calculatedResultEur !== null
      ? roundCents((calculatedResultEur / netRevenueEur) * 100)
      : null;

  const markupPercent =
    totalCostsEur !== null && totalCostsEur > 0 && calculatedResultEur !== null
      ? roundCents((calculatedResultEur / totalCostsEur) * 100)
      : null;

  // Steuern
  if (!settings.taxRateConfirmed) {
    provisionalReasons.push(
      `Umsatzsteuersatz (${settings.taxRatePercent} %) ist ein unbestätigter Beispielwert.`
    );
  }
  const taxAmountEur =
    netRevenueEur !== null
      ? roundCents(netRevenueEur * (Math.max(0, settings.taxRatePercent) / 100))
      : null;
  const grossTotalEur =
    netRevenueEur !== null && taxAmountEur !== null
      ? addEur(netRevenueEur, taxAmountEur)
      : null;

  const uniqueMissing = Array.from(new Set(missingData));
  const uniqueProvisional = Array.from(new Set(provisionalReasons));

  return {
    netRevenueEur,
    materialCostEur,
    laborCostEur,
    supervisionCostEur,
    totalStaffCostEur,
    packagingCostEur,
    deliveryCostEur,
    energyCostEur,
    additionalFixedCostsEur,
    overheadCostEur,
    variableCostsEur,
    totalCostsEur,
    contributionMarginEur,
    calculatedResultEur,
    marginPercent,
    markupPercent,
    variablePriceFloorEur: variableCostsEur,
    fullCostPriceFloorEur: totalCostsEur,
    targetNetPriceEur: targetRes.targetNetPriceEur,
    targetNetPriceError: targetRes.error,
    taxRatePercent: settings.taxRatePercent,
    taxAmountEur,
    grossTotalEur,
    taxRateConfirmed: settings.taxRateConfirmed,
    isProvisional: uniqueMissing.length > 0 || uniqueProvisional.length > 0,
    provisionalReasons: uniqueProvisional,
    missingData: uniqueMissing,
    warnings: Array.from(new Set(warnings)),
    itemBreakdowns
  };
}
