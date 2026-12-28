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

  const [produtos, complementos, vendas] = await Promise.all([
    prisma.produto.findMany({
      where: { ativo: true },
      orderBy: { nome: "asc" },
      select: {
        id: true,
        nome: true,
        categoria: true,
        precoVenda: true,
        complementosGratis: true,
        estoqueAtual: true,
      },
    }),
    prisma.complemento.findMany({
      where: { ativo: true },
      orderBy: [{ premium: "asc" }, { nome: "asc" }],
      select: {
        id: true,
        nome: true,
        quantidade: true,
        precoExtra: true,
        premium: true,
        insumo: {
          select: {
            unidadeMedida: true,
            estoqueAtual: true,
          },
        },
      },
    }),
    prisma.venda.findMany({
      where: { dataVenda: { gte: week.start, lte: week.end } },
      orderBy: { dataVenda: "desc" },
      include: {
        itens: {
          include: {
            produto: { select: { nome: true } },
            complementos: {
              include: {
                complemento: { select: { nome: true, premium: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  return (
    <VendasClient
      produtos={produtos}
      complementos={complementos}
      vendas={vendas.map((v) => ({
        ...v,
        dataVenda: v.dataVenda.toISOString(),
      }))}
      weekLabel={week.label}
    />
  );
}
