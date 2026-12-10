import type { PurchaseUnit, Unit } from '../types.js';

/**
 * Kaufmännische Cent-Rundung über skalierte Integer-Operationen.
 * Vermeidet klassische IEEE-754-Gleitkommafehler bei Geldbeträgen.
 */
export function roundCents(eur: number): number {
  if (!Number.isFinite(eur)) return 0;
  return Math.round((eur + Math.sign(eur) * 1e-12) * 100) / 100;
}

export function toCents(eur: number): number {
  if (!Number.isFinite(eur)) return 0;
  return Math.round((eur + Math.sign(eur) * 1e-12) * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function addEur(...amounts: number[]): number {
  const totalCents = amounts.reduce((sum, val) => sum + toCents(val), 0);
  return fromCents(totalCents);
}

export function subtractEur(a: number, b: number): number {
  return fromCents(toCents(a) - toCents(b));
}

export function minutesToHours(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes < 0) {
    throw new Error(`Ungültige Arbeitszeit in Minuten: ${minutes}`);
  }
  return minutes / 60;
}

export function convertUnit(
  quantity: number,
  fromUnit: Unit,
  toUnit: PurchaseUnit
): number {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error(`Ungültige Menge für Einheitenumrechnung: ${quantity}`);
  }
  if (fromUnit === toUnit) return quantity;

  if (fromUnit === 'g' && toUnit === 'kg') return quantity / 1000;
  if (fromUnit === 'kg' && toUnit === 'kg') return quantity;
  if (fromUnit === 'ml' && toUnit === 'l') return quantity / 1000;
  if (fromUnit === 'l' && toUnit === 'l') return quantity;
  if (fromUnit === 'stueck' && toUnit === 'stueck') return quantity;

  throw new Error(
    `Inkompatible Einheitenumrechnung von "${fromUnit}" nach "${toUnit}".`
  );
}

/**
 * Parst deutsche und englische Dezimalzahlen (z. B. "12,50" -> 12.5, "1.250,75" -> 1250.75).
 */
export function parseGermanNumber(raw: string | number): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  let normalized = trimmed.replace(/\s+/g, '');
  if (normalized.includes(',') && normalized.includes('.')) {
    // Tausenderpunkte entfernen, Komma zu Punkt
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (normalized.includes(',')) {
    normalized = normalized.replace(',', '.');
  }

  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatEur(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return '—';
  }
  return `${roundCents(amount).toFixed(2).replace('.', ',')} €`;
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return `${roundCents(value).toFixed(1).replace('.', ',')} %`;
}
