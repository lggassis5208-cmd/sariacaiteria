"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  abrirLoteCaixaService,
  adicionarProdutoLoteCaixaService,
  estornarLoteCaixaService,
  fecharLoteCaixaService,
} from "@/lib/lote-caixa.service";

const abrirLoteSchema = z.object({
  insumoBaseId: z.string().min(1, "Escolha qual base de açaí/creme está abrindo"),
  operador: z.string().min(2, "Informe quem está abrindo a caixa"),
  volumeCaixaMl: z.coerce
    .number()
    .positive("Volume da caixa deve ser maior que zero"),
  notaReferencia: z.string().optional(),
  observacoes: z.string().optional(),
});

export async function abrirLoteCaixaAction(
  input: z.input<typeof abrirLoteSchema>
) {
  const parsed = abrirLoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos",
    };
  }

  try {
    const lote = await abrirLoteCaixaService(prisma, parsed.data);
    revalidatePath("/producao");
    revalidatePath("/estoque");
    revalidatePath("/compras");
    revalidatePath("/");
    return { ok: true, codigo: lote.codigo };
  } catch (err: unknown) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Erro ao abrir caixa na Cozinha",
    };
  }
}

const adicionarProdutoSchema = z.object({
  loteCaixaId: z.string().min(1),
  produtoId: z.string().min(1, "Escolha o produto pronto"),
  quantidade: z.coerce
    .number()
    .int()
    .positive("Informe ao menos 1 unidade"),
  operador: z.string().optional(),
});

export async function adicionarProdutoLoteCaixaAction(
  input: z.input<typeof adicionarProdutoSchema>
) {
  const parsed = adicionarProdutoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos",
    };
  }

  try {
    const res = await adicionarProdutoLoteCaixaService(prisma, parsed.data);
    revalidatePath("/producao");
    revalidatePath("/estoque");
    revalidatePath("/vendas");
    revalidatePath("/");
    return {
      ok: true,
      produtoNome: res.produtoNome,
      volumeTotalMl: res.volumeTotalMl,
      perdaPercent: res.lote.perdaPercent,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erro ao enviar produto para a Loja",
    };
  }
}

export async function fecharLoteCaixaAction(
  loteCaixaId: string,
  observacoes?: string
) {
  try {
    const lote = await fecharLoteCaixaService(prisma, {
      loteCaixaId,
      observacoes,
    });
    revalidatePath("/producao");
    revalidatePath("/");
    return {
      ok: true,
      codigo: lote.codigo,
      totalProdutos: lote.totalProdutosGerados,
      perdaPercent: lote.perdaPercent,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao fechar caixa",
    };
  }
}

export async function estornarLoteCaixaAction(loteCaixaId: string) {
  try {
    const lote = await estornarLoteCaixaService(prisma, loteCaixaId);
    revalidatePath("/producao");
    revalidatePath("/estoque");
    revalidatePath("/vendas");
    revalidatePath("/compras");
    revalidatePath("/");
    return { ok: true, codigo: lote.codigo };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao estornar caixa",
    };
  }
}
