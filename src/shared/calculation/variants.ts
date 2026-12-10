import type {
  BusinessSettings,
  OrderState,
  StaffVariantConfig,
  StaffVariantEvaluation
} from '../types.js';
import { calculateItemBreakdown, calculateStaffCost } from './engine.js';
import { addEur, roundCents, subtractEur } from './money.js';

export function buildStandardVariants(
  state: OrderState,
  settings: BusinessSettings
): StaffVariantConfig[] {
  // Basis-Arbeitszeit bei SpeedFactor 1.0 aus den Positionen ableiten
  const breakdowns = state.items.map((it) => calculateItemBreakdown(it, settings));
  const rawBaseMinutes = breakdowns.reduce(
    (sum, b) => sum + (b.prepMinutesTotal ?? 0),
    0
  );
  const baseMinutes = Math.max(3, Math.round(rawBaseMinutes * state.staffTimeScaleFactor));

  const maxRequiredQual = state.items.reduce<1 | 2 | 3>((acc, it) => {
    const prod = settings.products.find((p) => p.id === it.productId);
    const req = prod?.requiredQualification ?? 1;
    return req > acc ? req : acc;
  }, 1);

  const azubi = settings.staffRoles.find((r) => r.roleType === 'apprentice');
  const geselle = settings.staffRoles.find((r) => r.roleType === 'journeyman');
  const meister = settings.staffRoles.find((r) => r.roleType === 'master');

  const variants: StaffVariantConfig[] = [];

  if (azubi) {
    const mins = Math.round(baseMinutes / Math.max(0.2, azubi.speedFactor));
    variants.push({
      id: 'variant_azubi',
      name: 'Variante A: Auszubildender',
      description: 'Auszubildender übernimmt den gesamten zulässigen Auftrag.',
      assignments: [
        {
          stepName: 'Gesamte Auftragsbearbeitung',
          roleId: azubi.id,
          minutes: mins,
          execution: 'sequential',
          requiredQualification: maxRequiredQual
        }
      ],
      trainingValue: 'hoch',
      trainingNote:
        'Maximaler Praxis- und Lerneffekt, benötigt je nach Aufgabe kurze Ausbilderkontrolle.'
    });
  }

  if (geselle) {
    const mins = Math.round(baseMinutes / Math.max(0.2, geselle.speedFactor));
    variants.push({
      id: 'variant_geselle',
      name: 'Variante B: Geselle',
      description: 'Routinierte Bearbeitung durch eine Fachkraft.',
      assignments: [
        {
          stepName: 'Gesamte Auftragsbearbeitung',
          roleId: geselle.id,
          minutes: mins,
          execution: 'sequential',
          requiredQualification: maxRequiredQual
        }
      ],
      trainingValue: 'gering',
      trainingNote: 'Solide Routineausführung ohne aktiven Ausbildungsanteil.'
    });
  }

  if (meister) {
    const mins = Math.round(baseMinutes / Math.max(0.2, meister.speedFactor));
    variants.push({
      id: 'variant_meister',
      name: 'Variante C: Meister',
      description: 'Schnelle und qualitätssichere Ausführung durch Meister/-in.',
      assignments: [
        {
          stepName: 'Gesamte Auftragsbearbeitung',
          roleId: meister.id,
          minutes: mins,
          execution: 'sequential',
          requiredQualification: maxRequiredQual
        }
      ],
      trainingValue: 'gering',
      trainingNote: 'Sehr schnell und zuverlässig, bindet aber knappe Meisterzeit.'
    });
  }

  if (azubi && (geselle || meister)) {
    const lead = meister ?? geselle!;
    const prepMins = Math.max(2, Math.round((baseMinutes * 0.6) / Math.max(0.2, azubi.speedFactor)));
    const finishMins = Math.max(2, Math.round((baseMinutes * 0.4) / Math.max(0.2, lead.speedFactor)));
    variants.push({
      id: 'variant_kombi',
      name: `Variante D: Team (${azubi.name.split(' ')[0]} + ${lead.name.split(' ')[0]})`,
      description: 'Auszubildender bereitet vor, Fachkraft übernimmt parallel/abschließend anspruchsvolle Schritte.',
      assignments: [
        {
          stepName: 'Vorbereitung & einfaches Belegen',
          roleId: azubi.id,
          minutes: prepMins,
          execution: 'parallel',
          requiredQualification: 1
        },
        {
          stepName: 'Anspruchsvolle Fertigung & Qualitätskontrolle',
          roleId: lead.id,
          minutes: finishMins,
          execution: 'parallel',
          requiredQualification: maxRequiredQual
        }
      ],
      trainingValue: 'hoch',
      trainingNote:
        'Verbindet gezielte Ausbildung mit professioneller Qualitätssicherung und kürzerer Durchlaufzeit.'
    });
  }

  return [...variants, ...state.customVariants];
}

function parseMinutesLimitFromDueTime(dueTime: string | null): number | null {
  if (!dueTime) return null;
  const match = dueTime.match(/in\s+(\d+)\s*min/i);
  if (match) return parseInt(match[1], 10);
  return null;
}

export function evaluateStaffVariants(
  state: OrderState,
  settings: BusinessSettings,
  materialCostEur: number | null,
  packagingCostEur: number,
  deliveryCostEur: number | null,
  netRevenueEur: number | null
): StaffVariantEvaluation[] {
  const configs = buildStandardVariants(state, settings);
  const timeLimitMinutes = parseMinutesLimitFromDueTime(state.orderInfo.dueTime.value);

  const evaluations: StaffVariantEvaluation[] = configs.map((cfg) => {
    let totalPersonMinutes = 0;
    let sequentialMinutes = 0;
    let maxParallelMinutes = 0;
    let laborCostEur = 0;
    let supervisionCostEur = 0;
    let usesSimplifiedWage = false;
    const rolesInvolved: string[] = [];
    const feasibilityReasons: string[] = [];
    const assumptions: string[] = [];
    let isInfeasible = false;
    let isUncertain = false;

    for (const step of cfg.assignments) {
      const role = settings.staffRoles.find((r) => r.id === step.roleId);
      if (!role) {
        isInfeasible = true;
        feasibilityReasons.push(`Personalrolle "${step.roleId}" nicht gefunden.`);
        continue;
      }

      if (!rolesInvolved.includes(role.name)) {
        rolesInvolved.push(role.name);
      }

      const effectiveRate =
        cfg.id === state.activeVariantId && state.staffRateOverrideEur !== null
          ? state.staffRateOverrideEur
          : role.hourlyCostRateEur;

      if (!role.isEmployerCostIncluded) {
        usesSimplifiedWage = true;
        assumptions.push(
          `${role.name}: Stundensatz (${effectiveRate.toFixed(2).replace('.', ',')} €/h) ohne vollständige Arbeitgeberkosten (Näherungswert).`
        );
      }

      const stepCost = calculateStaffCost(step.minutes, effectiveRate);
      laborCostEur = addEur(laborCostEur, stepCost);
      totalPersonMinutes += step.minutes;

      if (step.execution === 'parallel') {
        maxParallelMinutes = Math.max(maxParallelMinutes, step.minutes);
      } else {
        sequentialMinutes += step.minutes;
      }

      if (!role.available) {
        isInfeasible = true;
        feasibilityReasons.push(`${role.name} ist aktuell nicht verfügbar.`);
      }

      if (role.maxAvailableMinutes !== null && step.minutes > role.maxAvailableMinutes) {
        isInfeasible = true;
        feasibilityReasons.push(
          `${role.name} benötigt ${step.minutes} min, verfügbar sind maximal ${role.maxAvailableMinutes} min.`
        );
      }

      if (role.qualificationLevel < step.requiredQualification) {
        isInfeasible = true;
        feasibilityReasons.push(
          `${role.name} (Qualifikationsstufe ${role.qualificationLevel}) darf "${step.stepName}" (erforderlich Stufe ${step.requiredQualification}) nicht ohne direkte Übernahme ausführen.`
        );
      }

      if (role.requiresSupervision && role.supervisionRatio > 0) {
        const supervisor =
          settings.staffRoles.find((r) => r.id === role.supervisorRoleId) ??
          settings.staffRoles.find((r) => r.roleType === 'master');
        if (!supervisor || !supervisor.available) {
          isUncertain = true;
          feasibilityReasons.push(
            `Aufsicht für ${role.name} erforderlich, aber Aufsichtsperson nicht verfügbar.`
          );
        } else {
          const supMinutes = Math.round(step.minutes * role.supervisionRatio * 10) / 10;
          const supCost = calculateStaffCost(supMinutes, supervisor.hourlyCostRateEur);
          supervisionCostEur = addEur(supervisionCostEur, supCost);
          assumptions.push(
            `Aufsicht durch ${supervisor.name}: ca. ${supMinutes} min (${supCost.toFixed(2).replace('.', ',')} €).`
          );
        }
      }
    }

    const elapsedProductionMinutes = Math.round(sequentialMinutes + maxParallelMinutes);

    if (timeLimitMinutes !== null && elapsedProductionMinutes > timeLimitMinutes) {
      isInfeasible = true;
      feasibilityReasons.push(
        `Verstrichene Produktionszeit (${elapsedProductionMinutes} min) überschreitet das Zeitfenster (${timeLimitMinutes} min).`
      );
    }

    if (state.items.length === 0) {
      isUncertain = true;
      feasibilityReasons.push('Ohne Produktpositionen ist die Machbarkeit noch offen.');
    }

    const totalStaffCostEur = addEur(laborCostEur, supervisionCostEur);

    let totalOrderCostsEur: number | null = null;
    let contributionMarginEur: number | null = null;
    let calculatedResultEur: number | null = null;
    let marginPercent: number | null = null;

    if (materialCostEur !== null && deliveryCostEur !== null) {
      const base = addEur(materialCostEur, totalStaffCostEur, packagingCostEur);
      const overhead = state.includeOverhead
        ? roundCents(base * (Math.max(0, settings.overheadRatePercent) / 100))
        : 0;
      const energy =
        state.includeEnergyCost && !(state.includeOverhead && settings.overheadIncludesEnergy)
          ? roundCents(Math.max(0, settings.energyCostFlatEur))
          : 0;
      totalOrderCostsEur = addEur(
        base,
        deliveryCostEur,
        energy,
        Math.max(0, state.additionalFixedCostsEur),
        overhead
      );
      if (netRevenueEur !== null) {
        const variableCosts = addEur(materialCostEur, packagingCostEur, laborCostEur, deliveryCostEur);
        contributionMarginEur = subtractEur(netRevenueEur, variableCosts);
        calculatedResultEur = subtractEur(netRevenueEur, totalOrderCostsEur);
        marginPercent =
          netRevenueEur > 0 ? roundCents((calculatedResultEur / netRevenueEur) * 100) : null;
      }
    }

    const feasibility: StaffVariantEvaluation['feasibility'] = isInfeasible
      ? 'infeasible'
      : isUncertain
        ? 'uncertain'
        : 'feasible';

    return {
      variantId: cfg.id,
      name: cfg.name,
      description: cfg.description,
      rolesInvolved,
      totalPersonMinutes,
      elapsedProductionMinutes,
      laborCostEur,
      supervisionCostEur,
      totalStaffCostEur,
      usesSimplifiedWage,
      totalOrderCostsEur,
      contributionMarginEur,
      calculatedResultEur,
      marginPercent,
      feasibility,
      feasibilityReasons,
      trainingValue: cfg.trainingValue,
      trainingNote: cfg.trainingNote,
      assumptions,
      recommended: false,
      recommendationReason: ''
    };
  });

  // Empfehlung ausschließlich unter 'feasible'-Varianten (niemals unzulässige oder zu späte Variante empfehlen!)
  const feasible = evaluations.filter((v) => v.feasibility === 'feasible');
  if (feasible.length > 0) {
    feasible.sort((a, b) => {
      // Balance aus Gesamtkosten und Ausbildungs-/Machbarkeitswert
      if (a.totalStaffCostEur !== b.totalStaffCostEur) {
        return a.totalStaffCostEur - b.totalStaffCostEur;
      }
      return a.elapsedProductionMinutes - b.elapsedProductionMinutes;
    });
    const best = feasible[0];
    best.recommended = true;
    best.recommendationReason =
      `Unter den aktuell bestätigten Annahmen ist "${best.name}" zulässig, im Zeitfenster machbar (${best.elapsedProductionMinutes} min Durchlaufzeit) und weist die geringsten angesetzten Personalkosten (${best.totalStaffCostEur.toFixed(2).replace('.', ',')} €) auf.`;
  }

  return evaluations;
}

/**
 * Berechnet den Break-Even-Zeitbedarf in Minuten, bei dem die Vergleichsrolle
 * (z. B. Meister mit 35 €/h) exakt dieselben Personalkosten verursacht wie die Basisrolle (z. B. Azubi 15 €/h, 60 min).
 */
export function calculateBreakEvenMinutes(
  baseMinutes: number,
  baseRateEur: number,
  compareRateEur: number
): { breakEvenMinutes: number | null; explanation: string } {
  if (baseMinutes <= 0 || baseRateEur <= 0 || compareRateEur <= 0) {
    return {
      breakEvenMinutes: null,
      explanation: 'Für den Break-Even-Vergleich werden positive Stundensätze und Arbeitszeiten benötigt.'
    };
  }
  const baseCost = calculateStaffCost(baseMinutes, baseRateEur);
  const breakEvenMinutes = Math.round(((baseMinutes * baseRateEur) / compareRateEur) * 10) / 10;
  return {
    breakEvenMinutes,
    explanation: `Bei ${baseMinutes} min × ${baseRateEur.toFixed(2).replace('.', ',')} €/h entstehen ${baseCost.toFixed(2).replace('.', ',')} €. Bei ${compareRateEur.toFixed(2).replace('.', ',')} €/h liegt der Kostengleichheits-Punkt bei ${breakEvenMinutes.toFixed(1).replace('.', ',')} min – darunter ist die höher vergütete Fachkraft trotz höherem Stundensatz günstiger.`
  };
}
