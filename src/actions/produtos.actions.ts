"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { registrarMovimentoKardex } from "@/lib/kardex";

const criarProdutoSchema = z.object({
  nome: z.string().min(2, "Nome do produto obrigatório"),
  categoria: z.enum([
    "COPO",
    "POTE",
    "BARCA",
    "TIGELA",
    "TACA",
    "BEBIDA",
    "CAIXA",
    "COMBO",
    "ADICIONAL",
  ]),
  volumeMl: z.coerce.number().int().positive().optional().nullable(),
  precoVenda: z.coerce.number().positive("Preço de venda deve ser maior que zero"),
  complementosGratis: z.coerce.number().int().min(0).default(0),
  estoqueAtual: z.coerce.number().int().min(0).default(0),
  estoqueMinimo: z.coerce.number().int().min(0).default(5),
});

const itemFichaSchema = z.object({
  produtoId: z.string().min(1),
  insumoId: z.string().min(1, "Selecione um insumo"),
  quantidadeConsumida: z.coerce.number().positive("Quantidade deve ser maior que zero"),
  taxaPerdaPercent: z.coerce.number().min(0).max(100),
  insumoPrincipal: z.boolean().default(false),
});

export async function criarProdutoAction(input: z.input<typeof criarProdutoSchema>) {
  const parsed = criarProdutoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const produto = await tx.produto.create({
        data: {
          ...parsed.data,
          volumeMl: parsed.data.volumeMl ?? null,
        },
      });
      if (produto.estoqueAtual > 0) {
        await registrarMovimentoKardex(tx, {
          estagio: "LOJA",
          tipo: "ENTRADA_INICIAL",
          setorOrigem: "CADASTRO_INICIAL",
          setorDestino: "LOJA",
          produtoId: produto.id,
          quantidade: produto.estoqueAtual,
          unidade: "UN",
          saldoAntes: 0,
          saldoDepois: produto.estoqueAtual,
          responsavel: "Gestor",
          motivo: "Saldo inicial no cadastro do produto",
          referencia: produto.id,
        });
      }
    });
    revalidatePath("/estoque");
    revalidatePath("/producao");
    revalidatePath("/vendas");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro ao cadastrar produto";
    return { ok: false, error: msg.includes("Unique") ? "Já existe um produto com este nome." : msg };
  }
}

export async function salvarItemFichaTecnicaAction(
  input: z.input<typeof itemFichaSchema>
) {
  const parsed = itemFichaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  const { produtoId, insumoId, quantidadeConsumida, taxaPerdaPercent, insumoPrincipal } =
    parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      if (insumoPrincipal) {
        await tx.fichaTecnica.updateMany({
          where: { produtoId },
          data: { insumoPrincipal: false },
        });
      }

      await tx.fichaTecnica.upsert({
        where: { produtoId_insumoId: { produtoId, insumoId } },
        update: {
          quantidadeConsumida,
          taxaPerdaPercent,
          insumoPrincipal,
        },
        create: {
          produtoId,
          insumoId,
          quantidadeConsumida,
          taxaPerdaPercent,
          insumoPrincipal,
        },
      });
    });

    revalidatePath("/estoque");
    revalidatePath("/producao");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao salvar item da ficha técnica",
    };
  }
}

export async function removerItemFichaTecnicaAction(fichaId: string) {
  try {
    await prisma.fichaTecnica.delete({ where: { id: fichaId } });
    revalidatePath("/estoque");
    revalidatePath("/producao");
    return { ok: true };
  } catch {
    return { ok: false, error: "Erro ao remover item da ficha técnica" };
  }
}

const editarProdutoSchema = z.object({
  id: z.string().min(1),
  nome: z.string().min(2, "Nome obrigatório"),
  categoria: z.enum([
    "COPO",
    "POTE",
    "BARCA",
    "TIGELA",
    "TACA",
    "BEBIDA",
    "CAIXA",
    "COMBO",
    "ADICIONAL",
  ]),
  volumeMl: z.coerce.number().int().positive().optional().nullable(),
  precoVenda: z.coerce.number().positive("Preço deve ser maior que zero"),
  complementosGratis: z.coerce.number().int().min(0).default(0),
  estoqueMinimo: z.coerce.number().int().min(0),
});

export async function editarProdutoAction(
  input: z.input<typeof editarProdutoSchema>
) {
  const parsed = editarProdutoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  const { id, ...data } = parsed.data;
  try {
    await prisma.produto.update({
      where: { id },
      data: { ...data, volumeMl: data.volumeMl ?? null },
    });
    revalidatePath("/estoque");
    revalidatePath("/vendas");
    revalidatePath("/producao");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro ao atualizar produto";
    return { ok: false, error: msg.includes("Unique") ? "Já existe um produto com este nome." : msg };
  }
}

const ajustarEstoqueProdutoSchema = z.object({
  produtoId: z.string().min(1),
  novoEstoque: z.coerce.number().int().min(0, "Estoque não pode ser negativo"),
  motivo: z.string().min(2, "Informe o motivo do ajuste"),
});

export async function ajustarEstoqueProdutoAction(
  input: z.input<typeof ajustarEstoqueProdutoSchema>
) {
  const parsed = ajustarEstoqueProdutoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  const { produtoId, novoEstoque, motivo } = parsed.data;
  try {
    await prisma.$transaction(async (tx) => {
      const produto = await tx.produto.findUniqueOrThrow({ where: { id: produtoId } });
      const diferenca = novoEstoque - produto.estoqueAtual;

      await tx.produto.update({
        where: { id: produtoId },
        data: { estoqueAtual: novoEstoque },
      });

      await registrarMovimentoKardex(tx, {
        estagio: "LOJA",
        tipo: "AJUSTE",
        setorOrigem: diferenca >= 0 ? "AJUSTE" : "LOJA",
        setorDestino: diferenca >= 0 ? "LOJA" : "AJUSTE",
        produtoId,
        quantidade: diferenca,
        unidade: "UN",
        saldoAntes: produto.estoqueAtual,
        saldoDepois: novoEstoque,
        responsavel: "Gestor",
        motivo,
        referencia: `AJUSTE: ${motivo}`,
      });
    });

    revalidatePath("/estoque");
    revalidatePath("/vendas");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao ajustar estoque da loja",
    };
  }
}

export async function desativarProdutoAction(produtoId: string) {
  try {
    await prisma.produto.update({
      where: { id: produtoId },
      data: { ativo: false },
    });
    revalidatePath("/estoque");
    revalidatePath("/vendas");
    revalidatePath("/producao");
    revalidatePath("/");
    return { ok: true };
  } catch {
    return { ok: false, error: "Erro ao remover produto" };
  }
}
