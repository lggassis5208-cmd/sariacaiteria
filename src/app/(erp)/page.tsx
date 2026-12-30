import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  ChefHat,
  Download,
  Plus,
  ShoppingBag,
  Store,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { addMoney } from "@/lib/money";
import {
  buildPeriodBuckets,
  resolvePeriodFromSearchParams,
} from "@/lib/report-periods";
import { CANAIS_VENDA } from "@/lib/sales-channels";
import { buildChannelBreakdown } from "@/lib/channel-breakdown";
import { calcularCmvPeriodo, calcularCurvaABC } from "@/lib/curva-abc";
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
import { CurvaAbcCard } from "@/components/dashboard/curva-abc-card";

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
        where: {
          status: "ATIVA",
          OR: [
            {
              statusPagamento: "PAGO",
              dataPagamento: { gte: period.start, lte: period.end },
            },
            {
              statusPagamento: "PAGO",
              dataPagamento: null,
              dataCompra: { gte: period.start, lte: period.end },
            },
            {
              statusPagamento: "PENDENTE",
              dataCompra: { gte: period.start, lte: period.end },
            },
          ],
        },
      }),
      prisma.despesa.findMany({
        where: {
          status: "ATIVA",
          OR: [
            {
              statusPagamento: "PAGO",
              dataPagamento: { gte: period.start, lte: period.end },
            },
            {
              statusPagamento: "PAGO",
              dataPagamento: null,
              dataDespesa: { gte: period.start, lte: period.end },
            },
            {
              statusPagamento: "PENDENTE",
              dataDespesa: { gte: period.start, lte: period.end },
            },
          ],
        },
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

  const comprasPagasPeriodo = comprasPeriodo.filter(
    (c) => c.statusPagamento !== "PENDENTE"
  );
  const comprasPendentesPeriodo = comprasPeriodo.filter(
    (c) => c.statusPagamento === "PENDENTE"
  );
  const despesasPagasPeriodo = despesasPeriodo.filter(
    (d) => d.statusPagamento !== "PENDENTE"
  );
  const despesasPendentesPeriodo = despesasPeriodo.filter(
    (d) => d.statusPagamento === "PENDENTE"
  );

  // Cards separados por canal de venda com detalhamento de itens vendidos e insumos usados
  const cardsPorCanal = CANAIS_VENDA.map((c) =>
    buildChannelBreakdown(vendasPeriodo, c.value)
  );

  const entradasLiquido = addMoney(0, ...cardsPorCanal.map((c) => c.liquido));
  const entradasBruto = addMoney(0, ...cardsPorCanal.map((c) => c.bruto));
  const entradasTaxas = addMoney(0, ...cardsPorCanal.map((c) => c.taxas));
  const totalPedidos = vendasPeriodo.length;
  const ticketMedio =
    totalPedidos > 0
      ? Number((entradasBruto / totalPedidos).toFixed(2))
      : 0;
  const cmvPeriodo = calcularCmvPeriodo(vendasPeriodo);
  const curvaAbcPorCanal: Record<string, ReturnType<typeof calcularCurvaABC>> = {
    TODOS: calcularCurvaABC(vendasPeriodo, "TODOS"),
    BALCAO: calcularCurvaABC(vendasPeriodo, "BALCAO"),
    IFOOD: calcularCurvaABC(vendasPeriodo, "IFOOD"),
    LOJA_99_1: calcularCurvaABC(vendasPeriodo, "LOJA_99_1"),
    LOJA_99_2: calcularCurvaABC(vendasPeriodo, "LOJA_99_2"),
  };
  const saidasPagas = addMoney(
    0,
    ...comprasPagasPeriodo.map((c) => c.valorTotal),
    ...despesasPagasPeriodo.map((d) => d.valor)
  );
  const aPagarPeriodo = addMoney(
    0,
    ...comprasPendentesPeriodo.map((c) => c.valorTotal),
    ...despesasPendentesPeriodo.map((d) => d.valor)
  );

  // 1. Gráfico de Barras Empilhadas: Vendas por Canal (4 canais)
  const channelData: ChannelSalesPoint[] = buckets.map((b) => {
    const inBucket = vendasPeriodo.filter(
      (v) => v.dataVenda >= b.start && v.dataVenda <= b.end
    );
    const sumCanal = (canal: string) =>
      addMoney(
        0,
        ...inBucket.filter((v) => v.canal === canal).map((v) => v.valorTotal)
      );

    return {
      bucket: b.label,
      BALCAO: sumCanal("BALCAO"),
      IFOOD: sumCanal("IFOOD"),
      LOJA_99_1: sumCanal("LOJA_99_1"),
      LOJA_99_2: sumCanal("LOJA_99_2"),
    };
  });

  // 2. Gráfico de Barras Comparativas: Compras (Custo Pago) vs. Vendas (Valor Líquido)
  const comprasVsVendasData: ComprasVsVendasPoint[] = buckets.map((b) => {
    const vendasLiquidoSum = addMoney(
      0,
      ...vendasPeriodo
        .filter((v) => v.dataVenda >= b.start && v.dataVenda <= b.end)
        .map((v) => v.valorLiquido)
    );
    const comprasSum = addMoney(
      0,
      ...comprasPagasPeriodo
        .filter((c) => {
          const dt = c.dataPagamento ?? c.dataCompra;
          return dt >= b.start && dt <= b.end;
        })
        .map((c) => c.valorTotal)
    );
    return {
      bucket: b.label,
      vendas: vendasLiquidoSum,
      compras: comprasSum,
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
      {/* Cabeçalho do Dashboard: Filtro de Período + Ações Rápidas à direita */}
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
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/vendas"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#5B21B6] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#4C1D95]"
          >
            <Plus className="h-4 w-4" />
            Nova venda
          </Link>
          <Link
            href="/compras"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-4 text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F7F7F8]"
          >
            <ShoppingBag className="h-4 w-4 text-[#63636B]" />
            Registrar compra
          </Link>
          <a
            href={`/api/relatorios/fechamento-csv?periodo=${period.type}&ref=${period.isoRef}&tipo=COMPLETO`}
            download
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3.5 text-sm font-medium text-[#63636B] transition-colors hover:bg-[#F7F7F8] hover:text-[#18181B]"
            title="Baixar planilha completa (Excel/CSV)"
          >
            <Download className="h-4 w-4" />
            Planilha
          </a>
        </div>
      </div>

      {/* Resumo de Caixa do Período (Saídas = Compras Pagas + Despesas Pagas; sem sangrias) */}
      <ResumoCaixa
        periodo={period.label}
        entradas={entradasLiquido}
        bruto={entradasBruto}
        taxas={entradasTaxas}
        saidas={saidasPagas}
        aPagar={aPagarPeriodo}
        cmv={cmvPeriodo}
        totalPedidos={totalPedidos}
        ticketMedio={ticketMedio}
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

      {/* Curva ABC de Produtos & Margem por Canal (Saipos) */}
      <CurvaAbcCard periodLabel={period.label} porCanal={curvaAbcPorCanal} />

      {/* Resumo Estoque Cozinha e Loja */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <ChefHat className="h-4 w-4 text-[#63636B]" />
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
              <ul className="space-y-1.5 text-xs text-[#18181B] tabular-nums">
                {alertasCozinha.slice(0, 4).map((i) => (
                  <li key={i.id} className="flex justify-between">
                    <span className="truncate pr-2">{i.nome}</span>
                    <span className="font-semibold text-[#B45309] shrink-0">
                      {formatUnidade(i.estoqueAtual, i.unidadeMedida)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#63636B]">
                Todas as matérias-primas em dia.
              </p>
            )}
            <Link
              href="/compras"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#5B21B6] hover:underline"
            >
              Ir para Compras <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Store className="h-4 w-4 text-[#63636B]" />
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
              <ul className="space-y-1.5 text-xs text-[#18181B] tabular-nums">
                {alertasLoja.slice(0, 4).map((p) => (
                  <li key={p.id} className="flex justify-between">
                    <span className="truncate pr-2">{p.nome}</span>
                    <span className="font-semibold text-[#B45309] shrink-0">
                      {p.estoqueAtual} un
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#63636B]">
                Todos os produtos da Loja em dia.
              </p>
            )}
            <Link
              href="/estoque?aba=loja"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#5B21B6] hover:underline"
            >
              Abrir Estoque Loja <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
