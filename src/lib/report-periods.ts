import {
  formatIsoDateLocal,
  getOperationalWeekRange,
  parseIsoDateLocal,
  shiftOperationalWeek,
} from "./operational-week";

export type ReportPeriodType =
  | "DIARIO"
  | "SEMANAL"
  | "MENSAL"
  | "TRIMESTRAL"
  | "SEMESTRAL";

export interface ReportPeriodRange {
  type: ReportPeriodType;
  start: Date;
  end: Date;
  label: string;
  shortLabel: string;
  isoRef: string; // YYYY-MM-DD (início do período)
}

export const REPORT_PERIOD_OPTIONS: Array<{
  value: ReportPeriodType;
  label: string;
}> = [
  { value: "DIARIO", label: "Diário" },
  { value: "SEMANAL", label: "Semanal (Qui–Qua)" },
  { value: "MENSAL", label: "Mensal" },
  { value: "TRIMESTRAL", label: "Trimestral" },
  { value: "SEMESTRAL", label: "Semestral" },
];

export function parseReportPeriodType(value?: string | null): ReportPeriodType {
  if (
    value === "DIARIO" ||
    value === "SEMANAL" ||
    value === "MENSAL" ||
    value === "TRIMESTRAL" ||
    value === "SEMESTRAL"
  ) {
    return value;
  }
  return "SEMANAL";
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function fmtDM(d: Date): string {
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`;
}

const MESES_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

/**
 * Resolve o intervalo exato (start 00:00:00.000 até end 23:59:59.999)
 * para qualquer um dos 5 períodos gerenciais obrigatórios.
 * O período SEMANAL delega obrigatoriamente para a regra Quinta -> Quarta.
 */
export function getReportPeriodRange(
  type: ReportPeriodType,
  referenceDate: Date = new Date()
): ReportPeriodRange {
  const ref = new Date(referenceDate.getTime());
  const year = ref.getFullYear();
  const month = ref.getMonth();

  if (type === "SEMANAL") {
    const week = getOperationalWeekRange(ref);
    return {
      type: "SEMANAL",
      start: week.start,
      end: week.end,
      label: week.label,
      shortLabel: week.shortLabel,
      isoRef: week.isoStart,
    };
  }

  if (type === "DIARIO") {
    const start = new Date(year, month, ref.getDate(), 0, 0, 0, 0);
    const end = new Date(year, month, ref.getDate(), 23, 59, 59, 999);
    const label = `${fmtDM(start)}/${year}`;
    return {
      type: "DIARIO",
      start,
      end,
      label: `Dia ${label}`,
      shortLabel: fmtDM(start),
      isoRef: formatIsoDateLocal(start),
    };
  }

  if (type === "MENSAL") {
    const start = new Date(year, month, 1, 0, 0, 0, 0);
    const end = new Date(year, month + 1, 0, 23, 59, 59, 999);
    return {
      type: "MENSAL",
      start,
      end,
      label: `${MESES_PT[month]}/${year}`,
      shortLabel: `${MESES_PT[month]}/${String(year).slice(-2)}`,
      isoRef: formatIsoDateLocal(start),
    };
  }

  if (type === "TRIMESTRAL") {
    const quarterIndex = Math.floor(month / 3); // 0..3
    const startMonth = quarterIndex * 3;
    const start = new Date(year, startMonth, 1, 0, 0, 0, 0);
    const end = new Date(year, startMonth + 3, 0, 23, 59, 59, 999);
    return {
      type: "TRIMESTRAL",
      start,
      end,
      label: `${quarterIndex + 1}º Trimestre ${year} (${MESES_PT[startMonth]}–${MESES_PT[startMonth + 2]})`,
      shortLabel: `${quarterIndex + 1}T/${String(year).slice(-2)}`,
      isoRef: formatIsoDateLocal(start),
    };
  }

  // SEMESTRAL
  const semesterIndex = month < 6 ? 0 : 1;
  const startMonth = semesterIndex * 6;
  const start = new Date(year, startMonth, 1, 0, 0, 0, 0);
  const end = new Date(year, startMonth + 6, 0, 23, 59, 59, 999);
  return {
    type: "SEMESTRAL",
    start,
    end,
    label: `${semesterIndex + 1}º Semestre ${year} (${MESES_PT[startMonth]}–${MESES_PT[startMonth + 5]})`,
    shortLabel: `${semesterIndex + 1}S/${String(year).slice(-2)}`,
    isoRef: formatIsoDateLocal(start),
  };
}

export function shiftReportPeriod(
  type: ReportPeriodType,
  referenceDate: Date,
  offset: number
): ReportPeriodRange {
  if (type === "SEMANAL") {
    const shifted = shiftOperationalWeek(referenceDate, offset);
    return {
      type: "SEMANAL",
      start: shifted.start,
      end: shifted.end,
      label: shifted.label,
      shortLabel: shifted.shortLabel,
      isoRef: shifted.isoStart,
    };
  }

  const current = getReportPeriodRange(type, referenceDate);
  const y = current.start.getFullYear();
  const m = current.start.getMonth();
  const d = current.start.getDate();

  if (type === "DIARIO") {
    return getReportPeriodRange(type, new Date(y, m, d + offset, 12, 0, 0, 0));
  }
  if (type === "MENSAL") {
    return getReportPeriodRange(type, new Date(y, m + offset, 15, 12, 0, 0, 0));
  }
  if (type === "TRIMESTRAL") {
    return getReportPeriodRange(
      type,
      new Date(y, m + offset * 3, 15, 12, 0, 0, 0)
    );
  }
  return getReportPeriodRange(
    type,
    new Date(y, m + offset * 6, 15, 12, 0, 0, 0)
  );
}

export function resolvePeriodFromSearchParams(params: {
  periodo?: string;
  ref?: string;
  semana?: string;
}): ReportPeriodRange {
  const type = parseReportPeriodType(params.periodo);
  const refStr = params.ref ?? params.semana;
  const refDate = parseIsoDateLocal(refStr);
  return getReportPeriodRange(type, refDate);
}

export interface PeriodBucket {
  label: string;
  start: Date;
  end: Date;
}

/**
 * Gera buckets temporais adequados para os gráficos (Recharts) conforme o período selecionado:
 * - DIARIO: faixas horárias (00-06, 06-12, 12-18, 18-24)
 * - SEMANAL: 7 dias da Semana Operacional (Qui, Sex, Sáb, Dom, Seg, Ter, Qua)
 * - MENSAL: semanas (S1..S5) dentro do mês
 * - TRIMESTRAL: 3 meses do trimestre
 * - SEMESTRAL: 6 meses do semestre
 */
export function buildPeriodBuckets(range: ReportPeriodRange): PeriodBucket[] {
  if (range.type === "SEMANAL") {
    const dias = ["Qui", "Sex", "Sáb", "Dom", "Seg", "Ter", "Qua"];
    return dias.map((label, i) => {
      const start = new Date(
        range.start.getFullYear(),
        range.start.getMonth(),
        range.start.getDate() + i,
        0,
        0,
        0,
        0
      );
      const end = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate(),
        23,
        59,
        59,
        999
      );
      return { label, start, end };
    });
  }

  if (range.type === "DIARIO") {
    const faixas = [
      { label: "00h–06h", h0: 0, h1: 5 },
      { label: "06h–12h", h0: 6, h1: 11 },
      { label: "12h–18h", h0: 12, h1: 17 },
      { label: "18h–24h", h0: 18, h1: 23 },
    ];
    return faixas.map((f) => ({
      label: f.label,
      start: new Date(
        range.start.getFullYear(),
        range.start.getMonth(),
        range.start.getDate(),
        f.h0,
        0,
        0,
        0
      ),
      end: new Date(
        range.start.getFullYear(),
        range.start.getMonth(),
        range.start.getDate(),
        f.h1,
        59,
        59,
        999
      ),
    }));
  }

  if (range.type === "MENSAL") {
    const buckets: PeriodBucket[] = [];
    const totalDays = range.end.getDate();
    let day = 1;
    let weekNum = 1;
    while (day <= totalDays) {
      const endDay = Math.min(day + 6, totalDays);
      buckets.push({
        label: `Sem ${weekNum} (${pad2(day)}-${pad2(endDay)})`,
        start: new Date(
          range.start.getFullYear(),
          range.start.getMonth(),
          day,
          0,
          0,
          0,
          0
        ),
        end: new Date(
          range.start.getFullYear(),
          range.start.getMonth(),
          endDay,
          23,
          59,
          59,
          999
        ),
      });
      day = endDay + 1;
      weekNum++;
    }
    return buckets;
  }

  // TRIMESTRAL (3 meses) ou SEMESTRAL (6 meses)
  const monthCount = range.type === "TRIMESTRAL" ? 3 : 6;
  const buckets: PeriodBucket[] = [];
  for (let i = 0; i < monthCount; i++) {
    const m = range.start.getMonth() + i;
    const start = new Date(range.start.getFullYear(), m, 1, 0, 0, 0, 0);
    const end = new Date(range.start.getFullYear(), m + 1, 0, 23, 59, 59, 999);
    buckets.push({
      label: `${MESES_PT[start.getMonth()]}/${String(start.getFullYear()).slice(-2)}`,
      start,
      end,
    });
  }
  return buckets;
}
