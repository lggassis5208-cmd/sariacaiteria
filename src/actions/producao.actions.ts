"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { calcularDesvioOrdemProducao } from "@/lib/production-math";

const registrarOrdemProducaoSchema = z.object({
  produtoId: z.string().min(1, "Selecione o produto produzido"),
  operador: z.string().min(2, "Informe o nome do operador"),
  quantidadeProduzidaReal: z.coerce
    .number()
    .int()
    .positive("Quantidade produzida deve ser maior que zero"),
  observacoes: z.string().optional(),
  baixas: z
    .array(
      z.object({
        insumoId: z.string().min(1),
        quantidadeBaixada: z.coerce.number().min(0),
      })
    )
    .min(1, "Informe ao menos um insumo baixado da Cozinha"),
});

export async function registrarOrdemProducaoAction(
  input: z.input<typeof registrarOrdemProducaoSchema>
) {
  const parsed = registrarOrdemProducaoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  const { produtoId, operador, quantidadeProduzidaReal, observacoes, baixas } =
    parsed.data;

  const baixasValidas = baixas.filter((b) => b.quantidadeBaixada > 0);
  if (baixasValidas.length === 0) {
    return {
      ok: false,
      error: "Informe a quantidade baixada de ao menos um insumo da Cozinha.",
    };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const produto = await tx.produto.findUniqueOrThrow({
        where: { id: produtoId },
        include: {
          fichaTecnica: {
            include: { insumo: true },
          },
        },
      });

      if (produto.fichaTecnica.length === 0) {
        throw new Error(
          "Este produto não possui Ficha Técnica cadastrada. Cadastre a receita em Estoque Loja antes de produzir."
        );
      }

      // Valida estoque disponível na Cozinha e calcula custo total real da OP
      let custoTotalProducao = 0;
      const baixasComCusto: Array<{
        insumoId: string;
        quantidadeBaixada: number;
        custoUnitarioSnapshot: number;
      }> = [];

      for (const baixa of baixasValidas) {
        const insumo = await tx.insumo.findUniqueOrThrow({
          where: { id: baixa.insumoId },
        });

        if (insumo.estoqueAtual < baixa.quantidadeBaixada) {
          throw new Error(
            `Estoque insuficiente na Cozinha para "${insumo.nome}" (disponível: ${insumo.estoqueAtual} ${insumo.unidadeMedida}).`
          );
        }

        custoTotalProducao += baixa.quantidadeBaixada * insumo.custoMedioUnitario;
        baixasComCusto.push({
          insumoId: insumo.id,
          quantidadeBaixada: baixa.quantidadeBaixada,
          custoUnitarioSnapshot: insumo.custoMedioUnitario,
        });
      }

      // Calcula Rendimento Teórico e Desvio de Rendimento
      const calculo = calcularDesvioOrdemProducao(
        produto.fichaTecnica.map((f) => ({
          insumoId: f.insumoId,
          unidadeMedida: f.insumo.unidadeMedida,
          quantidadeConsumida: f.quantidadeConsumida,
          taxaPerdaPercent: f.taxaPerdaPercent,
          insumoPrincipal: f.insumoPrincipal,
        })),
        baixasValidas,
        quantidadeProduzidaReal
      );

      const countOps = await tx.ordemProducao.count();
      const ano = new Date().getFullYear();
      const codigo = `OP-${ano}-${String(countOps + 1).padStart(4, "0")}`;

      const ordem = await tx.ordemProducao.create({
        data: {
          codigo,
          produtoId,
          operador,
          status: "CONCLUIDA",
          rendimentoTeorico: calculo.rendimentoTeoricoExato,
          quantidadeProduzidaReal,
          desvioRendimentoQtd: calculo.desvioQtd,
          desvioRendimentoPercent: calculo.desvioPercent,
          custoTotalProducao: Number(custoTotalProducao.toFixed(2)),
          custoUnitarioReal: Number(
            (custoTotalProducao / quantidadeProduzidaReal).toFixed(4)
          ),
          observacoes: observacoes || null,
          insumosConsumidos: {
            create: baixasComCusto,
          },
        },
      });

      // Baixa Estágio 1 (Estoque Cozinha)
      for (const baixa of baixasComCusto) {
        await tx.insumo.update({
          where: { id: baixa.insumoId },
          data: { estoqueAtual: { decrement: baixa.quantidadeBaixada } },
        });
        await tx.movimentacaoEstoque.create({
          data: {
            estagio: "COZINHA",
            tipo: "SAIDA_PRODUCAO",
            insumoId: baixa.insumoId,
            quantidade: -baixa.quantidadeBaixada,
            referencia: ordem.codigo,
          },
        });
      }

      // Entrada Estágio 2 (Estoque Loja)
      await tx.produto.update({
        where: { id: produtoId },
        data: { estoqueAtual: { increment: quantidadeProduzidaReal } },
      });
      await tx.movimentacaoEstoque.create({
        data: {
          estagio: "LOJA",
          tipo: "ENTRADA_PRODUCAO",
          produtoId,
          quantidade: quantidadeProduzidaReal,
          referencia: ordem.codigo,
        },
      });

      return { codigo: ordem.codigo, calculo };
    });

    revalidatePath("/producao");
    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/relatorios");
    revalidatePath("/");

    return { ok: true, data: result };
  } catch (err: unknown) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Erro ao registrar ordem de produção",
    };
  }
}

export async function cancelarOrdemProducaoAction(ordemId: string) {
  try {
    await prisma.$transaction(async (tx) => {
      const ordem = await tx.ordemProducao.findUniqueOrThrow({
        where: { id: ordemId },
        include: {
          produto: true,
          insumosConsumidos: true,
        },
      });

      if (ordem.status === "CANCELADA") {
        throw new Error("Esta Ordem de Produção já foi estornada/cancelada.");
      }

      if (ordem.produto.estoqueAtual < ordem.quantidadeProduzidaReal) {
        throw new Error(
          `Não é possível estornar ${ordem.codigo}: o estoque atual de "${ordem.produto.nome}" (${ordem.produto.estoqueAtual} un) é menor que o produzido (${ordem.quantidadeProduzidaReal} un).`
        );
      }

      // Estorna entrada na Loja
      await tx.produto.update({
        where: { id: ordem.produtoId },
        data: { estoqueAtual: { decrement: ordem.quantidadeProduzidaReal } },
      });
      await tx.movimentacaoEstoque.create({
        data: {
          estagio: "LOJA",
          tipo: "AJUSTE",
          produtoId: ordem.produtoId,
          quantidade: -ordem.quantidadeProduzidaReal,
          referencia: `ESTORNO ${ordem.codigo}`,
        },
      });

      // Devolve insumos para a Cozinha
      for (const item of ordem.insumosConsumidos) {
        await tx.insumo.update({
          where: { id: item.insumoId },
          data: { estoqueAtual: { increment: item.quantidadeBaixada } },
        });
        await tx.movimentacaoEstoque.create({
          data: {
            estagio: "COZINHA",
            tipo: "AJUSTE",
            insumoId: item.insumoId,
            quantidade: item.quantidadeBaixada,
            referencia: `ESTORNO ${ordem.codigo}`,
          },
        });
      }

      await tx.ordemProducao.update({
        where: { id: ordemId },
        data: { status: "CANCELADA" },
      });
    });

    revalidatePath("/producao");
    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/relatorios");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Erro ao cancelar ordem de produção",
    };
  }
}
