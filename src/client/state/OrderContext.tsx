import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BROWSER_CHAT_MODELS,
  BROWSER_LIVE_MODELS,
  clearBrowserApiKey,
  extractBrowserOrderPatchFromVoiceTurn,
  getBrowserApiKey,
  maskBrowserApiKey,
  runBrowserStructuredAiChat,
  saveBrowserApiKey
} from '@client/lib/browserOpenAi';
import type { LiveFunctionCall } from '@client/lib/liveAudio';
import {
  DEFAULT_BUSINESS_SETTINGS,
  EXAMPLE_SCENARIOS,
  createEmptyOrderState
} from '@shared/catalog';
import { calculateOrderEconomics } from '@shared/calculation/engine';
import { roundCents } from '@shared/calculation/money';
import { buildCustomerOffer } from '@shared/calculation/offer';
import { evaluateStaffVariants } from '@shared/calculation/variants';
import { applyOrderPatch, parseNaturalLanguageOrderFallback } from '@shared/orderMerge';
import { emitResearchEvent } from '@shared/researchEvents';
import type { OrderExtractionPatch } from '@shared/schemas';
import type {
  BusinessSettings,
  CaptureMode,
  ChatMessage,
  CustomerOffer,
  DidacticMode,
  HelpLevel,
  OrderEconomicsResult,
  OrderInfo,
  OrderItem,
  OrderState,
  PricingMode,
  StaffVariantEvaluation
} from '@shared/types';

export type AppTab = 'start' | 'order' | 'calculation' | 'regler' | 'offer' | 'settings';

export interface BackendHealth {
  ok: boolean;
  aiConfigured: boolean;
  demoMode: boolean;
  staticMode?: boolean;
  keyHint?: string | null;
  chatModels: string[];
  liveModels: string[];
}

interface OrderContextValue {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  health: BackendHealth | null;
  orderState: OrderState;
  settings: BusinessSettings;
  economics: OrderEconomicsResult;
  variantEvaluations: StaffVariantEvaluation[];
  activeVariant: StaffVariantEvaluation | null;
  customerOffer: CustomerOffer;
  isAiLoading: boolean;
  isExtractingVoice: boolean;
  aiError: string | null;
  setAiError: (err: string | null) => void;
  setCaptureMode: (mode: CaptureMode) => void;
  setDidacticMode: (mode: DidacticMode) => void;
  setHelpLevel: (level: HelpLevel) => void;
  startNewOrder: (mode?: CaptureMode) => void;
  loadExampleScenario: (scenarioId: string) => void;
  updateOrderInfo: (updater: (prev: OrderInfo) => OrderInfo) => void;
  updateItems: (updater: (prev: OrderItem[]) => OrderItem[]) => void;
  setActiveVariantId: (variantId: string) => void;
  setPricingParams: (patch: {
    pricingMode?: PricingMode;
    manualNetTotalEur?: number | null;
    targetMarginPercent?: number;
    additionalFixedCostsEur?: number;
    includeOverhead?: boolean;
    includeEnergyCost?: boolean;
    materialCostScaleFactor?: number;
    staffTimeScaleFactor?: number;
    staffRateOverrideEur?: number | null;
  }) => void;
  resolveConflict: (conflictId: string, chosenOption: string) => void;
  updateOfferOverrides: (patch: Partial<OrderState['offerDraftOverrides']>) => void;
  commitBusinessSettings: (nextSettings: BusinessSettings) => void;
  resetBusinessSettingsToDemo: () => void;
  appendMessage: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => void;
  sendTextInput: (text: string) => Promise<void>;
  applyTranscriptTurnToOrder: (userText: string, assistantText?: string) => Promise<void>;
  executeLiveToolCalls: (
    calls: LiveFunctionCall[]
  ) => Array<{ id: string; name: string; response: Record<string, unknown> }>;
  addCatalogProductToOrder: (productId: string) => void;
  refreshHealth: () => Promise<void>;
  saveLocalApiKey: (apiKey: string) => Promise<void>;
  deleteLocalApiKey: () => Promise<void>;
  pendingAutoGenerateOffer: boolean;
  clearPendingAutoGenerateOffer: () => void;
  applySimulatorToOrder: (params: {
    orderItemId?: string | null;
    productLabel: string;
    presetId: string;
    quantity: number;
    netUnitPriceEur: number;
    wastePercent: number;
    skillProfileId: string;
    hourlyRateEur: number;
  }) => void;
  buildContextForServer: () => {
    orderSummary: string;
    catalogSummary: string;
    calculationSummary: string;
    missingFields: string[];
  };
}

const OrderContext = createContext<OrderContextValue | null>(null);

const SETTINGS_STORAGE_KEY = 'backstuben_assistent_settings_v2';

function loadSavedSettings(): BusinessSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_BUSINESS_SETTINGS;
    const parsed = JSON.parse(raw) as BusinessSettings;
    if (Array.isArray(parsed.products) && Array.isArray(parsed.ingredients)) {
      return parsed;
    }
  } catch {
    // Fallback auf Demodaten
  }
  return DEFAULT_BUSINESS_SETTINGS;
}

export const OrderProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<AppTab>('start');
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [settings, setSettings] = useState<BusinessSettings>(loadSavedSettings);
  const [orderState, setOrderState] = useState<OrderState>(createEmptyOrderState);
  const latestOrderRef = useRef<OrderState>(orderState);
  latestOrderRef.current = orderState;
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [isExtractingVoice, setIsExtractingVoice] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [pendingAutoGenerateOffer, setPendingAutoGenerateOffer] = useState(false);

  const clearPendingAutoGenerateOffer = useCallback(() => {
    setPendingAutoGenerateOffer(false);
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const r = await fetch('/api/health');
      const contentType = r.headers.get('content-type') || '';
      if (!r.ok || !contentType.includes('application/json')) {
        throw new Error('Kein Backend-Server aktiv');
      }
      const data = (await r.json()) as BackendHealth;
      setHealth({ ...data, staticMode: false });
    } catch {
      const browserKey = getBrowserApiKey();
      setHealth({
        ok: true,
        aiConfigured: Boolean(browserKey),
        demoMode: !browserKey,
        staticMode: true,
        keyHint: maskBrowserApiKey(browserKey),
        chatModels: BROWSER_CHAT_MODELS,
        liveModels: BROWSER_LIVE_MODELS
      });
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  const saveLocalApiKey = useCallback(
    async (apiKey: string) => {
      if (health?.staticMode) {
        const { maskedHint } = saveBrowserApiKey(apiKey);
        setHealth({
          ok: true,
          aiConfigured: true,
          demoMode: false,
          staticMode: true,
          keyHint: maskedHint,
          chatModels: BROWSER_CHAT_MODELS,
          liveModels: BROWSER_LIVE_MODELS
        });
        return;
      }

      const res = await fetch('/api/config/api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'API-Key konnte nicht gespeichert werden.');
      }
      setHealth((prev) => ({
        ok: true,
        aiConfigured: Boolean(data.aiConfigured),
        demoMode: Boolean(data.demoMode),
        staticMode: false,
        keyHint: data.keyHint ?? null,
        chatModels: prev?.chatModels ?? [],
        liveModels: prev?.liveModels ?? []
      }));
    },
    [health?.staticMode]
  );

  const deleteLocalApiKey = useCallback(async () => {
    if (health?.staticMode) {
      clearBrowserApiKey();
      setHealth({
        ok: true,
        aiConfigured: false,
        demoMode: true,
        staticMode: true,
        keyHint: null,
        chatModels: BROWSER_CHAT_MODELS,
        liveModels: BROWSER_LIVE_MODELS
      });
      return;
    }

    const res = await fetch('/api/config/api-key', {
      method: 'DELETE'
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'API-Key konnte nicht gelöscht werden.');
    }
    setHealth((prev) => ({
      ok: true,
      aiConfigured: Boolean(data.aiConfigured),
      demoMode: Boolean(data.demoMode),
      staticMode: false,
      keyHint: data.keyHint ?? null,
      chatModels: prev?.chatModels ?? [],
      liveModels: prev?.liveModels ?? []
    }));
  }, [health?.staticMode]);

  // Deterministische Auswertung abgeleitet aus zentralem Auftragszustand (ohne redundante Speicherung)
  const baseBreakdownCalc = useMemo(
    () => calculateOrderEconomics(orderState, settings, null),
    [orderState, settings]
  );

  const variantEvaluations = useMemo(
    () =>
      evaluateStaffVariants(
        orderState,
        settings,
        baseBreakdownCalc.materialCostEur,
        baseBreakdownCalc.packagingCostEur,
        baseBreakdownCalc.deliveryCostEur,
        baseBreakdownCalc.netRevenueEur
      ),
    [
      orderState,
      settings,
      baseBreakdownCalc.materialCostEur,
      baseBreakdownCalc.packagingCostEur,
      baseBreakdownCalc.deliveryCostEur,
      baseBreakdownCalc.netRevenueEur
    ]
  );

  const activeVariant = useMemo(
    () =>
      variantEvaluations.find((v) => v.variantId === orderState.activeVariantId) ??
      variantEvaluations[0] ??
      null,
    [variantEvaluations, orderState.activeVariantId]
  );

  const economics = useMemo(
    () => calculateOrderEconomics(orderState, settings, activeVariant),
    [orderState, settings, activeVariant]
  );

  const customerOffer = useMemo(
    () => buildCustomerOffer(orderState, settings, economics),
    [orderState, settings, economics]
  );

  const setCaptureMode = useCallback((mode: CaptureMode) => {
    setOrderState((prev) => {
      if (prev.captureMode === mode) return prev;
      emitResearchEvent({
        type: 'mode_changed',
        captureMode: mode,
        didacticMode: prev.didacticMode
      });
      const introMsg: ChatMessage | null =
        mode === 'interview' && prev.messages.length === 0
          ? {
              id: `msg-${Date.now()}`,
              role: 'assistant',
              text:
                prev.didacticMode === 'learn'
                  ? 'Willkommen im KI-Interview (Lernmodus)! Beschreibe mir kurz die Kundenanfrage – gemeinsam klären wir, welche Angaben für deine Kalkulation noch fehlen.'
                  : 'Willkommen im KI-Interview! Nenne mir einfach, was der Kunde angefragt hat – ich stelle gezielte Rückfragen für Auftrag und Kalkulation.',
              timestamp: Date.now(),
              source: 'text'
            }
          : null;
      return {
        ...prev,
        captureMode: mode,
        messages: introMsg ? [...prev.messages, introMsg] : prev.messages
      };
    });
  }, []);

  const setDidacticMode = useCallback((mode: DidacticMode) => {
    setOrderState((prev) => {
      if (prev.didacticMode === mode) return prev;
      emitResearchEvent({
        type: 'mode_changed',
        captureMode: prev.captureMode,
        didacticMode: mode
      });
      return {
        ...prev,
        didacticMode: mode,
        helpLevel: mode === 'learn' ? prev.helpLevel : 0
      };
    });
  }, []);

  const setHelpLevel = useCallback((level: HelpLevel) => {
    setOrderState((prev) => {
      emitResearchEvent({
        type: 'help_requested',
        didacticMode: prev.didacticMode,
        helpLevel: level
      });
      return { ...prev, helpLevel: level };
    });
  }, []);

  const startNewOrder = useCallback((mode: CaptureMode = 'free') => {
    const empty = createEmptyOrderState();
    empty.captureMode = mode;
    if (mode === 'interview') {
      empty.messages = [
        {
          id: `msg-${Date.now()}`,
          role: 'assistant',
          text: 'Hallo! Ich bin dein Auftragsassistent. Welche Produkte und Mengen hat der Kunde angefragt?',
          timestamp: Date.now(),
          source: 'text'
        }
      ];
    }
    setOrderState(empty);
    setAiError(null);
    setActiveTab('order');
  }, []);

  const loadExampleScenario = useCallback((scenarioId: string) => {
    const found =
      EXAMPLE_SCENARIOS.find((s) => s.id === scenarioId) ?? EXAMPLE_SCENARIOS[0];
    setOrderState(found.createOrder());
    setAiError(null);
    setActiveTab('order');
  }, []);

  const updateOrderInfo = useCallback((updater: (prev: OrderInfo) => OrderInfo) => {
    setOrderState((prev) => ({
      ...prev,
      orderInfo: updater(prev.orderInfo)
    }));
  }, []);

  const updateItems = useCallback((updater: (prev: OrderItem[]) => OrderItem[]) => {
    setOrderState((prev) => {
      emitResearchEvent({ type: 'solution_revised' });
      return {
        ...prev,
        items: updater(prev.items)
      };
    });
  }, []);

  const setActiveVariantId = useCallback((variantId: string) => {
    emitResearchEvent({ type: 'variant_selected', detail: { variantId } });
    setOrderState((prev) => ({
      ...prev,
      activeVariantId: variantId,
      staffRateOverrideEur: null
    }));
  }, []);

  const setPricingParams = useCallback(
    (patch: {
      pricingMode?: PricingMode;
      manualNetTotalEur?: number | null;
      targetMarginPercent?: number;
      additionalFixedCostsEur?: number;
      includeOverhead?: boolean;
      includeEnergyCost?: boolean;
      materialCostScaleFactor?: number;
      staffTimeScaleFactor?: number;
      staffRateOverrideEur?: number | null;
    }) => {
      emitResearchEvent({ type: 'assumption_changed' });
      setOrderState((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const resolveConflict = useCallback((conflictId: string, chosenOption: string) => {
    setOrderState((prev) => {
      const nextInfo = { ...prev.orderInfo };
      const target = prev.conflicts.find((c) => c.id === conflictId);
      if (target?.field === 'fulfillment') {
        if (chosenOption.includes('Selbstabholung')) {
          nextInfo.fulfillment = { value: 'pickup', source: 'user' };
          nextInfo.deliveryCostEur = { value: 0, source: 'user' };
        } else {
          nextInfo.fulfillment = { value: 'delivery', source: 'user' };
        }
      }
      return {
        ...prev,
        orderInfo: nextInfo,
        conflicts: prev.conflicts.map((c) =>
          c.id === conflictId ? { ...c, resolved: true } : c
        )
      };
    });
  }, []);

  const updateOfferOverrides = useCallback(
    (patch: Partial<OrderState['offerDraftOverrides']>) => {
      setOrderState((prev) => ({
        ...prev,
        offerDraftOverrides: { ...prev.offerDraftOverrides, ...patch }
      }));
    },
    []
  );

  const commitBusinessSettings = useCallback((nextSettings: BusinessSettings) => {
    setSettings(nextSettings);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
    } catch {
      // Speicher voll ignorieren
    }
  }, []);

  const resetBusinessSettingsToDemo = useCallback(() => {
    setSettings(DEFAULT_BUSINESS_SETTINGS);
    try {
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
    } catch {
      // Ignorieren
    }
  }, []);

  const appendMessage = useCallback(
    (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => {
      setOrderState((prev) => ({
        ...prev,
        messages: [
          ...prev.messages,
          {
            ...msg,
            id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: Date.now()
          }
        ]
      }));
    },
    []
  );

  const buildContextForServer = useCallback(() => {
    const current = latestOrderRef.current;
    const itemsText =
      current.items.length > 0
        ? current.items
            .map(
              (it) =>
                `- ${it.quantity}x ${it.name} (productId=${it.productId ?? 'none'})${it.variant ? ` (${it.variant})` : ''} [Status: ${it.productionStatus}, Netto-VK: ${it.unitSellingPriceNetEur.value ?? '?'} €]`
            )
            .join('\n')
        : 'Noch keine Positionen.';

    const orderSummary = [
      `Auftrag: ${current.orderInfo.orderId} (${current.orderInfo.title})`,
      `Kunde: ${current.orderInfo.customerName.value ?? 'unbekannt'}`,
      `Termin: ${current.orderInfo.dueDate.value ?? 'unbekannt'} ${current.orderInfo.dueTime.value ?? ''}`,
      `Übergabe: ${current.orderInfo.fulfillment.value ?? 'unbekannt'} (Lieferkosten: ${current.orderInfo.deliveryCostEur.value ?? 'unbekannt'} €)`,
      itemsText
    ].join('\n');

    const catalogSummary = [
      'Produkte: ' +
        settings.products
          .map((p) => `${p.id}="${p.name}" (VK ${p.defaultSellingPriceNetEur ?? '?'} €)`)
          .join(', '),
      'Zutaten: ' +
        settings.ingredients
          .map((i) => `${i.name} ${i.pricePerUnitEur} €/${i.unit}`)
          .join(', '),
      'Personal: ' +
        settings.staffRoles
          .map((r) => `${r.name} ${r.hourlyCostRateEur} €/h`)
          .join(', ')
    ].join('\n');

    const calculationSummary = [
      `Netto-Erlös: ${economics.netRevenueEur ?? 'unbekannt'} €`,
      `Material: ${economics.materialCostEur ?? 'unbekannt'} €`,
      `Personal (${activeVariant?.name ?? 'offen'}): ${economics.totalStaffCostEur ?? 'unbekannt'} €`,
      `Gesamtkosten: ${economics.totalCostsEur ?? 'unbekannt'} €`,
      `Ergebnis: ${economics.calculatedResultEur ?? 'unbekannt'} € (${economics.isProvisional ? 'vorläufig' : 'vollständig'})`
    ].join(' | ');

    const orderedMissing: string[] = [];
    if (current.items.length === 0) orderedMissing.push('Produkte und genaue Mengen');
    if (!current.orderInfo.customerName.value) orderedMissing.push('Kundenname / Firma');
    if (!current.orderInfo.dueDate.value) orderedMissing.push('Datum / Fertigstellungstag');
    if (!current.orderInfo.dueTime.value) orderedMissing.push('Gewünschte Uhrzeit');
    if (!current.orderInfo.fulfillment.value) orderedMissing.push('Abholung oder Lieferung');
    if (
      current.orderInfo.fulfillment.value === 'delivery' &&
      current.orderInfo.deliveryCostEur.value === null
    ) {
      orderedMissing.push('Lieferkosten in Euro');
    }
    for (const m of economics.missingData) {
      if (!orderedMissing.includes(m)) {
        orderedMissing.push(m);
      }
    }

    return {
      orderSummary,
      catalogSummary,
      calculationSummary,
      missingFields: orderedMissing
    };
  }, [settings, economics, activeVariant]);

  const addCatalogProductToOrder = useCallback(
    (productId: string) => {
      const prod = settings.products.find((p) => p.id === productId);
      if (!prod) return;
      const defaultIncrement = prod.category === 'Extras' ? 1 : 5;

      setOrderState((prev) => {
        const idx = prev.items.findIndex((it) => it.productId === prod.id);
        if (idx >= 0) {
          const nextItems = prev.items.map((it, i) =>
            i === idx ? { ...it, quantity: it.quantity + defaultIncrement } : it
          );
          return { ...prev, items: nextItems };
        }
        const initialQty = prod.category === 'Extras' ? 1 : prod.category === 'Brot' ? 2 : 10;
        const newItem: OrderItem = {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: prod.id,
          name: prod.name,
          quantity: initialQty,
          unit: 'stueck',
          productionStatus: prod.inStock ? 'in_stock' : 'new_production',
          unitSellingPriceNetEur:
            prod.defaultSellingPriceNetEur !== null
              ? { value: prod.defaultSellingPriceNetEur, source: 'catalog' }
              : { value: null, source: 'unknown' },
          wastePercent: 3,
          packagingCostPerUnitEur: { value: prod.packagingCostPerUnitEur, source: 'catalog' }
        };
        return { ...prev, items: [...prev.items, newItem] };
      });
    },
    [settings.products]
  );

  const applyTranscriptTurnToOrder = useCallback(
    async (userText: string, assistantText = '') => {
      const cleanUser = userText.trim();
      const cleanAssistant = assistantText.trim();
      if (!cleanUser && !cleanAssistant) return;

      if (!health?.aiConfigured) {
        setOrderState((prev) => {
          const patch = parseNaturalLanguageOrderFallback(cleanUser, prev, settings);
          if (patch.itemOperations.length === 0 && !patch.orderInfoPatch) {
            return prev;
          }
          return applyOrderPatch(prev, patch, settings);
        });
        return;
      }

      setIsExtractingVoice(true);
      try {
        const ctx = buildContextForServer();
        let extractedPatch: OrderExtractionPatch | undefined;
        if (health?.staticMode) {
          const directRes = await extractBrowserOrderPatchFromVoiceTurn({
            userTranscript: cleanUser,
            assistantTranscript: cleanAssistant,
            orderSummary: ctx.orderSummary,
            catalogSummary: ctx.catalogSummary
          });
          extractedPatch = directRes.patch;
        } else {
          const res = await fetch('/api/ai/extract', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userTranscript: cleanUser,
              assistantTranscript: cleanAssistant,
              orderSummary: ctx.orderSummary,
              catalogSummary: ctx.catalogSummary
            })
          });
          if (!res.ok) {
            throw new Error('Transkript-Extraktion fehlgeschlagen');
          }
          const data = (await res.json()) as { patch?: OrderExtractionPatch };
          extractedPatch = data.patch;
        }
        if (extractedPatch) {
          const patch = extractedPatch;
          setOrderState((prev) => applyOrderPatch(prev, patch, settings));
        }
      } catch {
        // Fallback auf lokalen Parser
        setOrderState((prev) => {
          const patch = parseNaturalLanguageOrderFallback(cleanUser, prev, settings);
          if (patch.itemOperations.length === 0 && !patch.orderInfoPatch) {
            return prev;
          }
          return applyOrderPatch(prev, patch, settings);
        });
      } finally {
        setIsExtractingVoice(false);
      }
    },
    [health?.aiConfigured, health?.staticMode, settings, buildContextForServer]
  );

  const executeLiveToolCalls = useCallback(
    (calls: LiveFunctionCall[]) => {
      let workingState = latestOrderRef.current;

      const buildSnapshot = (st: OrderState) => ({
        orderId: st.orderInfo.orderId,
        customerName: st.orderInfo.customerName.value,
        dueDate: st.orderInfo.dueDate.value,
        dueTime: st.orderInfo.dueTime.value,
        fulfillment: st.orderInfo.fulfillment.value,
        deliveryCostEur: st.orderInfo.deliveryCostEur.value,
        specialRequirements: st.orderInfo.specialRequirements,
        items: st.items.map((it) => ({
          productId: it.productId,
          name: it.name,
          quantity: it.quantity,
          netUnitPriceEur: it.unitSellingPriceNetEur.value
        }))
      });

      const responses = calls.map((call) => {
        const args = call.args ?? {};
        if (call.name === 'get_current_order') {
          return {
            id: call.id,
            name: call.name,
            response: { ok: true, order: buildSnapshot(workingState) }
          };
        }

        if (call.name === 'set_order_item') {
          const qty = Number(args.quantity);
          const targetName = String(args.targetName || '').trim();
          const productId = args.productId ? String(args.productId) : null;
          if (!targetName || !Number.isFinite(qty)) {
            return {
              id: call.id,
              name: call.name,
              response: { ok: false, error: 'Ungültige Produktangabe oder fehlende Menge.' }
            };
          }
          workingState = applyOrderPatch(
            workingState,
            {
              itemOperations: [
                {
                  action: 'set',
                  targetName,
                  productId,
                  quantity: qty,
                  variant: args.variant ? String(args.variant) : undefined,
                  notes: args.notes ? String(args.notes) : undefined
                }
              ],
              ambiguities: [],
              missingInfo: [],
              conflicts: [],
              unconfirmedSuggestions: [],
              assistantReply: 'OK'
            },
            settings
          );
          return {
            id: call.id,
            name: call.name,
            response: { ok: true, order: buildSnapshot(workingState) }
          };
        }

        if (call.name === 'remove_order_item') {
          const targetName = String(args.targetName || '').trim();
          const productId = args.productId ? String(args.productId) : null;
          workingState = applyOrderPatch(
            workingState,
            {
              itemOperations: [
                {
                  action: 'remove',
                  targetName: targetName || productId || '',
                  productId
                }
              ],
              ambiguities: [],
              missingInfo: [],
              conflicts: [],
              unconfirmedSuggestions: [],
              assistantReply: 'OK'
            },
            settings
          );
          return {
            id: call.id,
            name: call.name,
            response: { ok: true, order: buildSnapshot(workingState) }
          };
        }

        if (call.name === 'update_order_info') {
          const fulfillmentRaw = args.fulfillment ? String(args.fulfillment) : undefined;
          const fulfillment =
            fulfillmentRaw === 'pickup' || fulfillmentRaw === 'delivery'
              ? fulfillmentRaw
              : undefined;
          const addReq = args.addRequirement ? [String(args.addRequirement)] : undefined;
          workingState = applyOrderPatch(
            workingState,
            {
              orderInfoPatch: {
                customerName: args.customerName ? String(args.customerName) : undefined,
                dueDate: args.dueDate ? String(args.dueDate) : undefined,
                dueTime: args.dueTime ? String(args.dueTime) : undefined,
                fulfillment,
                deliveryCostEur:
                  args.deliveryCostEur !== undefined ? Number(args.deliveryCostEur) : undefined,
                specialRequirements: addReq
              },
              itemOperations: [],
              ambiguities: [],
              missingInfo: [],
              conflicts: [],
              unconfirmedSuggestions: [],
              assistantReply: 'OK'
            },
            settings
          );
          return {
            id: call.id,
            name: call.name,
            response: { ok: true, order: buildSnapshot(workingState) }
          };
        }

        return {
          id: call.id,
          name: call.name,
          response: { ok: false, error: `Unbekanntes Werkzeug: ${call.name}` }
        };
      });

      if (workingState !== latestOrderRef.current) {
        latestOrderRef.current = workingState;
        setOrderState(workingState);
      }

      return responses;
    },
    [settings]
  );

  const sendTextInput = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setAiError(null);

      // Nutzerbeitrag sofort speichern
      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}-u`,
        role: 'user',
        text: trimmed,
        timestamp: Date.now(),
        source: 'text'
      };
      setOrderState((prev) => ({
        ...prev,
        messages: [...prev.messages, userMsg]
      }));

      // Wenn kein Server-API-Key aktiv -> deterministischer lokaler Parser (Demomodus)
      if (!health?.aiConfigured) {
        setOrderState((prev) => {
          const patch = parseNaturalLanguageOrderFallback(trimmed, prev, settings);
          const merged = applyOrderPatch(prev, patch, settings);
          const replyMsg: ChatMessage = {
            id: `msg-${Date.now()}-d`,
            role: 'assistant',
            text: `[Demomodus ohne Live-KI] ${patch.assistantReply}`,
            timestamp: Date.now(),
            source: 'text',
            helpLevel: prev.didacticMode === 'learn' ? prev.helpLevel : undefined
          };
          return {
            ...merged,
            messages: [...merged.messages, replyMsg]
          };
        });
        return;
      }

      setIsAiLoading(true);
      try {
        const ctx = buildContextForServer();
        let patch: OrderExtractionPatch;
        if (health?.staticMode) {
          const directRes = await runBrowserStructuredAiChat({
            message: trimmed,
            history: orderState.messages.slice(-8).map((m) => ({
              role: m.role,
              text: m.text
            })),
            captureMode: orderState.captureMode,
            didacticMode: orderState.didacticMode,
            helpLevel: orderState.helpLevel,
            ...ctx
          });
          patch = directRes.patch;
        } else {
          const res = await fetch('/api/ai/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: trimmed,
              history: orderState.messages.slice(-8).map((m) => ({
                role: m.role,
                text: m.text
              })),
              captureMode: orderState.captureMode,
              didacticMode: orderState.didacticMode,
              helpLevel: orderState.helpLevel,
              ...ctx
            })
          });

          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'KI-Anfrage fehlgeschlagen.');
          }
          patch = data.patch as OrderExtractionPatch;
        }
        setOrderState((prev) => {
          const merged = applyOrderPatch(prev, patch, settings);
          const replyMsg: ChatMessage = {
            id: `msg-${Date.now()}-a`,
            role: 'assistant',
            text: patch.assistantReply,
            timestamp: Date.now(),
            source: 'text',
            helpLevel: prev.didacticMode === 'learn' ? prev.helpLevel : undefined
          };
          return {
            ...merged,
            messages: [...merged.messages, replyMsg]
          };
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Fehler bei der KI-Verarbeitung.';
        setAiError(`${msg} Nutze lokale Erkennung als Fallback.`);
        // Fallback auf lokalen Parser, damit der Arbeitsfluss nicht blockiert
        setOrderState((prev) => {
          const patch = parseNaturalLanguageOrderFallback(trimmed, prev, settings);
          const merged = applyOrderPatch(prev, patch, settings);
          const replyMsg: ChatMessage = {
            id: `msg-${Date.now()}-fb`,
            role: 'assistant',
            text: `[Lokaler Fallback] ${patch.assistantReply}`,
            timestamp: Date.now(),
            source: 'text'
          };
          return {
            ...merged,
            messages: [...merged.messages, replyMsg]
          };
        });
      } finally {
        setIsAiLoading(false);
      }
    },
    [health, settings, orderState, buildContextForServer]
  );

  const applySimulatorToOrder = useCallback(
    (params: {
      orderItemId?: string | null;
      productLabel: string;
      presetId: string;
      quantity: number;
      netUnitPriceEur: number;
      wastePercent: number;
      skillProfileId: string;
      hourlyRateEur: number;
    }) => {
      const presetToProductId: Record<string, string> = {
        weizenbroetchen: 'normales_broetchen',
        buttercroissant: 'buttercroissant',
        roggenmischbrot: 'brot',
        dinkelvollkorn: 'brot'
      };
      const mappedProductId = presetToProductId[params.presetId] ?? null;
      const catalogProduct = mappedProductId
        ? settings.products.find((p) => p.id === mappedProductId) ?? null
        : null;

      const mappedVariantId =
        params.skillProfileId === 'meister' ? 'variant_meister' : 'variant_azubi';

      const qty = Math.max(1, Math.round(params.quantity));
      const netPrice = roundCents(params.netUnitPriceEur);
      const waste = Math.max(0, params.wastePercent);

      setOrderState((prev) => {
        const existingIdx = params.orderItemId
          ? prev.items.findIndex((it) => it.id === params.orderItemId)
          : -1;

        if (existingIdx >= 0) {
          const updatedItems = prev.items.map((it, idx) =>
            idx === existingIdx
              ? {
                  ...it,
                  quantity: qty,
                  unitSellingPriceNetEur: { value: netPrice, source: 'user' as const },
                  wastePercent: waste
                }
              : it
          );
          const nextFulfillment = prev.orderInfo.fulfillment.value
            ? prev.orderInfo.fulfillment
            : { value: 'pickup' as const, source: 'estimated' as const };
          const nextDeliveryCost =
            nextFulfillment.value === 'pickup'
              ? {
                  value: 0,
                  source: 'estimated' as const,
                  note: 'Selbstabholung (Vorschlag aus Regler)'
                }
              : prev.orderInfo.deliveryCostEur;

          const nextTitle =
            prev.orderInfo.title === 'Neuer Backstuben-Auftrag'
              ? `Angebot: ${updatedItems.map((i) => `${i.quantity}× ${i.name}`).join(', ')}`
              : prev.orderInfo.title;

          return {
            ...prev,
            orderInfo: {
              ...prev.orderInfo,
              title: nextTitle,
              fulfillment: nextFulfillment,
              deliveryCostEur: nextDeliveryCost
            },
            items: updatedItems,
            activeVariantId: mappedVariantId,
            staffRateOverrideEur: params.hourlyRateEur,
            pricingMode: 'item_prices',
            offerDraftOverrides: {
              ...prev.offerDraftOverrides,
              introText: undefined,
              closingText: undefined
            }
          };
        }

        const newItem: OrderItem = {
          id: `item-sim-${Date.now()}`,
          productId: catalogProduct?.id ?? null,
          name: params.productLabel,
          quantity: qty,
          unit: 'stueck',
          productionStatus: 'new_production',
          unitSellingPriceNetEur: { value: netPrice, source: 'user' },
          wastePercent: waste,
          packagingCostPerUnitEur: catalogProduct
            ? { value: catalogProduct.packagingCostPerUnitEur, source: 'catalog' }
            : { value: 0.05, source: 'estimated' }
        };

        const base = prev.items.length > 0 ? prev : createEmptyOrderState();
        const nextFulfillment = base.orderInfo.fulfillment.value
          ? base.orderInfo.fulfillment
          : { value: 'pickup' as const, source: 'estimated' as const };
        const nextDeliveryCost =
          nextFulfillment.value === 'pickup'
            ? {
                value: 0,
                source: 'estimated' as const,
                note: 'Selbstabholung (Vorschlag aus Regler)'
              }
            : base.orderInfo.deliveryCostEur;

        return {
          ...base,
          orderInfo: {
            ...base.orderInfo,
            title: `Angebot: ${newItem.quantity}× ${params.productLabel}`,
            fulfillment: nextFulfillment,
            deliveryCostEur: nextDeliveryCost
          },
          items: [newItem],
          activeVariantId: mappedVariantId,
          staffRateOverrideEur: params.hourlyRateEur,
          pricingMode: 'item_prices',
          offerDraftOverrides: {
            ...base.offerDraftOverrides,
            introText: undefined,
            closingText: undefined
          }
        };
      });

      setPendingAutoGenerateOffer(true);
      setActiveTab('offer');
    },
    [settings.products]
  );

  const value: OrderContextValue = {
    activeTab,
    setActiveTab,
    health,
    orderState,
    settings,
    economics,
    variantEvaluations,
    activeVariant,
    customerOffer,
    isAiLoading,
    isExtractingVoice,
    aiError,
    setAiError,
    setCaptureMode,
    setDidacticMode,
    setHelpLevel,
    startNewOrder,
    loadExampleScenario,
    updateOrderInfo,
    updateItems,
    setActiveVariantId,
    setPricingParams,
    resolveConflict,
    updateOfferOverrides,
    commitBusinessSettings,
    resetBusinessSettingsToDemo,
    appendMessage,
    sendTextInput,
    applyTranscriptTurnToOrder,
    executeLiveToolCalls,
    addCatalogProductToOrder,
    refreshHealth,
    saveLocalApiKey,
    deleteLocalApiKey,
    pendingAutoGenerateOffer,
    clearPendingAutoGenerateOffer,
    applySimulatorToOrder,
    buildContextForServer
  };

  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>;
};

export function useOrderContext(): OrderContextValue {
  const ctx = useContext(OrderContext);
  if (!ctx) {
    throw new Error('useOrderContext muss innerhalb von OrderProvider verwendet werden.');
  }
  return ctx;
}
