/**
 * Utilitário de aritmética monetária exata em centavos inteiros.
 * Elimina erros de ponto flutuante (ex.: 0.1 + 0.2 = 0.30000000000000004).
 */

export function toCents(reais: number): number {
  if (!Number.isFinite(reais)) return 0;
  return Math.round((reais + Number.EPSILON) * 100);
}

export function fromCents(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

export function roundMoney(reais: number): number {
  return fromCents(toCents(reais));
}

export function addMoney(...values: number[]): number {
  const totalCents = values.reduce((acc, v) => acc + toCents(v), 0);
  return fromCents(totalCents);
}

export function subMoney(a: number, b: number): number {
  return fromCents(toCents(a) - toCents(b));
}

export function mulMoney(unitValue: number, quantity: number): number {
  return fromCents(Math.round(toCents(unitValue) * quantity));
}

export function percentOfMoney(baseReais: number, percent: number): number {
  if (baseReais <= 0 || percent <= 0) return 0;
  const baseCents = toCents(baseReais);
  return fromCents(Math.round((baseCents * percent) / 100));
}
