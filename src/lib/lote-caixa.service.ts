import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { registrarMovimentoKardex } from "@/lib/kardex";
import { roundMoney } from "@/lib/money";
import { getSaoPauloDateParts } from "@/lib/operational-week";

export async function abrirLoteCaixaService(
  db: PrismaClient,
  input: {
    insumoBaseId: string;
    operador: string;
    volumeCaixaMl: number;
    notaReferencia?: string;
    observacoes?: string;
  }
) {
  const ano = getSaoPauloDateParts(new Date()).year;
  const codigo = `CX-${ano}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  return db.$transaction(async (tx) => {
    const insumo = await tx.insumo.findUniqueOrThrow({
      where: { id: input.insumoBaseId },
    });

    const saldoAntes = insumo.estoqueAtual;
    const resBaixa = await tx.insumo.updateMany({
      where: {
        id: insumo.id,
        estoqueAtual: { gte: input.volumeCaixaMl },
      },
      data: { estoqueAtual: { decrement: input.volumeCaixaMl } },
    });

    if (resBaixa.count === 0) {
      throw new Error(
        `Saldo insuficiente na Cozinha para "${insumo.nome}" (disponível: ${saldoAntes} ${insumo.unidadeMedida}). Registre a nota de entrada em Compras primeiro.`
      );
    }

    const saldoDepois = Number((saldoAntes - input.volumeCaixaMl).toFixed(4));
    const custoCaixa = roundMoney(input.volumeCaixaMl * insumo.custoMedioUnitario);

    const lote = await tx.loteCaixaProducao.create({
      data: {
        codigo,
        insumoBaseId: insumo.id,
        operador: input.operador.trim(),
        status: "ABERTA",
        volumeCaixaMl: input.volumeCaixaMl,
        volumeAproveitadoMl: 0,
        perdaMl: input.volumeCaixaMl,
        perdaPercent: 100,
        totalProdutosGerados: 0,
        custoCaixa,
        notaReferencia: input.notaReferencia?.trim() || null,
        observacoes: input.observacoes?.trim() || null,
      },
    });

    await registrarMovimentoKardex(tx, {
      estagio: "COZINHA",
      tipo: "SAIDA_PRODUCAO",
      setorOrigem: "COZINHA",
      setorDestino: "LOJA",
      insumoId: insumo.id,
      quantidade: -input.volumeCaixaMl,
      unidade: insumo.unidadeMedida,
      saldoAntes,
      saldoDepois,
      responsavel: input.operador,
      motivo: `Abertura da caixa ${codigo} para produção${input.notaReferencia ? ` (NF ${input.notaReferencia})` : ""}`,
      referencia: codigo,
    });

    return lote;
  });
}

export async function adicionarProdutoLoteCaixaService(
  db: PrismaClient,
  input: {
    loteCaixaId: string;
    produtoId: string;
    quantidade: number;
    operador?: string;
  }
) {
  return db.$transaction(async (tx) => {
    const lote = await tx.loteCaixaProducao.findUniqueOrThrow({
      where: { id: input.loteCaixaId },
    });
    if (lote.status !== "ABERTA") {
      throw new Error(
        `A caixa ${lote.codigo} já está ${lote.status.toLowerCase()} e não aceita novos produtos.`
      );
    }

    const produto = await tx.produto.findUniqueOrThrow({
      where: { id: input.produtoId },
      include: {
        fichaTecnica: {
          include: { insumo: true },
        },
      },
    });

    // Determina o volume em ml por unidade a partir da ficha técnica (base) ou volumeMl do produto
    const fichaBase =
      produto.fichaTecnica.find((f) => f.insumoId === lote.insumoBaseId) ??
      produto.fichaTecnica.find((f) => f.insumoPrincipal);
    const volumeUnitarioMl =
      fichaBase?.quantidadeConsumida ?? produto.volumeMl ?? 300;
    const volumeTotalMl = Number((volumeUnitarioMl * input.quantidade).toFixed(2));

    await tx.loteCaixaItem.create({
      data: {
        loteCaixaId: lote.id,
        produtoId: produto.id,
        quantidade: input.quantidade,
        volumeUnitarioMl,
        volumeTotalMl,
      },
    });

    // Entrada imediata na Loja (pronto para vender no PDV)
    const saldoAntesLoja = produto.estoqueAtual;
    const saldoDepoisLoja = saldoAntesLoja + input.quantidade;
    await tx.produto.update({
      where: { id: produto.id },
      data: { estoqueAtual: saldoDepoisLoja },
    });

    await registrarMovimentoKardex(tx, {
      estagio: "LOJA",
      tipo: "ENTRADA_PRODUCAO",
      setorOrigem: "COZINHA",
      setorDestino: "LOJA",
      produtoId: produto.id,
      quantidade: input.quantidade,
      unidade: "UN",
      saldoAntes: saldoAntesLoja,
      saldoDepois: saldoDepoisLoja,
      responsavel: input.operador?.trim() || lote.operador,
      motivo: `Produzido a partir da caixa ${lote.codigo} (${volumeTotalMl} ml)`,
      referencia: lote.codigo,
    });

    // Recalcula aproveitamento e perda da caixa
    const novoAproveitado = Number(
      (lote.volumeAproveitadoMl + volumeTotalMl).toFixed(2)
    );
    const novaPerdaMl = Number(
      (lote.volumeCaixaMl - novoAproveitado).toFixed(2)
    );
    const novaPerdaPercent =
      lote.volumeCaixaMl > 0
        ? Number(((novaPerdaMl / lote.volumeCaixaMl) * 100).toFixed(2))
        : 0;
    const novoTotalProdutos = lote.totalProdutosGerados + input.quantidade;

    const loteAtualizado = await tx.loteCaixaProducao.update({
      where: { id: lote.id },
      data: {
        volumeAproveitadoMl: novoAproveitado,
        perdaMl: novaPerdaMl,
        perdaPercent: novaPerdaPercent,
        totalProdutosGerados: novoTotalProdutos,
      },
    });

    return {
      lote: loteAtualizado,
      produtoNome: produto.nome,
      volumeTotalMl,
    };
  });
}

export async function fecharLoteCaixaService(
  db: PrismaClient,
  input: {
    loteCaixaId: string;
    observacoes?: string;
  }
) {
  return db.$transaction(async (tx) => {
    const lote = await tx.loteCaixaProducao.findUniqueOrThrow({
      where: { id: input.loteCaixaId },
    });
    if (lote.status !== "ABERTA") {
      throw new Error(`A caixa ${lote.codigo} já foi fechada ou cancelada.`);
    }

    return tx.loteCaixaProducao.update({
      where: { id: lote.id },
      data: {
        status: "FECHADA",
        fechadaEm: new Date(),
        observacoes: input.observacoes?.trim() || lote.observacoes,
      },
    });
  });
}

export async function estornarLoteCaixaService(
  db: PrismaClient,
  loteCaixaId: string
) {
  return db.$transaction(async (tx) => {
    const lote = await tx.loteCaixaProducao.findUniqueOrThrow({
      where: { id: loteCaixaId },
      include: {
        insumoBase: true,
        itens: { include: { produto: true } },
      },
    });

    if (lote.status === "CANCELADA") {
      throw new Error(`A caixa ${lote.codigo} já foi estornada.`);
    }

    // Reverte todos os produtos enviados para a Loja (bloqueia se algum já foi vendido)
    for (const item of lote.itens) {
      const prodAtual = await tx.produto.findUniqueOrThrow({
        where: { id: item.produtoId },
      });
      const resLoja = await tx.produto.updateMany({
        where: {
          id: item.produtoId,
          estoqueAtual: { gte: item.quantidade },
        },
        data: { estoqueAtual: { decrement: item.quantidade } },
      });
      if (resLoja.count === 0) {
        throw new Error(
          `Não é possível estornar ${lote.codigo}: "${item.produto.nome}" já teve unidades vendidas na Loja.`
        );
      }

      await registrarMovimentoKardex(tx, {
        estagio: "LOJA",
        tipo: "ESTORNO",
        setorOrigem: "LOJA",
        setorDestino: "COZINHA",
        produtoId: item.produtoId,
        quantidade: -item.quantidade,
        unidade: "UN",
        saldoAntes: prodAtual.estoqueAtual,
        saldoDepois: prodAtual.estoqueAtual - item.quantidade,
        responsavel: lote.operador,
        motivo: `Estorno da caixa ${lote.codigo}`,
        referencia: `ESTORNO ${lote.codigo}`,
      });
    }

    // Devolve o volume da caixa para a Cozinha
    const insAtual = await tx.insumo.findUniqueOrThrow({
      where: { id: lote.insumoBaseId },
    });
    const saldoDepoisCoz = Number(
      (insAtual.estoqueAtual + lote.volumeCaixaMl).toFixed(4)
    );
    await tx.insumo.update({
      where: { id: lote.insumoBaseId },
      data: { estoqueAtual: saldoDepoisCoz },
    });

    await registrarMovimentoKardex(tx, {
      estagio: "COZINHA",
      tipo: "ESTORNO",
      setorOrigem: "LOJA",
      setorDestino: "COZINHA",
      insumoId: lote.insumoBaseId,
      quantidade: lote.volumeCaixaMl,
      unidade: insAtual.unidadeMedida,
      saldoAntes: insAtual.estoqueAtual,
      saldoDepois: saldoDepoisCoz,
      responsavel: lote.operador,
      motivo: `Devolução da caixa ${lote.codigo} por estorno`,
      referencia: `ESTORNO ${lote.codigo}`,
    });

    return tx.loteCaixaProducao.update({
      where: { id: lote.id },
      data: { status: "CANCELADA" },
    });
  });
}
