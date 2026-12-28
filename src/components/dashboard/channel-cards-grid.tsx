"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  ChefHat,
  ChevronRight,
  Package,
  X,
} from "lucide-react";
import { getCanalConfig } from "@/lib/sales-channels";
import { formatBRL, formatUnidade } from "@/lib/formatters";
import type { ChannelBreakdown } from "@/lib/channel-breakdown";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {breakdowns.map((c) => {
          const cfg = getCanalConfig(c.canal);
          return (
            <button
              key={c.canal}
              type="button"
              onClick={() => setSelectedCanal(c.canal)}
              className="text-left transition-transform hover:-translate-y-0.5 focus:outline-none cursor-pointer group"
            >
              <Card
                className={`h-full border-2 transition-shadow group-hover:shadow-md ${cfg.cardClass}`}
              >
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${cfg.badgeClass}`}
                  >
                    {cfg.label}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {c.pedidos} venda(s)
                  </span>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-extrabold text-slate-900">
                    {formatBRL(c.bruto)}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Líquido:{" "}
                    <strong className="text-emerald-700">
                      {formatBRL(c.liquido)}
                    </strong>
                    {c.taxas > 0 && (
                      <span className="text-rose-600">
                        {" "}
                        · Taxa: −{formatBRL(c.taxas)}
                      </span>
                    )}
                  </p>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2 text-[11px] font-semibold text-purple-900">
                    <span>
                      {c.totalUnidadesVendidas} item(ns) · {c.insumosUsados.length}{" "}
                      insumo(s)
                    </span>
                    <span className="inline-flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                      Abrir <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </button>
          );
        })}
      </div>

      {/* Modal Detalhado do Canal: Itens Vendidos + Insumos Usados */}
      {active && activeCfg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-6 backdrop-blur-xs"
          onClick={() => setSelectedCanal(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 bg-slate-50/70">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${activeCfg.badgeClass}`}
                >
                  {activeCfg.label}
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Detalhes de Vendas e Insumos Usados
                  </h2>
                  <p className="text-xs text-slate-500">
                    Período: {periodLabel} · {active.pedidos} venda(s) ·{" "}
                    {active.totalUnidadesVendidas} unidade(s) vendida(s)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCanal(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
                aria-label="Fechar detalhes"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body com rolagem */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Resumo financeiro do canal */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <p className="text-xs text-slate-500">Faturamento Bruto</p>
                  <p className="mt-0.5 text-xl font-extrabold text-slate-900">
                    {formatBRL(active.bruto)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <p className="text-xs text-slate-500">Taxas do App</p>
                  <p className="mt-0.5 text-xl font-extrabold text-rose-600">
                    {active.taxas > 0 ? `− ${formatBRL(active.taxas)}` : "R$ 0,00"}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                  <p className="text-xs text-emerald-800">Valor Líquido</p>
                  <p className="mt-0.5 text-xl font-extrabold text-emerald-700">
                    {formatBRL(active.liquido)}
                  </p>
                </div>
              </div>

              {active.pedidosSemItens > 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Existem <strong>{active.pedidosSemItens}</strong>{" "}
                    lançamento(s) de <strong>fechamento consolidado/CSV</strong>{" "}
                    neste canal (apenas valor total em R$, sem lista de produtos).
                    Os itens e insumos abaixo consideram somente vendas detalhadas.
                  </span>
                </div>
              )}

              {/* Duas tabelas lado a lado no desktop */}
              <div className="grid gap-5 lg:grid-cols-2">
                {/* Bloco 1: Itens Vendidos */}
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-slate-100 bg-purple-50/60 px-4 py-3">
                    <Package className="h-4 w-4 text-purple-800" />
                    <h3 className="text-sm font-bold text-slate-900">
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
                            className="py-6 text-center text-xs text-slate-400"
                          >
                            Nenhum item detalhado vendido neste canal no período.
                          </TableCell>
                        </TableRow>
                      ) : (
                        active.itensVendidos.map((item) => (
                          <TableRow key={item.produtoId}>
                            <TableCell className="font-medium text-slate-900 text-xs">
                              {item.nome}
                            </TableCell>
                            <TableCell className="text-right font-bold text-purple-900 text-xs">
                              {item.quantidade} un
                            </TableCell>
                            <TableCell className="text-right text-xs font-medium">
                              {formatBRL(item.faturamento)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                {/* Bloco 2: Insumos Usados (Cozinha) */}
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-slate-100 bg-amber-50/60 px-4 py-3">
                    <ChefHat className="h-4 w-4 text-amber-800" />
                    <h3 className="text-sm font-bold text-slate-900">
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
                            className="py-6 text-center text-xs text-slate-400"
                          >
                            Nenhum consumo de insumo apurado neste período.
                          </TableCell>
                        </TableRow>
                      ) : (
                        active.insumosUsados.map((ins) => (
                          <TableRow key={ins.insumoId}>
                            <TableCell className="font-medium text-slate-900 text-xs">
                              {ins.nome}
                            </TableCell>
                            <TableCell className="text-right font-bold text-slate-900 text-xs">
                              {formatUnidade(
                                ins.quantidadeUsada,
                                ins.unidadeMedida
                              )}
                            </TableCell>
                            <TableCell className="text-right text-xs text-slate-600">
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
