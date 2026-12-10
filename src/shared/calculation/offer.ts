import type {
  BusinessSettings,
  CustomerOffer,
  CustomerOfferPosition,
  OrderEconomicsResult,
  OrderState
} from '../types.js';
import { addEur, roundCents } from './money.js';

/**
 * Erzeugt das streng getrennte EXTERNE Kundenangebot aus validierten Kalkulationswerten.
 * Enthält ausdrücklich KEINE internen Löhne, Margen, Gemeinkosten oder Personalvergleiche.
 */
export function buildCustomerOffer(
  state: OrderState,
  settings: BusinessSettings,
  calculation: OrderEconomicsResult
): CustomerOffer {
  const missingFields: string[] = [];
  const warnings: string[] = [];

  if (state.items.length === 0) {
    missingFields.push('Mindestens eine Angebotsposition');
  }
  if (!state.orderInfo.dueDate.value || !state.orderInfo.dueTime.value) {
    missingFields.push('Bestätigter Fertigstellungstermin (Datum und Uhrzeit)');
  }
  if (!state.orderInfo.fulfillment.value) {
    missingFields.push('Klärung Abholung oder Lieferung');
  }
  if (!settings.taxRateConfirmed) {
    missingFields.push(`Bestätigung des Umsatzsteuersatzes (aktuell Beispielwert ${settings.taxRatePercent} %)`);
  }
  if (calculation.isProvisional) {
    warnings.push('Die zugrunde liegende Kalkulation ist noch vorläufig (siehe offene Datenpunkte).');
  }
  if (!state.orderInfo.customerName.value) {
    warnings.push('Optionaler Kundenname ist nicht eingetragen (ohne erfundene Kundendaten).');
  }
  warnings.push(
    'Hinweis: Allergen- und Zusatzstoffdeklaration sowie verbindliche Lieferzusage müssen vor Weitergabe manuell durch Fachpersonal geprüft werden.'
  );

  // Positionspreise konsistent aus Positionen oder (bei Zielmarge/Manuell) proportional aus Nettoerlös ableiten
  const basePosSum = calculation.itemBreakdowns.reduce(
    (acc, b) => acc + (b.revenueNetEur ?? 0),
    0
  );
  const scaleToNet =
    state.pricingMode !== 'item_prices' &&
    calculation.netRevenueEur !== null &&
    basePosSum > 0
      ? calculation.netRevenueEur / basePosSum
      : 1;

  const positions: CustomerOfferPosition[] = state.items.map((item) => {
    const rawUnit =
      item.unitSellingPriceNetEur.value !== null
        ? roundCents(item.unitSellingPriceNetEur.value * scaleToNet)
        : null;
    if (rawUnit === null) {
      missingFields.push(`Einzelpreis für "${item.name}"`);
    }
    const total = rawUnit !== null ? roundCents(rawUnit * item.quantity) : null;
    return {
      id: item.id,
      name: item.name,
      variant: item.variant,
      quantity: item.quantity,
      unit: 'Stück',
      unitPriceNetEur: rawUnit,
      totalPriceNetEur: total,
      notes: item.notes
    };
  });

  const positionsSum = positions.every((p) => p.totalPriceNetEur !== null)
    ? addEur(...positions.map((p) => p.totalPriceNetEur ?? 0))
    : null;

  const deliveryFee =
    state.orderInfo.fulfillment.value === 'delivery'
      ? calculation.deliveryCostEur
      : null;

  const netTotalEur =
    state.pricingMode === 'manual_net_total'
      ? calculation.netRevenueEur
      : state.pricingMode === 'target_margin'
        ? calculation.netRevenueEur
        : positionsSum !== null
          ? addEur(positionsSum, deliveryFee ?? 0)
          : calculation.netRevenueEur;

  const taxAmountEur =
    netTotalEur !== null
      ? roundCents(netTotalEur * (settings.taxRatePercent / 100))
      : null;
  const grossTotalEur =
    netTotalEur !== null && taxAmountEur !== null
      ? addEur(netTotalEur, taxAmountEur)
      : null;

  const todayIso = new Date().toISOString().slice(0, 10);
  const validUntilDefault = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  return {
    bakeryName: settings.bakeryName,
    bakeryAddress: settings.bakeryAddress,
    bakeryEmail: settings.bakeryEmail,
    bakeryPhone: settings.bakeryPhone,
    offerNumber: state.offerDraftOverrides.offerNumber || `ANG-${state.orderInfo.orderId}`,
    dateIso: todayIso,
    validUntil: state.offerDraftOverrides.validUntil || validUntilDefault,
    customerName: state.orderInfo.customerName.value,
    orderTitle: state.orderInfo.title,
    dueDate: state.orderInfo.dueDate.value,
    dueTime: state.orderInfo.dueTime.value,
    fulfillment: state.orderInfo.fulfillment.value,
    deliveryCostEur: deliveryFee,
    positions,
    netTotalEur,
    taxRatePercent: settings.taxRatePercent,
    taxAmountEur,
    grossTotalEur,
    taxRateConfirmed: settings.taxRateConfirmed,
    introText:
      state.offerDraftOverrides.introText ||
      'vielen Dank für Ihre Anfrage. Gerne unterbreiten wir Ihnen folgendes unverbindliches Angebotskonzept für Ihre gewünschte Bestellung:',
    closingText:
      state.offerDraftOverrides.closingText ||
      'Dieses Angebot dient als Entwurf nach menschlicher Prüfung. Bei Rückfragen oder Änderungswünschen stehen wir Ihnen gerne zur Verfügung.',
    confirmedAgreements:
      state.offerDraftOverrides.confirmedAgreements ||
      state.orderInfo.specialRequirements.join(' · '),
    completeness: {
      isComplete: missingFields.length === 0,
      missingFields: Array.from(new Set(missingFields)),
      warnings
    }
  };
}
