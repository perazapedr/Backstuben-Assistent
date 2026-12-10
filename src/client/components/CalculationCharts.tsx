import React from 'react';
import { formatEur } from '@shared/calculation/money';
import { calculateBreakEvenMinutes } from '@shared/calculation/variants';
import type { OrderEconomicsResult, StaffRole, StaffVariantEvaluation } from '@shared/types';

interface CalculationChartsProps {
  economics: OrderEconomicsResult;
  variants: StaffVariantEvaluation[];
  staffRoles: StaffRole[];
}

export const CalculationCharts: React.FC<CalculationChartsProps> = ({
  economics,
  variants,
  staffRoles
}) => {
  const mat = economics.materialCostEur ?? 0;
  const staff = economics.totalStaffCostEur ?? 0;
  const delivery = economics.deliveryCostEur ?? 0;
  const packaging = economics.packagingCostEur ?? 0;
  const energyAndFixed =
    (economics.energyCostEur ?? 0) + (economics.additionalFixedCostsEur ?? 0);
  const overhead = economics.overheadCostEur ?? 0;
  const totalCost = Math.max(0.01, mat + staff + delivery + packaging + energyAndFixed + overhead);

  const costSegments = [
    { label: 'Material (Zutaten)', value: mat, color: '#0097B2', alwaysShow: true },
    { label: 'Personal', value: staff, color: '#0B2A5B', alwaysShow: true },
    { label: 'Lieferkosten', value: delivery, color: '#6B2D9B', alwaysShow: false },
    { label: 'Verpackung', value: packaging, color: '#D97706', alwaysShow: true },
    { label: 'Energie / Fixkosten', value: energyAndFixed, color: '#0D9488', alwaysShow: false },
    { label: 'Gemeinkosten', value: overhead, color: '#94A3B8', alwaysShow: true }
  ].filter((seg) => seg.alwaysShow || seg.value > 0);

  // Break-Even Azubi vs. Meister berechnen
  const azubi = staffRoles.find((r) => r.roleType === 'apprentice');
  const meister = staffRoles.find((r) => r.roleType === 'master');
  const azubiVar = variants.find((v) => v.variantId === 'variant_azubi');
  const baseMinutes = azubiVar?.elapsedProductionMinutes ?? 60;
  const azubiRate = azubi?.hourlyCostRateEur ?? 15;
  const meisterRate = meister?.hourlyCostRateEur ?? 35;
  const breakEven = calculateBreakEvenMinutes(baseMinutes, azubiRate, meisterRate);
  const azubiCost = (baseMinutes / 60) * azubiRate;
  const beMinutesFormatted = breakEven.breakEvenMinutes
    ? breakEven.breakEvenMinutes.toFixed(1).replace('.', ',')
    : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 1. Zusammensetzung der Auftragskosten */}
      <div className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0B2A5B]">Zusammensetzung der Auftragskosten</h3>
          <span className="text-xs font-medium text-[#4A5A70]">
            Summe: {formatEur(economics.totalCostsEur)}
          </span>
        </div>

        <div className="w-full h-6 rounded-lg overflow-hidden flex bg-[#F0F6FB] border border-[#DCE6F2]">
          {costSegments.map((seg) => {
            const pct = (seg.value / totalCost) * 100;
            if (pct <= 0) return null;
            return (
              <div
                key={seg.label}
                style={{ width: `${pct}%`, backgroundColor: seg.color }}
                title={`${seg.label}: ${formatEur(seg.value)}`}
              />
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          {costSegments.map((seg) => (
            <div key={seg.label} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[#4A5A70]">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span>{seg.label}</span>
              </div>
              <span className="font-medium text-[#0B2A5B]">{formatEur(seg.value)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Personalkosten & Durchlaufzeit je Variante */}
      <div className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#0B2A5B]">
          Personalkosten &amp; Durchlaufzeit je Variante
        </h3>
        <div className="space-y-2.5">
          {variants.map((v) => {
            const maxCost = Math.max(...variants.map((x) => x.totalStaffCostEur), 1);
            const widthPct = Math.round((v.totalStaffCostEur / maxCost) * 100);
            return (
              <div key={v.variantId} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#0B2A5B] truncate pr-2">
                    {v.name}
                    {v.feasibility === 'infeasible' ? ' (nicht machbar)' : ''}
                  </span>
                  <span className="text-[#4A5A70] whitespace-nowrap">
                    {formatEur(v.totalStaffCostEur)} · {v.elapsedProductionMinutes} Min
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#F0F6FB] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      v.feasibility === 'infeasible'
                        ? 'bg-[#DC2626]'
                        : v.recommended
                          ? 'bg-[#0097B2]'
                          : 'bg-[#0B2A5B]'
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Break-Even in einfacher Alltagssprache */}
      <div className="lg:col-span-2 bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0B2A5B]">
              Ab wann lohnt sich der Meister statt dem Azubi? (Break-Even)
            </h3>
            <p className="text-xs text-[#4A5A70]">
              Vergleich der reinen Arbeitskosten für diesen Auftrag
            </p>
          </div>
          {beMinutesFormatted && (
            <span className="px-3 py-1 rounded-full bg-[#E6F5FA] border border-[#0097B2]/25 text-xs font-semibold text-[#007C94]">
              Gleichstand bei {beMinutesFormatted} Min
            </span>
          )}
        </div>

        {breakEven.breakEvenMinutes !== null && beMinutesFormatted ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-6 space-y-2.5 text-xs text-[#4A5A70] leading-relaxed">
              <div className="p-3.5 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2] space-y-1.5">
                <p>
                  <strong className="text-[#0B2A5B]">Azubi:</strong> Braucht für diesen Auftrag{' '}
                  <strong className="text-[#0B2A5B]">{baseMinutes} Min</strong> und kostet{' '}
                  <strong className="text-[#0B2A5B]">{formatEur(azubiCost)}</strong> (bei{' '}
                  {azubiRate.toFixed(2).replace('.', ',')} €/h).
                </p>
                <p>
                  <strong className="text-[#0097B2]">Meister:</strong> Kostet{' '}
                  <strong className="text-[#0B2A5B]">
                    {meisterRate.toFixed(2).replace('.', ',')} €/h
                  </strong>
                  . Wenn der Meister den Auftrag in unter{' '}
                  <strong className="text-[#007C94]">{beMinutesFormatted} Min</strong> schafft, ist
                  er insgesamt günstiger als der Azubi.
                </p>
              </div>
            </div>

            <div className="md:col-span-6">
              <svg
                viewBox="0 0 360 115"
                className="w-full h-28"
                role="img"
                aria-label="Break-Even Meister gegen Azubi"
              >
                {/* Referenzlinie Azubi-Kosten */}
                <line
                  x1="24"
                  y1="55"
                  x2="336"
                  y2="55"
                  stroke="#6B2D9B"
                  strokeDasharray="5 4"
                  strokeWidth="1.5"
                />
                {/* Meisterkosten steigend mit Arbeitszeit */}
                <line
                  x1="24"
                  y1="95"
                  x2="336"
                  y2={Math.max(12, 95 - (meisterRate / Math.max(1, azubiRate)) * 40)}
                  stroke="#0097B2"
                  strokeWidth="2.5"
                />
                {/* Schnittpunkt */}
                <circle
                  cx={24 + Math.min(1, breakEven.breakEvenMinutes / Math.max(1, baseMinutes)) * 312}
                  cy="55"
                  r="5"
                  fill="#0B2A5B"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <text x="26" y="46" fontSize="10" fontWeight="600" fill="#6B2D9B">
                  Azubi ({baseMinutes} Min): {formatEur(azubiCost)}
                </text>
                <text
                  x={Math.min(
                    260,
                    24 + Math.min(1, breakEven.breakEvenMinutes / Math.max(1, baseMinutes)) * 312 + 8
                  )}
                  y="70"
                  fontSize="10"
                  fontWeight="600"
                  fill="#0B2A5B"
                >
                  {beMinutesFormatted} Min
                </text>
                <text x="24" y="110" fontSize="9.5" fill="#4A5A70">
                  0 Min
                </text>
                <text x="296" y="110" fontSize="9.5" fill="#4A5A70">
                  {baseMinutes} Min
                </text>
              </svg>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#4A5A70]">{breakEven.explanation}</p>
        )}
      </div>
    </div>
  );
};
