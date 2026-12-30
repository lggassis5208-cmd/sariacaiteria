"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { registrarMovimentoKardex } from "@/lib/kardex";

const MOTIVO_LABELS: Record<string, string> = {
  PERDA_DERRETIMENTO: "Perda / Derretimento",
  CONSUMO_EQUIPE: "Consumo da Equipe",
  CORTESIA: "Cortesia",
};

const registrarPerdaSchema = z
  .object({
    estagio: z.enum(["COZINHA", "LOJA"]),
    insumoId: z.string().optional(),
    produtoId: z.string().optional(),
    quantidade: z.coerce
      .number()
      .positive("Informe uma quantidade maior que zero"),
    motivoTipo: z.enum(["PERDA_DERRETIMENTO", "CONSUMO_EQUIPE", "CORTESIA"]),
    observacao: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.estagio === "COZINHA" && !data.insumoId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Selecione o insumo da Cozinha",
        path: ["insumoId"],
      });
    }
    if (data.estagio === "LOJA" && !data.produtoId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Selecione o produto da Loja",
        path: ["produtoId"],
      });
    }
  });

export async function registrarPerdaAction(
  input: z.input<typeof registrarPerdaSchema>
) {
  const parsed = registrarPerdaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos",
    };
  }

  const { estagio, insumoId, produtoId, quantidade, motivoTipo, observacao } =
    parsed.data;
  const motivoBase = MOTIVO_LABELS[motivoTipo] ?? motivoTipo;
  const referencia = observacao?.trim()
    ? `${motivoBase}: ${observacao.trim()}`
    : motivoBase;

  try {
    await prisma.$transaction(async (tx) => {
      if (estagio === "COZINHA") {
        const insumo = await tx.insumo.findUniqueOrThrow({
          where: { id: insumoId! },
        });
        const res = await tx.insumo.updateMany({
          where: {
            id: insumo.id,
            estoqueAtual: { gte: quantidade },
          },
          data: { estoqueAtual: { decrement: quantidade } },
        });
        if (res.count === 0) {
          throw new Error(
            `Saldo insuficiente em "${insumo.nome}" (disponível: ${insumo.estoqueAtual} ${insumo.unidadeMedida}).`
          );
        }
        const saldoAntes = insumo.estoqueAtual;
        const saldoDepois = Number((saldoAntes - quantidade).toFixed(4));
        await registrarMovimentoKardex(tx, {
          estagio: "COZINHA",
          tipo: motivoTipo,
          setorOrigem: "COZINHA",
          setorDestino: motivoTipo,
          insumoId: insumo.id,
          quantidade: -quantidade,
          unidade: insumo.unidadeMedida,
          saldoAntes,
          saldoDepois,
          responsavel: "Operador",
          motivo: referencia,
          referencia,
        });
      } else {
        const qtdInt = Math.round(quantidade);
        if (qtdInt <= 0) {
          throw new Error("Informe ao menos 1 unidade para baixa na Loja.");
        }
        const produto = await tx.produto.findUniqueOrThrow({
          where: { id: produtoId! },
        });
        const res = await tx.produto.updateMany({
          where: {
            id: produto.id,
            estoqueAtual: { gte: qtdInt },
          },
          data: { estoqueAtual: { decrement: qtdInt } },
        });
        if (res.count === 0) {
          throw new Error(
            `Saldo insuficiente em "${produto.nome}" (disponível: ${produto.estoqueAtual} un).`
          );
        }
        const saldoAntes = produto.estoqueAtual;
        const saldoDepois = saldoAntes - qtdInt;
        await registrarMovimentoKardex(tx, {
          estagio: "LOJA",
          tipo: motivoTipo,
          setorOrigem: "LOJA",
          setorDestino: motivoTipo,
          produtoId: produto.id,
          quantidade: -qtdInt,
          unidade: "UN",
          saldoAntes,
          saldoDepois,
          responsavel: "Operador",
          motivo: referencia,
          referencia,
        });
      }
    });

    revalidatePath("/estoque");
    revalidatePath("/compras");
    revalidatePath("/producao");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erro ao registrar perda/consumo",
    };
  }
}
