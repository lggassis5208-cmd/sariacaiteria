import { prisma } from "@/lib/prisma";
import {
  getOperationalWeekRange,
  parseIsoDateLocal,
} from "@/lib/operational-week";
import { ProducaoClient } from "@/components/producao/producao-client";

export const dynamic = "force-dynamic";

export default async function ProducaoPage({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string }>;
}) {
  const { semana } = await searchParams;
  const week = getOperationalWeekRange(parseIsoDateLocal(semana));

  const [produtos, ordens] = await Promise.all([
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
                estoqueAtual: true,
                custoMedioUnitario: true,
              },
            },
          },
        },
      },
    }),
    prisma.ordemProducao.findMany({
      where: { dataProducao: { gte: week.start, lte: week.end } },
      include: { produto: { select: { nome: true } } },
      orderBy: { dataProducao: "desc" },
    }),
  ]);

  return (
    <ProducaoClient
      produtos={produtos}
      ordens={ordens.map((o) => ({
        ...o,
        dataProducao: o.dataProducao.toISOString(),
      }))}
      weekLabel={week.label}
    />
  );
}
