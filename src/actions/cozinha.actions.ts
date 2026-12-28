"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/money";

const criarInsumoSchema = z.object({
  nome: z.string().min(2, "Nome do insumo obrigatório"),
  categoria: z.enum(["ACAI_BASE", "ACOMPANHAMENTO", "EMBALAGEM", "OUTROS"]),
  unidadeMedida: z.enum(["ML", "G", "UN"]),
  estoqueAtual: z.coerce.number().min(0),
  estoqueMinimo: z.coerce.number().min(0),
  valorPago: z.coerce.number().min(0),
});

const registrarCompraSchema = z.object({
  insumoId: z.string().min(1, "Selecione um insumo"),
  fornecedor: z.string().min(2, "Fornecedor obrigatório"),
  notaFiscal: z.string().optional(),
  quantidadeComprada: z.coerce.number().positive("Quantidade deve ser maior que zero"),
  valorTotal: z.coerce.number().positive("Valor total deve ser maior que zero"),
  observacoes: z.string().optional(),
});

export async function criarInsumoAction(input: z.input<typeof criarInsumoSchema>) {
  const parsed = criarInsumoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  try {
    const valorPagoClean = roundMoney(parsed.data.valorPago);
    const qtdRef = parsed.data.estoqueAtual > 0 ? parsed.data.estoqueAtual : 1;
    const custoUnit = Number((valorPagoClean / qtdRef).toFixed(6));

    await prisma.insumo.create({
      data: {
        nome: parsed.data.nome,
        categoria: parsed.data.categoria,
        unidadeMedida: parsed.data.unidadeMedida,
        estoqueAtual: parsed.data.estoqueAtual,
        estoqueMinimo: parsed.data.estoqueMinimo,
        valorPago: valorPagoClean,
        qtdValorPago: qtdRef,
        custoMedioUnitario: custoUnit,
      },
    });
    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/producao");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro ao cadastrar insumo";
    return { ok: false, error: msg.includes("Unique") ? "Já existe um insumo com este nome." : msg };
  }
}

export async function registrarCompraAction(
  input: z.input<typeof registrarCompraSchema>
) {
  const parsed = registrarCompraSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  const { insumoId, fornecedor, notaFiscal, quantidadeComprada, valorTotal, observacoes } =
    parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const insumo = await tx.insumo.findUniqueOrThrow({ where: { id: insumoId } });
      const valorTotalClean = roundMoney(valorTotal);
      const custoUnitarioCompra = valorTotalClean / quantidadeComprada;
      const novoEstoque = Number((insumo.estoqueAtual + quantidadeComprada).toFixed(4));

      const compra = await tx.compra.create({
        data: {
          insumoId,
          fornecedor,
          notaFiscal: notaFiscal || null,
          quantidadeComprada,
          valorTotal: valorTotalClean,
          custoUnitario: Number(custoUnitarioCompra.toFixed(6)),
          observacoes: observacoes || null,
        },
      });

      // Salva diretamente o último valor pago (sem média ponderada)
      await tx.insumo.update({
        where: { id: insumoId },
        data: {
          estoqueAtual: novoEstoque,
          valorPago: valorTotalClean,
          qtdValorPago: quantidadeComprada,
          custoMedioUnitario: Number(custoUnitarioCompra.toFixed(6)),
        },
      });

      await tx.movimentacaoEstoque.create({
        data: {
          estagio: "COZINHA",
          tipo: "ENTRADA_COMPRA",
          insumoId,
          quantidade: quantidadeComprada,
          referencia: compra.id,
        },
      });
    });

    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/producao");
    revalidatePath("/relatorios");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao registrar compra",
    };
  }
}

const editarInsumoSchema = z.object({
  id: z.string().min(1),
  nome: z.string().min(2, "Nome obrigatório"),
  categoria: z.enum(["ACAI_BASE", "ACOMPANHAMENTO", "EMBALAGEM", "OUTROS"]),
  estoqueMinimo: z.coerce.number().min(0),
  valorPago: z.coerce.number().min(0),
  qtdValorPago: z.coerce.number().positive("Quantidade de referência deve ser maior que zero"),
});

export async function editarInsumoAction(
  input: z.input<typeof editarInsumoSchema>
) {
  const parsed = editarInsumoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  const { id, valorPago, qtdValorPago, ...rest } = parsed.data;
  try {
    await prisma.insumo.update({
      where: { id },
      data: {
        ...rest,
        valorPago,
        qtdValorPago,
        custoMedioUnitario: Number((valorPago / qtdValorPago).toFixed(6)),
      },
    });
    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/producao");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar insumo";
    return { ok: false, error: msg.includes("Unique") ? "Já existe um insumo com este nome." : msg };
  }
}

const ajustarEstoqueInsumoSchema = z.object({
  insumoId: z.string().min(1),
  novoEstoque: z.coerce.number().min(0, "Estoque não pode ser negativo"),
  motivo: z.string().min(2, "Informe o motivo do ajuste"),
});

export async function ajustarEstoqueInsumoAction(
  input: z.input<typeof ajustarEstoqueInsumoSchema>
) {
  const parsed = ajustarEstoqueInsumoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  const { insumoId, novoEstoque, motivo } = parsed.data;
  try {
    await prisma.$transaction(async (tx) => {
      const insumo = await tx.insumo.findUniqueOrThrow({ where: { id: insumoId } });
      const diferenca = Number((novoEstoque - insumo.estoqueAtual).toFixed(4));

      await tx.insumo.update({
        where: { id: insumoId },
        data: { estoqueAtual: novoEstoque },
      });

      await tx.movimentacaoEstoque.create({
        data: {
          estagio: "COZINHA",
          tipo: "AJUSTE",
          insumoId,
          quantidade: diferenca,
          referencia: `AJUSTE: ${motivo}`,
        },
      });
    });

    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/producao");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao ajustar estoque",
    };
  }
}

export async function desativarInsumoAction(insumoId: string) {
  try {
    await prisma.insumo.update({
      where: { id: insumoId },
      data: { ativo: false },
    });
    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/");
    return { ok: true };
  } catch {
    return { ok: false, error: "Erro ao remover insumo" };
  }
}

export async function estornarCompraAction(compraId: string) {
  try {
    await prisma.$transaction(async (tx) => {
      const compra = await tx.compra.findUniqueOrThrow({
        where: { id: compraId },
        include: { insumo: true },
      });

      const updated = await tx.insumo.updateMany({
        where: {
          id: compra.insumoId,
          estoqueAtual: { gte: compra.quantidadeComprada },
        },
        data: { estoqueAtual: { decrement: compra.quantidadeComprada } },
      });

      if (updated.count === 0) {
        throw new Error(
          `Não é possível estornar: o estoque atual de "${compra.insumo.nome}" é menor que a quantidade comprada.`
        );
      }

      await tx.movimentacaoEstoque.create({
        data: {
          estagio: "COZINHA",
          tipo: "AJUSTE",
          insumoId: compra.insumoId,
          quantidade: -compra.quantidadeComprada,
          referencia: `ESTORNO COMPRA ${compra.notaFiscal || compra.id.slice(0, 6)}`,
        },
      });

      await tx.compra.delete({ where: { id: compraId } });

      // Restaura o valorPago e custo unitário da compra anterior mais recente (se existir)
      const compraAnterior = await tx.compra.findFirst({
        where: { insumoId: compra.insumoId },
        orderBy: [{ dataCompra: "desc" }, { createdAt: "desc" }],
      });

      if (compraAnterior) {
        await tx.insumo.update({
          where: { id: compra.insumoId },
          data: {
            valorPago: compraAnterior.valorTotal,
            qtdValorPago: compraAnterior.quantidadeComprada,
            custoMedioUnitario: Number(compraAnterior.custoUnitario.toFixed(6)),
          },
        });
      }
    });

    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/producao");
    revalidatePath("/relatorios");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao estornar compra",
    };
  }
}
