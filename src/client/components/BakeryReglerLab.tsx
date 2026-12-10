import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  Coins,
  FileText,
  Flame,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wallet
} from 'lucide-react';
import { roundCents } from '@shared/calculation/money';
import {
  SIMULATOR_PRESETS,
  SIMULATOR_SKILL_PROFILES,
  calculateSimulation,
  createSimulatorStateFromOrderItem,
  type SimulatorState
} from '@shared/calculation/simulator';
import { useOrderContext } from '@client/state/OrderContext';
import { SimulatorCharts } from './SimulatorCharts';

function fmtEur(v: number): string {
  return `${v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

function fmtNum(v: number, dec = 1): string {
  return v.toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

interface ReglerRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  hint?: string;
  onChange: (val: number) => void;
}

const ReglerRow: React.FC<ReglerRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  hint,
  onChange
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="font-medium text-[#0B2A5B]">{label}</span>
      <div className="flex items-center gap-1">
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (!Number.isNaN(parsed)) onChange(parsed);
          }}
          className="w-20 rounded-lg border border-[#DCE6F2] bg-white px-2 py-1 text-right text-xs font-semibold text-[#0B2A5B]"
        />
        <span className="text-[#4A5A70] w-8">{unit}</span>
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

export const BakeryReglerLab: React.FC = () => {
  const { orderState, settings, updateItems, applySimulatorToOrder } = useOrderContext();
  const hasOrderItems = orderState.items.length > 0;

  const [selectedOrderItemId, setSelectedOrderItemId] = useState<string | null>(
    () => orderState.items[0]?.id ?? null
  );
  const [selectedProfileId, setSelectedProfileId] = useState<string>('meister');
  const [simState, setSimState] = useState<SimulatorState>(() =>
    orderState.items[0]
      ? createSimulatorStateFromOrderItem(orderState.items[0], settings)
      : { ...SIMULATOR_PRESETS.weizenbroetchen }
  );

  // Wenn sich die Auftragspositionen ändern (neu angelegt oder gelöscht), automatisch synchronisieren
  useEffect(() => {
    if (orderState.items.length === 0) {
      if (selectedOrderItemId !== null) {
        setSelectedOrderItemId(null);
        setSimState({ ...SIMULATOR_PRESETS.weizenbroetchen });
      }
      return;
    }

    const exists = selectedOrderItemId
      ? orderState.items.some((it) => it.id === selectedOrderItemId)
      : false;
    if (!exists) {
      const first = orderState.items[0];
      setSelectedOrderItemId(first.id);
      const prof = SIMULATOR_SKILL_PROFILES.find((p) => p.id === selectedProfileId);
      const next = createSimulatorStateFromOrderItem(first, settings);
      setSimState({
        ...next,
        stundensatz: prof?.stundensatz ?? next.stundensatz
      });
    }
  }, [orderState.items, selectedOrderItemId, selectedProfileId, settings]);

  const result = useMemo(() => calculateSimulation(simState), [simState]);

  const update = (patch: Partial<SimulatorState>) => {
    setSimState((prev) => {
      const next = { ...prev, ...patch };
      if (
        hasOrderItems &&
        selectedOrderItemId &&
        (patch.zielStueck !== undefined ||
          patch.vkBrutto !== undefined ||
          patch.ausschussPct !== undefined)
      ) {
        const netUnitPrice = roundCents(next.vkBrutto / (1 + next.mwstPct / 100));
        updateItems((items) =>
          items.map((it) =>
            it.id === selectedOrderItemId
              ? {
                  ...it,
                  quantity: Math.max(1, Math.round(next.zielStueck)),
                  unitSellingPriceNetEur: { value: netUnitPrice, source: 'user' },
                  wastePercent: Math.max(0, next.ausschussPct)
                }
              : it
          )
        );
      }
      return next;
    });
  };

  const handleSelectOrderItem = (itemId: string) => {
    const item = orderState.items.find((it) => it.id === itemId);
    if (!item) return;
    setSelectedOrderItemId(itemId);
    const prof = SIMULATOR_SKILL_PROFILES.find((p) => p.id === selectedProfileId);
    const next = createSimulatorStateFromOrderItem(item, settings);
    setSimState({
      ...next,
      stundensatz: prof?.stundensatz ?? next.stundensatz
    });
  };

  const applyPreset = (presetId: string) => {
    const p = SIMULATOR_PRESETS[presetId];
    if (!p) return;
    setSimState({ ...p });
    setSelectedProfileId('meister');
  };

  const handleReset = () => {
    if (hasOrderItems && selectedOrderItemId) {
      const item = orderState.items.find((it) => it.id === selectedOrderItemId);
      if (item) {
        setSelectedProfileId('meister');
        setSimState(createSimulatorStateFromOrderItem(item, settings));
        return;
      }
    }
    applyPreset(simState.presetId);
  };

  const applySkillProfile = (profileId: string) => {
    const prof = SIMULATOR_SKILL_PROFILES.find((s) => s.id === profileId);
    if (!prof) return;
    const baseItem =
      hasOrderItems && selectedOrderItemId
        ? orderState.items.find((it) => it.id === selectedOrderItemId)
        : null;
    const baseStueckzeit = baseItem
      ? createSimulatorStateFromOrderItem(baseItem, settings).stueckzeitSek
      : (SIMULATOR_PRESETS[simState.presetId] ?? SIMULATOR_PRESETS.weizenbroetchen).stueckzeitSek;

    setSelectedProfileId(profileId);
    update({
      ausschussPct: prof.ausschussPct,
      stundensatz: prof.stundensatz,
      stueckzeitSek: Math.round(baseStueckzeit * prof.zeitFaktor * 10) / 10
    });
  };

  const handleGenerateOffer = () => {
    applySimulatorToOrder({
      orderItemId: hasOrderItems ? selectedOrderItemId : null,
      productLabel: simState.label,
      presetId: simState.presetId,
      quantity: result.verkaufsfaehigeStueck,
      netUnitPriceEur: result.vkNetto,
      wastePercent: simState.ausschussPct,
      skillProfileId: selectedProfileId,
      hourlyRateEur: simState.stundensatz
    });
  };

  const totalCost = Math.max(0.01, result.gesamtkosten);
  const rawPct = (result.rohstoffkosten / totalCost) * 100;
  const laborPct = (result.personalkosten / totalCost) * 100;
  const energyPct = (result.energiekosten / totalCost) * 100;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-5">
      {/* Kopfzeile */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl text-[#0B2A5B]">Backstuben-Regler</h1>
          <p className="text-xs text-[#4A5A70]">
            {hasOrderItems
              ? `Produkte aus deinem Auftrag (${orderState.items.length} Positionen) – Menge, Stückpreis & Personal einfach testen.`
              : 'Stückzahl, Stückpreis und Personal einfach einstellen – und direkt ein Angebot erstellen.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasOrderItems ? (
            <select
              aria-label="Auftragsprodukt auswählen"
              value={selectedOrderItemId ?? orderState.items[0].id}
              onChange={(e) => handleSelectOrderItem(e.target.value)}
              className="rounded-xl border border-[#DCE6F2] bg-white px-3 py-2 text-xs font-medium text-[#0B2A5B]"
            >
              {orderState.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.quantity} Stk)
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Produkt auswählen"
              value={simState.presetId}
              onChange={(e) => applyPreset(e.target.value)}
              className="rounded-xl border border-[#DCE6F2] bg-white px-3 py-2 text-xs font-medium text-[#0B2A5B]"
            >
              {Object.values(SIMULATOR_PRESETS).map((p) => (
                <option key={p.presetId} value={p.presetId}>
                  {p.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleReset}
            aria-label="Regler zurücksetzen"
            className="p-2 rounded-xl bg-white border border-[#DCE6F2] hover:bg-[#F0F6FB] text-[#4A5A70] cursor-pointer"
            title="Zurücksetzen"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4 klare Kennzahlen */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <article className="bg-white border border-[#DCE6F2] rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#4A5A70]">
            <TrendingUp className="w-3.5 h-3.5 text-[#0097B2]" />
            <span>Ab wann lohnt es sich?</span>
          </div>
          <div className="text-lg font-bold text-[#0B2A5B]">
            {result.breakEvenStueck ? `ab ${result.breakEvenStueck} Stk` : 'noch offen'}
          </div>
          <div className="text-[11px] text-[#4A5A70]">Ab hier deckt der Erlös alle Kosten</div>
        </article>

        <article className="bg-white border border-[#DCE6F2] rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#4A5A70]">
            <Coins className="w-3.5 h-3.5 text-[#0B2A5B]" />
            <span>Kosten pro Stück</span>
          </div>
          <div className="text-lg font-bold text-[#0B2A5B]">{fmtEur(result.stueckkosten)}</div>
          <div className="text-[11px] text-[#4A5A70]">
            Verkauf Netto: {fmtEur(result.vkNetto)}
          </div>
        </article>

        <article className="bg-white border border-[#DCE6F2] rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#4A5A70]">
            <Wallet className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Gewinn gesamt (Netto)</span>
          </div>
          <div
            className={`text-lg font-bold ${
              result.gewinn >= 0 ? 'text-[#0D9488]' : 'text-[#DC2626]'
            }`}
          >
            {fmtEur(result.gewinn)}
          </div>
          <div className="text-[11px] text-[#4A5A70]">
            Pro Stück: {fmtEur(result.gewinnProStueck)}
          </div>
        </article>

        <article className="bg-white border border-[#DCE6F2] rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#4A5A70]">
            <Flame className="w-3.5 h-3.5 text-[#6B2D9B]" />
            <span>Ofen &amp; Arbeitszeit</span>
          </div>
          <div className="text-lg font-bold text-[#0B2A5B]">
            {simState.energieProBackgang === 0
              ? 'Ohne Ofen'
              : `${result.backgaenge} ${result.backgaenge === 1 ? 'Backgang' : 'Backgänge'}`}
          </div>
          <div className="text-[11px] text-[#4A5A70]">
            Arbeitszeit: {fmtNum(result.arbeitszeitMin, 0)} Min
          </div>
        </article>
      </section>

      {/* Hauptbereich: Links einfache Regler + Angebot erstellen, Rechts Grafik & Kosten */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LINKE SPALTE */}
        <aside className="lg:col-span-5 space-y-4">
          <section className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#0097B2]" />
                <h2 className="font-editorial text-base text-[#0B2A5B]">{simState.label}</h2>
              </div>
              {hasOrderItems && (
                <span className="px-2 py-0.5 rounded-full bg-[#E6F5FA] text-[10px] font-semibold text-[#007C94]">
                  Aus Auftrag
                </span>
              )}
            </div>

            <ReglerRow
              label="Menge (fertige Stück)"
              value={simState.zielStueck}
              min={1}
              max={Math.max(200, simState.zielStueck)}
              step={1}
              unit="Stk"
              onChange={(v) => update({ zielStueck: Math.max(1, Math.round(v)) })}
            />

            <ReglerRow
              label="Stückpreis (Ladenpreis brutto)"
              value={simState.vkBrutto}
              min={0.25}
              max={Math.max(8, Math.ceil(simState.vkBrutto * 1.5))}
              step={0.05}
              unit="€"
              hint={`Ohne ${simState.mwstPct} % MwSt: ${fmtEur(result.vkNetto)} netto`}
              onChange={(v) => update({ vkBrutto: v })}
            />

            {/* Wer macht den Auftrag? */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#0B2A5B]">
                <Users className="w-3.5 h-3.5 text-[#6B2D9B]" />
                <span>Wer macht den Auftrag?</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {SIMULATOR_SKILL_PROFILES.map((prof) => {
                  const active = selectedProfileId === prof.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => applySkillProfile(prof.id)}
                      className={`px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0B2A5B] border-[#0B2A5B] text-white shadow-xs'
                          : 'bg-[#F5F8FC] border-[#DCE6F2] text-[#0B2A5B] hover:border-[#0097B2]'
                      }`}
                    >
                      <div className="font-semibold leading-snug">
                        {prof.label.replace(/\s*\([^)]*\)/, '')}
                      </div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          active ? 'text-[#5CE1E6]' : 'text-[#4A5A70]'
                        }`}
                      >
                        {prof.stundensatz} €/h · {prof.ausschussPct} % Ausschuss
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <ReglerRow
              label="Personalkosten (Stundenlohn)"
              value={simState.stundensatz}
              min={5}
              max={60}
              step={0.5}
              unit="€/h"
              hint={`Personalkosten für diese Position: ${fmtEur(result.personalkosten)}`}
              onChange={(v) => update({ stundensatz: v })}
            />

            {/* Direktes Angebot generieren & schreiben */}
            <div className="pt-2 border-t border-[#DCE6F2]">
              <button
                type="button"
                onClick={handleGenerateOffer}
                className="w-full py-3 px-4 rounded-xl bg-[#0097B2] hover:bg-[#007C94] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors"
              >
                <FileText className="w-4 h-4" />
                <span>Angebot generieren &amp; schreiben</span>
              </button>
              <p className="text-[11px] text-[#4A5A70] text-center mt-2">
                {hasOrderItems
                  ? 'Übernimmt deine Anpassungen und erstellt das Angebot für den gesamten Auftrag.'
                  : 'Übernimmt Menge, Stückpreis & Personal direkt in den Angebotsentwurf.'}
              </p>
            </div>
          </section>

          {/* Zugeklappte Detail-Einstellungen */}
          <details className="bg-white border border-[#DCE6F2] rounded-2xl p-5">
            <summary className="cursor-pointer text-xs font-semibold text-[#0B2A5B] flex items-center justify-between">
              <span>Weitere Backstuben-Einstellungen</span>
              <ChevronDown className="w-4 h-4 text-[#4A5A70]" />
            </summary>
            <div className="mt-4 space-y-4">
              <ReglerRow
                label="Ausschuss (kaputt / verbrannt)"
                value={simState.ausschussPct}
                min={0}
                max={30}
                step={0.5}
                unit="%"
                hint={`Nötige Teiglinge: ${result.teiglinge} Stk (${fmtNum(
                  result.gesamtTeigKg,
                  1
                )} kg)`}
                onChange={(v) => update({ ausschussPct: v })}
              />
              {simState.wasserPct > 0 && (
                <ReglerRow
                  label="Wasser im Teig (% vom Mehl)"
                  value={simState.wasserPct}
                  min={20}
                  max={105}
                  step={0.5}
                  unit="%"
                  onChange={(v) => update({ wasserPct: v })}
                />
              )}
              <ReglerRow
                label="Platz im Ofen (pro Backgang)"
                value={simState.ofenKapazitaet}
                min={10}
                max={250}
                step={2}
                unit="Stk"
                onChange={(v) => update({ ofenKapazitaet: Math.max(1, Math.round(v)) })}
              />
              <ReglerRow
                label="Stromkosten pro Backgang"
                value={simState.energieProBackgang}
                min={0}
                max={20}
                step={0.2}
                unit="€"
                onChange={(v) => update({ energieProBackgang: v })}
              />
              <ReglerRow
                label="Vorbereiten & Putzen (fix)"
                value={simState.ruestzeitMin}
                min={5}
                max={90}
                step={1}
                unit="Min"
                onChange={(v) => update({ ruestzeitMin: v })}
              />
              <ReglerRow
                label="Formzeit pro Stück"
                value={simState.stueckzeitSek}
                min={2}
                max={120}
                step={0.5}
                unit="Sek"
                onChange={(v) => update({ stueckzeitSek: v })}
              />
            </div>
          </details>
        </aside>

        {/* RECHTE SPALTE: Feste Grafik "Kosten & Menge", Kostenanteile, Rechenweg */}
        <div className="lg:col-span-7 space-y-4">
          <SimulatorCharts simState={simState} result={result} />

          {/* Wo stecken die Kosten? */}
          <section className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-base text-[#0B2A5B]">Wo stecken die Kosten?</h2>
              <span className="text-xs font-semibold text-[#0B2A5B]">
                Gesamt: {fmtEur(result.gesamtkosten)}
              </span>
            </div>
            <div className="w-full h-5 rounded-lg overflow-hidden flex bg-[#F0F6FB] border border-[#DCE6F2]">
              <div style={{ width: `${rawPct}%`, backgroundColor: '#0097B2' }} title="Zutaten" />
              <div style={{ width: `${laborPct}%`, backgroundColor: '#0B2A5B' }} title="Arbeitszeit" />
              <div style={{ width: `${energyPct}%`, backgroundColor: '#6B2D9B' }} title="Ofen & Strom" />
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs text-[#4A5A70]">
              <div>
                <span>Zutaten: </span>
                <strong className="text-[#0B2A5B]">{fmtEur(result.rohstoffkosten)}</strong> ({fmtNum(rawPct, 0)} %)
              </div>
              <div>
                <span>Arbeitszeit: </span>
                <strong className="text-[#0B2A5B]">{fmtEur(result.personalkosten)}</strong> ({fmtNum(laborPct, 0)} %)
              </div>
              <div>
                <span>Ofen/Strom: </span>
                <strong className="text-[#0B2A5B]">{fmtEur(result.energiekosten)}</strong> ({fmtNum(energyPct, 0)} %)
              </div>
            </div>
          </section>

          {/* Aufklappbarer Live-Rechenweg */}
          <details className="bg-white border border-[#DCE6F2] rounded-2xl p-5">
            <summary className="cursor-pointer text-xs font-semibold text-[#0B2A5B] flex items-center justify-between">
              <span>So wird gerechnet – mit den aktuellen Zahlen</span>
              <ChevronDown className="w-4 h-4 text-[#4A5A70]" />
            </summary>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#4A5A70]">
              <div className="p-3 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2]">
                <div className="font-semibold text-[#0B2A5B]">1. Stück &amp; Zutatenmenge</div>
                <div>
                  {result.verkaufsfaehigeStueck} Verkauf ÷ (1 − {result.ausschussPct} %) ={' '}
                  <strong>{result.teiglinge} Stück</strong> ({fmtNum(result.gesamtTeigKg, 1)} kg
                  Gesamtgewicht).
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2]">
                <div className="font-semibold text-[#0B2A5B]">2. Backgänge &amp; Strom</div>
                <div>
                  {simState.energieProBackgang === 0
                    ? 'Kein Backgang nötig (0,00 € Strom).'
                    : `${result.teiglinge} Stück ÷ ${result.ofenKapazitaet} Ofenplatz = ${result.backgaenge} Backgänge × ${fmtEur(simState.energieProBackgang)} = ${fmtEur(result.energiekosten)}.`}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2]">
                <div className="font-semibold text-[#0B2A5B]">3. Arbeitszeit &amp; Lohn</div>
                <div>
                  {result.ruestzeitMin} Min fix + {fmtNum(result.stueckzeitMin, 1)} Min Formen ={' '}
                  <strong>{fmtNum(result.arbeitszeitMin, 1)} Min</strong> →{' '}
                  {fmtEur(result.personalkosten)}.
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2]">
                <div className="font-semibold text-[#0B2A5B]">4. Stückkosten &amp; Ergebnis</div>
                <div>
                  {fmtEur(result.gesamtkosten)} ÷ {result.verkaufsfaehigeStueck} Stk ={' '}
                  <strong>{fmtEur(result.stueckkosten)} / Stk</strong> → Gewinn{' '}
                  {fmtEur(result.gewinn)}.
                </div>
              </div>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
};
