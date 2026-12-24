import { prisma } from "@/lib/prisma";
import {
  getOperationalWeekRange,
  parseIsoDateLocal,
} from "@/lib/operational-week";
import { ComprasClient } from "@/components/compras/compras-client";

export const dynamic = "force-dynamic";

export default async function ComprasPage({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string }>;
}) {
  const { semana } = await searchParams;
  const week = getOperationalWeekRange(parseIsoDateLocal(semana));

  const [insumos, compras] = await Promise.all([
    prisma.insumo.findMany({
      where: { ativo: true },
      orderBy: [{ categoria: "asc" }, { nome: "asc" }],
    }),
    prisma.compra.findMany({
      where: { dataCompra: { gte: week.start, lte: week.end } },
      include: { insumo: { select: { nome: true, unidadeMedida: true } } },
      orderBy: { dataCompra: "desc" },
    }),
  ]);

  return (
    <ComprasClient
      insumos={insumos}
      compras={compras.map((c) => ({
        ...c,
        dataCompra: c.dataCompra.toISOString(),
      }))}
      weekLabel={week.label}
    />
  );
}
