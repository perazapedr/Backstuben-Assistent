import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  HelpCircle,
  Mic,
  MicOff,
  Package,
  PhoneOff,
  Plus,
  Search,
  Send,
  Sparkles,
  Store,
  Trash2,
  Truck,
  User
} from 'lucide-react';
import { formatEur } from '@shared/calculation/money';
import type { HelpLevel, LiveSessionStatus, OrderItem, ValueSource } from '@shared/types';
import { getBrowserApiKey } from '@client/lib/browserOpenAi';
import { LiveAudioClient } from '@client/lib/liveAudio';
import { useOrderContext } from '@client/state/OrderContext';

const SOURCE_LABELS: Record<ValueSource, { label: string; cls: string }> = {
  user: { label: 'Benutzer', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  catalog: { label: 'Katalog', cls: 'bg-stone-100 text-stone-700 border-stone-300' },
  ai_suggested: { label: 'KI-Vorschlag', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  estimated: { label: 'Schätzung', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  unknown: { label: 'Unbekannt', cls: 'bg-red-50 text-red-700 border-red-200' }
};

const LIVE_STATUS_LABELS: Record<LiveSessionStatus, string> = {
  disconnected: 'Nicht verbunden',
  connecting: 'Verbindungsaufbau…',
  connected: 'Verbunden',
  listening: 'Zuhören (Mikrofon aktiv)',
  processing: 'Verarbeitung…',
  speaking: 'KI spricht',
  muted: 'Stummgeschaltet',
  reconnecting: 'Wiederverbindung…',
  ended: 'Beendet',
  error: 'Fehler'
};

const HELP_LEVEL_META: Array<{ level: HelpLevel; title: string; why: string }> = [
  { level: 0, title: 'Stufe 0: Eigenständig', why: 'Nur offene Leitfragen ohne Vorwegnahme.' },
  { level: 1, title: 'Stufe 1: Denkimpuls', why: 'Allgemeiner Hinweis zur relevanten Größe.' },
  { level: 2, title: 'Stufe 2: Fachhinweis', why: 'Gezielter Hinweis (z. B. g → kg), ohne Ergebnis.' },
  { level: 3, title: 'Stufe 3: Einzelschritt', why: 'Unterstützung bei genau einem Rechenschritt.' },
  { level: 4, title: 'Stufe 4: Lösungsweg', why: 'Ausführliche Erklärung auf ausdrücklichen Wunsch.' }
];

export const OrderWorkspace: React.FC = () => {
  const {
    orderState,
    settings,
    economics,
    health,
    isAiLoading,
    isExtractingVoice,
    aiError,
    setAiError,
    setActiveTab,
    setDidacticMode,
    setHelpLevel,
    updateOrderInfo,
    updateItems,
    resolveConflict,
    appendMessage,
    sendTextInput,
    applyTranscriptTurnToOrder,
    executeLiveToolCalls,
    addCatalogProductToOrder,
    buildContextForServer
  } = useOrderContext();

  const [inputText, setInputText] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [channelMode, setChannelMode] = useState<'text' | 'voice'>('text');
  const [liveStatus, setLiveStatus] = useState<LiveSessionStatus>('disconnected');
  const [liveDetail, setLiveDetail] = useState<string>('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveAssistantDraft, setLiveAssistantDraft] = useState('');
  const [liveModelName, setLiveModelName] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'dialog' | 'order' | 'catalog'>('dialog');
  const unresolvedConflictCount = orderState.conflicts.filter((c) => !c.resolved).length;

  const liveClientRef = useRef<LiveAudioClient | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const lastUserSpeechRef = useRef<string>('');
  const toolCalledThisTurnRef = useRef(false);
  const applyTranscriptRef = useRef(applyTranscriptTurnToOrder);
  applyTranscriptRef.current = applyTranscriptTurnToOrder;
  const executeToolsRef = useRef(executeLiveToolCalls);
  executeToolsRef.current = executeLiveToolCalls;

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [orderState.messages, liveUserDraft, liveAssistantDraft]);

  // Sauberes Aufräumen beim Verlassen der Ansicht / Unmount
  useEffect(() => {
    return () => {
      if (liveClientRef.current) {
        liveClientRef.current.stop(false);
        liveClientRef.current = null;
      }
    };
  }, []);

  // Aktualisiere Kontext für Live-Reconnect und synchronisiere aktive Session bei Auftragsänderungen
  useEffect(() => {
    if (
      liveClientRef.current &&
      liveStatus !== 'disconnected' &&
      liveStatus !== 'ended' &&
      liveStatus !== 'error'
    ) {
      const ctx = buildContextForServer();
      const nextContext = {
        captureMode: orderState.captureMode,
        didacticMode: orderState.didacticMode,
        helpLevel: orderState.helpLevel,
        ...ctx
      };
      liveClientRef.current.updateContext(nextContext);
      const timer = setTimeout(() => {
        liveClientRef.current?.sendContextUpdate(nextContext);
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [
    orderState.captureMode,
    orderState.didacticMode,
    orderState.helpLevel,
    orderState.items,
    orderState.orderInfo,
    buildContextForServer,
    liveStatus
  ]);

  const stopVoiceSession = () => {
    if (lastUserSpeechRef.current) {
      const pending = lastUserSpeechRef.current;
      lastUserSpeechRef.current = '';
      void applyTranscriptRef.current(pending, '');
    }
    if (liveClientRef.current) {
      liveClientRef.current.stop(true);
    }
    setLiveUserDraft('');
    setLiveAssistantDraft('');
    setIsMuted(false);
    setChannelMode('text');
  };

  const startVoiceSession = async () => {
    setAiError(null);
    if (!health?.aiConfigured) {
      setAiError(
        'Live-Sprache benötigt einen konfigurierten OPENAI_API_KEY auf dem Server. Im Demomodus steht die Texteingabe vollständig zur Verfügung.'
      );
      return;
    }

    setChannelMode('voice');

    if (!liveClientRef.current) {
      liveClientRef.current = new LiveAudioClient({
        onStatusChange: (status, detail) => {
          setLiveStatus(status);
          setLiveDetail(detail || '');
        },
        onUserTranscript: (text, isFinal) => {
          if (isFinal) {
            setLiveUserDraft('');
            lastUserSpeechRef.current = text;
            appendMessage({ role: 'user', text, source: 'voice' });
            // Immer auch strukturierte Extraktion ausführen, damit Kundenname, Datum, Uhrzeit oder Lieferkosten nie übersehen werden
            void applyTranscriptRef.current(text, '');
          } else {
            setLiveUserDraft(text);
          }
        },
        onToolCall: (calls) => {
          toolCalledThisTurnRef.current = true;
          return executeToolsRef.current(calls);
        },
        onAssistantTranscript: (text, isFinal) => {
          if (isFinal) {
            setLiveAssistantDraft('');
            appendMessage({ role: 'assistant', text, source: 'voice' });
            lastUserSpeechRef.current = '';
            toolCalledThisTurnRef.current = false;
          } else {
            setLiveAssistantDraft(text);
          }
        },
        onAudioLevel: (lvl) => setAudioLevel(lvl),
        onModelMeta: (m) => setLiveModelName(m),
        onError: (msg) => setAiError(msg)
      });
    }

    const ctx = buildContextForServer();
    const initialGreetingPrompt =
      orderState.items.length === 0
        ? 'Begrüße den Bearbeitenden in einem kurzen Satz auf Deutsch und frage konkret nach den gewünschten Produkten, Mengen und dem Kundennamen.'
        : 'Bestätige knapp den aktuellen Auftragsstand (ohne alles vorzulesen) und frage konkret nach der nächsten fehlenden Angabe aus NOCH FEHLENDE ANGABEN (z. B. Kundenname, Datum, Uhrzeit, Abholung/Lieferung oder Lieferkosten).';

    await liveClientRef.current.start(
      {
        captureMode: orderState.captureMode,
        didacticMode: orderState.didacticMode,
        helpLevel: orderState.helpLevel,
        ...ctx
      },
      initialGreetingPrompt,
      health?.staticMode
        ? {
            apiKey: getBrowserApiKey(),
            models: health.liveModels
          }
        : undefined
    );
  };

  const toggleMute = () => {
    if (!liveClientRef.current) return;
    const next = !isMuted;
    liveClientRef.current.setMuted(next);
    setIsMuted(next);
  };

  const handleSubmitText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isAiLoading) return;
    const msg = inputText;
    setInputText('');

    if (
      channelMode === 'voice' &&
      liveClientRef.current &&
      (liveStatus === 'listening' || liveStatus === 'muted' || liveStatus === 'connected')
    ) {
      appendMessage({ role: 'user', text: msg, source: 'text' });
      lastUserSpeechRef.current = msg;
      liveClientRef.current.sendTextTurn(msg);
      return;
    }

    await sendTextInput(msg);
  };

  const handleAddManualItem = () => {
    const defaultProduct = settings.products[0];
    const newItem: OrderItem = {
      id: `item-${Date.now()}`,
      productId: defaultProduct?.id ?? null,
      name: defaultProduct?.name ?? 'Neues Produkt',
      quantity: 10,
      unit: 'stueck',
      productionStatus: 'new_production',
      unitSellingPriceNetEur:
        defaultProduct?.defaultSellingPriceNetEur !== null &&
        defaultProduct?.defaultSellingPriceNetEur !== undefined
          ? { value: defaultProduct.defaultSellingPriceNetEur, source: 'catalog' }
          : { value: null, source: 'unknown' },
      wastePercent: 3,
      packagingCostPerUnitEur: defaultProduct
        ? { value: defaultProduct.packagingCostPerUnitEur, source: 'catalog' }
        : { value: 0, source: 'estimated' }
    };
    updateItems((prev) => [...prev, newItem]);
  };

  const completedSteps = [
    orderState.items.length > 0,
    Boolean(orderState.orderInfo.dueDate.value && orderState.orderInfo.dueTime.value),
    Boolean(orderState.orderInfo.fulfillment.value),
    economics.materialCostEur !== null
  ].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-5">
      {/* Kontextbezogene Begleit-Steuerung (Assistenz / Lernmodus) & Fortschritt */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-[#DCE6F2] rounded-2xl px-5 py-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          {/* Didaktik-Umschalter */}
          <div
            className="flex items-center rounded-xl border border-[#DCE6F2] bg-[#F0F6FB] p-0.5 text-xs"
            role="group"
            aria-label="Unterstützungsgrad"
          >
            <button
              type="button"
              onClick={() => setDidacticMode('assist')}
              className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                orderState.didacticMode === 'assist'
                  ? 'bg-white text-[#0B2A5B] shadow-xs'
                  : 'text-[#4A5A70] hover:text-[#0B2A5B]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0097B2]" />
              <span>Assistenz</span>
            </button>
            <button
              type="button"
              onClick={() => setDidacticMode('learn')}
              className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                orderState.didacticMode === 'learn'
                  ? 'bg-[#6B2D9B] text-white shadow-xs'
                  : 'text-[#4A5A70] hover:text-[#0B2A5B]'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Lernmodus</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <div className="w-24 h-2 rounded-full bg-[#DCE6F2] overflow-hidden">
              <div
                className="h-full bg-[#0097B2] transition-all"
                style={{ width: `${(completedSteps / 4) * 100}%` }}
              />
            </div>
            <span className="text-xs text-[#4A5A70]">{completedSteps}/4 erfasst</span>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('calculation')}
            className="px-3.5 py-2 rounded-xl bg-[#0B2A5B] hover:bg-[#133A6E] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <span>Kalkulation</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          {orderState.items.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('offer')}
              className="px-3.5 py-2 rounded-xl bg-[#0097B2] hover:bg-[#007C94] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Angebotsentwurf</span>
            </button>
          )}
        </div>
      </div>

      {/* Lernmodus: Abgestufte Hilfestellungen (Stufe 0–4) */}
      {orderState.didacticMode === 'learn' && (
        <div className="rounded-2xl bg-[#F3EEFA] border border-[#6B2D9B]/25 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0B2A5B]">
              <HelpCircle className="w-4 h-4 text-[#6B2D9B]" />
              <span>Abgestufte Lernhilfe (Lernmodus)</span>
            </div>
            <span className="text-[11px] text-[#4A5A70]">
              {HELP_LEVEL_META[orderState.helpLevel].why}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {HELP_LEVEL_META.map((lvl) => (
              <button
                key={lvl.level}
                type="button"
                onClick={() => setHelpLevel(lvl.level)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  orderState.helpLevel === lvl.level
                    ? 'bg-[#6B2D9B] text-white border-[#6B2D9B]'
                    : 'bg-white text-[#0B2A5B] border-[#DCE6F2] hover:border-[#6B2D9B]'
                }`}
              >
                {lvl.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mobile-Ansichtsumschalter + Live-Auftragsleiste (nur < 1024px) */}
      <div className="lg:hidden space-y-3">
        <div
          role="tablist"
          aria-label="Auftragsbereiche"
          className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white border border-[#DCE6F2]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobilePanel === 'dialog'}
            onClick={() => setMobilePanel('dialog')}
            className={`px-2 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mobilePanel === 'dialog'
                ? 'bg-[#0B2A5B] text-white shadow-2xs'
                : 'text-[#4A5A70] hover:text-[#0B2A5B]'
            }`}
          >
            Dialog
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobilePanel === 'order'}
            onClick={() => setMobilePanel('order')}
            className={`relative px-2 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
              mobilePanel === 'order'
                ? 'bg-[#0B2A5B] text-white shadow-2xs'
                : 'text-[#4A5A70] hover:text-[#0B2A5B]'
            }`}
          >
            <span>Auftragsdaten</span>
            {orderState.items.length > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  mobilePanel === 'order'
                    ? 'bg-[#00A5C8] text-white'
                    : 'bg-[#E6F5FA] text-[#0B2A5B]'
                }`}
              >
                {orderState.items.length}
              </span>
            )}
            {unresolvedConflictCount > 0 && (
              <span
                className="w-2 h-2 rounded-full bg-red-500 shrink-0"
                aria-label="Offene Konflikte"
              />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobilePanel === 'catalog'}
            onClick={() => setMobilePanel('catalog')}
            className={`px-2 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mobilePanel === 'catalog'
                ? 'bg-[#0B2A5B] text-white shadow-2xs'
                : 'text-[#4A5A70] hover:text-[#0B2A5B]'
            }`}
          >
            Sortiment
          </button>
        </div>

        {mobilePanel === 'dialog' && (
          <div className="bg-white border border-[#DCE6F2] rounded-2xl p-3 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B2A5B]">
                <Package className="w-3.5 h-3.5 text-[#0097B2]" />
                <span>
                  Aktueller Auftrag{' '}
                  <span className="font-normal text-[#4A5A70]">
                    (
                    {orderState.items.length > 0
                      ? `${orderState.items.length} Pos.`
                      : 'noch leer'}
                    )
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobilePanel('order')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0097B2] hover:text-[#007C94] cursor-pointer"
              >
                <span>Details / Bearbeiten</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {orderState.items.length > 0 ? (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {orderState.items.map((item) => (
                  <span
                    key={item.id}
                    className="shrink-0 px-2.5 py-1 rounded-full bg-[#EBF6FA] border border-[#0097B2]/25 text-[11px] font-medium text-[#0B2A5B]"
                  >
                    {item.quantity}× {item.name}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[#4A5A70] italic">
                Noch keine Produkte erfasst – einfach schreiben oder sprechen.
              </p>
            )}

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span
                className={`px-2 py-0.5 rounded-md border ${
                  orderState.orderInfo.customerName.value
                    ? 'bg-[#F0F6FB] border-[#DCE6F2] text-[#0B2A5B] font-medium'
                    : 'bg-[#F8FAFC] border-dashed border-[#DCE6F2] text-[#64748B]'
                }`}
              >
                {orderState.orderInfo.customerName.value
                  ? `Kunde: ${orderState.orderInfo.customerName.value}`
                  : 'Kunde offen'}
              </span>

              <span
                className={`px-2 py-0.5 rounded-md border ${
                  orderState.orderInfo.dueDate.value || orderState.orderInfo.dueTime.value
                    ? 'bg-[#F0F6FB] border-[#DCE6F2] text-[#0B2A5B] font-medium'
                    : 'bg-[#F8FAFC] border-dashed border-[#DCE6F2] text-[#64748B]'
                }`}
              >
                {orderState.orderInfo.dueDate.value || orderState.orderInfo.dueTime.value
                  ? [
                      orderState.orderInfo.dueDate.value,
                      orderState.orderInfo.dueTime.value
                        ? `${orderState.orderInfo.dueTime.value} Uhr`
                        : null
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Termin offen'}
              </span>

              <span
                className={`px-2 py-0.5 rounded-md border ${
                  orderState.orderInfo.fulfillment.value
                    ? 'bg-[#F0F6FB] border-[#DCE6F2] text-[#0B2A5B] font-medium'
                    : 'bg-[#F8FAFC] border-dashed border-[#DCE6F2] text-[#64748B]'
                }`}
              >
                {orderState.orderInfo.fulfillment.value === 'pickup'
                  ? 'Selbstabholung'
                  : orderState.orderInfo.fulfillment.value === 'delivery'
                    ? orderState.orderInfo.deliveryCostEur.value !== null
                      ? `Lieferung (+${formatEur(orderState.orderInfo.deliveryCostEur.value)})`
                      : 'Lieferung (Kosten offen)'
                    : 'Übergabe offen'}
              </span>

              {unresolvedConflictCount > 0 && (
                <button
                  type="button"
                  onClick={() => setMobilePanel('order')}
                  className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-800 font-semibold cursor-pointer"
                >
                  Konflikt klären ({unresolvedConflictCount})
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3-Spalten-Ansicht: Links Sortiment & Lager, Mitte KI-Dialog, Rechts Strukturierter Auftrag */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LINKE LEISTE: Minimalistische Sortiments- & Lagerübersicht mit Suche & Preisen */}
        <aside
          className={`${mobilePanel === 'catalog' ? 'block' : 'hidden'} lg:block lg:col-span-3 bg-white border border-[#DCE6F2] rounded-2xl p-4 space-y-3`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4A5A70]">
              Sortiment &amp; Lager
            </h2>
            <span className="text-[10px] text-[#4A5A70]">Netto-EP</span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#4A5A70] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Suchen (z. B. Salami, Salat)…"
              aria-label="Sortiment durchsuchen"
              className="w-full rounded-xl border border-[#DCE6F2] bg-[#F5F8FC] pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0097B2] focus:bg-white"
            />
          </div>

          <div className="divide-y divide-[#DCE6F2]/70 max-h-[380px] overflow-y-auto pr-0.5">
            {(() => {
              const query = catalogSearch.trim().toLowerCase();
              const filtered = settings.products.filter(
                (p) =>
                  p.id !== 'belegtes_broetchen' &&
                  (!query ||
                    p.name.toLowerCase().includes(query) ||
                    p.category.toLowerCase().includes(query))
              );
              if (filtered.length === 0) {
                return (
                  <p className="py-4 text-center text-[11px] text-[#4A5A70]">
                    Kein passendes Produkt gefunden.
                  </p>
                );
              }
              return filtered.map((prod) => (
                <div
                  key={prod.id}
                  className="py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#0B2A5B] truncate" title={prod.name}>
                      {prod.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-[#4A5A70]">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          prod.inStock ? 'bg-[#0D9488]' : 'bg-[#0097B2]'
                        }`}
                      />
                      <span>{prod.inStock ? 'Auf Lager' : 'Frisch'}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-semibold text-[#0B2A5B] tabular-nums">
                      {formatEur(prod.defaultSellingPriceNetEur)}
                    </span>
                    <button
                      type="button"
                      onClick={() => addCatalogProductToOrder(prod.id)}
                      title={`${prod.name} zum Auftrag hinzufügen`}
                      aria-label={`${prod.name} hinzufügen`}
                      className="w-6 h-6 rounded-lg bg-[#F0F6FB] hover:bg-[#0097B2] text-[#0B2A5B] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ));
            })()}
          </div>
          <p className="text-[10px] text-[#4A5A70] leading-snug pt-1">
            Demopreise (Netto). Klick auf + übernimmt das Produkt direkt in den Auftrag.
          </p>
        </aside>

        {/* MITTLERE SPALTE: KI-Dialog */}
        <section
          className={`${mobilePanel === 'dialog' ? 'flex' : 'hidden'} lg:flex lg:col-span-5 bg-white border border-[#DCE6F2] rounded-2xl flex-col overflow-hidden`}
        >
          <div className="px-4 py-3 lg:px-5 lg:py-3.5 border-b border-[#DCE6F2] flex flex-wrap items-center justify-between gap-2 bg-[#F5F8FC]">
            <div>
              <h2 className="text-sm font-semibold text-[#0B2A5B]">Auftrags-Dialog</h2>
              <p className="text-[11px] text-[#4A5A70]">
                {health?.aiConfigured
                  ? 'Frei eingeben oder sprechen – fehlende Angaben werden gezielt nachgefragt.'
                  : 'Demomodus: Lokale Erkennung aktiver Texteingaben ohne externe KI.'}
              </p>
            </div>

            {/* Umschaltung Text <-> Live-Sprache */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (channelMode === 'voice') stopVoiceSession();
                  setChannelMode('text');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border ${
                  channelMode === 'text'
                    ? 'bg-[#0B2A5B] text-white border-[#0B2A5B]'
                    : 'bg-white text-[#4A5A70] border-[#DCE6F2]'
                }`}
              >
                Text
              </button>
              <button
                type="button"
                onClick={() => {
                  if (channelMode === 'voice' && liveStatus !== 'ended' && liveStatus !== 'error') {
                    stopVoiceSession();
                  } else {
                    startVoiceSession();
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer border ${
                  channelMode === 'voice'
                    ? 'bg-[#0097B2] text-white border-[#0097B2]'
                    : 'bg-white text-[#0B2A5B] border-[#DCE6F2] hover:border-[#0097B2]'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{channelMode === 'voice' ? 'Live-Sprache aktiv' : 'Live-Sprache'}</span>
              </button>
            </div>
          </div>

          {/* Live-Audio-Panel (nur wenn Sprachmodus gewählt) */}
          {channelMode === 'voice' && (
            <div className="px-5 py-3 bg-[#EBF6FA] border-b border-[#DCE6F2] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {/* Ruhiger pegelgesteuerter Voice-Orb */}
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center border border-[#DCE6F2] bg-white transition-transform duration-150"
                  style={{
                    transform: `scale(${1 + audioLevel * 0.28})`,
                    boxShadow:
                      liveStatus === 'listening' || liveStatus === 'speaking'
                        ? `0 0 0 ${Math.round(audioLevel * 8)}px rgba(0, 151, 178, 0.22)`
                        : 'none'
                  }}
                >
                  <Mic
                    className={`w-4 h-4 ${
                      liveStatus === 'listening'
                        ? 'text-[#0D9488]'
                        : liveStatus === 'speaking'
                          ? 'text-[#0097B2]'
                          : 'text-[#64748B]'
                    }`}
                  />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#0B2A5B]">
                    Status: {LIVE_STATUS_LABELS[liveStatus]}
                  </div>
                  <div className="text-[11px] text-[#4A5A70]">
                    {liveDetail || (liveModelName ? `Modell: ${liveModelName}` : 'WebSocket Audio-Session')}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 cursor-pointer ${
                    isMuted
                      ? 'bg-[#F3EEFA] border-[#6B2D9B]/40 text-[#6B2D9B]'
                      : 'bg-white border-[#DCE6F2] text-[#0B2A5B]'
                  }`}
                >
                  {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{isMuted ? 'Stumm aufheben' : 'Stummschalten'}</span>
                </button>
                <button
                  type="button"
                  onClick={stopVoiceSession}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-50 border border-red-300 text-red-800 hover:bg-red-100 flex items-center gap-1 cursor-pointer"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>Beenden</span>
                </button>
              </div>
            </div>
          )}

          {aiError && (
            <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start justify-between gap-2">
              <span>{aiError}</span>
              <button
                type="button"
                onClick={() => setAiError(null)}
                className="text-red-700 font-semibold cursor-pointer"
              >
                Schließen
              </button>
            </div>
          )}

          {/* Chat-/Transkriptverlauf */}
          <div
            ref={chatScrollRef}
            className="p-3 sm:p-4 space-y-3 h-[44svh] min-h-[240px] max-h-[400px] lg:h-[340px] lg:min-h-0 lg:max-h-none overflow-y-auto"
          >
            {orderState.messages.length === 0 && !liveUserDraft && !liveAssistantDraft && (
              <div className="h-full flex flex-col justify-center items-center text-center px-4 space-y-3 text-[#4A5A70]">
                <p className="text-xs max-w-md leading-relaxed">
                  Beschreiben Sie die Kundenbestellung frei in deutscher Alltagssprache – z. B.:
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setInputText(
                      'Ein Unternehmen möchte morgen früh um 9 Uhr 20 belegte Brötchen mit Käse und Salami und zehn Croissants abholen.'
                    )
                  }
                  className="text-left text-xs p-3 rounded-xl bg-[#F0F6FB] hover:bg-[#E6F5FA] border border-[#DCE6F2] text-[#0B2A5B] max-w-md cursor-pointer transition-colors"
                >
                  „Ein Unternehmen möchte morgen früh um 9 Uhr 20 belegte Brötchen mit Käse und
                  Salami und zehn Croissants abholen.“
                </button>
              </div>
            )}

            {orderState.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#0B2A5B] text-white rounded-tr-sm'
                      : 'bg-[#F0F6FB] text-[#0B2A5B] border border-[#DCE6F2] rounded-tl-sm'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="mt-1 px-1 text-[10px] text-[#64748B]">
                  {msg.role === 'user' ? 'Eingabe' : 'Assistent'} ·{' '}
                  {msg.source === 'voice' ? 'Sprache' : 'Text'}
                </span>
              </div>
            ))}

            {liveUserDraft && (
              <div className="flex flex-col items-end opacity-75">
                <div className="max-w-[88%] rounded-2xl px-3.5 py-2 text-xs bg-[#1B6CA8] text-white">
                  {liveUserDraft}…
                </div>
              </div>
            )}

            {liveAssistantDraft && (
              <div className="flex flex-col items-start opacity-85">
                <div className="max-w-[88%] rounded-2xl px-3.5 py-2 text-xs bg-[#EBF6FA] border border-[#0097B2]/30 text-[#0B2A5B]">
                  {liveAssistantDraft}…
                </div>
              </div>
            )}

            {isAiLoading && (
              <div className="text-xs text-[#4A5A70] italic">Assistent verarbeitet Eingabe…</div>
            )}
          </div>

          {/* Mehrzeilige Texteingabe (immer verfügbar, auch als Ergänzung zur Sprache) */}
          <form onSubmit={handleSubmitText} className="p-3 border-t border-[#DCE6F2] bg-[#F5F8FC]">
            <div className="flex gap-2 items-end">
              <textarea
                rows={2}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmitText(e);
                  }
                }}
                placeholder="Kundenanfrage, Ergänzung oder Korrektur eingeben (Enter zum Senden, Shift+Enter für Zeilenumbruch)…"
                className="flex-1 resize-none rounded-xl border border-[#DCE6F2] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0097B2]"
              />
              <button
                type="submit"
                disabled={isAiLoading || !inputText.trim()}
                aria-label="Nachricht senden"
                className="px-4 py-2.5 min-h-[44px] lg:min-h-0 shrink-0 rounded-xl bg-[#0097B2] hover:bg-[#007C94] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Senden</span>
              </button>
            </div>
          </form>
        </section>

        {/* RECHTE SPALTE: Strukturierter, editierbarer Auftragszustand */}
        <section
          className={`${mobilePanel === 'order' ? 'block' : 'hidden'} lg:block lg:col-span-4 space-y-4`}
        >
          {/* Konflikte */}
          {orderState.conflicts.filter((c) => !c.resolved).length > 0 && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-red-900">
                <AlertTriangle className="w-4 h-4" />
                <span>Widersprüchliche Angaben – Entscheidung erforderlich</span>
              </div>
              {orderState.conflicts
                .filter((c) => !c.resolved)
                .map((c) => (
                  <div key={c.id} className="space-y-1.5 text-xs text-red-900">
                    <p>{c.description}</p>
                    <div className="flex flex-wrap gap-2">
                      {c.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => resolveConflict(c.id, opt)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-red-300 hover:bg-red-100 text-xs font-medium cursor-pointer"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* Auftragsrahmen */}
          <div className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0B2A5B] flex items-center gap-2">
                <Package className="w-4 h-4 text-[#0097B2]" />
                <span>Strukturierte Auftragsdaten</span>
              </h2>
              <span className="text-[11px] font-mono text-[#4A5A70]">
                {isExtractingVoice ? 'Synchronisiere…' : orderState.orderInfo.orderId}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[#4A5A70] font-medium">Auftragsbezeichnung</span>
                <input
                  type="text"
                  value={orderState.orderInfo.title}
                  onChange={(e) =>
                    updateOrderInfo((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#DCE6F2] px-2.5 py-1.5"
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[#4A5A70] font-medium inline-flex items-center gap-1">
                    <User className="w-3 h-3" />
                    <span>Kunde (optional)</span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[10px] ${
                      SOURCE_LABELS[orderState.orderInfo.customerName.source].cls
                    }`}
                  >
                    {SOURCE_LABELS[orderState.orderInfo.customerName.source].label}
                  </span>
                </div>
                <input
                  type="text"
                  value={orderState.orderInfo.customerName.value ?? ''}
                  placeholder="Unbekannt"
                  onChange={(e) =>
                    updateOrderInfo((prev) => ({
                      ...prev,
                      customerName: {
                        value: e.target.value || null,
                        source: e.target.value ? 'user' : 'unknown'
                      }
                    }))
                  }
                  className="w-full rounded-lg border border-[#DCE6F2] px-2.5 py-1.5"
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[#4A5A70] font-medium inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>Datum / Tag</span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[10px] ${
                      SOURCE_LABELS[orderState.orderInfo.dueDate.source].cls
                    }`}
                  >
                    {SOURCE_LABELS[orderState.orderInfo.dueDate.source].label}
                  </span>
                </div>
                <input
                  type="text"
                  value={orderState.orderInfo.dueDate.value ?? ''}
                  placeholder="z. B. Morgen / Freitag"
                  onChange={(e) =>
                    updateOrderInfo((prev) => ({
                      ...prev,
                      dueDate: {
                        value: e.target.value || null,
                        source: e.target.value ? 'user' : 'unknown'
                      }
                    }))
                  }
                  className="w-full rounded-lg border border-[#DCE6F2] px-2.5 py-1.5"
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[#4A5A70] font-medium inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Uhrzeit</span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[10px] ${
                      SOURCE_LABELS[orderState.orderInfo.dueTime.source].cls
                    }`}
                  >
                    {SOURCE_LABELS[orderState.orderInfo.dueTime.source].label}
                  </span>
                </div>
                <input
                  type="text"
                  value={orderState.orderInfo.dueTime.value ?? ''}
                  placeholder="z. B. 09:00"
                  onChange={(e) =>
                    updateOrderInfo((prev) => ({
                      ...prev,
                      dueTime: {
                        value: e.target.value || null,
                        source: e.target.value ? 'user' : 'unknown'
                      }
                    }))
                  }
                  className="w-full rounded-lg border border-[#DCE6F2] px-2.5 py-1.5"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#4A5A70] font-medium inline-flex items-center gap-1">
                  {orderState.orderInfo.fulfillment.value === 'delivery' ? (
                    <Truck className="w-3 h-3" />
                  ) : (
                    <Store className="w-3 h-3" />
                  )}
                  <span>Übergabeart</span>
                </span>
                <select
                  value={orderState.orderInfo.fulfillment.value ?? ''}
                  onChange={(e) => {
                    const val = e.target.value as 'pickup' | 'delivery' | '';
                    updateOrderInfo((prev) => ({
                      ...prev,
                      fulfillment: {
                        value: val || null,
                        source: val ? 'user' : 'unknown'
                      },
                      deliveryCostEur:
                        val === 'pickup'
                          ? { value: 0, source: 'user', note: 'Selbstabholung' }
                          : prev.deliveryCostEur
                    }));
                  }}
                  className="w-full rounded-lg border border-[#DCE6F2] px-2.5 py-1.5 bg-white"
                >
                  <option value="">Unbekannt</option>
                  <option value="pickup">Selbstabholung</option>
                  <option value="delivery">Lieferung</option>
                </select>
              </label>

              {orderState.orderInfo.fulfillment.value === 'delivery' && (
                <label className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[#4A5A70] font-medium">Lieferkosten (Netto €)</span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] ${
                        SOURCE_LABELS[orderState.orderInfo.deliveryCostEur.source].cls
                      }`}
                    >
                      {SOURCE_LABELS[orderState.orderInfo.deliveryCostEur.source].label}
                    </span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={orderState.orderInfo.deliveryCostEur.value ?? ''}
                    placeholder="Unbekannt"
                    onChange={(e) => {
                      const num = e.target.value === '' ? null : Number(e.target.value);
                      updateOrderInfo((prev) => ({
                        ...prev,
                        deliveryCostEur: {
                          value: num !== null && num >= 0 ? num : null,
                          source: num !== null ? 'user' : 'unknown'
                        }
                      }));
                    }}
                    className="w-full rounded-lg border border-[#DCE6F2] px-2.5 py-1.5"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Produktpositionen */}
          <div className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0B2A5B]">
                Produktpositionen ({orderState.items.length})
              </h3>
              <button
                type="button"
                onClick={handleAddManualItem}
                className="px-3 py-1.5 rounded-lg bg-[#F0F6FB] hover:bg-[#E6F5FA] border border-[#DCE6F2] text-xs font-medium text-[#0B2A5B] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Position hinzufügen</span>
              </button>
            </div>

            {orderState.items.length === 0 ? (
              <p className="text-xs text-[#4A5A70] py-4 text-center">
                Noch keine Positionen erfasst. Beschreiben Sie links den Auftrag oder fügen Sie
                manuell Positionen hinzu.
              </p>
            ) : (
              <div className="space-y-2.5">
                {orderState.items.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[#F5F8FC] border border-[#DCE6F2] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <select
                        value={item.productId ?? ''}
                        onChange={(e) => {
                          const prod = settings.products.find((p) => p.id === e.target.value);
                          updateItems((prev) =>
                            prev.map((it) =>
                              it.id === item.id
                                ? {
                                    ...it,
                                    productId: prod?.id ?? null,
                                    name: prod?.name ?? it.name,
                                    unitSellingPriceNetEur:
                                      prod?.defaultSellingPriceNetEur !== null &&
                                      prod?.defaultSellingPriceNetEur !== undefined
                                        ? { value: prod.defaultSellingPriceNetEur, source: 'catalog' }
                                        : it.unitSellingPriceNetEur,
                                    packagingCostPerUnitEur: prod
                                      ? { value: prod.packagingCostPerUnitEur, source: 'catalog' }
                                      : it.packagingCostPerUnitEur
                                  }
                                : it
                            )
                          );
                        }}
                        className="text-xs font-semibold rounded-lg border border-stone-300 bg-white px-2.5 py-1 flex-1 min-w-[180px]"
                      >
                        {!item.productId && <option value="">{item.name} (frei)</option>}
                        {settings.products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1 text-xs">
                          <span className="text-stone-500">Menge:</span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={item.quantity}
                            onChange={(e) => {
                              const q = Math.max(0, Number(e.target.value) || 0);
                              updateItems((prev) =>
                                prev.map((it) => (it.id === item.id ? { ...it, quantity: q } : it))
                              );
                            }}
                            className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1 text-right font-medium"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            updateItems((prev) => prev.filter((it) => it.id !== item.id))
                          }
                          aria-label={`${item.name} entfernen`}
                          className="p-1.5 rounded-lg text-stone-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
                      <div className="flex items-center gap-2">
                        <select
                          value={item.productionStatus}
                          onChange={(e) =>
                            updateItems((prev) =>
                              prev.map((it) =>
                                it.id === item.id
                                  ? {
                                      ...it,
                                      productionStatus: e.target.value as OrderItem['productionStatus']
                                    }
                                  : it
                              )
                            )
                          }
                          className="rounded border border-stone-300 bg-white px-2 py-0.5"
                        >
                          <option value="new_production">Neuproduktion</option>
                          <option value="in_stock">Vorproduziert / Lager</option>
                          <option value="unknown">Status offen</option>
                        </select>
                        <span>
                          Netto-EP:{' '}
                          <strong>{formatEur(item.unitSellingPriceNetEur.value)}</strong>
                        </span>
                      </div>

                      {item.notes && <span className="text-amber-800">{item.notes}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Fehlende Informationen & Vorläufigkeitsstatus */}
          <div className="bg-[#F0F6FB] border border-[#DCE6F2] rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0B2A5B]">
              {economics.missingData.length === 0 ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#0D9488]" />
                  <span>Alle Basisdaten für eine Kalkulation liegen vor</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-[#0097B2]" />
                  <span>Noch offene Angaben ({economics.missingData.length})</span>
                </>
              )}
            </div>
            {economics.missingData.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-[#4A5A70] space-y-0.5">
                {economics.missingData.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
