import React from 'react';
import {
  Calculator,
  FileText,
  Home,
  KeyRound,
  MessageSquare,
  Settings,
  SlidersHorizontal,
  WifiOff
} from 'lucide-react';
import { useOrderContext, type AppTab } from '@client/state/OrderContext';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
  { id: 'start', label: 'Start', icon: <Home className="w-4 h-4" /> },
  { id: 'order', label: 'Auftrag', icon: <MessageSquare className="w-4 h-4" /> },
  { id: 'calculation', label: 'Kalkulation', icon: <Calculator className="w-4 h-4" /> },
  { id: 'regler', label: 'Regler', icon: <SlidersHorizontal className="w-4 h-4" /> },
  { id: 'offer', label: 'Angebot', icon: <FileText className="w-4 h-4" /> },
  { id: 'settings', label: 'Betrieb', icon: <Settings className="w-4 h-4" /> }
];

export const HeaderBar: React.FC = () => {
  const { activeTab, setActiveTab, health, orderState } = useOrderContext();
  const isDemo = !health?.aiConfigured;

  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#DCE6F2] bg-white/95 backdrop-blur-md">
      <div className="h-1 w-full ki-gradient-bar" />
      <div className="mx-auto max-w-7xl px-3 py-2 lg:px-4 lg:py-2.5 flex flex-wrap items-center justify-between gap-2 lg:gap-3">
        {/* Marke */}
        <button
          type="button"
          onClick={() => setActiveTab('start')}
          className="text-left flex items-center gap-2.5 lg:gap-3 cursor-pointer group shrink-0 order-1"
        >
          <img
            src="./logos/ki-werkstatt.png"
            alt="KI.Werkstatt Ausbildung NRW"
            className="h-7 lg:h-9 w-auto object-contain"
          />
          <div className="h-6 w-px bg-[#DCE6F2] hidden sm:block" />
          <div>
            <div className="font-editorial text-sm lg:text-base text-[#0B2A5B] group-hover:text-[#0097B2] transition-colors leading-tight">
              Backstuben-Assistent
            </div>
            <div className="hidden sm:block text-[11px] text-[#4A5A70]">Bäckerhandwerk · Kalkulation &amp; Angebot</div>
          </div>
        </button>

        {/* Minimalistische Navigation: Start · Auftrag · Kalkulation · Regler · Angebot · Betrieb */}
        <nav aria-label="Hauptnavigation" className="no-scrollbar flex items-center gap-1 overflow-x-auto w-full lg:w-auto pb-0.5 lg:pb-0 order-3 lg:order-2">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const showOrderBadge = item.id === 'order' && orderState.items.length > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-2 lg:py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0B2A5B] text-white shadow-xs'
                    : 'text-[#4A5A70] hover:text-[#0B2A5B] hover:bg-[#EBF6FA]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {showOrderBadge && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
                      active ? 'bg-[#00A5C8] text-white' : 'bg-[#E6F5FA] text-[#0B2A5B]'
                    }`}
                  >
                    {orderState.items.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Kompaktes KI-/Demostatus-Pill */}
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`order-2 lg:order-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors shrink-0 ${
            isDemo
              ? 'bg-[#F0F6FB] hover:bg-[#E6F5FA] border-[#DCE6F2] text-[#4A5A70]'
              : 'bg-[#E6F5FA] hover:bg-[#D9F0F7] border-[#0097B2]/30 text-[#007C94]'
          }`}
          title={
            isDemo
              ? 'Demomodus aktiv – klicken, um einen lokalen OpenAI API-Key zu hinterlegen.'
              : `KI-Dienst bereit (${health?.keyHint ?? 'hinterlegt'})`
          }
        >
          {isDemo ? (
            <>
              <WifiOff className="w-3 h-3" />
              <span>Demomodus</span>
            </>
          ) : (
            <>
              <KeyRound className="w-3 h-3" />
              <span>KI bereit</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
