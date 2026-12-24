"use client";

import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  getReportPeriodRange,
  REPORT_PERIOD_OPTIONS,
  type ReportPeriodType,
  shiftReportPeriod,
} from "@/lib/report-periods";
import { parseIsoDateLocal } from "@/lib/operational-week";
import { Button } from "@/components/ui/button";

export function PeriodFilterBar({
  currentType,
  currentRefIso,
  currentLabel,
}: {
  currentType: ReportPeriodType;
  currentRefIso: string;
  currentLabel: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const refDate = parseIsoDateLocal(currentRefIso);
  const todayRange = getReportPeriodRange(currentType, new Date());
  const isCurrent = currentRefIso === todayRange.isoRef;

  function updateParams(nextType: ReportPeriodType, nextRef?: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("semana");
    params.set("periodo", nextType);
    if (nextRef) {
      params.set("ref", nextRef);
    } else {
      params.delete("ref");
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function handleShift(offset: number) {
    const shifted = shiftReportPeriod(currentType, refDate, offset);
    updateParams(currentType, shifted.isoRef);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs">
      {/* 5 Filtros obrigatórios */}
      <div className="flex flex-wrap items-center gap-1.5">
        {REPORT_PERIOD_OPTIONS.map((opt) => {
          const active = opt.value === currentType;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => updateParams(opt.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? "bg-purple-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-purple-50 hover:text-purple-900"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Navegação no período */}
      <div className="flex items-center gap-1.5 rounded-lg border border-purple-200/70 bg-purple-50/60 px-2 py-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-purple-900 hover:bg-purple-100"
          onClick={() => handleShift(-1)}
          title="Período anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <div className="flex items-center gap-1.5 px-1.5 text-xs font-bold text-purple-950">
          <Calendar className="h-3.5 w-3.5 text-purple-700" />
          <span>{currentLabel}</span>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-purple-900 hover:bg-purple-100"
          onClick={() => handleShift(1)}
          title="Próximo período"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>

        {!isCurrent && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 px-2 text-[11px]"
            onClick={() => updateParams(currentType)}
          >
            Atual
          </Button>
        )}
      </div>
    </div>
  );
}
