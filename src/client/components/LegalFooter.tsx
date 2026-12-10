import React, { useEffect, useState } from 'react';
import { Scale, ShieldCheck, X } from 'lucide-react';

const LegalContent: React.FC = () => (
  <div className="grid grid-cols-1 gap-6 md:grid-cols-2 text-xs leading-relaxed text-slate-600">
    <div className="space-y-3">
      <p className="font-semibold text-slate-800">
        KI.Werkstatt Ausbildung NRW ist ein gemeinsames Projekt der
      </p>
      <div className="space-y-1">
        <p className="font-semibold text-slate-800">Universität Siegen</p>
        <p>Adolf-Reichwein-Straße 2a</p>
        <p>57076 Siegen</p>
        <p>
          Die Universität Siegen ist eine vom Land Nordrhein-Westfalen getragene, rechtsfähige
          Körperschaft des öffentlichen Rechts.
        </p>
        <p>Sie wird vertreten durch die Rektorin Univ.-Prof. Dr. Stefanie Reese.</p>
      </div>
      <div className="space-y-1">
        <p className="font-medium text-slate-700">und des</p>
        <p className="font-semibold text-slate-800">
          Bildungswerks der Nordrhein-Westfälischen Wirtschaft e. V.
        </p>
        <p>Uerdinger Straße 58 – 62</p>
        <p>40474 Düsseldorf</p>
        <p>Geschäftsführung Dr. Peter Janßen</p>
      </div>
      <div className="pt-1">
        <span className="font-semibold text-slate-800">Datenschutz: </span>
        <a
          href="https://bwnrw.de/kontakt/datenschutzerklaerung/"
          target="_blank"
          rel="noopener noreferrer"
          style={{ overflowWrap: 'anywhere' }}
          className="font-medium text-teal-700 underline hover:underline"
        >
          https://bwnrw.de/kontakt/datenschutzerklaerung/
        </a>
      </div>
    </div>

    <div className="space-y-3">
      <div>
        <h3 className="font-semibold text-slate-800">Haftungshinweis:</h3>
        <p className="mt-1">
          Trotz sorgfältiger inhaltlicher Kontrolle übernehmen wir keine Haftung für die Inhalte
          externer Links. Für die Inhalte der verlinkten Seiten sind ausschließlich deren Betreiber
          verantwortlich.
        </p>
      </div>
      <div>
        <h3 className="font-semibold text-slate-800">
          Hinweis zum Einsatz von Künstlicher Intelligenz:
        </h3>
        <p className="mt-1">
          Im Sinne eines transparenten Umgangs mit Künstlicher Intelligenz und unter Berücksichtigung
          der seit dem 2. August 2026 geltenden Transparenzanforderungen des Art. 50 der Verordnung
          (EU) 2024/1689 (AI Act) weisen wir darauf hin, dass bei der Erstellung dieser Website
          teilweise generative KI eingesetzt wurde. Die verwendeten Bildmotive wurden mithilfe
          Künstlicher Intelligenz generiert. Einzelne Texte wurden KI-gestützt sprachlich
          überarbeitet und optimiert. Alle Inhalte werden vor ihrer Veröffentlichung redaktionell
          geprüft; die inhaltliche Verantwortung liegt beim Projektteam.
        </p>
      </div>
    </div>
  </div>
);

export const LegalFooter: React.FC = () => {
  const [legalOpen, setLegalOpen] = useState(false);

  useEffect(() => {
    if (!legalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLegalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [legalOpen]);

  return (
    <>
      <footer className="no-print border-t border-slate-200 bg-white/95 text-slate-600">
        <div className="ki-gradient-bar h-1 w-full" aria-hidden="true" />

        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-4 py-5">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Ein gemeinsames Projekt von
            </span>
            <img
              src="./logos/partner-logos.png"
              alt="Universität Siegen, MD, BWNRW"
              className="h-9 w-auto object-contain"
            />
          </div>
          <img
            src="./logos/eu-nrw-foerderung.png"
            alt="Mit finanzieller Unterstützung des Landes Nordrhein-Westfalen und der Europäischen Union"
            className="h-10 w-auto object-contain"
          />
        </div>

        <div className="bg-slate-50/70 px-4 py-3 text-[11px] text-slate-500 border-t border-slate-100">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-700 shrink-0" aria-hidden="true" />
              <span>
                Fiktive Demodaten • Keine verbindliche Angebotszusage • Menschliche Endprüfung vor
                Weitergabe erforderlich
              </span>
              <span className="hidden sm:inline text-slate-300">•</span>
              <span>
                KI.Werkstatt Ausbildung NRW (Universität Siegen &amp; Bildungswerk der NRW
                Wirtschaft e. V.)
              </span>
            </div>

            <nav aria-label="Rechtliche Hinweise" className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setLegalOpen(true)}
                className="font-medium text-teal-700 hover:underline cursor-pointer"
                data-testid="open-legal-btn"
              >
                Impressum &amp; KI-Hinweis
              </button>
              <a
                href="https://bwnrw.de/kontakt/datenschutzerklaerung/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-teal-700 hover:underline"
              >
                Datenschutz
              </a>
            </nav>
          </div>
        </div>
      </footer>

      {legalOpen && (
        <div
          onClick={() => setLegalOpen(false)}
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          data-testid="legal-modal"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-teal-700" aria-hidden="true" />
                <h2 id="legal-modal-title" className="text-lg font-bold text-slate-900">
                  Impressum &amp; Rechtliche Hinweise
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLegalOpen(false)}
                aria-label="Hinweise schließen"
                data-testid="close-legal-btn"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              <LegalContent />
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setLegalOpen(false)}
                className="rounded-xl bg-[#0B2A5B] hover:bg-[#133A6E] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
