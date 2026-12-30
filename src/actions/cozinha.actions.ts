"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/money";
import { parseIsoDateLocal } from "@/lib/operational-week";
import { registrarMovimentoKardex } from "@/lib/kardex";

const criarInsumoSchema = z.object({
  nome: z.string().min(2, "Nome do insumo obrigatório"),
  categoria: z.enum(["ACAI_BASE", "ACOMPANHAMENTO", "EMBALAGEM", "OUTROS"]),
  unidadeMedida: z.enum(["ML", "G", "UN"]),
  estoqueAtual: z.coerce.number().min(0),
  estoqueMinimo: z.coerce.number().min(0),
  valorPago: z.coerce.number().min(0),
});

const registrarCompraSchema = z
  .object({
    destinoEstoque: z.enum(["COZINHA", "LOJA"]).default("COZINHA"),
    insumoId: z.string().optional(),
    produtoId: z.string().optional(),
    fornecedor: z.string().min(2, "Fornecedor obrigatório"),
    notaFiscal: z.string().optional(),
    quantidadeComprada: z.coerce
      .number()
      .positive("Quantidade deve ser maior que zero"),
    valorTotal: z.coerce
      .number()
      .positive("Valor total deve ser maior que zero"),
    statusPagamento: z.enum(["PAGO", "PENDENTE"]).default("PAGO"),
    dataVencimentoIso: z.string().optional(),
    observacoes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.destinoEstoque === "COZINHA" && !data.insumoId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Selecione um insumo da Cozinha",
        path: ["insumoId"],
      });
    }
    if (data.destinoEstoque === "LOJA" && !data.produtoId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Selecione um produto da Loja",
        path: ["produtoId"],
      });
    }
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

    await prisma.$transaction(async (tx) => {
      const insumo = await tx.insumo.create({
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
      if (insumo.estoqueAtual > 0) {
        await registrarMovimentoKardex(tx, {
          estagio: "COZINHA",
          tipo: "ENTRADA_INICIAL",
          setorOrigem: "CADASTRO_INICIAL",
          setorDestino: "COZINHA",
          insumoId: insumo.id,
          quantidade: insumo.estoqueAtual,
          unidade: insumo.unidadeMedida,
          saldoAntes: 0,
          saldoDepois: insumo.estoqueAtual,
          responsavel: "Gestor",
          motivo: "Saldo inicial no cadastro do insumo",
          referencia: insumo.id,
        });
      }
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

  const {
    destinoEstoque,
    insumoId,
    produtoId,
    fornecedor,
    notaFiscal,
    quantidadeComprada,
    valorTotal,
    statusPagamento,
    dataVencimentoIso,
    observacoes,
  } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const valorTotalClean = roundMoney(valorTotal);
      const dataVencimento = dataVencimentoIso
        ? parseIsoDateLocal(dataVencimentoIso)
        : null;
      const dataPagamento = statusPagamento === "PAGO" ? new Date() : null;

      if (destinoEstoque === "LOJA") {
        const qtdInt = Math.round(quantidadeComprada);
        if (qtdInt <= 0) {
          throw new Error("Quantidade para estoque da Loja deve ser ao menos 1 unidade.");
        }
        const produto = await tx.produto.findUniqueOrThrow({
          where: { id: produtoId! },
        });
        const custoUnitarioCompra = valorTotalClean / qtdInt;

        const compra = await tx.compra.create({
          data: {
            destinoEstoque: "LOJA",
            produtoId: produto.id,
            fornecedor,
            notaFiscal: notaFiscal || null,
            quantidadeComprada: qtdInt,
            valorTotal: valorTotalClean,
            custoUnitario: Number(custoUnitarioCompra.toFixed(6)),
            statusPagamento,
            dataVencimento,
            dataPagamento,
            observacoes: observacoes || null,
          },
        });

        const saldoAntes = produto.estoqueAtual;
        const saldoDepois = saldoAntes + qtdInt;
        await tx.produto.update({
          where: { id: produto.id },
          data: { estoqueAtual: saldoDepois },
        });

        await registrarMovimentoKardex(tx, {
          estagio: "LOJA",
          tipo: "ENTRADA_COMPRA",
          setorOrigem: "FORNECEDOR",
          setorDestino: "LOJA",
          produtoId: produto.id,
          quantidade: qtdInt,
          unidade: "UN",
          saldoAntes,
          saldoDepois,
          responsavel: "Gestor",
          motivo: `Compra de ${fornecedor}${notaFiscal ? ` (NF ${notaFiscal})` : ""}`,
          referencia: compra.id,
        });
      } else {
        const insumo = await tx.insumo.findUniqueOrThrow({
          where: { id: insumoId! },
        });
        const custoUnitarioCompra = valorTotalClean / quantidadeComprada;
        const saldoAntes = insumo.estoqueAtual;
        const novoEstoque = Number(
          (saldoAntes + quantidadeComprada).toFixed(4)
        );

        const compra = await tx.compra.create({
          data: {
            destinoEstoque: "COZINHA",
            insumoId: insumo.id,
            fornecedor,
            notaFiscal: notaFiscal || null,
            quantidadeComprada,
            valorTotal: valorTotalClean,
            custoUnitario: Number(custoUnitarioCompra.toFixed(6)),
            statusPagamento,
            dataVencimento,
            dataPagamento,
            observacoes: observacoes || null,
          },
        });

        // Salva diretamente o último valor pago (sem média ponderada)
        await tx.insumo.update({
          where: { id: insumo.id },
          data: {
            estoqueAtual: novoEstoque,
            valorPago: valorTotalClean,
            qtdValorPago: quantidadeComprada,
            custoMedioUnitario: Number(custoUnitarioCompra.toFixed(6)),
          },
        });

        await registrarMovimentoKardex(tx, {
          estagio: "COZINHA",
          tipo: "ENTRADA_COMPRA",
          setorOrigem: "FORNECEDOR",
          setorDestino: "COZINHA",
          insumoId: insumo.id,
          quantidade: quantidadeComprada,
          unidade: insumo.unidadeMedida,
          saldoAntes,
          saldoDepois: novoEstoque,
          responsavel: "Gestor",
          motivo: `Compra de ${fornecedor}${notaFiscal ? ` (NF ${notaFiscal})` : ""}`,
          referencia: compra.id,
        });
      }
    });

    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/producao");
    revalidatePath("/caixa");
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

export async function darBaixaCompraAction(compraId: string) {
  try {
    await prisma.$transaction(async (tx) => {
      const compra = await tx.compra.findUniqueOrThrow({
        where: { id: compraId },
      });
      if (compra.statusPagamento === "PAGO") {
        throw new Error("Esta compra já está marcada como paga.");
      }
      await tx.compra.update({
        where: { id: compraId },
        data: {
          statusPagamento: "PAGO",
          dataPagamento: new Date(),
        },
      });
    });

    revalidatePath("/compras");
    revalidatePath("/caixa");
    revalidatePath("/relatorios");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao dar baixa na compra",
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

      await registrarMovimentoKardex(tx, {
        estagio: "COZINHA",
        tipo: "AJUSTE",
        setorOrigem: diferenca >= 0 ? "AJUSTE" : "COZINHA",
        setorDestino: diferenca >= 0 ? "COZINHA" : "AJUSTE",
        insumoId,
        quantidade: diferenca,
        unidade: insumo.unidadeMedida,
        saldoAntes: insumo.estoqueAtual,
        saldoDepois: novoEstoque,
        responsavel: "Gestor",
        motivo,
        referencia: `AJUSTE: ${motivo}`,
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
        include: { insumo: true, produto: true },
      });

      if (compra.status === "ESTORNADA") {
        throw new Error("Esta compra já foi estornada.");
      }

      const docRef = `ESTORNO COMPRA ${compra.notaFiscal || compra.id.slice(0, 6)}`;

      if (compra.destinoEstoque === "LOJA" && compra.produtoId && compra.produto) {
        const qtdInt = Math.round(compra.quantidadeComprada);
        const saldoAntes = compra.produto.estoqueAtual;
        const updated = await tx.produto.updateMany({
          where: {
            id: compra.produtoId,
            estoqueAtual: { gte: qtdInt },
          },
          data: { estoqueAtual: { decrement: qtdInt } },
        });
        if (updated.count === 0) {
          throw new Error(
            `Não é possível estornar: o estoque atual de "${compra.produto.nome}" na Loja é menor que a quantidade comprada.`
          );
        }

        await registrarMovimentoKardex(tx, {
          estagio: "LOJA",
          tipo: "ESTORNO",
          setorOrigem: "LOJA",
          setorDestino: "FORNECEDOR",
          produtoId: compra.produtoId,
          quantidade: -qtdInt,
          unidade: "UN",
          saldoAntes,
          saldoDepois: saldoAntes - qtdInt,
          responsavel: "Gestor",
          motivo: `Estorno de compra (${compra.fornecedor})`,
          referencia: docRef,
        });

        // Regra 4: não apaga registro; marca como ESTORNADA
        await tx.compra.update({
          where: { id: compraId },
          data: { status: "ESTORNADA" },
        });
      } else if (compra.insumoId && compra.insumo) {
        const saldoAntes = compra.insumo.estoqueAtual;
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

        await registrarMovimentoKardex(tx, {
          estagio: "COZINHA",
          tipo: "ESTORNO",
          setorOrigem: "COZINHA",
          setorDestino: "FORNECEDOR",
          insumoId: compra.insumoId,
          quantidade: -compra.quantidadeComprada,
          unidade: compra.insumo.unidadeMedida,
          saldoAntes,
          saldoDepois: Number((saldoAntes - compra.quantidadeComprada).toFixed(4)),
          responsavel: "Gestor",
          motivo: `Estorno de compra (${compra.fornecedor})`,
          referencia: docRef,
        });

        // Regra 4: não apaga registro; marca como ESTORNADA
        await tx.compra.update({
          where: { id: compraId },
          data: { status: "ESTORNADA" },
        });

        // Restaura o valorPago e custo unitário da compra ativa anterior mais recente
        const compraAnterior = await tx.compra.findFirst({
          where: { insumoId: compra.insumoId, status: "ATIVA" },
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
      } else {
        await tx.compra.update({
          where: { id: compraId },
          data: { status: "ESTORNADA" },
        });
      }
    });

    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/producao");
    revalidatePath("/caixa");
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
