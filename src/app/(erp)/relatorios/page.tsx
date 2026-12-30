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
      where: {
        status: "ATIVA",
        dataCompra: { gte: period.start, lte: period.end },
      },
      include: {
        insumo: { select: { nome: true, unidadeMedida: true } },
        produto: { select: { nome: true } },
      },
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E4E7] bg-white px-5 py-4">
        <div>
          <p className="text-sm font-semibold text-[#18181B]">
            Resumo do período ({period.type}) · {period.label}
          </p>
          <p className="text-xs text-[#63636B]">
            Baixe a planilha completa com vendas, compras, produção e saldos do estoque.
          </p>
        </div>
        <a
          href={`/api/relatorios/fechamento-csv?periodo=${period.type}&ref=${period.isoRef}&tipo=COMPLETO`}
          download
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#5B21B6] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#4C1D95]"
        >
          <Download className="h-4 w-4" />
          Baixar planilha (Excel/CSV)
        </a>
      </div>

      {/* KPIs do Período */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[#63636B]">
              Total vendido
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-[#18181B]">
              {formatBRL(faturamentoBruto)}
            </p>
            <p className="text-xs text-[#B91C1C]">
              Taxas dos apps: − {formatBRL(taxasApp)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[#63636B]">
              Ficou para a loja
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-[#18181B]">
              {formatBRL(faturamentoLiquido)}
            </p>
            <p className="text-xs text-[#63636B]">
              {vendas.length} {vendas.length === 1 ? "venda" : "vendas"} no período
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[#63636B]">
              Custo do que vendeu
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-[#18181B]">
              {formatBRL(cmvTotal)}
            </p>
            <p className="text-xs text-[#63636B]">Baseado nas receitas cadastradas</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[#63636B]">
              Margem Bruta
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-semibold text-[#15803D]">
                {formatBRL(lucroBruto)}
              </p>
              <span className="text-xs font-medium text-[#15803D]">
                {formatNumber(margem, 1)}% de margem
              </span>
            </div>
            <p className="text-xs text-[#63636B]">
              Ficou na loja menos o custo do que vendeu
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
          insumoNome: c.insumo?.nome ?? c.produto?.nome ?? "Item",
          unidadeMedida: c.insumo?.unidadeMedida ?? "UN",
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
