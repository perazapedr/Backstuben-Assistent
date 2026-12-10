import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import { useOrderContext } from '@client/state/OrderContext';

export const ApiKeyCard: React.FC = () => {
  const { health, saveLocalApiKey, deleteLocalApiKey } = useOrderContext();
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      await saveLocalApiKey(apiKeyInput.trim());
      setApiKeyInput('');
      setShowKey(false);
      setStatusMsg({
        type: 'ok',
        text: health?.staticMode
          ? 'API-Key ausschließlich lokal in diesem Browser (localStorage) gespeichert. KI- und Live-Sprachmodus sind jetzt aktiv.'
          : 'API-Key ausschließlich lokal auf diesem Gerät gespeichert (.env.local). KI- und Live-Sprachmodus sind jetzt aktiv.'
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await deleteLocalApiKey();
      setStatusMsg({
        type: 'ok',
        text: 'Lokaler API-Key wurde entfernt. Die Anwendung läuft wieder im lokalen Demomodus.'
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Löschen fehlgeschlagen.'
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0097B2]" />
            <h2 className="text-sm font-semibold text-[#0B2A5B]">
              Lokaler OpenAI API-Key
            </h2>
          </div>
          <p className="text-xs text-stone-600">
            Für KI-gestützten Textdialog und echte Live-Sprache (optional; ohne Key läuft der lokale
            Demomodus).
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
            health?.aiConfigured
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-stone-100 border-stone-300 text-stone-700'
          }`}
        >
          {health?.aiConfigured ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Aktiv ({health.keyHint ?? 'hinterlegt'})</span>
            </>
          ) : (
            <span>Kein Key hinterlegt (Demomodus)</span>
          )}
        </span>
      </div>

      <form onSubmit={handleSave} className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[240px]">
          <input
            type={showKey ? 'text' : 'password'}
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder={
              health?.aiConfigured
                ? 'Neuen OpenAI API-Key eingeben, um den gespeicherten Key zu ersetzen…'
                : 'OpenAI API-Key hier eingeben (z. B. sk-…)'
            }
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-xl border border-[#DCE6F2] bg-[#F5F8FC] pl-3 pr-10 py-2 text-xs font-mono focus:outline-none focus:border-[#0097B2]"
          />
          <button
            type="button"
            onClick={() => setShowKey((s) => !s)}
            aria-label={showKey ? 'API-Key verbergen' : 'API-Key anzeigen'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800 cursor-pointer"
          >
            {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        <button
          type="submit"
          disabled={busy || apiKeyInput.trim().length < 10}
          className="px-4 py-2 rounded-xl bg-[#0B2A5B] hover:bg-[#133A6E] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
        >
          {busy ? 'Speichere…' : 'Lokal speichern'}
        </button>

        {health?.aiConfigured && (
          <button
            type="button"
            disabled={busy}
            onClick={handleDelete}
            className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-300 text-red-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Key lokal löschen</span>
          </button>
        )}
      </form>

      {statusMsg && (
        <div
          className={`px-3 py-2 rounded-xl text-xs border ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="rounded-xl bg-[#F0F6FB] border border-[#DCE6F2] p-3 flex items-start gap-2.5 text-[11px] text-[#4A5A70]">
        <ShieldCheck className="w-4 h-4 text-[#0097B2] shrink-0 mt-0.5" />
        <span>
          {health?.staticMode ? (
            <>
              <strong>Lokale Browser-Speicherung (GitHub Pages):</strong> Der API-Key wird
              ausschließlich lokal im <code>localStorage</code> deines Browsers gespeichert, niemals
              auf einen anderen Server hochgeladen oder mit Dritten geteilt und bei aktiven
              KI-Anfragen direkt von deinem Browser an die OpenAI API gesendet.
            </>
          ) : (
            <>
              <strong>Lokale Speicherung:</strong> Der API-Key wird ausschließlich auf diesem Gerät
              in der nicht-versionierten Datei <code>.env.local</code> (Dateirechte{' '}
              <code>0600</code>) gespeichert (alternativ über <code>OPENAI_API_KEY</code> in{' '}
              <code>.env</code>), verlässt diesen Rechner nicht an Dritte und wird nur bei aktiven
              KI-Anfragen direkt an die OpenAI API verwendet.
            </>
          )}
        </span>
      </div>
    </section>
  );
};
