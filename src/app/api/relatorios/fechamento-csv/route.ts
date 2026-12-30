import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolvePeriodFromSearchParams } from "@/lib/report-periods";
import { formatDateTimeBR } from "@/lib/formatters";

export const dynamic = "force-dynamic";

function csvCell(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  // Neutraliza Formula Injection ao abrir em Excel/Calc
  if (/^[=+\-@]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(";") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function numBR(n: number, decimals = 2): string {
  return n.toFixed(decimals).replace(".", ",");
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const tipo = (sp.get("tipo") ?? "COMPLETO").toUpperCase();
  const period = resolvePeriodFromSearchParams({
    periodo: sp.get("periodo") ?? undefined,
    ref: sp.get("ref") ?? undefined,
    semana: sp.get("semana") ?? undefined,
  });

  const [vendas, compras, despesas, ordens, insumos, produtos] = await Promise.all([
    prisma.venda.findMany({
      where: {
        dataVenda: { gte: period.start, lte: period.end },
        status: "CONCLUIDA",
      },
      include: {
        itens: {
          include: { produto: { select: { nome: true, categoria: true } } },
        },
      },
      orderBy: { dataVenda: "asc" },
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
      include: {
        insumo: { select: { nome: true, unidadeMedida: true } },
        produto: { select: { nome: true } },
      },
      orderBy: { dataCompra: "asc" },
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
        ],
      },
      orderBy: { dataDespesa: "asc" },
    }),
    prisma.ordemProducao.findMany({
      where: {
        dataProducao: { gte: period.start, lte: period.end },
        status: "CONCLUIDA",
      },
      include: { produto: { select: { nome: true } } },
      orderBy: { dataProducao: "asc" },
    }),
    prisma.insumo.findMany({
      where: { ativo: true },
      orderBy: { nome: "asc" },
    }),
    prisma.produto.findMany({
      where: { ativo: true },
      orderBy: { nome: "asc" },
    }),
  ]);

  const valorBrutoTotal = vendas.reduce((s, v) => s + v.valorTotal, 0);
  const taxaAppTotal = vendas.reduce((s, v) => s + v.taxaAppValor, 0);
  const valorLiquidoTotal = vendas.reduce(
    (s, v) => s + (v.valorLiquido || v.valorTotal - v.taxaAppValor),
    0
  );
  const cmv = vendas.reduce(
    (s, v) =>
      s +
      v.itens.reduce(
        (acc, it) => acc + it.custoUnitarioSnapshot * it.quantidade,
        0
      ),
    0
  );
  const lucroLiquidoEst = valorLiquidoTotal - cmv;
  const totalComprasPagas = compras
    .filter((c) => c.statusPagamento !== "PENDENTE")
    .reduce((s, c) => s + c.valorTotal, 0);
  const totalDespesasPagas = despesas.reduce((s, d) => s + d.valor, 0);
  const totalSaidasPagas = totalComprasPagas + totalDespesasPagas;
  const saldoCaixaPeriodo = valorLiquidoTotal - totalSaidasPagas;
  const desvioMedio =
    ordens.length > 0
      ? ordens.reduce((s, o) => s + o.desvioRendimentoPercent, 0) / ordens.length
      : 0;

  const lines: string[] = [];

  lines.push(`RELATORIO ${tipo} - SARI ACAITERIA (MINI-ERP)`);
  lines.push(`Filtro;${period.type};Periodo;${csvCell(period.label)}`);
  lines.push(`Gerado em;${csvCell(formatDateTimeBR(new Date()))}`);
  lines.push("");

  if (tipo === "COMPLETO") {
    lines.push("RESUMO FINANCEIRO E OPERACIONAL");
    lines.push("Indicador;Valor");
    lines.push(`Faturamento Bruto (R$);${numBR(valorBrutoTotal)}`);
    lines.push(`Taxas de Apps (R$);${numBR(taxaAppTotal)}`);
    lines.push(`Faturamento Liquido (R$);${numBR(valorLiquidoTotal)}`);
    lines.push(`CMV Estimado (R$);${numBR(cmv)}`);
    lines.push(`Lucro Bruto Liquido de Taxas (R$);${numBR(lucroLiquidoEst)}`);
    lines.push(`Compras Pagas no Periodo (R$);${numBR(totalComprasPagas)}`);
    lines.push(`Despesas Pagas no Periodo (R$);${numBR(totalDespesasPagas)}`);
    lines.push(`Total Saidas Pagas (R$);${numBR(totalSaidasPagas)}`);
    lines.push(`Saldo de Caixa do Periodo (R$);${numBR(saldoCaixaPeriodo)}`);
    lines.push(`Ordens de Producao Concluidas;${ordens.length}`);
    lines.push(`Desvio Medio de Rendimento (%);${numBR(desvioMedio)}%`);
    lines.push("");
  }

  if (tipo === "COMPLETO" || tipo === "VENDAS") {
    lines.push("RELATORIO DE VENDAS");
    lines.push(
      "Codigo;Data;Canal;Cliente;Pagamento;Itens;Valor Bruto (R$);Taxa App (%);Taxa App (R$);Valor Liquido (R$)"
    );
    for (const v of vendas) {
      const itensStr = v.itens
        .map((i) => `${i.quantidade}x ${i.produto.nome}`)
        .join(" | ");
      lines.push(
        [
          csvCell(v.codigo),
          csvCell(formatDateTimeBR(v.dataVenda)),
          csvCell(v.canal),
          csvCell(v.cliente),
          csvCell(v.formaPagamento),
          csvCell(itensStr),
          numBR(v.valorTotal),
          `${numBR(v.taxaAppPercent, 1)}%`,
          numBR(v.taxaAppValor),
          numBR(v.valorLiquido || v.valorTotal - v.taxaAppValor),
        ].join(";")
      );
    }
    lines.push("");
  }

  if (tipo === "COMPLETO" || tipo === "COMPRAS") {
    lines.push("RELATORIO DE COMPRAS (COZINHA)");
    lines.push(
      "Data;Insumo;Fornecedor;NF;Quantidade;Unidade;Custo Unitario (R$);Valor Total (R$)"
    );
    for (const c of compras) {
      lines.push(
        [
          csvCell(formatDateTimeBR(c.dataCompra)),
          csvCell(c.insumo?.nome ?? c.produto?.nome ?? "Item"),
          csvCell(c.fornecedor),
          csvCell(c.notaFiscal ?? ""),
          numBR(c.quantidadeComprada, 1),
          csvCell(c.insumo?.unidadeMedida ?? "UN"),
          numBR(c.custoUnitario, 4),
          numBR(c.valorTotal),
        ].join(";")
      );
    }
    lines.push("");
  }

  if (tipo === "COMPLETO" || tipo === "PRODUCAO") {
    lines.push("RELATORIO DE PRODUCAO (COZINHA -> LOJA)");
    lines.push(
      "Codigo;Data;Produto;Operador;Rendimento Teorico;Produzido Real;Desvio Qtd;Desvio %;Alerta Quebra >5%;Custo Total (R$);Custo Unit Real (R$)"
    );
    for (const op of ordens) {
      lines.push(
        [
          csvCell(op.codigo),
          csvCell(formatDateTimeBR(op.dataProducao)),
          csvCell(op.produto.nome),
          csvCell(op.operador),
          numBR(op.rendimentoTeorico),
          op.quantidadeProduzidaReal,
          numBR(op.desvioRendimentoQtd),
          `${numBR(op.desvioRendimentoPercent)}%`,
          op.desvioRendimentoPercent < -5 ? "SIM (CRITICO)" : "NAO",
          numBR(op.custoTotalProducao),
          numBR(op.custoUnitarioReal),
        ].join(";")
      );
    }
    lines.push("");
  }

  if (tipo === "COMPLETO") {
    lines.push("POSICAO ATUAL - ESTOQUE COZINHA");
    lines.push("Insumo;Categoria;Estoque Atual;Estoque Minimo;Unidade;Custo Medio (R$)");
    for (const i of insumos) {
      lines.push(
        [
          csvCell(i.nome),
          csvCell(i.categoria),
          numBR(i.estoqueAtual, 1),
          numBR(i.estoqueMinimo, 1),
          csvCell(i.unidadeMedida),
          numBR(i.custoMedioUnitario, 4),
        ].join(";")
      );
    }
    lines.push("");

    lines.push("POSICAO ATUAL - ESTOQUE LOJA");
    lines.push("Produto;Categoria;Estoque Atual (un);Estoque Minimo (un);Preco Venda (R$)");
    for (const p of produtos) {
      lines.push(
        [
          csvCell(p.nome),
          csvCell(p.categoria),
          p.estoqueAtual,
          p.estoqueMinimo,
          numBR(p.precoVenda),
        ].join(";")
      );
    }
  }

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const filename = `sari-${tipo.toLowerCase()}-${period.type.toLowerCase()}-${period.isoRef}.csv`;

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
