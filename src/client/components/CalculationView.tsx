import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BadgeEuro,
  CheckCircle2,
  ChevronDown,
  Coins,
  Layers,
  MessageSquare,
  RotateCcw,
  Sliders,
  SlidersHorizontal,
  TrendingUp
} from 'lucide-react';
import { formatEur, formatPercent, parseGermanNumber } from '@shared/calculation/money';
import type { PricingMode } from '@shared/types';
import { useOrderContext } from '@client/state/OrderContext';
import { CalculationCharts } from './CalculationCharts';

interface NumericSliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  hint?: string;
  onChange: (next: number) => void;
}

const NumericSliderRow: React.FC<NumericSliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  hint,
  onChange
}) => {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[#0B2A5B]">{label}</span>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            inputMode="decimal"
            value={draft ?? value.toString().replace('.', ',')}
            onFocus={() => setDraft(value.toString().replace('.', ','))}
            onChange={(e) => {
              const raw = e.target.value;
              setDraft(raw);
              const parsed = parseGermanNumber(raw);
              if (parsed !== null && parsed >= 0) {
                onChange(parsed);
              }
            }}
            onBlur={() => setDraft(null)}
            className="w-20 rounded-lg border border-[#DCE6F2] bg-white px-2 py-1 text-right text-xs font-medium text-[#0B2A5B]"
          />
          <span className="text-[#4A5A70] w-9">{unit}</span>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#0097B2] cursor-pointer"
      />
      {hint && <p className="text-[11px] text-[#4A5A70]">{hint}</p>}
    </div>
  );
};

export const CalculationView: React.FC = () => {
  const {
    orderState,
    settings,
    economics,
    variantEvaluations,
    activeVariant,
    setActiveVariantId,
    setPricingParams,
    updateItems,
    setActiveTab
  } = useOrderContext();

  const baseRoleRate =
    settings.staffRoles.find(
      (r) =>
        activeVariant &&
        activeVariant.rolesInvolved.some((rn) => rn === r.name)
    )?.hourlyCostRateEur ?? 26;
  const activeRate = orderState.staffRateOverrideEur ?? baseRoleRate;

  const currentElapsedMin = activeVariant?.elapsedProductionMinutes ?? 30;
  const unscaledElapsedMin = Math.max(
    5,
    Math.round(currentElapsedMin / Math.max(0.1, orderState.staffTimeScaleFactor))
  );
  const minElapsed = Math.max(5, Math.round(unscaledElapsedMin * 0.5));
  const maxElapsed = Math.max(30, Math.round(unscaledElapsedMin * 2));

  if (orderState.items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="bg-white border border-[#DCE6F2] rounded-3xl p-8 text-center space-y-4 shadow-xs">
          <h1 className="font-editorial text-2xl text-[#0B2A5B]">
            Noch keine Produkte im Auftrag
          </h1>
          <p className="text-sm text-[#4A5A70] max-w-md mx-auto">
            Erfasse zuerst im Reiter <strong>Auftrag</strong> die gewünschten Backwaren (z. B.
            normale Brötchen oder Salamibrötchen) – danach erscheint hier direkt die passende
            Kalkulation.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('order')}
              className="px-5 py-2.5 rounded-xl bg-[#0B2A5B] hover:bg-[#133A6E] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Zum Auftrag wechseln</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('regler')}
              className="px-5 py-2.5 rounded-xl bg-[#F0F6FB] hover:bg-[#E6F5FA] border border-[#DCE6F2] text-[#0B2A5B] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#0097B2]" />
              <span>Zum Backstuben-Regler</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      {/* Kopfzeile */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl text-[#0B2A5B]">
            Auftragskalkulation
          </h1>
          <p className="text-xs text-[#4A5A70]">
            Passend zu den Positionen aus deinem Auftrag ({orderState.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('regler')}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F0F6FB] border border-[#DCE6F2] text-[#0B2A5B] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#0097B2]" />
            <span>Im Backstuben-Regler testen</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('offer')}
            className="px-4 py-2 rounded-xl bg-[#0097B2] hover:bg-[#007C94] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <span>Zum Angebotsentwurf</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Warnbanner bei vorläufiger / unvollständiger Kalkulation */}
      {economics.isProvisional && (
        <div className="rounded-2xl bg-[#EBF6FA] border border-[#0097B2]/30 p-4 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-[#0097B2] shrink-0 mt-0.5" />
          <div className="text-xs text-[#0B2A5B] space-y-1">
            <div className="font-semibold">Vorläufige Kalkulation (Eingaben prüfen)</div>
            <ul className="list-disc pl-4 space-y-0.5 text-[#4A5A70]">
              {economics.provisionalReasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Zentrale Kennzahlen (KPIs) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-[#DCE6F2] rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#4A5A70]">
            <BadgeEuro className="w-3.5 h-3.5 text-[#0097B2]" />
            <span>Netto-Auftragswert</span>
          </div>
          <div className="text-xl font-semibold text-[#0B2A5B]">
            {formatEur(economics.netRevenueEur)}
          </div>
          <div className="text-[11px] text-[#4A5A70]">
            Brutto ({economics.taxRatePercent} % USt.): {formatEur(economics.grossTotalEur)}
          </div>
        </div>

        <div className="bg-white border border-[#DCE6F2] rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#4A5A70]">
            <Coins className="w-3.5 h-3.5 text-[#0B2A5B]" />
            <span>Gesamtkosten</span>
          </div>
          <div className="text-xl font-semibold text-[#0B2A5B]">
            {formatEur(economics.totalCostsEur)}
          </div>
          <div className="text-[11px] text-[#4A5A70]">
            Material {formatEur(economics.materialCostEur)} · Personal{' '}
            {formatEur(economics.totalStaffCostEur)}
          </div>
        </div>

        <div className="bg-white border border-[#DCE6F2] rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#4A5A70]">
            <Layers className="w-3.5 h-3.5 text-[#6B2D9B]" />
            <span>Deckungsbeitrag</span>
          </div>
          <div className="text-xl font-semibold text-[#0B2A5B]">
            {formatEur(economics.contributionMarginEur)}
          </div>
          <div className="text-[11px] text-[#4A5A70]">
            Erlös minus direkte Kosten ({formatEur(economics.variableCostsEur)})
          </div>
        </div>

        <div className="bg-white border border-[#DCE6F2] rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#4A5A70]">
            <TrendingUp className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Gewinn {economics.isProvisional ? '(vorläufig)' : ''}</span>
          </div>
          <div
            className={`text-xl font-semibold ${
              (economics.calculatedResultEur ?? 0) < 0
                ? 'text-[#DC2626]'
                : 'text-[#0D9488]'
            }`}
          >
            {formatEur(economics.calculatedResultEur)}
          </div>
          <div className="text-[11px] text-[#4A5A70]">
            Marge {formatPercent(economics.marginPercent)} · Aufschlag{' '}
            {formatPercent(economics.markupPercent)}
          </div>
        </div>
      </section>

      {/* Vereinfachte Anpassung (links) + Personalvarianten (rechts) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#0097B2]" />
              <h2 className="text-sm font-semibold text-[#0B2A5B]">
                Auftrag anpassen
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                setPricingParams({
                  materialCostScaleFactor: 1,
                  staffTimeScaleFactor: 1,
                  staffRateOverrideEur: null,
                  targetMarginPercent: 20,
                  pricingMode: 'item_prices',
                  manualNetTotalEur: null
                })
              }
              className="text-xs text-[#4A5A70] hover:text-[#0B2A5B] flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Zurücksetzen</span>
            </button>
          </div>

          {/* Preismodus */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#0B2A5B]">Preisbildung</label>
            <select
              value={orderState.pricingMode}
              onChange={(e) => {
                const mode = e.target.value as PricingMode;
                setPricingParams({
                  pricingMode: mode,
                  manualNetTotalEur:
                    mode === 'manual_net_total'
                      ? economics.netRevenueEur ?? 95
                      : orderState.manualNetTotalEur
                });
              }}
              className="w-full rounded-xl border border-[#DCE6F2] bg-white px-3 py-2 text-xs text-[#0B2A5B]"
            >
              <option value="item_prices">Aus Stückpreisen der Positionen</option>
              <option value="target_margin">Nach Wunsch-Gewinn (%)</option>
              <option value="manual_net_total">Fester Gesamtpreis (Netto)</option>
            </select>
          </div>

          {orderState.pricingMode === 'manual_net_total' && (
            <NumericSliderRow
              label="Fester Netto-Auftragswert"
              value={orderState.manualNetTotalEur ?? 95}
              min={10}
              max={500}
              step={1}
              unit="€"
              onChange={(v) => setPricingParams({ manualNetTotalEur: v })}
            />
          )}

          {orderState.pricingMode === 'target_margin' && (
            <NumericSliderRow
              label="Wunsch-Gewinnmarge"
              value={orderState.targetMarginPercent}
              min={0}
              max={75}
              step={1}
              unit="%"
              hint={`Empfohlener Netto-Preis: ${formatEur(economics.targetNetPriceEur)}`}
              onChange={(v) => setPricingParams({ targetMarginPercent: v })}
            />
          )}

          {/* Alle echten Auftragspositionen direkt steuerbar */}
          <div className="space-y-3 pt-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#4A5A70]">
              Positionen in diesem Auftrag
            </div>
            {orderState.items.map((item) => {
              const bd = economics.itemBreakdowns.find((b) => b.itemId === item.id);
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0B2A5B]">{item.name}</span>
                    <span className="text-[#4A5A70]">
                      Zutaten: <strong className="text-[#0B2A5B]">{formatEur(bd?.materialCostEur ?? null)}</strong>
                    </span>
                  </div>

                  <NumericSliderRow
                    label="Menge"
                    value={item.quantity}
                    min={1}
                    max={Math.max(120, item.quantity)}
                    step={1}
                    unit="Stk"
                    onChange={(v) =>
                      updateItems((prev) =>
                        prev.map((it) =>
                          it.id === item.id ? { ...it, quantity: Math.max(1, Math.round(v)) } : it
                        )
                      )
                    }
                  />

                  <NumericSliderRow
                    label="Ausschuss"
                    value={item.wastePercent}
                    min={0}
                    max={20}
                    step={0.5}
                    unit="%"
                    onChange={(v) =>
                      updateItems((prev) =>
                        prev.map((it) => (it.id === item.id ? { ...it, wastePercent: v } : it))
                      )
                    }
                  />
                </div>
              );
            })}
          </div>

          {/* Durchlaufzeit direkt in Minuten statt kryptischem Faktor */}
          <NumericSliderRow
            label="Durchlaufzeit (aktive Variante)"
            value={currentElapsedMin}
            min={minElapsed}
            max={maxElapsed}
            step={1}
            unit="Min"
            hint={`Standard für diesen Auftrag: ${unscaledElapsedMin} Min`}
            onChange={(mins) =>
              setPricingParams({
                staffTimeScaleFactor: Math.max(0.2, mins / unscaledElapsedMin)
              })
            }
          />

          <NumericSliderRow
            label="Stundenlohn (aktive Variante)"
            value={activeRate}
            min={10}
            max={60}
            step={0.5}
            unit="€/h"
            onChange={(v) => setPricingParams({ staffRateOverrideEur: v })}
          />

          <div className="pt-2 border-t border-[#DCE6F2] flex flex-wrap gap-4 text-xs text-[#4A5A70]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={orderState.includeOverhead}
                onChange={(e) => setPricingParams({ includeOverhead: e.target.checked })}
                className="accent-[#0097B2]"
              />
              <span>Gemeinkosten ({settings.overheadRatePercent} %)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={orderState.includeEnergyCost}
                onChange={(e) => setPricingParams({ includeEnergyCost: e.target.checked })}
                className="accent-[#0097B2]"
              />
              <span>Zusätzliche Energiepauschale</span>
            </label>
          </div>
        </div>

        {/* Personalvarianten-Vergleich */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0B2A5B]">
                Wer macht den Auftrag? (Personalvarianten)
              </h2>
              <span className="text-[11px] text-[#4A5A70]">
                Personenzeit vs. Durchlaufzeit
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {variantEvaluations.map((v) => {
                const isSelected = v.variantId === activeVariant?.variantId;
                return (
                  <button
                    key={v.variantId}
                    type="button"
                    onClick={() => setActiveVariantId(v.variantId)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-[#0097B2] bg-[#EBF6FA]/70 ring-1 ring-[#0097B2]'
                        : 'border-[#DCE6F2] bg-[#F5F8FC] hover:border-[#0097B2]/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-xs text-[#0B2A5B]">{v.name}</div>
                      {v.recommended && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F5FA] text-[#007C94] text-[10px] font-semibold shrink-0">
                          <Award className="w-3 h-3" />
                          <span>Empfehlung</span>
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-[#4A5A70]">{v.description}</p>

                    <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-1 text-[#4A5A70]">
                      <div>
                        <span>Personalkosten:</span>{' '}
                        <strong className="text-[#0B2A5B]">{formatEur(v.totalStaffCostEur)}</strong>
                      </div>
                      <div>
                        <span>Durchlaufzeit:</span>{' '}
                        <strong className="text-[#0B2A5B]">{v.elapsedProductionMinutes} Min</strong>
                      </div>
                      <div>
                        <span>Personenzeit:</span>{' '}
                        <span>{v.totalPersonMinutes} Min</span>
                      </div>
                      <div>
                        <span>Ausbildung:</span>{' '}
                        <span className="capitalize">{v.trainingValue}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] pt-1">
                      {v.feasibility === 'feasible' ? (
                        <span className="inline-flex items-center gap-1 text-[#0D9488] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Machbar</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#DC2626] font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>
                            {v.feasibility === 'infeasible'
                              ? 'Nicht zulässig / nicht rechtzeitig'
                              : 'Noch offen'}
                          </span>
                        </span>
                      )}
                    </div>

                    {v.feasibilityReasons.length > 0 && (
                      <p className="text-[11px] text-[#DC2626] leading-snug">
                        {v.feasibilityReasons.join(' ')}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aufklappbare Detailberechnungen (Progressive Disclosure) */}
          <details className="bg-white border border-[#DCE6F2] rounded-2xl p-5">
            <summary className="cursor-pointer text-xs font-semibold text-[#0B2A5B] flex items-center justify-between">
              <span>Detailberechnung, Preisuntergrenzen &amp; Modellannahmen anzeigen</span>
              <ChevronDown className="w-4 h-4 text-[#4A5A70]" />
            </summary>

            <div className="mt-4 space-y-4 text-xs text-[#4A5A70]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2]">
                  <div className="text-[#4A5A70]">Variable Preisuntergrenze</div>
                  <div className="font-semibold text-sm text-[#0B2A5B]">
                    {formatEur(economics.variablePriceFloorEur)}
                  </div>
                  <div className="text-[11px] text-[#4A5A70]">
                    Deckt Material, Verpackung, direkte Lohn- und Lieferkosten.
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2]">
                  <div className="text-[#4A5A70]">Vollkosten-Preisuntergrenze</div>
                  <div className="font-semibold text-sm text-[#0B2A5B]">
                    {formatEur(economics.fullCostPriceFloorEur)}
                  </div>
                  <div className="text-[11px] text-[#4A5A70]">
                    Deckt zusätzlich Aufsicht, Energie, Fix- und Gemeinkosten.
                  </div>
                </div>
              </div>

              {economics.warnings.length > 0 && (
                <div className="p-3 rounded-xl bg-[#EBF6FA] border border-[#0097B2]/25 text-[#0B2A5B] space-y-1">
                  {economics.warnings.map((w) => (
                    <div key={w}>• {w}</div>
                  ))}
                </div>
              )}

              {activeVariant && (
                <div className="space-y-1">
                  <div className="font-semibold text-[#0B2A5B]">
                    Annahmen der aktiven Variante ({activeVariant.name}):
                  </div>
                  <div>• Ausbildungsnutzen: {activeVariant.trainingNote}</div>
                  {activeVariant.assumptions.map((a) => (
                    <div key={a}>• {a}</div>
                  ))}
                </div>
              )}

              {economics.itemBreakdowns.length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold text-[#0B2A5B]">Zutatenverbrauch je Position:</div>
                  {economics.itemBreakdowns.map((b) => (
                    <div key={b.itemId} className="p-2.5 rounded-lg bg-[#F5F8FC] border border-[#DCE6F2]">
                      <div className="font-medium text-[#0B2A5B]">
                        {b.quantity}× {b.itemName} → Material {formatEur(b.materialCostEur)}
                      </div>
                      {b.ingredientLines.length > 0 && (
                        <div className="text-[11px] text-[#4A5A70] mt-1">
                          {b.ingredientLines
                            .map((l) => `${l.ingredientName}: ${l.totalQuantity} ${l.unit} (${formatEur(l.costEur)})`)
                            .join(' · ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </details>
        </div>
      </section>

      {/* Diagramme */}
      <CalculationCharts
        economics={economics}
        variants={variantEvaluations}
        staffRoles={settings.staffRoles}
      />
    </div>
  );
};
