"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { pluralize } from "@/lib/formatters";

export function AlertasReposicaoBar({
  faltaCozinha,
  faltaLoja,
}: {
  faltaCozinha: string[];
  faltaLoja: string[];
}) {
  const [expanded, setExpanded] = useState(false);
  const totalAlertas = faltaCozinha.length + faltaLoja.length;

  if (totalAlertas === 0) return null;

  const partes: string[] = [];
  if (faltaCozinha.length > 0) {
    partes.push(`Cozinha (${faltaCozinha.join(", ")})`);
  }
  if (faltaLoja.length > 0) {
    partes.push(`Loja (${faltaLoja.join(", ")})`);
  }

  return (
    <div className="rounded-lg border border-[#E4E4E7] bg-white text-sm text-[#18181B] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" />
          <p className="truncate text-xs text-[#63636B] sm:whitespace-normal">
            <span className="font-semibold text-[#18181B]">
              {pluralize(totalAlertas, "alerta", "alertas")} de reposição:
            </span>{" "}
            {partes.join(" • ")}
          </p>
          <span className="ml-1 inline-flex shrink-0 items-center text-[#63636B]">
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </span>
        </button>

        <Link
          href="/compras"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#5B21B6] hover:underline"
        >
          Ver compras
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {expanded && (
        <div className="grid gap-4 border-t border-[#E4E4E7] bg-[#F7F7F8]/60 px-4 py-3 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#18181B]">
                Cozinha ({pluralize(faltaCozinha.length, "item", "itens")})
              </span>
              <Link
                href="/compras"
                className="font-medium text-[#5B21B6] hover:underline"
              >
                Repor →
              </Link>
            </div>
            {faltaCozinha.length > 0 ? (
              <p className="mt-1 text-xs text-[#63636B]">
                {faltaCozinha.join(", ")}
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#63636B]">Cozinha em dia.</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#18181B]">
                Loja ({pluralize(faltaLoja.length, "item", "itens")})
              </span>
              <Link
                href="/estoque?aba=loja"
                className="font-medium text-[#5B21B6] hover:underline"
              >
                Ver Loja →
              </Link>
            </div>
            {faltaLoja.length > 0 ? (
              <p className="mt-1 text-xs text-[#63636B]">
                {faltaLoja.join(", ")}
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#63636B]">Loja em dia.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
