import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  ChefHat,
  Download,
  Store,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import {
  buildPeriodBuckets,
  resolvePeriodFromSearchParams,
} from "@/lib/report-periods";
import { CANAIS_VENDA } from "@/lib/sales-channels";
import { buildChannelBreakdown } from "@/lib/channel-breakdown";
import { formatUnidade } from "@/lib/formatters";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PeriodFilterBar } from "@/components/relatorios/period-filter-bar";
import {
  DashboardAnalyticsGrid,
  type ChannelSalesPoint,
  type ComprasVsVendasPoint,
  type ProductMixPoint,
} from "@/components/dashboard/dashboard-charts";
import { ResumoCaixa } from "@/components/dashboard/resumo-caixa";
import { ChannelCardsGrid } from "@/components/dashboard/channel-cards-grid";

export const dynamic = "force-dynamic";

const CATEGORIA_LABEL: Record<string, string> = {
  COPO: "Copos",
  POTE: "Potes / Clássicos",
  BARCA: "Barcas",
  TIGELA: "Tigelas",
  TACA: "Taças & Energia",
  BEBIDA: "Bebidas & Cremes",
  CAIXA: "Caixas",
  COMBO: "Combos",
  ADICIONAL: "Adicionais",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; ref?: string; semana?: string }>;
}) {
  const sp = await searchParams;
  const period = resolvePeriodFromSearchParams(sp);
  const buckets = buildPeriodBuckets(period);

  const [insumos, produtos, vendasPeriodo, comprasPeriodo, despesasPeriodo, opsPeriodo] =
    await Promise.all([
      prisma.insumo.findMany({ where: { ativo: true }, orderBy: { nome: "asc" } }),
      prisma.produto.findMany({ where: { ativo: true }, orderBy: { nome: "asc" } }),
      prisma.venda.findMany({
        where: {
          dataVenda: { gte: period.start, lte: period.end },
          status: "CONCLUIDA",
        },
        include: {
          itens: {
            include: {
              produto: {
                select: {
                  nome: true,
                  categoria: true,
                  fichaTecnica: {
                    include: {
                      insumo: {
                        select: {
                          nome: true,
                          categoria: true,
                          unidadeMedida: true,
                          custoMedioUnitario: true,
                        },
                      },
                    },
                  },
                },
              },
              complementos: {
                include: {
                  complemento: {
                    include: {
                      insumo: {
                        select: {
                          nome: true,
                          categoria: true,
                          unidadeMedida: true,
                          custoMedioUnitario: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { dataVenda: "desc" },
      }),
      prisma.compra.findMany({
        where: { dataCompra: { gte: period.start, lte: period.end } },
      }),
      prisma.despesa.findMany({
        where: { dataDespesa: { gte: period.start, lte: period.end } },
      }),
      prisma.ordemProducao.findMany({
        where: {
          dataProducao: { gte: period.start, lte: period.end },
          status: "CONCLUIDA",
        },
        include: { produto: true },
        orderBy: { dataProducao: "asc" },
      }),
    ]);

  const desvioMedioPercent =
    opsPeriodo.length > 0
      ? opsPeriodo.reduce((acc, op) => acc + op.desvioRendimentoPercent, 0) /
        opsPeriodo.length
      : 0;
  const opsComQuebraCritica = opsPeriodo.filter(
    (op) => op.desvioRendimentoPercent < -5
  ).length;

  const alertasCozinha = insumos.filter((i) => i.estoqueAtual <= i.estoqueMinimo);
  const alertasLoja = produtos.filter((p) => p.estoqueAtual <= p.estoqueMinimo);

  // Cards separados por canal de venda com detalhamento de itens vendidos e insumos usados
  const cardsPorCanal = CANAIS_VENDA.map((c) =>
    buildChannelBreakdown(vendasPeriodo, c.value)
  );

  // 1. Gráfico de Barras Empilhadas: Vendas por Canal (4 canais)
  const channelData: ChannelSalesPoint[] = buckets.map((b) => {
    const inBucket = vendasPeriodo.filter(
      (v) => v.dataVenda >= b.start && v.dataVenda <= b.end
    );
    const sumCanal = (canal: string) =>
      Number(
        inBucket
          .filter((v) => v.canal === canal)
          .reduce((s, v) => s + v.valorTotal, 0)
          .toFixed(2)
      );

    return {
      bucket: b.label,
      BALCAO: sumCanal("BALCAO"),
      IFOOD: sumCanal("IFOOD"),
      LOJA_99_1: sumCanal("LOJA_99_1"),
      LOJA_99_2: sumCanal("LOJA_99_2"),
    };
  });

  // 2. Gráfico de Linha Dupla: Compras vs. Vendas
  const comprasVsVendasData: ComprasVsVendasPoint[] = buckets.map((b) => {
    const vendasSum = vendasPeriodo
      .filter((v) => v.dataVenda >= b.start && v.dataVenda <= b.end)
      .reduce((s, v) => s + v.valorTotal, 0);
    const comprasSum = comprasPeriodo
      .filter((c) => c.dataCompra >= b.start && c.dataCompra <= b.end)
      .reduce((s, c) => s + c.valorTotal, 0);
    return {
      bucket: b.label,
      vendas: Number(vendasSum.toFixed(2)),
      compras: Number(comprasSum.toFixed(2)),
    };
  });

  // 3. Gráfico de Rosca: Mix de Produtos
  const mixMap = new Map<string, ProductMixPoint>();
  for (const venda of vendasPeriodo) {
    for (const item of venda.itens) {
      const cat = CATEGORIA_LABEL[item.produto.categoria] ?? item.produto.categoria;
      const cur = mixMap.get(cat) ?? { categoria: cat, quantidade: 0, receita: 0 };
      cur.quantidade += item.quantidade;
      cur.receita = Number((cur.receita + item.subtotal).toFixed(2));
      mixMap.set(cat, cur);
    }
  }
  const productMixData = Array.from(mixMap.values()).sort(
    (a, b) => b.quantidade - a.quantidade
  );

  // 4. Medidor/Gráfico de Eficiência de Produção
  const productionData = opsPeriodo.map((op) => ({
    codigo: op.codigo.replace(/^OP-\d{4}-/, "#"),
    produto: op.produto.nome,
    teorico: op.rendimentoTeorico,
    real: op.quantidadeProduzidaReal,
    desvioPercent: op.desvioRendimentoPercent,
  }));

  return (
    <div className="space-y-6">
      {/* Filtro de Período + Botão Exportar CSV */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[280px]">
          <Suspense fallback={<div className="h-14 animate-pulse rounded-xl bg-white" />}>
            <PeriodFilterBar
              currentType={period.type}
              currentRefIso={period.isoRef}
              currentLabel={period.label}
            />
          </Suspense>
        </div>
        <a
          href={`/api/relatorios/fechamento-csv?periodo=${period.type}&ref=${period.isoRef}&tipo=COMPLETO`}
          download
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-purple-900 px-4 text-xs font-bold text-white shadow-xs transition-colors hover:bg-purple-950"
        >
          <Download className="h-4 w-4" />
          Exportar CSV
        </a>
      </div>

      {/* Resumo de Caixa do Período (Saídas = Compras + Despesas; sem sangrias) */}
      <ResumoCaixa
        periodo={period.label}
        entradas={cardsPorCanal.reduce((s, c) => s + c.liquido, 0)}
        saidas={
          comprasPeriodo.reduce((s, c) => s + c.valorTotal, 0) +
          despesasPeriodo.reduce((s, d) => s + d.valor, 0)
        }
        faltaCozinha={alertasCozinha.map((i) => i.nome)}
        faltaLoja={alertasLoja.map((p) => p.nome)}
      />

      {/* 4 Cards Clicáveis por Canal (Balcão, iFood, Loja 99 1, Loja 99 2) */}
      <ChannelCardsGrid
        periodLabel={period.label}
        breakdowns={cardsPorCanal}
      />

      {/* 4 Gráficos Recharts */}
      <DashboardAnalyticsGrid
        periodLabel={period.label}
        channelData={channelData}
        comprasVsVendasData={comprasVsVendasData}
        productMixData={productMixData}
        productionData={productionData}
        desvioMedioPercent={desvioMedioPercent}
        opsComQuebraCritica={opsComQuebraCritica}
      />

      {/* Resumo Estoque Cozinha e Loja */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm">
                <ChefHat className="h-4 w-4 text-purple-700" />
                Matéria-Prima (Cozinha)
              </CardTitle>
              <CardDescription>Itens abaixo do estoque mínimo</CardDescription>
            </div>
            <Badge variant={alertasCozinha.length > 0 ? "warning" : "success"}>
              {insumos.length} itens
            </Badge>
          </CardHeader>
          <CardContent>
            {alertasCozinha.length > 0 ? (
              <ul className="space-y-1.5 text-xs text-amber-800">
                {alertasCozinha.slice(0, 4).map((i) => (
                  <li key={i.id} className="flex justify-between">
                    <span className="truncate pr-2">{i.nome}</span>
                    <span className="font-semibold shrink-0">
                      {formatUnidade(i.estoqueAtual, i.unidadeMedida)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">
                Todas as matérias-primas em dia.
              </p>
            )}
            <Link
              href="/compras"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-purple-800 hover:underline"
            >
              Ir para Compras <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Store className="h-4 w-4 text-purple-700" />
                Produtos Prontos (Loja)
              </CardTitle>
              <CardDescription>Itens abaixo do mínimo na loja</CardDescription>
            </div>
            <Badge variant={alertasLoja.length > 0 ? "warning" : "success"}>
              {produtos.length} produtos
            </Badge>
          </CardHeader>
          <CardContent>
            {alertasLoja.length > 0 ? (
              <ul className="space-y-1.5 text-xs text-amber-800">
                {alertasLoja.slice(0, 4).map((p) => (
                  <li key={p.id} className="flex justify-between">
                    <span className="truncate pr-2">{p.nome}</span>
                    <span className="font-semibold shrink-0">
                      {p.estoqueAtual} un
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">
                Todos os produtos da Loja em dia.
              </p>
            )}
            <Link
              href="/estoque?aba=loja"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-purple-800 hover:underline"
            >
              Abrir Estoque Loja <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
