import { prisma } from "@/lib/prisma";
import {
  formatIsoDateLocal,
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
  const hojeIso = formatIsoDateLocal(new Date());

  const [insumos, produtos, compras, despesas, caixaHoje, saidasCozinhaSemana] =
    await Promise.all([
      prisma.insumo.findMany({
        where: { ativo: true },
        orderBy: [{ categoria: "asc" }, { nome: "asc" }],
      }),
      prisma.produto.findMany({
        where: { ativo: true },
        select: {
          id: true,
          nome: true,
          categoria: true,
          estoqueAtual: true,
          estoqueMinimo: true,
        },
        orderBy: [{ categoria: "asc" }, { nome: "asc" }],
      }),
      prisma.compra.findMany({
        where: {
          status: "ATIVA",
          OR: [
            { dataCompra: { gte: week.start, lte: week.end } },
            { statusPagamento: "PENDENTE" },
          ],
        },
        include: {
          insumo: { select: { nome: true, unidadeMedida: true } },
          produto: { select: { nome: true } },
        },
        orderBy: { dataCompra: "desc" },
      }),
      prisma.despesa.findMany({
        where: {
          status: "ATIVA",
          OR: [
            { dataDespesa: { gte: week.start, lte: week.end } },
            { statusPagamento: "PENDENTE" },
          ],
        },
        include: { caixaSessao: { select: { status: true } } },
        orderBy: { dataDespesa: "desc" },
      }),
      prisma.caixaSessao.findUnique({
        where: { dataReferencia: hojeIso },
        select: { id: true, status: true, dataReferencia: true },
      }),
      prisma.movimentacaoEstoque.findMany({
        where: {
          estagio: "COZINHA",
          quantidade: { lt: 0 },
          createdAt: { gte: week.start, lte: week.end },
          insumoId: { not: null },
        },
        select: { insumoId: true, quantidade: true },
      }),
    ]);

  // Giro semanal real por insumo (para Sugestão Inteligente de Compra)
  const giroMap = new Map<string, number>();
  for (const mov of saidasCozinhaSemana) {
    if (!mov.insumoId) continue;
    giroMap.set(
      mov.insumoId,
      Number(((giroMap.get(mov.insumoId) ?? 0) + Math.abs(mov.quantidade)).toFixed(2))
    );
  }

  return (
    <ComprasClient
      insumos={insumos.map((i) => {
        const giroSemanal = giroMap.get(i.id) ?? 0;
        const alvoIdeal = Math.max(i.estoqueMinimo * 2, giroSemanal * 1.2);
        const faltante = Math.max(0, alvoIdeal - i.estoqueAtual);
        const sugestaoCompra =
          faltante > 0
            ? Math.ceil(faltante)
            : i.qtdValorPago > 0
              ? i.qtdValorPago
              : Math.max(1, Math.ceil(i.estoqueMinimo));
        return {
          ...i,
          giroSemanal,
          sugestaoCompra,
        };
      })}
      produtos={produtos}
      compras={compras.map((c) => ({
        id: c.id,
        destinoEstoque: c.destinoEstoque,
        fornecedor: c.fornecedor,
        notaFiscal: c.notaFiscal,
        quantidadeComprada: c.quantidadeComprada,
        valorTotal: c.valorTotal,
        statusPagamento: c.statusPagamento,
        dataVencimento: c.dataVencimento?.toISOString() ?? null,
        dataPagamento: c.dataPagamento?.toISOString() ?? null,
        dataCompra: c.dataCompra.toISOString(),
        itemNome: c.insumo?.nome ?? c.produto?.nome ?? "Item",
        unidadeMedida: c.insumo?.unidadeMedida ?? "UN",
      }))}
      despesas={despesas.map((d) => ({
        id: d.id,
        descricao: d.descricao,
        categoria: d.categoria,
        valor: d.valor,
        formaPagamento: d.formaPagamento,
        statusPagamento: d.statusPagamento,
        dataVencimento: d.dataVencimento?.toISOString() ?? null,
        dataPagamento: d.dataPagamento?.toISOString() ?? null,
        saiuDoCaixa: d.saiuDoCaixa,
        caixaFechado: d.caixaSessao?.status === "FECHADO",
        dataDespesa: d.dataDespesa.toISOString(),
      }))}
      caixaAbertoHoje={
        caixaHoje && caixaHoje.status === "ABERTO"
          ? { id: caixaHoje.id, dataReferencia: caixaHoje.dataReferencia }
          : null
      }
      weekLabel={week.label}
    />
  );
}
