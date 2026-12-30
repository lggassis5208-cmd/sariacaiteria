import { prisma } from "@/lib/prisma";
import {
  getOperationalWeekRange,
  parseIsoDateLocal,
} from "@/lib/operational-week";
import { LoteCaixaClient } from "@/components/producao/lote-caixa-client";
import { ProducaoClient } from "@/components/producao/producao-client";

export const dynamic = "force-dynamic";

export default async function ProducaoPage({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string }>;
}) {
  const { semana } = await searchParams;
  const week = getOperationalWeekRange(parseIsoDateLocal(semana));

  const [insumosBase, produtos, lotesAbertos, lotesHistorico, ordens] =
    await Promise.all([
      prisma.insumo.findMany({
        where: {
          ativo: true,
          unidadeMedida: "ML",
        },
        orderBy: [{ categoria: "asc" }, { nome: "asc" }],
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
                  estoqueAtual: true,
                  custoMedioUnitario: true,
                },
              },
            },
          },
        },
      }),
      prisma.loteCaixaProducao.findMany({
        where: { status: "ABERTA" },
        include: {
          insumoBase: { select: { nome: true, unidadeMedida: true } },
          itens: {
            include: { produto: { select: { nome: true } } },
            orderBy: { criadoEm: "desc" },
          },
        },
        orderBy: { abertaEm: "desc" },
      }),
      prisma.loteCaixaProducao.findMany({
        where: {
          status: { in: ["FECHADA", "CANCELADA"] },
          abertaEm: { gte: week.start, lte: week.end },
        },
        include: {
          insumoBase: { select: { nome: true, unidadeMedida: true } },
          itens: {
            include: { produto: { select: { nome: true } } },
            orderBy: { criadoEm: "asc" },
          },
        },
        orderBy: { abertaEm: "desc" },
      }),
      prisma.ordemProducao.findMany({
        where: { dataProducao: { gte: week.start, lte: week.end } },
        include: { produto: { select: { nome: true } } },
        orderBy: { dataProducao: "desc" },
      }),
    ]);

  const serializeLote = (l: (typeof lotesAbertos)[number]) => ({
    ...l,
    abertaEm: l.abertaEm.toISOString(),
    fechadaEm: l.fechadaEm?.toISOString() ?? null,
    itens: l.itens.map((it) => ({
      ...it,
      criadoEm: it.criadoEm.toISOString(),
    })),
  });

  return (
    <div className="space-y-8">
      {/* Experiência principal: Controle à risca por Caixa de 10L (múltiplos produtos por caixa) */}
      <LoteCaixaClient
        insumosBase={insumosBase}
        produtos={produtos.map((p) => ({
          id: p.id,
          nome: p.nome,
          categoria: p.categoria,
          volumeMl: p.volumeMl,
          estoqueAtual: p.estoqueAtual,
        }))}
        lotesAbertos={lotesAbertos.map(serializeLote)}
        lotesHistorico={lotesHistorico.map(serializeLote)}
        weekLabel={week.label}
      />

      {/* Modo avançado / histórico de ordens individuais */}
      <details className="rounded-lg border border-[#E4E4E7] bg-white p-4">
        <summary className="cursor-pointer text-sm font-semibold text-[#18181B]">
          Produção individual por receita (modo avançado)
        </summary>
        <div className="mt-4">
          <ProducaoClient
            produtos={produtos}
            ordens={ordens.map((o) => ({
              ...o,
              dataProducao: o.dataProducao.toISOString(),
            }))}
            weekLabel={week.label}
          />
        </div>
      </details>
    </div>
  );
}
