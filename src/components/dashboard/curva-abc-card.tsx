"use client";

import { useState } from "react";
import type { CurvaAbcItem } from "@/lib/curva-abc";
import { CANAIS_VENDA } from "@/lib/sales-channels";
import { formatBRL, formatNumber } from "@/lib/formatters";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const CLASSE_STYLE: Record<"A" | "B" | "C", string> = {
  A: "border-[#E4E4E7] bg-[#F7F7F8] text-[#5B21B6]",
  B: "border-[#E4E4E7] bg-white text-[#B45309]",
  C: "border-[#E4E4E7] bg-white text-[#63636B]",
};

export function CurvaAbcCard({
  periodLabel,
  porCanal,
}: {
  periodLabel: string;
  porCanal: Record<string, CurvaAbcItem[]>;
}) {
  const [canal, setCanal] = useState<string>("TODOS");
  const itens = (porCanal[canal] ?? []).slice(0, 10);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-sm font-semibold">
            Produtos Mais Vendidos e Ganho por Canal
          </CardTitle>
          <CardDescription>
            Top 10 itens por faturamento líquido e ganho após o custo do que vendeu · {periodLabel}
          </CardDescription>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCanal("TODOS")}
            className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              canal === "TODOS"
                ? "border-[#5B21B6] bg-[#5B21B6] text-white"
                : "border-[#E4E4E7] bg-white text-[#63636B] hover:bg-[#F7F7F8] hover:text-[#18181B]"
            }`}
          >
            Todos
          </button>
          {CANAIS_VENDA.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCanal(c.value)}
              className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                canal === c.value
                  ? "border-[#5B21B6] bg-[#5B21B6] text-white"
                  : "border-[#E4E4E7] bg-white text-[#63636B] hover:bg-[#F7F7F8] hover:text-[#18181B]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {itens.length === 0 ? (
          <div className="px-5 pb-6 text-center text-xs text-[#63636B]">
            Nenhuma venda detalhada neste canal no período para montar a Curva
            ABC.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Grupo</TableHead>
                <TableHead>Produto</TableHead>
                <TableHead className="text-right">Qtd</TableHead>
                <TableHead className="text-right">Ficou na loja</TableHead>
                <TableHead className="text-right">Custo do que vendeu</TableHead>
                <TableHead className="text-right">Margem</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {itens.map((item) => (
                <TableRow key={item.produtoId}>
                  <TableCell>
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-md border text-xs font-semibold ${CLASSE_STYLE[item.classe]}`}
                    >
                      {item.classe}
                    </span>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium text-[#18181B] text-xs sm:text-sm">
                      {item.nome}
                    </p>
                    <p className="text-[11px] text-[#63636B]">
                      {formatNumber(item.participacaoPercent, 1)}% da receita
                    </p>
                  </TableCell>
                  <TableCell className="text-right font-medium text-[#18181B] text-xs">
                    {item.quantidade} un
                  </TableCell>
                  <TableCell className="text-right font-medium text-xs text-[#18181B]">
                    {formatBRL(item.receitaLiquida)}
                  </TableCell>
                  <TableCell className="text-right text-xs text-[#63636B]">
                    {formatBRL(item.cmv)}
                  </TableCell>
                  <TableCell className="text-right">
                    <span className="font-semibold text-[#15803D] text-xs">
                      {formatBRL(item.margemBruta)}
                    </span>
                    <span className="ml-1.5 text-[11px] text-[#63636B]">
                      ({formatNumber(item.margemPercent, 1)}%)
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
