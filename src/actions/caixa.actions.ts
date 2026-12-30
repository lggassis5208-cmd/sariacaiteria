"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  abrirCaixaService,
  darBaixaDespesaService,
  excluirDespesaService,
  fecharCaixaService,
  registrarDespesaService,
  registrarMovimentoCaixaService,
} from "@/lib/caixa.service";

const abrirCaixaSchema = z.object({
  dataReferencia: z.string().optional(),
  operadorAbertura: z.string().min(2, "Informe o nome de quem abriu o caixa"),
  valorAbertura: z.coerce.number().min(0, "Troco inicial não pode ser negativo"),
  observacoes: z.string().optional(),
});

export async function abrirCaixaAction(
  input: z.input<typeof abrirCaixaSchema>
) {
  const parsed = abrirCaixaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  try {
    await abrirCaixaService(prisma, parsed.data);
    revalidatePath("/caixa");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao abrir caixa",
    };
  }
}

const movimentoCaixaSchema = z.object({
  caixaSessaoId: z.string().min(1),
  tipo: z.enum(["SANGRIA", "SUPRIMENTO"]),
  valor: z.coerce.number().positive("Valor deve ser maior que zero"),
  motivo: z.string().min(2, "Informe o motivo"),
});

export async function registrarMovimentoCaixaAction(
  input: z.input<typeof movimentoCaixaSchema>
) {
  const parsed = movimentoCaixaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  try {
    await registrarMovimentoCaixaService(prisma, parsed.data);
    revalidatePath("/caixa");
    revalidatePath("/compras");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao registrar movimento",
    };
  }
}

const despesaSchema = z.object({
  descricao: z.string().min(2, "Informe a descrição da despesa"),
  categoria: z.enum([
    "ALUGUEL",
    "ENERGIA_AGUA",
    "EQUIPE",
    "MOTOBOY",
    "MANUTENCAO",
    "OUTROS",
  ]),
  valor: z.coerce.number().positive("Valor deve ser maior que zero"),
  formaPagamento: z.enum(["DINHEIRO", "PIX", "CREDITO", "DEBITO", "BOLETO"]),
  saiuDoCaixa: z.boolean().default(false),
  statusPagamento: z.enum(["PAGO", "PENDENTE"]).default("PAGO"),
  dataVencimentoIso: z.string().optional(),
  dataDespesaIso: z.string().optional(),
  observacoes: z.string().optional(),
});

export async function registrarDespesaAction(
  input: z.input<typeof despesaSchema>
) {
  const parsed = despesaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  try {
    await registrarDespesaService(prisma, parsed.data);
    revalidatePath("/caixa");
    revalidatePath("/compras");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao lançar despesa",
    };
  }
}

export async function darBaixaDespesaAction(
  despesaId: string,
  saiuDoCaixa = false
) {
  try {
    await darBaixaDespesaService(prisma, despesaId, saiuDoCaixa);
    revalidatePath("/caixa");
    revalidatePath("/compras");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao dar baixa na despesa",
    };
  }
}

export async function excluirDespesaAction(despesaId: string) {
  try {
    await excluirDespesaService(prisma, despesaId);
    revalidatePath("/caixa");
    revalidatePath("/compras");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao excluir despesa",
    };
  }
}

const fecharCaixaSchema = z.object({
  caixaSessaoId: z.string().min(1),
  operadorFechamento: z.string().min(2, "Informe quem está fechando o caixa"),
  valorContadoDinheiro: z.coerce
    .number()
    .min(0, "Valor contado não pode ser negativo"),
  observacoes: z.string().optional(),
});

export async function fecharCaixaAction(
  input: z.input<typeof fecharCaixaSchema>
) {
  const parsed = fecharCaixaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  try {
    await fecharCaixaService(prisma, parsed.data);
    revalidatePath("/caixa");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao fechar caixa",
    };
  }
}
