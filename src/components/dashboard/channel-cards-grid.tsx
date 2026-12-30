"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ChevronRight, X } from "lucide-react";
import { getCanalConfig } from "@/lib/sales-channels";
import { formatBRL, formatUnidade, pluralize } from "@/lib/formatters";
import type { ChannelBreakdown } from "@/lib/channel-breakdown";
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

export function ChannelCardsGrid({
  periodLabel,
  breakdowns,
}: {
  periodLabel: string;
  breakdowns: ChannelBreakdown[];
}) {
  const [selectedCanal, setSelectedCanal] = useState<string | null>(null);

  const active = breakdowns.find((b) => b.canal === selectedCanal) ?? null;
  const activeCfg = active ? getCanalConfig(active.canal) : null;

  useEffect(() => {
    if (!selectedCanal) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setSelectedCanal(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedCanal]);

  return (
    <>
      {/* Tabela compacta de canais (substitui os 4 cards coloridos) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">
            Canais de Venda
          </CardTitle>
          <CardDescription>
            Resumo consolidado por canal · {periodLabel}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Canal</TableHead>
                <TableHead className="text-right">Vendas</TableHead>
                <TableHead className="text-right">Bruto</TableHead>
                <TableHead className="text-right">Taxa</TableHead>
                <TableHead className="text-right">Líquido</TableHead>
                <TableHead className="text-right">Itens</TableHead>
                <TableHead className="text-right">Insumos</TableHead>
                <TableHead className="text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {breakdowns.map((c) => {
                const cfg = getCanalConfig(c.canal);
                return (
                  <TableRow
                    key={c.canal}
                    onClick={() => setSelectedCanal(c.canal)}
                    className="cursor-pointer"
                  >
                    <TableCell className="font-medium text-[#18181B]">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: cfg.hexColor }}
                        />
                        {cfg.label}
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-xs text-[#63636B]">
                      {c.pedidos}
                    </TableCell>
                    <TableCell className="text-right text-xs font-medium text-[#18181B]">
                      {formatBRL(c.bruto)}
                    </TableCell>
                    <TableCell className="text-right text-xs text-[#B91C1C]">
                      {c.taxas > 0 ? `−${formatBRL(c.taxas)}` : "—"}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold text-[#15803D]">
                      {formatBRL(c.liquido)}
                    </TableCell>
                    <TableCell className="text-right text-xs text-[#63636B]">
                      {c.totalUnidadesVendidas}
                    </TableCell>
                    <TableCell className="text-right text-xs text-[#63636B]">
                      {c.insumosUsados.length}
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCanal(c.canal);
                        }}
                        className="inline-flex items-center gap-0.5 text-xs font-medium text-[#5B21B6] hover:underline cursor-pointer"
                      >
                        Abrir
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal Detalhado do Canal: Itens Vendidos + Insumos Usados */}
      {active && activeCfg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-6"
          onClick={() => setSelectedCanal(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#E4E4E7] bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#E4E4E7] px-5 py-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-[#18181B]">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: activeCfg.hexColor }}
                  />
                  {activeCfg.label} — Vendas e Insumos Usados
                </h2>
                <p className="mt-0.5 text-xs text-[#63636B] tabular-nums">
                  {periodLabel} · {pluralize(active.pedidos, "venda", "vendas")}{" "}
                  ·{" "}
                  {pluralize(
                    active.totalUnidadesVendidas,
                    "unidade vendida",
                    "unidades vendidas"
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCanal(null)}
                className="rounded-lg p-1.5 text-[#63636B] hover:bg-[#F7F7F8] hover:text-[#18181B] cursor-pointer"
                aria-label="Fechar detalhes"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                  <p className="text-xs text-[#63636B]">Faturamento Bruto</p>
                  <p className="mt-1 text-lg font-semibold text-[#18181B] tabular-nums">
                    {formatBRL(active.bruto)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                  <p className="text-xs text-[#63636B]">Taxas do App</p>
                  <p className="mt-1 text-lg font-semibold text-[#B91C1C] tabular-nums">
                    {active.taxas > 0
                      ? `− ${formatBRL(active.taxas)}`
                      : "R$ 0,00"}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                  <p className="text-xs text-[#63636B]">Valor Líquido</p>
                  <p className="mt-1 text-lg font-semibold text-[#15803D] tabular-nums">
                    {formatBRL(active.liquido)}
                  </p>
                </div>
              </div>

              {active.pedidosSemItens > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-3 text-xs text-[#63636B]">
                  <AlertCircle className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
                  <span>
                    Existem{" "}
                    <strong className="font-semibold text-[#18181B]">
                      {pluralize(
                        active.pedidosSemItens,
                        "lançamento",
                        "lançamentos"
                      )}
                    </strong>{" "}
                    de fechamento consolidado/CSV neste canal (apenas valor
                    total em R$). Os itens e insumos abaixo consideram somente
                    vendas detalhadas.
                  </span>
                </div>
              )}

              <div className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-lg border border-[#E4E4E7] overflow-hidden">
                  <div className="border-b border-[#E4E4E7] bg-[#F7F7F8] px-4 py-2.5">
                    <h3 className="text-xs font-semibold text-[#18181B]">
                      Itens Vendidos ({active.totalUnidadesVendidas} un)
                    </h3>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead className="text-right">Qtd</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {active.itensVendidos.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={3}
                            className="py-6 text-center text-xs text-[#63636B]"
                          >
                            Nenhum item detalhado vendido neste canal no
                            período.
                          </TableCell>
                        </TableRow>
                      ) : (
                        active.itensVendidos.map((item) => (
                          <TableRow key={item.produtoId}>
                            <TableCell className="font-medium text-[#18181B] text-xs">
                              {item.nome}
                            </TableCell>
                            <TableCell className="text-right font-semibold text-[#18181B] text-xs">
                              {item.quantidade} un
                            </TableCell>
                            <TableCell className="text-right text-xs text-[#63636B]">
                              {formatBRL(item.faturamento)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                <div className="rounded-lg border border-[#E4E4E7] overflow-hidden">
                  <div className="border-b border-[#E4E4E7] bg-[#F7F7F8] px-4 py-2.5">
                    <h3 className="text-xs font-semibold text-[#18181B]">
                      Insumos Usados ({active.insumosUsados.length})
                    </h3>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Insumo</TableHead>
                        <TableHead className="text-right">Consumido</TableHead>
                        <TableHead className="text-right">Custo Est.</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {active.insumosUsados.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={3}
                            className="py-6 text-center text-xs text-[#63636B]"
                          >
                            Nenhum consumo de insumo apurado neste período.
                          </TableCell>
                        </TableRow>
                      ) : (
                        active.insumosUsados.map((ins) => (
                          <TableRow key={ins.insumoId}>
                            <TableCell className="font-medium text-[#18181B] text-xs">
                              {ins.nome}
                            </TableCell>
                            <TableCell className="text-right font-semibold text-[#18181B] text-xs">
                              {formatUnidade(
                                ins.quantidadeUsada,
                                ins.unidadeMedida
                              )}
                            </TableCell>
                            <TableCell className="text-right text-xs text-[#63636B]">
                              {formatBRL(ins.custoEstimado)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
