import { prisma } from "@/lib/prisma";
import {
  getOperationalWeekRange,
  parseIsoDateLocal,
} from "@/lib/operational-week";
import { EstoqueUnificadoClient } from "@/components/estoque/estoque-unificado-client";

export const dynamic = "force-dynamic";

export default async function EstoquePage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string; semana?: string }>;
}) {
  const { aba, semana } = await searchParams;
  const week = getOperationalWeekRange(parseIsoDateLocal(semana));
  const initialTab =
    aba === "loja"
      ? "loja"
      : aba === "complementos"
        ? "complementos"
        : "cozinha";

  const [insumos, compras, produtos, complementos, perdasMovs] =
    await Promise.all([
      prisma.insumo.findMany({
        where: { ativo: true },
        orderBy: [{ categoria: "asc" }, { nome: "asc" }],
      }),
      prisma.compra.findMany({
        where: {
          status: "ATIVA",
          dataCompra: { gte: week.start, lte: week.end },
          destinoEstoque: "COZINHA",
          insumoId: { not: null },
        },
        include: { insumo: { select: { nome: true, unidadeMedida: true } } },
        orderBy: { dataCompra: "desc" },
      }),
      prisma.produto.findMany({
        where: { ativo: true },
        orderBy: { nome: "asc" },
        include: {
          fichaTecnica: {
            orderBy: [{ insumoPrincipal: "desc" }, { createdAt: "asc" }],
            include: {
              insumo: {
                select: {
                  id: true,
                  nome: true,
                  unidadeMedida: true,
                  custoMedioUnitario: true,
                },
              },
            },
          },
        },
      }),
      prisma.complemento.findMany({
        orderBy: [{ ativo: "desc" }, { premium: "desc" }, { nome: "asc" }],
        include: {
          insumo: {
            select: {
              id: true,
              nome: true,
              unidadeMedida: true,
              estoqueAtual: true,
            },
          },
        },
      }),
      prisma.movimentacaoEstoque.findMany({
        where: {
          createdAt: { gte: week.start, lte: week.end },
          tipo: { in: ["PERDA_DERRETIMENTO", "CONSUMO_EQUIPE", "CORTESIA"] },
        },
        include: {
          insumo: { select: { nome: true, unidadeMedida: true } },
          produto: { select: { nome: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

  return (
    <EstoqueUnificadoClient
      initialTab={initialTab}
      insumos={insumos}
      compras={compras.map((c) => ({
        ...c,
        insumo: c.insumo ?? { nome: "Insumo", unidadeMedida: "UN" },
        dataCompra: c.dataCompra.toISOString(),
      }))}
      produtos={produtos}
      complementos={complementos}
      perdasSemana={perdasMovs.map((m) => ({
        id: m.id,
        estagio: m.estagio,
        tipo: m.tipo,
        itemNome: m.insumo?.nome ?? m.produto?.nome ?? "Item",
        unidadeMedida: m.insumo?.unidadeMedida ?? "UN",
        quantidade: m.quantidade,
        referencia: m.referencia,
        createdAt: m.createdAt.toISOString(),
      }))}
      weekLabel={week.label}
    />
  );
}
