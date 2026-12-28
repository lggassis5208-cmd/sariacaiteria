"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/money";

const complementoSchema = z.object({
  nome: z.string().min(2, "Nome do complemento obrigatório"),
  insumoId: z.string().min(1, "Selecione o insumo da Cozinha"),
  quantidade: z.coerce
    .number()
    .positive("Porção deve ser maior que zero"),
  precoExtra: z.coerce.number().min(0, "Preço extra não pode ser negativo"),
  premium: z.boolean().default(false),
  ativo: z.boolean().default(true),
});

export async function criarComplementoAction(
  input: z.input<typeof complementoSchema>
) {
  const parsed = complementoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos",
    };
  }

  try {
    await prisma.complemento.create({
      data: {
        ...parsed.data,
        precoExtra: roundMoney(parsed.data.precoExtra),
      },
    });
    revalidatePath("/estoque");
    revalidatePath("/vendas");
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro ao cadastrar complemento";
    return {
      ok: false,
      error: msg.includes("Unique")
        ? "Já existe um complemento com este nome."
        : msg,
    };
  }
}

const editarComplementoSchema = complementoSchema.extend({
  id: z.string().min(1),
});

export async function editarComplementoAction(
  input: z.input<typeof editarComplementoSchema>
) {
  const parsed = editarComplementoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos",
    };
  }

  const { id, ...rest } = parsed.data;
  try {
    await prisma.complemento.update({
      where: { id },
      data: {
        ...rest,
        precoExtra: roundMoney(rest.precoExtra),
      },
    });
    revalidatePath("/estoque");
    revalidatePath("/vendas");
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erro ao editar complemento";
    return {
      ok: false,
      error: msg.includes("Unique")
        ? "Já existe um complemento com este nome."
        : msg,
    };
  }
}

export async function alternarAtivoComplementoAction(id: string, ativo: boolean) {
  try {
    await prisma.complemento.update({
      where: { id },
      data: { ativo },
    });
    revalidatePath("/estoque");
    revalidatePath("/vendas");
    return { ok: true };
  } catch {
    return { ok: false, error: "Erro ao alterar status do complemento" };
  }
}
