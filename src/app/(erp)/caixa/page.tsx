import { prisma } from "@/lib/prisma";
import {
  formatIsoDateLocal,
  getOperationalWeekRange,
  parseIsoDateLocal,
} from "@/lib/operational-week";
import {
  calcularEsperadoGaveta,
  getDayRangeSaoPaulo,
} from "@/lib/caixa.service";
import { addMoney } from "@/lib/money";
import {
  CaixaClient,
  type ConferenciaMeios,
} from "@/components/caixa/caixa-client";

export const dynamic = "force-dynamic";

function agregarConferencia(
  vendas: Array<{
    canal: string;
    formaPagamento: string;
    valorTotal: number;
    valorLiquido: number;
    taxaAppValor: number;
  }>
): ConferenciaMeios {
  const sum = (
    fn: (v: (typeof vendas)[number]) => boolean,
    field: "bruto" | "liquido" = "bruto"
  ) =>
    addMoney(
      0,
      ...vendas
        .filter(fn)
        .map((v) =>
          field === "bruto"
            ? v.valorTotal
            : (v.valorLiquido ?? v.valorTotal - v.taxaAppValor)
        )
    );

  return {
    dinheiroBalcao: sum(
      (v) => v.canal === "BALCAO" && v.formaPagamento === "DINHEIRO"
    ),
    pixBalcao: sum((v) => v.canal === "BALCAO" && v.formaPagamento === "PIX"),
    debitoBalcao: sum(
      (v) => v.canal === "BALCAO" && v.formaPagamento === "DEBITO"
    ),
    creditoBalcao: sum(
      (v) => v.canal === "BALCAO" && v.formaPagamento === "CREDITO"
    ),
    ifoodBruto: sum((v) => v.canal === "IFOOD", "bruto"),
    ifoodLiquido: sum((v) => v.canal === "IFOOD", "liquido"),
    loja991Bruto: sum((v) => v.canal === "LOJA_99_1", "bruto"),
    loja991Liquido: sum((v) => v.canal === "LOJA_99_1", "liquido"),
    loja992Bruto: sum((v) => v.canal === "LOJA_99_2", "bruto"),
    loja992Liquido: sum((v) => v.canal === "LOJA_99_2", "liquido"),
  };
}

export default async function CaixaPage({
  searchParams,
}: {
  searchParams: Promise<{ dia?: string; semana?: string }>;
}) {
  const sp = await searchParams;
  const diaIso = sp.dia && /^\d{4}-\d{2}-\d{2}$/.test(sp.dia)
    ? sp.dia
    : formatIsoDateLocal(new Date());

  const { start: diaStart, end: diaEnd } = getDayRangeSaoPaulo(diaIso);
  const week = getOperationalWeekRange(parseIsoDateLocal(sp.semana));
  const weekStartIso = formatIsoDateLocal(week.start);
  const weekEndIso = formatIsoDateLocal(week.end);

  const [caixaDia, vendasDia, vendasSemana, caixasSemana, despesasSemana] =
    await Promise.all([
      prisma.caixaSessao.findUnique({
        where: { dataReferencia: diaIso },
        include: {
          movimentos: { orderBy: { criadoEm: "desc" } },
          despesas: { where: { status: "ATIVA" } },
        },
      }),
      prisma.venda.findMany({
        where: {
          dataVenda: { gte: diaStart, lte: diaEnd },
          status: "CONCLUIDA",
        },
        select: {
          canal: true,
          formaPagamento: true,
          valorTotal: true,
          valorLiquido: true,
          taxaAppValor: true,
        },
      }),
      prisma.venda.findMany({
        where: {
          dataVenda: { gte: week.start, lte: week.end },
          status: "CONCLUIDA",
        },
        select: {
          canal: true,
          formaPagamento: true,
          valorTotal: true,
          valorLiquido: true,
          taxaAppValor: true,
        },
      }),
      prisma.caixaSessao.findMany({
        where: {
          dataReferencia: { gte: weekStartIso, lte: weekEndIso },
        },
        include: { movimentos: { orderBy: { criadoEm: "desc" } } },
        orderBy: { dataReferencia: "desc" },
      }),
      prisma.despesa.findMany({
        where: {
          status: "ATIVA",
          dataDespesa: { gte: week.start, lte: week.end },
        },
        include: { caixaSessao: { select: { status: true } } },
        orderBy: { dataDespesa: "desc" },
      }),
    ]);

  const conferenciaDia = agregarConferencia(vendasDia);
  const conferenciaSemana = agregarConferencia(vendasSemana);

  const suprimentosDia = caixaDia
    ? addMoney(
        0,
        ...caixaDia.movimentos
          .filter((m) => m.tipo === "SUPRIMENTO")
          .map((m) => m.valor)
      )
    : 0;
  const sangriasDia = caixaDia
    ? addMoney(
        0,
        ...caixaDia.movimentos
          .filter((m) => m.tipo === "SANGRIA")
          .map((m) => m.valor)
      )
    : 0;
  const despesasGavetaDia = caixaDia
    ? addMoney(
        0,
        ...caixaDia.despesas
          .filter((d) => d.saiuDoCaixa && d.statusPagamento !== "PENDENTE")
          .map((d) => d.valor)
      )
    : 0;

  const esperadoGavetaDia = caixaDia
    ? calcularEsperadoGaveta({
        valorAbertura: caixaDia.valorAbertura,
        vendasDinheiro: conferenciaDia.dinheiroBalcao,
        suprimentos: suprimentosDia,
        sangrias: sangriasDia,
        despesasGaveta: despesasGavetaDia,
      })
    : 0;

  const totalDespesasSemana = addMoney(
    0,
    ...despesasSemana
      .filter((d) => d.statusPagamento !== "PENDENTE")
      .map((d) => d.valor)
  );

  return (
    <CaixaClient
      diaIso={diaIso}
      weekLabel={week.label}
      caixaDia={
        caixaDia
          ? {
              ...caixaDia,
              abertoEm: caixaDia.abertoEm.toISOString(),
              fechadoEm: caixaDia.fechadoEm?.toISOString() ?? null,
              movimentos: caixaDia.movimentos.map((m) => ({
                ...m,
                criadoEm: m.criadoEm.toISOString(),
              })),
            }
          : null
      }
      esperadoGavetaDia={esperadoGavetaDia}
      suprimentosDia={suprimentosDia}
      sangriasDia={sangriasDia}
      despesasGavetaDia={despesasGavetaDia}
      conferenciaDia={conferenciaDia}
      conferenciaSemana={conferenciaSemana}
      caixasSemana={caixasSemana.map((cx) => ({
        ...cx,
        abertoEm: cx.abertoEm.toISOString(),
        fechadoEm: cx.fechadoEm?.toISOString() ?? null,
        movimentos: cx.movimentos.map((m) => ({
          ...m,
          criadoEm: m.criadoEm.toISOString(),
        })),
      }))}
      despesasSemana={despesasSemana.map((d) => ({
        id: d.id,
        descricao: d.descricao,
        categoria: d.categoria,
        valor: d.valor,
        formaPagamento: d.formaPagamento,
        saiuDoCaixa: d.saiuDoCaixa,
        caixaFechado: d.caixaSessao?.status === "FECHADO",
        dataDespesa: d.dataDespesa.toISOString(),
      }))}
      totalDespesasSemana={totalDespesasSemana}
    />
  );
}
