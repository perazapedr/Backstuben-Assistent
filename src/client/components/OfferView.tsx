import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Printer,
  Sparkles
} from 'lucide-react';
import { generateBrowserOfferAccompanyingText } from '@client/lib/browserOpenAi';
import { formatEur } from '@shared/calculation/money';
import { useOrderContext } from '@client/state/OrderContext';

export const OfferView: React.FC = () => {
  const {
    customerOffer,
    updateOfferOverrides,
    health,
    pendingAutoGenerateOffer,
    clearPendingAutoGenerateOffer
  } = useOrderContext();
  const [copied, setCopied] = useState(false);
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [generatedNotice, setGeneratedNotice] = useState(false);

  const buildPlainTextOffer = () => {
    const lines: string[] = [
      customerOffer.bakeryName,
      customerOffer.bakeryAddress,
      `${customerOffer.bakeryPhone} · ${customerOffer.bakeryEmail}`,
      '',
      `ANGEBOTSENTWURF Nr. ${customerOffer.offerNumber}`,
      `Datum: ${customerOffer.dateIso} · Gültig bis: ${customerOffer.validUntil}`,
      customerOffer.customerName ? `Kunde: ${customerOffer.customerName}` : 'Kunde: (nicht angegeben)',
      `Betreff: ${customerOffer.orderTitle}`,
      '',
      customerOffer.introText,
      '',
      'Positionen:'
    ];

    for (const pos of customerOffer.positions) {
      lines.push(
        `- ${pos.quantity} ${pos.unit} ${pos.name}${pos.variant ? ` (${pos.variant})` : ''} | EP Netto: ${formatEur(pos.unitPriceNetEur)} | Gesamt Netto: ${formatEur(pos.totalPriceNetEur)}`
      );
    }

    if (customerOffer.fulfillment === 'delivery') {
      lines.push(`- Lieferpauschale: ${formatEur(customerOffer.deliveryCostEur)}`);
    }

    lines.push(
      '',
      `Summe Netto: ${formatEur(customerOffer.netTotalEur)}`,
      `Umsatzsteuer (${customerOffer.taxRatePercent} %${customerOffer.taxRateConfirmed ? '' : ' – Beispielwert'}): ${formatEur(customerOffer.taxAmountEur)}`,
      `Gesamtbetrag Brutto: ${formatEur(customerOffer.grossTotalEur)}`,
      '',
      `Termin: ${customerOffer.dueDate ?? 'offen'} um ${customerOffer.dueTime ?? 'offen'}`,
      `Übergabe: ${customerOffer.fulfillment === 'pickup' ? 'Selbstabholung' : customerOffer.fulfillment === 'delivery' ? 'Lieferung' : 'offen'}`
    );

    if (customerOffer.confirmedAgreements) {
      lines.push(`Vereinbarungen: ${customerOffer.confirmedAgreements}`);
    }
    lines.push('', customerOffer.closingText);
    return lines.join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainTextOffer());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setDraftError('Kopieren in die Zwischenablage wurde vom Browser blockiert.');
    }
  };

  const handleAiOfferText = useCallback(async () => {
    if (!health?.aiConfigured) return;
    setDraftLoading(true);
    setDraftError(null);
    try {
      const payload = {
        orderTitle: customerOffer.orderTitle,
        customerName: customerOffer.customerName,
        dueDate: customerOffer.dueDate,
        dueTime: customerOffer.dueTime,
        fulfillment: customerOffer.fulfillment,
        positionsSummary: customerOffer.positions
          .map((p) => `${p.quantity}x ${p.name}`)
          .join(', ')
      };
      if (health.staticMode) {
        const data = await generateBrowserOfferAccompanyingText(payload);
        updateOfferOverrides({
          introText: data.introText,
          closingText: data.closingText
        });
      } else {
        const res = await fetch('/api/ai/offer-text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Textgenerierung fehlgeschlagen.');
        updateOfferOverrides({
          introText: data.introText,
          closingText: data.closingText
        });
      }
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Fehler bei der Textformulierung.');
    } finally {
      setDraftLoading(false);
    }
  }, [
    health?.aiConfigured,
    health?.staticMode,
    customerOffer.orderTitle,
    customerOffer.customerName,
    customerOffer.dueDate,
    customerOffer.dueTime,
    customerOffer.fulfillment,
    customerOffer.positions,
    updateOfferOverrides
  ]);

  useEffect(() => {
    if (!pendingAutoGenerateOffer) return;
    clearPendingAutoGenerateOffer();
    setGeneratedNotice(true);
    if (health?.aiConfigured) {
      void handleAiOfferText();
    }
  }, [pendingAutoGenerateOffer, clearPendingAutoGenerateOffer, health?.aiConfigured, handleAiOfferText]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 space-y-6">
      {/* Kopfbereich & Aktionen (beim Drucken ausgeblendet) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl text-[#0B2A5B]">Externer Angebotsentwurf</h1>
          <p className="text-xs text-[#4A5A70]">
            Streng getrennt von interner Kalkulation: keine Löhne, Margen oder Personalvergleiche.
            Kein automatischer Versand.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {health?.aiConfigured && (
            <button
              type="button"
              onClick={handleAiOfferText}
              disabled={draftLoading}
              className="px-3.5 py-2 rounded-xl bg-[#F0F6FB] hover:bg-[#E6F5FA] border border-[#DCE6F2] text-[#0B2A5B] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0097B2]" />
              <span>{draftLoading ? 'Formuliere…' : 'Begleittext per KI verfeinern'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F0F6FB] border border-[#DCE6F2] text-[#0B2A5B] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#0D9488]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Kopiert' : 'Text kopieren'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-[#0B2A5B] hover:bg-[#133A6E] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Drucken / PDF-Export</span>
          </button>
        </div>
      </div>

      {generatedNotice && (
        <div className="no-print rounded-2xl bg-[#EBF6FA] border border-[#0097B2]/30 p-3.5 text-xs text-[#0B2A5B] flex items-center justify-between gap-2">
          <span>
            <strong>Angebot erstellt:</strong> Stückzahl, Stückpreis und Personalauswahl wurden aus
            dem Backstuben-Regler übernommen{draftLoading ? ' – KI formuliert Begleittext…' : '.'}
          </span>
          <button
            type="button"
            onClick={() => setGeneratedNotice(false)}
            className="text-[#007C94] font-semibold cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* Prüfstatus & Pflichtangaben (beim Drucken ausgeblendet) */}
      <div
        className={`no-print rounded-2xl border p-4 space-y-2 ${
          customerOffer.completeness.isComplete
            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-semibold">
          {customerOffer.completeness.isComplete ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>Angebotsentwurf formal vollständig (bereit für menschliche Endprüfung)</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 text-[#B45309]" />
              <span>Angebotsentwurf noch unvollständig</span>
            </>
          )}
        </div>

        {customerOffer.completeness.missingFields.length > 0 && (
          <div className="text-xs">
            <strong>Fehlende Pflichtangaben:</strong>{' '}
            {customerOffer.completeness.missingFields.join(' · ')}
          </div>
        )}
        <ul className="list-disc pl-5 text-[11px] space-y-0.5">
          {customerOffer.completeness.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </div>

      {draftError && (
        <div className="no-print rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
          {draftError}
        </div>
      )}

      {/* Split: Bearbeitungsfelder (links, no-print) + Druckbare DIN-A4-Vorschau (rechts) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="no-print lg:col-span-4 bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-[#0B2A5B]">Entwurf bearbeiten</h2>

          <label className="block space-y-1">
            <span className="text-stone-600 font-medium">Angebotsnummer</span>
            <input
              type="text"
              value={customerOffer.offerNumber}
              onChange={(e) => updateOfferOverrides({ offerNumber: e.target.value })}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-stone-600 font-medium">Gültig bis</span>
            <input
              type="date"
              value={customerOffer.validUntil}
              onChange={(e) => updateOfferOverrides({ validUntil: e.target.value })}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-stone-600 font-medium">Einleitungstext</span>
            <textarea
              rows={3}
              value={customerOffer.introText}
              onChange={(e) => updateOfferOverrides({ introText: e.target.value })}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-stone-600 font-medium">Bestätigte Vereinbarungen</span>
            <textarea
              rows={2}
              value={customerOffer.confirmedAgreements}
              onChange={(e) => updateOfferOverrides({ confirmedAgreements: e.target.value })}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-stone-600 font-medium">Schlusstext</span>
            <textarea
              rows={3}
              value={customerOffer.closingText}
              onChange={(e) => updateOfferOverrides({ closingText: e.target.value })}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
          </label>
        </section>

        {/* Druckbare Vorschau */}
        <article className="print-only-full lg:col-span-8 bg-white border border-[#DCE6F2] rounded-2xl p-4 sm:p-6 lg:p-8 space-y-6 shadow-xs">
          <header className="flex flex-wrap justify-between gap-4 border-b border-[#DCE6F2] pb-4">
            <div>
              <h2 className="text-lg font-semibold text-[#0B2A5B]">
                {customerOffer.bakeryName}
              </h2>
              <p className="text-xs text-stone-600">{customerOffer.bakeryAddress}</p>
              <p className="text-xs text-stone-600">
                {customerOffer.bakeryPhone} · {customerOffer.bakeryEmail}
              </p>
            </div>
            <div className="text-right text-xs text-stone-600 space-y-0.5">
              <div className="font-semibold text-[#1F1D1A]">
                Angebotsentwurf {customerOffer.offerNumber}
              </div>
              <div>Datum: {customerOffer.dateIso}</div>
              <div>Gültig bis: {customerOffer.validUntil}</div>
            </div>
          </header>

          <div className="text-xs space-y-1">
            {customerOffer.customerName ? (
              <div>
                <strong>Kunde:</strong> {customerOffer.customerName}
              </div>
            ) : (
              <div className="text-stone-500 italic">Kundenname noch nicht eingetragen</div>
            )}
            <div className="text-sm font-semibold text-[#1F1D1A] pt-2">
              {customerOffer.orderTitle}
            </div>
          </div>

          <p className="text-xs text-stone-700 leading-relaxed">{customerOffer.introText}</p>

          <div className="overflow-x-auto -mx-2 px-2 lg:mx-0 lg:px-0">
            <table className="w-full min-w-[440px] lg:min-w-0 text-xs border-collapse">
            <thead>
              <tr className="border-b border-stone-300 text-left text-stone-500">
                <th className="py-2 pr-2">Position</th>
                <th className="py-2 px-2 text-right">Menge</th>
                <th className="py-2 px-2 text-right">Einzelpreis (Netto)</th>
                <th className="py-2 pl-2 text-right">Gesamt (Netto)</th>
              </tr>
            </thead>
            <tbody>
              {customerOffer.positions.map((pos) => (
                <tr key={pos.id} className="border-b border-stone-200">
                  <td className="py-2.5 pr-2">
                    <div className="font-medium text-[#1F1D1A]">{pos.name}</div>
                    {pos.variant && <div className="text-[11px] text-stone-500">{pos.variant}</div>}
                  </td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">
                    {pos.quantity} {pos.unit}
                  </td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">
                    {formatEur(pos.unitPriceNetEur)}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-medium whitespace-nowrap">
                    {formatEur(pos.totalPriceNetEur)}
                  </td>
                </tr>
              ))}
              {customerOffer.fulfillment === 'delivery' && (
                <tr className="border-b border-stone-200">
                  <td className="py-2.5 pr-2">Lieferpauschale</td>
                  <td className="py-2.5 px-2 text-right">1</td>
                  <td className="py-2.5 px-2 text-right">
                    {formatEur(customerOffer.deliveryCostEur)}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-medium">
                    {formatEur(customerOffer.deliveryCostEur)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>

          <div className="flex justify-end">
            <div className="w-full max-w-xs space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-stone-600">Summe Netto</span>
                <span className="font-medium">{formatEur(customerOffer.netTotalEur)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-600">
                  Umsatzsteuer ({customerOffer.taxRatePercent} %
                  {customerOffer.taxRateConfirmed ? '' : ' – vorläufig'})
                </span>
                <span>{formatEur(customerOffer.taxAmountEur)}</span>
              </div>
              <div className="flex justify-between border-t border-stone-300 pt-1.5 text-sm font-semibold text-[#1F1D1A]">
                <span>Gesamtbetrag Brutto</span>
                <span>{formatEur(customerOffer.grossTotalEur)}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF8F5] border border-stone-200 p-4 text-xs space-y-1 text-stone-700">
            <div>
              <strong>Gewünschter Termin:</strong> {customerOffer.dueDate ?? 'offen'} um{' '}
              {customerOffer.dueTime ?? 'offen'}
            </div>
            <div>
              <strong>Übergabe:</strong>{' '}
              {customerOffer.fulfillment === 'pickup'
                ? 'Selbstabholung in der Bäckerei'
                : customerOffer.fulfillment === 'delivery'
                  ? 'Lieferung'
                  : 'noch offen'}
            </div>
            {customerOffer.confirmedAgreements && (
              <div>
                <strong>Vereinbarungen:</strong> {customerOffer.confirmedAgreements}
              </div>
            )}
          </div>

          <p className="text-xs text-stone-700 leading-relaxed">{customerOffer.closingText}</p>
        </article>
      </div>
    </div>
  );
};
