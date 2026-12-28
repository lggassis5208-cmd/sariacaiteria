/**
 * Regra da Semana Operacional — Sari Açaiteria
 *
 * Fuso oficial fixo: America/Sao_Paulo (UTC-03:00).
 * A semana operacional SEMPRE começa na Quinta-feira às 00:00:00.000 (-03:00)
 * e termina na Quarta-feira às 23:59:59.999 (-03:00).
 * Todos os filtros semanais do ERP devem consumir este módulo.
 */

export const TIMEZONE_BR = "America/Sao_Paulo";
export const TZ_OFFSET_BR = "-03:00";

export interface OperationalWeekRange {
  start: Date; // Quinta-feira 00:00:00.000 (-03:00)
  end: Date; // Quarta-feira 23:59:59.999 (-03:00)
  label: string; // Ex: "Qui 24/12 – Qua 30/12"
  shortLabel: string; // Ex: "24/12 – 30/12"
  isoStart: string; // YYYY-MM-DD (em America/Sao_Paulo)
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Extrai ano, mês (1..12), dia (1..31) e dia da semana (0=Dom..6=Sab)
 * exatamente no fuso horário America/Sao_Paulo, independente do fuso do servidor.
 */
export function getSaoPauloDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  weekday: number;
} {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE_BR,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });
  const parts = fmt.formatToParts(date);
  const year = Number(parts.find((p) => p.type === "year")?.value ?? 2026);
  const month = Number(parts.find((p) => p.type === "month")?.value ?? 1);
  const day = Number(parts.find((p) => p.type === "day")?.value ?? 1);
  const wdStr = parts.find((p) => p.type === "weekday")?.value ?? "Thu";
  const wdMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return { year, month, day, weekday: wdMap[wdStr] ?? 4 };
}

export function buildSaoPauloDate(
  year: number,
  month: number,
  day: number,
  time: "start" | "noon" | "end" = "noon"
): Date {
  // Normaliza transbordamento de dia/mês via UTC calendário puro
  const norm = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const y = norm.getUTCFullYear();
  const m = pad2(norm.getUTCMonth() + 1);
  const d = pad2(norm.getUTCDate());

  const suffix =
    time === "start"
      ? "T00:00:00.000"
      : time === "end"
        ? "T23:59:59.999"
        : "T12:00:00.000";

  return new Date(`${y}-${m}-${d}${suffix}${TZ_OFFSET_BR}`);
}

export function formatIsoDateLocal(date: Date): string {
  const { year, month, day } = getSaoPauloDateParts(date);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Converte uma string YYYY-MM-DD em Date ao meio-dia de America/Sao_Paulo.
 */
export function parseIsoDateLocal(isoDate?: string | null): Date {
  if (!isoDate) return new Date();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return new Date();
  const [, y, m, d] = match;
  return buildSaoPauloDate(Number(y), Number(m), Number(d), "noon");
}

/**
 * Retorna o intervalo da Semana Operacional (Quinta 00:00:00.000 a Quarta 23:59:59.999
 * em America/Sao_Paulo) que contém `referenceDate`.
 */
export function getOperationalWeekRange(
  referenceDate: Date = new Date()
): OperationalWeekRange {
  const { year, month, day, weekday } = getSaoPauloDateParts(referenceDate);
  // weekday: 0=Dom, 1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex, 6=Sab
  const diffToThursday = (weekday - 4 + 7) % 7;

  const start = buildSaoPauloDate(year, month, day - diffToThursday, "start");
  const end = buildSaoPauloDate(year, month, day - diffToThursday + 6, "end");

  const startParts = getSaoPauloDateParts(start);
  const endParts = getSaoPauloDateParts(end);

  const startStr = `${pad2(startParts.day)}/${pad2(startParts.month)}`;
  const endStr = `${pad2(endParts.day)}/${pad2(endParts.month)}`;

  return {
    start,
    end,
    label: `Qui ${startStr} – Qua ${endStr}`,
    shortLabel: `${startStr} – ${endStr}`,
    isoStart: formatIsoDateLocal(start),
  };
}

/**
 * Desloca uma data de referência em `offsetWeeks` semanas operacionais.
 */
export function shiftOperationalWeek(
  referenceDate: Date,
  offsetWeeks: number
): OperationalWeekRange {
  const current = getOperationalWeekRange(referenceDate);
  const p = getSaoPauloDateParts(current.start);
  const shifted = buildSaoPauloDate(
    p.year,
    p.month,
    p.day + offsetWeeks * 7,
    "noon"
  );
  return getOperationalWeekRange(shifted);
}

/**
 * Retorna as últimas `count` semanas operacionais em ordem cronológica.
 */
export function getLastNOperationalWeeks(
  count: number,
  referenceDate: Date = new Date()
): OperationalWeekRange[] {
  const weeks: OperationalWeekRange[] = [];
  for (let i = count - 1; i >= 0; i--) {
    weeks.push(shiftOperationalWeek(referenceDate, -i));
  }
  return weeks;
}

/**
 * Verifica se `date` pertence à mesma Semana Operacional de `referenceDate`.
 */
export function isDateInOperationalWeek(
  date: Date,
  referenceDate: Date = new Date()
): boolean {
  const { start, end } = getOperationalWeekRange(referenceDate);
  const t = date.getTime();
  return t >= start.getTime() && t <= end.getTime();
}
