"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  getOperationalWeekRange,
  parseIsoDateLocal,
  shiftOperationalWeek,
} from "@/lib/operational-week";
import { Button } from "@/components/ui/button";

export function OperationalWeekPicker() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const semanaParam = searchParams.get("semana");
  const refDate = parseIsoDateLocal(semanaParam);
  const currentWeek = getOperationalWeekRange(refDate);
  const todayWeek = getOperationalWeekRange(new Date());
  const isCurrentWeek = currentWeek.isoStart === todayWeek.isoStart;

  function navigateToWeek(offset: number) {
    const target = shiftOperationalWeek(refDate, offset);
    const params = new URLSearchParams(searchParams.toString());
    if (target.isoStart === todayWeek.isoStart) {
      params.delete("semana");
    } else {
      params.set("semana", target.isoStart);
    }
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function resetToCurrentWeek() {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("semana");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <div className="flex items-center gap-1.5 rounded-xl border border-purple-200/80 bg-purple-50/70 px-2 py-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-purple-900 hover:bg-purple-100"
        onClick={() => navigateToWeek(-1)}
        title="Semana operacional anterior"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      <div className="flex items-center gap-2 px-1.5">
        <CalendarDays className="h-4 w-4 text-purple-700 shrink-0" />
        <div className="leading-tight">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-purple-700">
            Semana Operacional (Fech. Qua)
          </p>
          <p className="text-xs font-bold text-purple-950">
            {currentWeek.label}
          </p>
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-purple-900 hover:bg-purple-100"
        onClick={() => navigateToWeek(1)}
        title="Próxima semana operacional"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>

      {!isCurrentWeek && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 px-2 text-[11px]"
          onClick={resetToCurrentWeek}
        >
          Atual
        </Button>
      )}
    </div>
  );
}
