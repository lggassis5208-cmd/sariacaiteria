"use client";

import { useState } from "react";
import {
  Download,
  Factory,
  ShoppingBag,
  ShoppingCart,
  AlertTriangle,
} from "lucide-react";
import {
  formatBRL,
  formatDateTimeBR,
  formatNumber,
  formatUnidade,
} from "@/lib/formatters";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface VendaRelatorio {
  id: string;
  codigo: string;
  canal: string;
  cliente: string | null;
  formaPagamento: string;
  valorTotal: number;
  taxaAppPercent: number;
  taxaAppValor: number;
  valorLiquido: number;
  dataVenda: string;
  itensResumo: string;
}

interface CompraRelatorio {
  id: string;
  dataCompra: string;
  insumoNome: string;
  unidadeMedida: string;
  fornecedor: string;
  notaFiscal: string | null;
  quantidadeComprada: number;
  custoUnitario: number;
  valorTotal: number;
}

interface ProducaoRelatorio {
  id: string;
  codigo: string;
  dataProducao: string;
  produtoNome: string;
  operador: string;
  rendimentoTeorico: number;
  quantidadeProduzidaReal: number;
  desvioRendimentoQtd: number;
  desvioRendimentoPercent: number;
  custoTotalProducao: number;
  custoUnitarioReal: number;
}

export function RelatoriosTabs({
  periodoType,
  refIso,
  periodLabel,
  vendas,
  compras,
  ordens,
}: {
  periodoType: string;
  refIso: string;
  periodLabel: string;
  vendas: VendaRelatorio[];
  compras: CompraRelatorio[];
  ordens: ProducaoRelatorio[];
}) {
  const [activeTab, setActiveTab] = useState<"VENDAS" | "COMPRAS" | "PRODUCAO">(
    "VENDAS"
  );

  const exportBaseUrl = `/api/relatorios/fechamento-csv?periodo=${periodoType}&ref=${refIso}`;

  const totalBruto = vendas.reduce((s, v) => s + v.valorTotal, 0);
  const totalTaxas = vendas.reduce((s, v) => s + v.taxaAppValor, 0);
  const totalLiquido = vendas.reduce((s, v) => s + v.valorLiquido, 0);

  const totalCompras = compras.reduce((s, c) => s + c.valorTotal, 0);

  const desvioMedio =
    ordens.length > 0
      ? ordens.reduce((s, o) => s + o.desvioRendimentoPercent, 0) / ordens.length
      : 0;
  const opsCriticas = ordens.filter((o) => o.desvioRendimentoPercent < -5).length;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("VENDAS")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "VENDAS"
                  ? "bg-purple-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-purple-50"
              }`}
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              Vendas ({vendas.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("COMPRAS")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "COMPRAS"
                  ? "bg-purple-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-purple-50"
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Compras ({compras.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("PRODUCAO")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "PRODUCAO"
                  ? "bg-purple-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-purple-50"
              }`}
            >
              <Factory className="h-3.5 w-3.5" />
              Produção ({ordens.length})
            </button>
          </div>

          <a
            href={`${exportBaseUrl}&tipo=${activeTab}`}
            download
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 text-xs font-semibold text-purple-900 transition-colors hover:bg-purple-100"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar{" "}
            {activeTab === "VENDAS"
              ? "Vendas"
              : activeTab === "COMPRAS"
                ? "Compras"
                : "Produção"}{" "}
            (CSV/Excel)
          </a>
        </div>
        <CardDescription className="pt-2">
          Período apurado: <strong>{periodLabel}</strong>
        </CardDescription>
      </CardHeader>

      <CardContent className="p-0">
        {activeTab === "VENDAS" && (
          <div>
            <div className="grid grid-cols-3 gap-3 border-y border-slate-100 bg-slate-50/70 px-5 py-3 text-xs">
              <div>
                <span className="text-slate-500">Total Bruto:</span>{" "}
                <strong className="text-slate-900">{formatBRL(totalBruto)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Taxas Apps:</span>{" "}
                <strong className="text-rose-600">− {formatBRL(totalTaxas)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Total Líquido:</span>{" "}
                <strong className="text-emerald-700">
                  {formatBRL(totalLiquido)}
                </strong>
              </div>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pedido / Data</TableHead>
                  <TableHead>Canal</TableHead>
                  <TableHead>Itens</TableHead>
                  <TableHead className="text-right">Bruto</TableHead>
                  <TableHead className="text-right">Taxa App</TableHead>
                  <TableHead className="text-right">Líquido</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-slate-400">
                      Nenhuma venda registrada neste período.
                    </TableCell>
                  </TableRow>
                ) : (
                  vendas.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell>
                        <p className="font-semibold text-slate-900">{v.codigo}</p>
                        <p className="text-[11px] text-slate-400">
                          {formatDateTimeBR(v.dataVenda)} · {v.formaPagamento}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{v.canal}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {v.itensResumo}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatBRL(v.valorTotal)}
                      </TableCell>
                      <TableCell className="text-right text-xs text-rose-600">
                        {v.taxaAppValor > 0
                          ? `-${formatBRL(v.taxaAppValor)} (${formatNumber(v.taxaAppPercent, 1)}%)`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right font-bold text-emerald-700">
                        {formatBRL(v.valorLiquido)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}

        {activeTab === "COMPRAS" && (
          <div>
            <div className="flex items-center justify-between border-y border-slate-100 bg-slate-50/70 px-5 py-3 text-xs">
              <span>
                Entradas registradas: <strong>{compras.length}</strong>
              </span>
              <span>
                Total investido em Matéria-Prima:{" "}
                <strong className="text-purple-900">
                  {formatBRL(totalCompras)}
                </strong>
              </span>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Insumo</TableHead>
                  <TableHead>Fornecedor / NF</TableHead>
                  <TableHead>Quantidade</TableHead>
                  <TableHead className="text-right">Valor Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {compras.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-slate-400">
                      Nenhuma compra registrada neste período.
                    </TableCell>
                  </TableRow>
                ) : (
                  compras.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="text-xs text-slate-500">
                        {formatDateTimeBR(c.dataCompra)}
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">
                        {c.insumoNome}
                      </TableCell>
                      <TableCell className="text-xs">
                        {c.fornecedor} {c.notaFiscal ? `· ${c.notaFiscal}` : ""}
                      </TableCell>
                      <TableCell>
                        {formatUnidade(c.quantidadeComprada, c.unidadeMedida)}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-purple-900">
                        {formatBRL(c.valorTotal)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}

        {activeTab === "PRODUCAO" && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-100 bg-slate-50/70 px-5 py-3 text-xs">
              <span>
                Desvio Médio:{" "}
                <strong
                  className={
                    desvioMedio < -5
                      ? "text-rose-600"
                      : desvioMedio < 0
                        ? "text-amber-600"
                        : "text-emerald-700"
                  }
                >
                  {desvioMedio > 0 ? "+" : ""}
                  {formatNumber(desvioMedio, 2)}%
                </strong>
              </span>
              {opsCriticas > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {opsCriticas} OP(s) com quebra acima de 5%
                </span>
              )}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>OP / Data</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Operador</TableHead>
                  <TableHead>Teórico vs. Real</TableHead>
                  <TableHead>Desvio</TableHead>
                  <TableHead className="text-right">Custo Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordens.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-slate-400">
                      Nenhuma Ordem de Produção concluída neste período.
                    </TableCell>
                  </TableRow>
                ) : (
                  ordens.map((op) => {
                    const critico = op.desvioRendimentoPercent < -5;
                    return (
                      <TableRow key={op.id}>
                        <TableCell>
                          <p className="font-semibold text-slate-900">
                            {op.codigo}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {formatDateTimeBR(op.dataProducao)}
                          </p>
                        </TableCell>
                        <TableCell className="font-medium text-slate-900">
                          {op.produtoNome}
                        </TableCell>
                        <TableCell className="text-xs">{op.operador}</TableCell>
                        <TableCell className="text-xs">
                          {formatNumber(op.rendimentoTeorico, 1)} un →{" "}
                          <strong>{op.quantidadeProduzidaReal} un</strong>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              critico
                                ? "destructive"
                                : op.desvioRendimentoPercent < 0
                                  ? "warning"
                                  : "success"
                            }
                          >
                            {op.desvioRendimentoPercent > 0 ? "+" : ""}
                            {formatNumber(op.desvioRendimentoPercent, 1)}%
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatBRL(op.custoTotalProducao)}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
