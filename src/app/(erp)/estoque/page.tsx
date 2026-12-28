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

  const [insumos, compras, produtos, complementos] = await Promise.all([
    prisma.insumo.findMany({
      where: { ativo: true },
      orderBy: [{ categoria: "asc" }, { nome: "asc" }],
    }),
    prisma.compra.findMany({
      where: { dataCompra: { gte: week.start, lte: week.end } },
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
  ]);

  return (
    <EstoqueUnificadoClient
      initialTab={initialTab}
      insumos={insumos}
      compras={compras.map((c) => ({
        ...c,
        dataCompra: c.dataCompra.toISOString(),
      }))}
      produtos={produtos}
      complementos={complementos}
      weekLabel={week.label}
    />
  );
}
