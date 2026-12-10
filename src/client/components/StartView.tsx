import React from 'react';
import { ArrowRight, FilePlus2, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useOrderContext } from '@client/state/OrderContext';

export const StartView: React.FC = () => {
  const { startNewOrder, setActiveTab } = useOrderContext();

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10 lg:py-14 space-y-6 lg:space-y-8">
      {/* Moderner Hero im KI.Werkstatt-Design */}
      <section className="rounded-3xl bg-white border border-[#DCE6F2] shadow-sm overflow-hidden">
        <div className="h-1.5 w-full ki-gradient-bar" />
        <div className="bg-gradient-to-br from-[#EBF6FA]/75 via-white to-[#F3EEFA]/65 px-5 sm:px-10 py-6 sm:py-12 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-[#DCE6F2] text-xs font-semibold text-[#0B2A5B] shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-[#0097B2]" />
            <span>KI.Werkstatt Ausbildung NRW · Bäckerhandwerk</span>
          </div>

          <div className="space-y-3 max-w-2xl">
            <h1 className="font-editorial text-3xl sm:text-5xl text-[#0B2A5B] leading-tight">
              Backstuben-Assistent
            </h1>
            <p className="text-sm sm:text-base text-[#4A5A70] leading-relaxed">
              Kundenanfragen per Text oder Sprache erfassen, Aufträge einfach durchrechnen,
              Stückpreise &amp; Personal testen und direkt ein fertiges Angebot schreiben lassen.
            </p>
          </div>

          {/* 2 große, klare Einstiegsaktionen */}
          <div className="pt-2 grid grid-cols-1 md:grid-cols-2 gap-5">
            <button
              type="button"
              onClick={() => startNewOrder('interview')}
              className="group relative p-5 sm:p-7 rounded-2xl bg-[#0B2A5B] hover:bg-[#133A6E] text-white text-left transition-all cursor-pointer shadow-md hover:shadow-lg flex flex-col justify-between gap-6"
            >
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-[#00A5C8]/20 border border-[#00A5C8]/30 text-[#5CE1E6] flex items-center justify-center">
                  <FilePlus2 className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold tracking-tight">Neuen Auftrag erfassen</h2>
                  <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                    Bestellung frei eingeben oder per Live-Sprache aufnehmen – fehlende Angaben wie
                    Lieferung und Lieferkosten fragt die KI automatisch nach.
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#5CE1E6] group-hover:translate-x-0.5 transition-transform">
                <span>Auftrag starten</span>
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('regler')}
              className="group relative p-5 sm:p-7 rounded-2xl bg-white hover:bg-[#F5F8FC] border-2 border-[#DCE6F2] hover:border-[#0097B2] text-[#0B2A5B] text-left transition-all cursor-pointer shadow-xs hover:shadow-md flex flex-col justify-between gap-6"
            >
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-[#E6F5FA] border border-[#0097B2]/20 text-[#0097B2] flex items-center justify-center">
                  <SlidersHorizontal className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold tracking-tight">Backstuben-Regler</h2>
                  <p className="text-xs sm:text-sm text-[#4A5A70] leading-relaxed">
                    Menge, Stückpreis und Personal ganz einfach einstellen, Kosten sofort sehen und
                    direkt daraus ein Angebot erstellen.
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#0097B2] group-hover:translate-x-0.5 transition-transform">
                <span>Regler öffnen</span>
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Kompakter 3-Schritte-Überblick */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white/90 border border-[#DCE6F2] p-5 flex items-start gap-3.5">
          <span className="w-8 h-8 rounded-lg bg-[#0B2A5B] text-white text-xs font-bold flex items-center justify-center shrink-0">
            01
          </span>
          <div className="space-y-0.5">
            <div className="text-sm font-semibold text-[#0B2A5B]">Auftrag erfassen</div>
            <p className="text-xs text-[#4A5A70]">Produkte, Termin &amp; Lieferung im Dialog klären</p>
          </div>
        </div>

        <div className="rounded-2xl bg-white/90 border border-[#DCE6F2] p-5 flex items-start gap-3.5">
          <span className="w-8 h-8 rounded-lg bg-[#0097B2] text-white text-xs font-bold flex items-center justify-center shrink-0">
            02
          </span>
          <div className="space-y-0.5">
            <div className="text-sm font-semibold text-[#0B2A5B]">Einfach kalkulieren</div>
            <p className="text-xs text-[#4A5A70]">Material, Durchlaufzeit &amp; Personal klar prüfen</p>
          </div>
        </div>

        <div className="rounded-2xl bg-white/90 border border-[#DCE6F2] p-5 flex items-start gap-3.5">
          <span className="w-8 h-8 rounded-lg bg-[#6B2D9B] text-white text-xs font-bold flex items-center justify-center shrink-0">
            03
          </span>
          <div className="space-y-0.5">
            <div className="text-sm font-semibold text-[#0B2A5B]">Angebot schreiben</div>
            <p className="text-xs text-[#4A5A70]">Sauberen Entwurf direkt kopieren oder drucken</p>
          </div>
        </div>
      </section>
    </div>
  );
};
