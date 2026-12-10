import type { CaptureMode, DidacticMode, HelpLevel } from './types.js';

export type ResearchEventType =
  | 'mode_changed'
  | 'help_requested'
  | 'assumption_changed'
  | 'variant_selected'
  | 'manual_calculation_checked'
  | 'solution_revised';

export interface ResearchEventPayload {
  type: ResearchEventType;
  timestamp: number;
  captureMode?: CaptureMode;
  didacticMode?: DidacticMode;
  helpLevel?: HelpLevel;
  detail?: Record<string, string | number | boolean>;
}

type ResearchEventListener = (event: ResearchEventPayload) => void;

const listeners = new Set<ResearchEventListener>();

/**
 * Erweiterbare interne Ereignisschnittstelle für spätere Forschungsfunktionen.
 * Standardmäßig findet kein Tracking, keine Persistenz und kein Export personenbezogener Daten statt.
 */
export function emitResearchEvent(
  event: Omit<ResearchEventPayload, 'timestamp'>
): void {
  if (listeners.size === 0) return;
  const fullEvent: ResearchEventPayload = {
    ...event,
    timestamp: Date.now()
  };
  for (const listener of listeners) {
    try {
      listener(fullEvent);
    } catch {
      // Event-Listener dürfen niemals den Anwendungsfluss stören
    }
  }
}

export function subscribeResearchEvents(listener: ResearchEventListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
