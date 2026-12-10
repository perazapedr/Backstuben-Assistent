import React, { useState } from 'react';
import { Check, Info, RotateCcw, Save } from 'lucide-react';
import type { BusinessSettings } from '@shared/types';
import { useOrderContext } from '@client/state/OrderContext';
import { ApiKeyCard } from './ApiKeyCard';

export const SettingsView: React.FC = () => {
  const { settings, commitBusinessSettings, resetBusinessSettingsToDemo } = useOrderContext();
  const [draft, setDraft] = useState<BusinessSettings>(() => structuredClone(settings));
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = () => {
    commitBusinessSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleReset = () => {
    resetBusinessSettingsToDemo();
    // Nach Reset direkt Standardwerte neu einlesen über reload-sicheren Zustand
    window.location.reload();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-xl text-[#0B2A5B]">
            Produktkatalog &amp; Betriebseinstellungen
          </h1>
          <p className="text-xs text-[#4A5A70]">
            Änderungen werden erst nach ausdrücklicher Bestätigung dauerhaft gespeichert.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F0F6FB] border border-[#DCE6F2] text-[#0B2A5B] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Demodaten wiederherstellen</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-2 rounded-xl bg-[#0097B2] hover:bg-[#007C94] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span>{savedNotice ? 'Bestätigt & gespeichert' : 'Betriebsdaten bestätigen & speichern'}</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-[#EBF6FA] border border-[#DCE6F2] p-4 flex items-start gap-3 text-xs text-[#0B2A5B]">
        <Info className="w-4 h-4 text-[#0097B2] shrink-0 mt-0.5" />
        <p>
          <strong>Hinweis zu Demodaten:</strong> Die hinterlegten Rezepturen, Einkaufspreise,
          Arbeitszeiten und Stundensätze sind illustrative Beispielwerte für den Prototyp – keine
          empirisch validierten Betriebsdaten der Bäckerfachschule Olpe.
        </p>
      </div>

      {/* Lokaler API-Key */}
      <ApiKeyCard />

      {/* Steuern & Gemeinkosten */}
      <section className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#0B2A5B]">
          Kalkulations- & Steuerparameter
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-stone-700">Gemeinkostenzuschlag (%)</span>
            <input
              type="number"
              min="0"
              step="0.5"
              value={draft.overheadRatePercent}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  overheadRatePercent: Math.max(0, Number(e.target.value) || 0)
                }))
              }
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-stone-700">Energiepauschale (€/Auftrag)</span>
            <input
              type="number"
              min="0"
              step="0.5"
              value={draft.energyCostFlatEur}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  energyCostFlatEur: Math.max(0, Number(e.target.value) || 0)
                }))
              }
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-stone-700">Umsatzsteuersatz (%)</span>
            <input
              type="number"
              min="0"
              max="30"
              step="1"
              value={draft.taxRatePercent}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  taxRatePercent: Math.max(0, Number(e.target.value) || 0)
                }))
              }
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-6 text-xs text-stone-700 pt-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.overheadIncludesEnergy}
              onChange={(e) =>
                setDraft((p) => ({ ...p, overheadIncludesEnergy: e.target.checked }))
              }
              className="accent-[#0097B2]"
            />
            <span>Energiekosten sind bereits im Gemeinkostenzuschlag enthalten (Doppelzählungsschutz)</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={draft.taxRateConfirmed}
              onChange={(e) => setDraft((p) => ({ ...p, taxRateConfirmed: e.target.checked }))}
              className="accent-[#0097B2]"
            />
            <span>Steuerliche Behandlung für das Kundenangebot ausdrücklich bestätigen</span>
          </label>
        </div>
      </section>

      {/* Zutatenpreise */}
      <section className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#0B2A5B]">Zutaten & Einkaufspreise</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
          {draft.ingredients.map((ing, idx) => (
            <label
              key={ing.id}
              className="p-3 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2] flex items-center justify-between gap-2"
            >
              <span className="font-medium text-stone-800">{ing.name}</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={ing.pricePerUnitEur}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value) || 0);
                    setDraft((p) => ({
                      ...p,
                      ingredients: p.ingredients.map((item, i) =>
                        i === idx ? { ...item, pricePerUnitEur: val } : item
                      )
                    }));
                  }}
                  className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1 text-right"
                />
                <span className="text-stone-500">€/{ing.unit}</span>
              </div>
            </label>
          ))}
        </div>
      </section>

      {/* Personalrollen */}
      <section className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#0B2A5B]">Personalrollen & Stundensätze</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {draft.staffRoles.map((role, idx) => (
            <div
              key={role.id}
              className="p-4 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2] space-y-2.5"
            >
              <div className="font-semibold text-stone-900">{role.name}</div>
              <label className="flex items-center justify-between gap-2">
                <span className="text-stone-600">Stundensatz (€/h)</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={role.hourlyCostRateEur}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value) || 0);
                    setDraft((p) => ({
                      ...p,
                      staffRoles: p.staffRoles.map((r, i) =>
                        i === idx ? { ...r, hourlyCostRateEur: val } : r
                      )
                    }));
                  }}
                  className="w-20 rounded-lg border border-stone-300 bg-white px-2 py-1 text-right"
                />
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={role.available}
                  onChange={(e) => {
                    const avail = e.target.checked;
                    setDraft((p) => ({
                      ...p,
                      staffRoles: p.staffRoles.map((r, i) =>
                        i === idx ? { ...r, available: avail } : r
                      )
                    }));
                  }}
                  className="accent-[#0097B2]"
                />
                <span>Verfügbar</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={role.isEmployerCostIncluded}
                  onChange={(e) => {
                    const inc = e.target.checked;
                    setDraft((p) => ({
                      ...p,
                      staffRoles: p.staffRoles.map((r, i) =>
                        i === idx ? { ...r, isEmployerCostIncluded: inc } : r
                      )
                    }));
                  }}
                  className="accent-[#0097B2]"
                />
                <span>Inkl. Arbeitgeberkosten</span>
              </label>
            </div>
          ))}
        </div>
      </section>

      {/* Produktkatalog */}
      <section className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#0B2A5B]">Produktkatalog</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-stone-300 text-left text-stone-500">
                <th className="py-2 pr-3">Produkt</th>
                <th className="py-2 px-2">Kategorie</th>
                <th className="py-2 px-2 text-right">Netto-VK (€)</th>
                <th className="py-2 px-2 text-right">Zeit (min/Stk)</th>
                <th className="py-2 pl-2 text-right">Verpackung (€)</th>
              </tr>
            </thead>
            <tbody>
              {draft.products.map((prod, idx) => (
                <tr key={prod.id} className="border-b border-stone-200">
                  <td className="py-2 pr-3 font-medium text-stone-900">{prod.name}</td>
                  <td className="py-2 px-2 text-stone-600">{prod.category}</td>
                  <td className="py-2 px-2 text-right">
                    <input
                      type="number"
                      min="0"
                      step="0.05"
                      value={prod.defaultSellingPriceNetEur ?? 0}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setDraft((p) => ({
                          ...p,
                          products: p.products.map((item, i) =>
                            i === idx ? { ...item, defaultSellingPriceNetEur: val } : item
                          )
                        }));
                      }}
                      className="w-20 rounded border border-stone-300 px-2 py-1 text-right"
                    />
                  </td>
                  <td className="py-2 px-2 text-right">
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={prod.prepMinutesPerUnit}
                      onChange={(e) => {
                        const val = Math.max(0.1, Number(e.target.value) || 0.1);
                        setDraft((p) => ({
                          ...p,
                          products: p.products.map((item, i) =>
                            i === idx ? { ...item, prepMinutesPerUnit: val } : item
                          )
                        }));
                      }}
                      className="w-20 rounded border border-stone-300 px-2 py-1 text-right"
                    />
                  </td>
                  <td className="py-2 pl-2 text-right">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={prod.packagingCostPerUnitEur}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setDraft((p) => ({
                          ...p,
                          products: p.products.map((item, i) =>
                            i === idx ? { ...item, packagingCostPerUnitEur: val } : item
                          )
                        }));
                      }}
                      className="w-20 rounded border border-stone-300 px-2 py-1 text-right"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
