"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  percentOfMoney,
  roundMoney,
  subMoney,
} from "@/lib/money";
import { parseIsoDateLocal } from "@/lib/operational-week";
import {
  estornarVendaService,
  gerarCodigoVendaUnico,
  registrarVendaService,
} from "@/lib/vendas.service";

const CANAIS_ENUM = z.enum(["BALCAO", "IFOOD", "LOJA_99_1", "LOJA_99_2"], {
  message: "Selecione o canal de venda (Balcão, iFood, Loja 99 1 ou Loja 99 2)",
});

const registrarVendaSchema = z.object({
  idempotencyKey: z.string().optional(),
  cliente: z.string().optional(),
  canal: CANAIS_ENUM,
  formaPagamento: z.enum(["PIX", "CREDITO", "DEBITO", "DINHEIRO"]),
  desconto: z.coerce.number().min(0).default(0),
  taxaAppPercent: z.coerce.number().min(0).max(100).default(0),
  observacoes: z.string().optional(),
  itens: z
    .array(
      z.object({
        produtoId: z.string().min(1),
        quantidade: z.coerce.number().int().positive(),
        complementoIds: z.array(z.string().min(1)).default([]),
      })
    )
    .min(1, "Adicione ao menos um item à venda"),
});

export async function registrarVendaAction(
  input: z.input<typeof registrarVendaSchema>
) {
  const parsed = registrarVendaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  try {
    const vendaCriada = await registrarVendaService(prisma, parsed.data);

    revalidatePath("/vendas");
    revalidatePath("/caixa");
    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/relatorios");
    revalidatePath("/");
    return { ok: true, codigo: vendaCriada.codigo };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao registrar venda",
    };
  }
}

const fechamentoDeliverySchema = z.object({
  canal: z.enum(["IFOOD", "LOJA_99_1", "LOJA_99_2"]),
  descricao: z.string().min(2, "Informe uma descrição (ex: Fechamento Dia 24/12)"),
  valorBruto: z.coerce.number().positive("Valor bruto deve ser maior que zero"),
  taxaAppPercent: z.coerce.number().min(0).max(100),
  formaPagamento: z.enum(["PIX", "CREDITO", "DEBITO", "DINHEIRO"]).default("CREDITO"),
  dataVenda: z.string().optional(),
});

export async function registrarFechamentoDeliveryAction(
  input: z.input<typeof fechamentoDeliverySchema>
) {
  const parsed = fechamentoDeliverySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  const { canal, descricao, valorBruto, taxaAppPercent, formaPagamento, dataVenda } =
    parsed.data;

  try {
    const brutoClean = roundMoney(valorBruto);
    const taxaAppValor = percentOfMoney(brutoClean, taxaAppPercent);
    const valorLiquido = Math.max(0, subMoney(brutoClean, taxaAppValor));
    const codigo = gerarCodigoVendaUnico("FEC");
    const finalDate = dataVenda ? parseIsoDateLocal(dataVenda) : new Date();

    await prisma.venda.create({
      data: {
        codigo,
        status: "CONCLUIDA",
        cliente: descricao,
        canal,
        formaPagamento,
        subtotal: brutoClean,
        desconto: 0,
        valorTotal: brutoClean,
        taxaAppPercent,
        taxaAppValor,
        valorLiquido,
        dataVenda: finalDate,
        observacoes: "Fechamento consolidado de delivery",
      },
    });

    revalidatePath("/vendas");
    revalidatePath("/caixa");
    revalidatePath("/relatorios");
    revalidatePath("/");
    return { ok: true, codigo };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao lançar fechamento",
    };
  }
}

const importarLoteSchema = z
  .array(
    z.object({
      canal: CANAIS_ENUM,
      descricao: z.string().min(1),
      valorBruto: z.coerce.number().positive(),
      taxaAppPercent: z.coerce.number().min(0).max(100).default(0),
      formaPagamento: z
        .enum(["PIX", "CREDITO", "DEBITO", "DINHEIRO"])
        .default("CREDITO"),
      dataVenda: z.string().optional(),
    })
  )
  .min(1, "Nenhuma linha válida encontrada no CSV");

export async function importarCsvDeliveryAction(
  rows: z.input<typeof importarLoteSchema>
) {
  const parsed = importarLoteSchema.safeParse(rows);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "CSV inválido" };
  }

  try {
    let importedCount = 0;
    let skippedCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const row of parsed.data) {
        const brutoClean = roundMoney(row.valorBruto);
        const taxaEfetiva = row.canal === "BALCAO" ? 0 : row.taxaAppPercent;
        const taxaAppValor = percentOfMoney(brutoClean, taxaEfetiva);
        const valorLiquido = Math.max(0, subMoney(brutoClean, taxaAppValor));
        const finalDate = row.dataVenda
          ? parseIsoDateLocal(row.dataVenda)
          : new Date();

        // Chave determinística para evitar duplicação ao importar o mesmo CSV novamente
        const csvKey = `CSV:${row.canal}:${row.dataVenda ?? "SEM_DATA"}:${row.descricao.trim().toLowerCase()}:${brutoClean.toFixed(2)}:${taxaEfetiva}`;
        const jaExiste = await tx.venda.findUnique({
          where: { idempotencyKey: csvKey },
          select: { id: true },
        });
        if (jaExiste) {
          skippedCount += 1;
          continue;
        }

        const codigo = gerarCodigoVendaUnico("IMP");
        await tx.venda.create({
          data: {
            codigo,
            idempotencyKey: csvKey,
            status: "CONCLUIDA",
            cliente: row.descricao,
            canal: row.canal,
            formaPagamento: row.formaPagamento,
            subtotal: brutoClean,
            desconto: 0,
            valorTotal: brutoClean,
            taxaAppPercent: taxaEfetiva,
            taxaAppValor,
            valorLiquido,
            dataVenda: finalDate,
            observacoes: "Importado via CSV",
          },
        });
        importedCount += 1;
      }
    });

    revalidatePath("/vendas");
    revalidatePath("/caixa");
    revalidatePath("/relatorios");
    revalidatePath("/");
    return { ok: true, count: importedCount, skipped: skippedCount };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao importar CSV",
    };
  }
}

export async function estornarVendaAction(vendaId: string) {
  try {
    await estornarVendaService(prisma, vendaId);

    revalidatePath("/vendas");
    revalidatePath("/caixa");
    revalidatePath("/compras");
    revalidatePath("/estoque");
    revalidatePath("/relatorios");
    revalidatePath("/");
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao estornar venda",
    };
  }
}
1