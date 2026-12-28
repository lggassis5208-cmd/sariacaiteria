import { Download } from "lucide-react";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { resolvePeriodFromSearchParams } from "@/lib/report-periods";
import { formatBRL, formatNumber } from "@/lib/formatters";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PeriodFilterBar } from "@/components/relatorios/period-filter-bar";
import { RelatoriosTabs } from "@/components/relatorios/relatorios-tabs";

export const dynamic = "force-dynamic";

export default async function RelatoriosPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; ref?: string; semana?: string }>;
}) {
  const sp = await searchParams;
  const period = resolvePeriodFromSearchParams(sp);

  const [vendas, compras, ordens] = await Promise.all([
    prisma.venda.findMany({
      where: {
        dataVenda: { gte: period.start, lte: period.end },
        status: "CONCLUIDA",
      },
      include: {
        itens: {
          include: { produto: { select: { id: true, nome: true } } },
        },
      },
      orderBy: { dataVenda: "desc" },
    }),
    prisma.compra.findMany({
      where: { dataCompra: { gte: period.start, lte: period.end } },
      include: { insumo: { select: { nome: true, unidadeMedida: true } } },
      orderBy: { dataCompra: "desc" },
    }),
    prisma.ordemProducao.findMany({
      where: {
        dataProducao: { gte: period.start, lte: period.end },
        status: "CONCLUIDA",
      },
      include: { produto: { select: { nome: true } } },
      orderBy: { dataProducao: "desc" },
    }),
  ]);

  const faturamentoBruto = vendas.reduce((s, v) => s + v.valorTotal, 0);
  const taxasApp = vendas.reduce((s, v) => s + v.taxaAppValor, 0);
  const faturamentoLiquido = vendas.reduce(
    (s, v) => s + (v.valorLiquido || v.valorTotal - v.taxaAppValor),
    0
  );
  const cmvTotal = vendas.reduce(
    (s, v) =>
      s +
      v.itens.reduce(
        (acc, it) => acc + it.custoUnitarioSnapshot * it.quantidade,
        0
      ),
    0
  );
  const lucroBruto = faturamentoLiquido - cmvTotal;
  const margem =
    faturamentoLiquido > 0 ? (lucroBruto / faturamentoLiquido) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Filtros Obrigatórios: Diário, Semanal (Qui–Qua), Mensal, Trimestral, Semestral */}
      <Suspense fallback={<div className="h-14 animate-pulse rounded-xl bg-white" />}>
        <PeriodFilterBar
          currentType={period.type}
          currentRefIso={period.isoRef}
          currentLabel={period.label}
        />
      </Suspense>

      {/* Barra de Fechamento Completo */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-200/80 bg-white px-5 py-3.5 shadow-xs">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            Consolidado Gerencial ({period.type}) · {period.label}
          </p>
          <p className="text-xs text-slate-500">
            Exporte o pacote completo (Vendas, Compras, Produção e Posição de Estoques) ou exporte individualmente abaixo.
          </p>
        </div>
        <a
          href={`/api/relatorios/fechamento-csv?periodo=${period.type}&ref=${period.isoRef}&tipo=COMPLETO`}
          download
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-purple-800 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-purple-900"
        >
          <Download className="h-4 w-4" />
          Exportar Fechamento Completo (CSV)
        </a>
      </div>

      {/* KPIs do Período */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase text-slate-500">
              Faturamento Bruto
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">
              {formatBRL(faturamentoBruto)}
            </p>
            <p className="text-xs text-rose-600">
              Taxas de Apps: − {formatBRL(taxasApp)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase text-slate-500">
              Faturamento Líquido
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-purple-900">
              {formatBRL(faturamentoLiquido)}
            </p>
            <p className="text-xs text-slate-500">
              {vendas.length} venda(s) no período
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase text-slate-500">
              CMV Estimado
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">
              {formatBRL(cmvTotal)}
            </p>
            <p className="text-xs text-slate-500">Custo pela Ficha Técnica</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase text-slate-500">
              Lucro & Margem Líquida
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-emerald-700">
              {formatBRL(lucroBruto)}
            </p>
            <p className="text-xs text-slate-500">
              Margem: <strong>{formatNumber(margem, 1)}%</strong>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Motor de Relatórios com abas e botão CSV individual */}
      <RelatoriosTabs
        periodoType={period.type}
        refIso={period.isoRef}
        periodLabel={period.label}
        vendas={vendas.map((v) => ({
          id: v.id,
          codigo: v.codigo,
          canal: v.canal,
          cliente: v.cliente,
          formaPagamento: v.formaPagamento,
          valorTotal: v.valorTotal,
          taxaAppPercent: v.taxaAppPercent,
          taxaAppValor: v.taxaAppValor,
          valorLiquido: v.valorLiquido || v.valorTotal - v.taxaAppValor,
          dataVenda: v.dataVenda.toISOString(),
          itensResumo: v.itens
            .map((it) => `${it.quantidade}x ${it.produto.nome}`)
            .join(", "),
        }))}
        compras={compras.map((c) => ({
          id: c.id,
          dataCompra: c.dataCompra.toISOString(),
          insumoNome: c.insumo.nome,
          unidadeMedida: c.insumo.unidadeMedida,
          fornecedor: c.fornecedor,
          notaFiscal: c.notaFiscal,
          quantidadeComprada: c.quantidadeComprada,
          custoUnitario: c.custoUnitario,
          valorTotal: c.valorTotal,
        }))}
        ordens={ordens.map((op) => ({
          id: op.id,
          codigo: op.codigo,
          dataProducao: op.dataProducao.toISOString(),
          produtoNome: op.produto.nome,
          operador: op.operador,
          rendimentoTeorico: op.rendimentoTeorico,
          quantidadeProduzidaReal: op.quantidadeProduzidaReal,
          desvioRendimentoQtd: op.desvioRendimentoQtd,
          desvioRendimentoPercent: op.desvioRendimentoPercent,
          custoTotalProducao: op.custoTotalProducao,
          custoUnitarioReal: op.custoUnitarioReal,
        }))}
      />
    </div>
  );
}
