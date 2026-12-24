/**
 * Regra da Semana Operacional — Sari Açaiteria
 *
 * A semana operacional SEMPRE começa na Quinta-feira às 00:00:00.000
 * e termina na Quarta-feira às 23:59:59.999.
 * Todos os filtros semanais do ERP devem consumir este módulo.
 */

export interface OperationalWeekRange {
  start: Date; // Quinta-feira 00:00:00.000
  end: Date; // Quarta-feira 23:59:59.999
  label: string; // Ex: "Qui 24/12 – Qua 30/12"
  shortLabel: string; // Ex: "24/12 – 30/12"
  isoStart: string; // YYYY-MM-DD (para query params)
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDayMonth(date: Date): string {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;
}

export function formatIsoDateLocal(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Converte uma string YYYY-MM-DD em Date no horário local (meio-dia para evitar drift de timezone).
 */
export function parseIsoDateLocal(isoDate?: string | null): Date {
  if (!isoDate) return new Date();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return new Date();
  const [, y, m, d] = match;
  return new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0, 0);
}

/**
 * Retorna o intervalo da Semana Operacional (Quinta 00:00:00.000 a Quarta 23:59:59.999)
 * que contém `referenceDate`.
 */
export function getOperationalWeekRange(
  referenceDate: Date = new Date()
): OperationalWeekRange {
  const ref = new Date(referenceDate.getTime());
  // getDay(): 0=Dom, 1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex, 6=Sab
  const diffToThursday = (ref.getDay() - 4 + 7) % 7;

  const start = new Date(
    ref.getFullYear(),
    ref.getMonth(),
    ref.getDate() - diffToThursday,
    0,
    0,
    0,
    0
  );

  const end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate() + 6,
    23,
    59,
    59,
    999
  );

  const startStr = formatDayMonth(start);
  const endStr = formatDayMonth(end);

  return {
    start,
    end,
    label: `Qui ${startStr} – Qua ${endStr}`,
    shortLabel: `${startStr} – ${endStr}`,
    isoStart: formatIsoDateLocal(start),
  };
}

/**
 * Desloca uma data de referência em `offsetWeeks` semanas operacionais (positivo ou negativo).
 */
export function shiftOperationalWeek(
  referenceDate: Date,
  offsetWeeks: number
): OperationalWeekRange {
  const current = getOperationalWeekRange(referenceDate);
  const shifted = new Date(
    current.start.getFullYear(),
    current.start.getMonth(),
    current.start.getDate() + offsetWeeks * 7,
    12,
    0,
    0,
    0
  );
  return getOperationalWeekRange(shifted);
}

/**
 * Retorna as últimas `count` semanas operacionais em ordem cronológica (da mais antiga para a atual).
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
