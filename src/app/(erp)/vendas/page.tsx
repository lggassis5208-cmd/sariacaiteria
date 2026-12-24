import { prisma } from "@/lib/prisma";
import {
  getOperationalWeekRange,
  parseIsoDateLocal,
} from "@/lib/operational-week";
import { VendasClient } from "@/components/vendas/vendas-client";

export const dynamic = "force-dynamic";

export default async function VendasPage({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string }>;
}) {
  const { semana } = await searchParams;
  const week = getOperationalWeekRange(parseIsoDateLocal(semana));

  const [produtos, vendas] = await Promise.all([
    prisma.produto.findMany({
      where: { ativo: true },
      orderBy: { nome: "asc" },
      select: {
        id: true,
        nome: true,
        categoria: true,
        precoVenda: true,
        estoqueAtual: true,
      },
    }),
    prisma.venda.findMany({
      where: { dataVenda: { gte: week.start, lte: week.end } },
      orderBy: { dataVenda: "desc" },
      include: {
        itens: {
          include: { produto: { select: { nome: true } } },
        },
      },
    }),
  ]);

  return (
    <VendasClient
      produtos={produtos}
      vendas={vendas.map((v) => ({
        ...v,
        dataVenda: v.dataVenda.toISOString(),
      }))}
      weekLabel={week.label}
    />
  );
}
