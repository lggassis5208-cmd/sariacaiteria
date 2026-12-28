import {
  buildSaoPauloDate,
  formatIsoDateLocal,
  getOperationalWeekRange,
  getSaoPauloDateParts,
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
  isoRef: string; // YYYY-MM-DD (início do período em America/Sao_Paulo)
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

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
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
 * Resolve o intervalo exato (start 00:00:00.000 até end 23:59:59.999 em America/Sao_Paulo)
 * para qualquer um dos 5 períodos gerenciais obrigatórios.
 * O período SEMANAL delega obrigatoriamente para a regra Quinta -> Quarta.
 */
export function getReportPeriodRange(
  type: ReportPeriodType,
  referenceDate: Date = new Date()
): ReportPeriodRange {
  const { year, month, day } = getSaoPauloDateParts(referenceDate);

  if (type === "SEMANAL") {
    const week = getOperationalWeekRange(referenceDate);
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
    const start = buildSaoPauloDate(year, month, day, "start");
    const end = buildSaoPauloDate(year, month, day, "end");
    const dm = `${pad2(day)}/${pad2(month)}`;
    return {
      type: "DIARIO",
      start,
      end,
      label: `Dia ${dm}/${year}`,
      shortLabel: dm,
      isoRef: formatIsoDateLocal(start),
    };
  }

  if (type === "MENSAL") {
    const lastDay = daysInMonth(year, month);
    const start = buildSaoPauloDate(year, month, 1, "start");
    const end = buildSaoPauloDate(year, month, lastDay, "end");
    return {
      type: "MENSAL",
      start,
      end,
      label: `${MESES_PT[month - 1]}/${year}`,
      shortLabel: `${MESES_PT[month - 1]}/${String(year).slice(-2)}`,
      isoRef: formatIsoDateLocal(start),
    };
  }

  if (type === "TRIMESTRAL") {
    const quarterIndex = Math.floor((month - 1) / 3); // 0..3
    const startMonth = quarterIndex * 3 + 1;
    const endMonth = startMonth + 2;
    const start = buildSaoPauloDate(year, startMonth, 1, "start");
    const end = buildSaoPauloDate(
      year,
      endMonth,
      daysInMonth(year, endMonth),
      "end"
    );
    return {
      type: "TRIMESTRAL",
      start,
      end,
      label: `${quarterIndex + 1}º Trimestre ${year} (${MESES_PT[startMonth - 1]}–${MESES_PT[endMonth - 1]})`,
      shortLabel: `${quarterIndex + 1}T/${String(year).slice(-2)}`,
      isoRef: formatIsoDateLocal(start),
    };
  }

  // SEMESTRAL
  const semesterIndex = month <= 6 ? 0 : 1;
  const startMonth = semesterIndex * 6 + 1;
  const endMonth = startMonth + 5;
  const start = buildSaoPauloDate(year, startMonth, 1, "start");
  const end = buildSaoPauloDate(
    year,
    endMonth,
    daysInMonth(year, endMonth),
    "end"
  );
  return {
    type: "SEMESTRAL",
    start,
    end,
    label: `${semesterIndex + 1}º Semestre ${year} (${MESES_PT[startMonth - 1]}–${MESES_PT[endMonth - 1]})`,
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
  const { year, month, day } = getSaoPauloDateParts(current.start);

  if (type === "DIARIO") {
    return getReportPeriodRange(
      type,
      buildSaoPauloDate(year, month, day + offset, "noon")
    );
  }
  if (type === "MENSAL") {
    return getReportPeriodRange(
      type,
      buildSaoPauloDate(year, month + offset, 15, "noon")
    );
  }
  if (type === "TRIMESTRAL") {
    return getReportPeriodRange(
      type,
      buildSaoPauloDate(year, month + offset * 3, 15, "noon")
    );
  }
  return getReportPeriodRange(
    type,
    buildSaoPauloDate(year, month + offset * 6, 15, "noon")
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

export function buildPeriodBuckets(range: ReportPeriodRange): PeriodBucket[] {
  const startParts = getSaoPauloDateParts(range.start);

  if (range.type === "SEMANAL") {
    const dias = ["Qui", "Sex", "Sáb", "Dom", "Seg", "Ter", "Qua"];
    return dias.map((label, i) => ({
      label,
      start: buildSaoPauloDate(
        startParts.year,
        startParts.month,
        startParts.day + i,
        "start"
      ),
      end: buildSaoPauloDate(
        startParts.year,
        startParts.month,
        startParts.day + i,
        "end"
      ),
    }));
  }

  if (range.type === "DIARIO") {
    const y = startParts.year;
    const m = pad2(startParts.month);
    const d = pad2(startParts.day);
    const faixas = [
      { label: "00h–06h", h0: "00", h1: "05" },
      { label: "06h–12h", h0: "06", h1: "11" },
      { label: "12h–18h", h0: "12", h1: "17" },
      { label: "18h–24h", h0: "18", h1: "23" },
    ];
    return faixas.map((f) => ({
      label: f.label,
      start: new Date(`${y}-${m}-${d}T${f.h0}:00:00.000-03:00`),
      end: new Date(`${y}-${m}-${d}T${f.h1}:59:59.999-03:00`),
    }));
  }

  if (range.type === "MENSAL") {
    const buckets: PeriodBucket[] = [];
    const totalDays = daysInMonth(startParts.year, startParts.month);
    let day = 1;
    let weekNum = 1;
    while (day <= totalDays) {
      const endDay = Math.min(day + 6, totalDays);
      buckets.push({
        label: `Sem ${weekNum} (${pad2(day)}-${pad2(endDay)})`,
        start: buildSaoPauloDate(startParts.year, startParts.month, day, "start"),
        end: buildSaoPauloDate(startParts.year, startParts.month, endDay, "end"),
      });
      day = endDay + 1;
      weekNum++;
    }
    return buckets;
  }

  const monthCount = range.type === "TRIMESTRAL" ? 3 : 6;
  const buckets: PeriodBucket[] = [];
  for (let i = 0; i < monthCount; i++) {
    const start = buildSaoPauloDate(
      startParts.year,
      startParts.month + i,
      1,
      "start"
    );
    const sp = getSaoPauloDateParts(start);
    const end = buildSaoPauloDate(
      sp.year,
      sp.month,
      daysInMonth(sp.year, sp.month),
      "end"
    );
    buckets.push({
      label: `${MESES_PT[sp.month - 1]}/${String(sp.year).slice(-2)}`,
      start,
      end,
    });
  }
  return buckets;
}
