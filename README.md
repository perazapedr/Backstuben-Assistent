# Backstuben-Assistent

**KI-gestützte Auftragsplanung, Wirtschaftlichkeitsanalyse und Angebotskalkulation im Bäckerhandwerk**  
Forschungs- und Demonstrationsprototyp im Rahmen des Projekts **KI.Werkstatt** der Universität Siegen.

> **Wichtiger Hinweis:** Alle hinterlegten Rezepturen, Zutatenpreise, Arbeitszeiten und Personalkostensätze sind illustrative fiktive Demodaten. Eine fachliche Validierung der betrieblichen Modellannahmen durch die **Bäckerfachschule Olpe** steht noch aus.

---

## Technologie-Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons, native SVG-Diagramme
- **Validierung & Shared Contracts:** Zod (`src/shared/`)
- **Backend (BFF & Live-Proxy):** Node.js, Express, `ws`, `@google/genai`
- **Tests:** Vitest

---

## Voraussetzungen & Installation

- Node.js >= 20 (getestet mit Node v24.22.2) und npm

```bash
cd "/Users/pedro/Developer/KI.Werkstatt/Backstuben-Assistent"
npm install
```

### Umgebungsvariablen & lokale API-Key-Eingabe

Der Google Gemini API-Key kann auf zwei Wegen ausschließlich lokal hinterlegt werden:

1. **Direkt in der Weboberfläche:** Im Tab **„Betrieb“** (oder per Klick auf das Status-Badge oben rechts) kann der API-Key über ein maskiertes Feld eingegeben und auch wieder gelöscht werden. Er wird ausschließlich lokal in `.env.local` (Dateirechte `0600`, per `.gitignore` ausgeschlossen) gespeichert und verlässt das Gerät nicht an Dritte.
2. **Manuell per `.env`:** Kopiere `.env.example` nach `.env` und trage `GEMINI_API_KEY=...` ein.

| Variable | Pflicht | Beschreibung |
|---|---|---|
| `GEMINI_API_KEY` | Optional (für KI) | Serverseitiger API-Key. Fehlt er, startet die Anwendung im lokalen **Demomodus**. |
| `GEMINI_CHAT_MODEL` | Optional | Standard: `gemini-3.8-flash-lite` (Fallbacks: `gemini-3.8-flash`, `gemini-flash-latest`) |
| `GEMINI_LIVE_MODEL` | Optional | Standard: `gemini-3.8-live` (Fallbacks: `gemini-2.5-flash-native-audio-preview-12-2025`, `gemini-2.5-flash-native-audio-preview-09-2025`) |
| `PORT` | Optional | Lokaler Backend-Port (Standard: `3001`) |

---

## Lokaler Start

```bash
npm run dev
```

- Frontend (Vite Dev Server): `http://localhost:5173`
- Backend & Live-WebSocket-Proxy: `http://127.0.0.1:3001`

Produktions-Build und Start:

```bash
npm run build
npm start
```

---

## KI-Modellkonfiguration & Live-API-Architektur

Die Live-Spracharchitektur orientiert sich am verifizierten Referenzprojekt **`Bäckersimulation Kundengespräch`** (welches unverändert und read-only bleibt):

1. **Sicherheits-Upgrade:** Im Gegensatz zum Referenzprojekt wird `GEMINI_API_KEY` niemals im Browser (`localStorage` oder WebSocket-URL) gespeichert. Das Frontend verbindet sich ausschließlich mit dem lokalen Proxy `/ws/live` sowie den REST-Endpunkten `/api/ai/*`, die den Key serverseitig über den Header `x-goog-api-key` bzw. das `@google/genai`-SDK nutzen.
2. **Bidirektionales Audio-Streaming:** Das Frontend (`src/client/lib/liveAudio.ts`) erfasst Mikrofon-Audio über `AudioWorklet` (Fallback `ScriptProcessorNode`), rechnet auf **16 kHz Int16 PCM LE** herunter und sendet Base64-Chunks an `BidiGenerateContent` (`v1beta`).
3. **Wiedergabe, Echo-Gate & Barge-In:** Eingehende **24 kHz PCM**-Chunks werden über einen progressiven Web-Audio-Player mit Biquad-Filterkette (60 Hz Highpass / 11,4 kHz Lowpass) wiedergegeben. Während der KI-Sprachausgabe (+ 220 ms Cooldown) greift ein Echo-Gate mit RMS-Schwelle für Unterbrechungen (Barge-In).
4. **Zwei unabhängige Modus-Dimensionen:**
   - **Dimension A (Erfassung):** `Freie Eingabe` vs. `KI-Interview`
   - **Dimension B (Didaktik):** `Assistenzmodus` vs. `Lernmodus` (inkl. abgestufter Hilfestellungen Stufe 0–4)

---

## Demomodus

Ohne gesetzten `GEMINI_API_KEY` startet die Anwendung transparent im **Demomodus (lokal)**. Es wird keine aktive KI-Verbindung vorgetäuscht. Vollständig nutzbar bleiben:

- Manuelle und regelbasierte Text-Auftragserfassung (inkl. vorbereiteter Beispielaufträge)
- Editierbarer Produktkatalog und Betriebseinstellungen
- Deterministische Kalkulationsengine und interaktiver Backstuben-Regler
- Personalvarianten-Vergleich und Break-Even-Analyse
- Externer Angebotsentwurf mit Kopierfunktion und Druck-/PDF-Export

---

## Kalkulationslogik & Begriffsabgrenzung

Alle Berechnungen laufen deterministisch in Cent-genauer Arithmetik (`src/shared/calculation/`):

- **Materialkosten:** $\sum (\text{Menge} \times \text{Zutatenbedarf} \times (1 + \text{Ausschuss}) \times \text{Einheitenpreis})$ mit typsicherer Umrechnung (`g` $\leftrightarrow$ `kg`, `ml` $\leftrightarrow$ `l`).
- **Personalkosten:** $\frac{\text{Arbeitszeit in min}}{60} \times \text{Stundensatz}$ plus optionale Aufsichtskosten. Parallele Arbeitsschritte verlängern die *Personenarbeitszeit*, aber nicht additiv die *verstrichene Durchlaufzeit*.
- **Doppelzählungsschutz:** Sind Energiekosten bereits im Gemeinkostenzuschlag enthalten (`overheadIncludesEnergy = true`), werden sie nicht zusätzlich als Energiepauschale addiert.
- **Deckungsbeitrag:** $\text{Nettoerlös} - \text{variable Kosten}$ (Material, Verpackung, direkte Lohnkosten, Lieferung). Ein positiver Deckungsbeitrag ist kein Gesamtgewinn.
- **Kalkuliertes Auftragsergebnis:** $\text{Nettoerlös} - \text{angesetzte Gesamtkosten}$. Fehlen relevante Kosten (oder werden vereinfachte Stundenlöhne ohne Arbeitgeber-Lohnnebenkosten verwendet), wird das Ergebnis als **vorläufig** gekennzeichnet.
- **Gewinnmarge vs. Kostenaufschlag:**
  - $\text{Marge (\%)} = \frac{\text{Ergebnis}}{\text{Nettoerlös}} \times 100$ (nur definiert für $\text{Nettoerlös} > 0$)
  - $\text{Kostenaufschlag (\%)} = \frac{\text{Ergebnis}}{\text{angesetzte Kosten}} \times 100$
- **Ziel-Nettoverkaufspreis:** $\frac{\text{angesetzte Kosten}}{1 - m}$ (für Zielmarge $m < 1$).

---

## Testbefehle

```bash
npm run typecheck
npm test
npm run build
```

---

## Datenschutz, Sicherheit & bekannte Einschränkungen

- **Keine Datenspeicherung / kein Tracking:** Es werden weder Roh-Audio noch personenbezogene Forschungsdaten gespeichert oder an externe Datenbanken übertragen. Die interne Ereignis-Schnittstelle (`src/shared/researchEvents.ts`) arbeitet rein flüchtig im Arbeitsspeicher.
- **Keine automatische DSGVO-Konformitätsbehauptung:** Vor einem realen Einsatz in Ausbildung oder Forschung müssen Auftragsverarbeitung (Google Gemini API), Einwilligungen und institutionelle Freigaben geklärt werden.
- **Einschränkungen des Prototyps:** Keine Warenwirtschaft, kein automatischer E-Mail-Versand, keine rechtlich verbindliche Allergen- oder Vertragsprüfung.
