"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { registrarMovimentoKardex } from "@/lib/kardex";
import { getSaoPauloDateParts } from "@/lib/operational-week";

const transferirSchema = z.object({
  insumoId: z.string().min(1, "Selecione o item na Cozinha"),
  produtoId: z.string().min(1, "Selecione o produto na Loja"),
  quantidadeSaidaCozinha: z.coerce
    .number()
    .positive("Quantidade de saída na Cozinha deve ser maior que zero"),
  quantidadeEntradaLoja: z.coerce
    .number()
    .int()
    .positive("Quantidade de entrada na Loja deve ser um inteiro maior que zero"),
  responsavel: z.string().min(2, "Informe o responsável pela transferência"),
  motivo: z.string().min(2, "Informe o motivo da transferência"),
});

/**
 * Regra 3: Transferência interna Cozinha -> Loja para itens que não passam por produção
 * (ex: bebidas, embalagens, revenda direta). Gera saída na Cozinha e entrada na Loja
 * na mesma transação atômica, com Kardex completo e sem impacto financeiro.
 */
export async function transferirEstoqueAction(
  input: z.input<typeof transferirSchema>
) {
  const parsed = transferirSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos",
    };
  }

  const {
    insumoId,
    produtoId,
    quantidadeSaidaCozinha,
    quantidadeEntradaLoja,
    responsavel,
    motivo,
  } = parsed.data;

  try {
    const ano = getSaoPauloDateParts(new Date()).year;
    const codigo = `TRF-${ano}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    await prisma.$transaction(async (tx) => {
      const insumo = await tx.insumo.findUniqueOrThrow({
        where: { id: insumoId },
      });
      const produto = await tx.produto.findUniqueOrThrow({
        where: { id: produtoId },
      });

      const resCozinha = await tx.insumo.updateMany({
        where: {
          id: insumo.id,
          estoqueAtual: { gte: quantidadeSaidaCozinha },
        },
        data: { estoqueAtual: { decrement: quantidadeSaidaCozinha } },
      });
      if (resCozinha.count === 0) {
        throw new Error(
          `Saldo insuficiente na Cozinha para "${insumo.nome}" (disponível: ${insumo.estoqueAtual} ${insumo.unidadeMedida}).`
        );
      }

      const saldoDepoisCozinha = Number(
        (insumo.estoqueAtual - quantidadeSaidaCozinha).toFixed(4)
      );
      await registrarMovimentoKardex(tx, {
        estagio: "COZINHA",
        tipo: "SAIDA_TRANSFERENCIA",
        setorOrigem: "COZINHA",
        setorDestino: "LOJA",
        insumoId: insumo.id,
        quantidade: -quantidadeSaidaCozinha,
        unidade: insumo.unidadeMedida,
        saldoAntes: insumo.estoqueAtual,
        saldoDepois: saldoDepoisCozinha,
        responsavel,
        motivo: `Transferência para Loja (${produto.nome}): ${motivo}`,
        referencia: codigo,
      });

      const saldoAntesLoja = produto.estoqueAtual;
      const saldoDepoisLoja = saldoAntesLoja + quantidadeEntradaLoja;
      await tx.produto.update({
        where: { id: produto.id },
        data: { estoqueAtual: saldoDepoisLoja },
      });

      await registrarMovimentoKardex(tx, {
        estagio: "LOJA",
        tipo: "ENTRADA_TRANSFERENCIA",
        setorOrigem: "COZINHA",
        setorDestino: "LOJA",
        produtoId: produto.id,
        quantidade: quantidadeEntradaLoja,
        unidade: "UN",
        saldoAntes: saldoAntesLoja,
        saldoDepois: saldoDepoisLoja,
        responsavel,
        motivo: `Transferência da Cozinha (${insumo.nome}): ${motivo}`,
        referencia: codigo,
      });
    });

    revalidatePath("/estoque");
    revalidatePath("/compras");
    revalidatePath("/producao");
    revalidatePath("/vendas");
    revalidatePath("/");
    return { ok: true, codigo };
  } catch (err: unknown) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erro ao transferir estoque entre Cozinha e Loja",
    };
  }
}
