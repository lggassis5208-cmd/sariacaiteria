"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { calcularCustoTeoricoProduto } from "@/lib/production-math";

const CANAIS_ENUM = z.enum(["BALCAO", "IFOOD", "LOJA_99_1", "LOJA_99_2"], {
  message: "Selecione o canal de venda (Balcão, iFood, Loja 99 1 ou Loja 99 2)",
});

const registrarVendaSchema = z.object({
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

  const {
    cliente,
    canal,
    formaPagamento,
    desconto,
    taxaAppPercent,
    observacoes,
    itens,
  } = parsed.data;

  try {
    const vendaCriada = await prisma.$transaction(async (tx) => {
      let subtotal = 0;
      const itensProcessados: Array<{
        produtoId: string;
        quantidade: number;
        precoUnitario: number;
        custoUnitarioSnapshot: number;
        subtotal: number;
      }> = [];

      for (const item of itens) {
        const produto = await tx.produto.findUniqueOrThrow({
          where: { id: item.produtoId },
          include: {
            fichaTecnica: {
              include: { insumo: true },
            },
          },
        });

        if (produto.estoqueAtual < item.quantidade) {
          throw new Error(
            `Estoque insuficiente na Loja para "${produto.nome}" (disponível: ${produto.estoqueAtual} un). Registre na aba Produção.`
          );
        }

        const custoTeorico = calcularCustoTeoricoProduto(
          produto.fichaTecnica.map((f) => ({
            insumoId: f.insumoId,
            unidadeMedida: f.insumo.unidadeMedida,
            quantidadeConsumida: f.quantidadeConsumida,
            taxaPerdaPercent: f.taxaPerdaPercent,
            custoMedioUnitario: f.insumo.custoMedioUnitario,
          }))
        );

        const itemSubtotal = produto.precoVenda * item.quantidade;
        subtotal += itemSubtotal;

        itensProcessados.push({
          produtoId: produto.id,
          quantidade: item.quantidade,
          precoUnitario: produto.precoVenda,
          custoUnitarioSnapshot: custoTeorico,
          subtotal: itemSubtotal,
        });
      }

      const valorBruto = Math.max(0, Number((subtotal - desconto).toFixed(2)));
      const taxaEfetivaPercent = canal === "BALCAO" ? 0 : taxaAppPercent;
      const taxaAppValor = Number(
        ((valorBruto * taxaEfetivaPercent) / 100).toFixed(2)
      );
      const valorLiquido = Math.max(
        0,
        Number((valorBruto - taxaAppValor).toFixed(2))
      );

      const countVendas = await tx.venda.count();
      const ano = new Date().getFullYear();
      const codigo = `VND-${ano}-${String(countVendas + 1).padStart(4, "0")}`;

      const venda = await tx.venda.create({
        data: {
          codigo,
          cliente: cliente || "Consumidor Balcão",
          canal,
          formaPagamento,
          subtotal: Number(subtotal.toFixed(2)),
          desconto,
          valorTotal: valorBruto,
          taxaAppPercent: taxaEfetivaPercent,
          taxaAppValor,
          valorLiquido,
          observacoes: observacoes || null,
          itens: {
            create: itensProcessados,
          },
        },
      });

      // Baixa Estágio 2 (Estoque Loja)
      for (const item of itensProcessados) {
        await tx.produto.update({
          where: { id: item.produtoId },
          data: { estoqueAtual: { decrement: item.quantidade } },
        });
        await tx.movimentacaoEstoque.create({
          data: {
            estagio: "LOJA",
            tipo: "SAIDA_VENDA",
            produtoId: item.produtoId,
            quantidade: -item.quantidade,
            referencia: venda.codigo,
          },
        });
      }

      return venda;
    });

    revalidatePath("/vendas");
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
    const taxaAppValor = Number(((valorBruto * taxaAppPercent) / 100).toFixed(2));
    const valorLiquido = Math.max(0, Number((valorBruto - taxaAppValor).toFixed(2)));
    const countVendas = await prisma.venda.count();
    const ano = new Date().getFullYear();
    const codigo = `FEC-${ano}-${String(countVendas + 1).padStart(4, "0")}`;

    const parsedDate = dataVenda ? new Date(`${dataVenda}T12:00:00`) : new Date();
    const finalDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    await prisma.venda.create({
      data: {
        codigo,
        cliente: descricao,
        canal,
        formaPagamento,
        subtotal: valorBruto,
        desconto: 0,
        valorTotal: valorBruto,
        taxaAppPercent,
        taxaAppValor,
        valorLiquido,
        dataVenda: finalDate,
        observacoes: "Fechamento consolidado de delivery",
      },
    });

    revalidatePath("/vendas");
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

const importarLoteSchema = z.array(
  z.object({
    canal: CANAIS_ENUM,
    descricao: z.string().min(1),
    valorBruto: z.coerce.number().positive(),
    taxaAppPercent: z.coerce.number().min(0).max(100).default(0),
    formaPagamento: z.enum(["PIX", "CREDITO", "DEBITO", "DINHEIRO"]).default("CREDITO"),
    dataVenda: z.string().optional(),
  })
).min(1, "Nenhuma linha válida encontrada no CSV");

export async function importarCsvDeliveryAction(
  rows: z.input<typeof importarLoteSchema>
) {
  const parsed = importarLoteSchema.safeParse(rows);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "CSV inválido" };
  }

  try {
    await prisma.$transaction(async (tx) => {
      let countVendas = await tx.venda.count();
      const ano = new Date().getFullYear();

      for (const row of parsed.data) {
        countVendas++;
        const codigo = `IMP-${ano}-${String(countVendas).padStart(4, "0")}`;
        const taxaEfetiva = row.canal === "BALCAO" ? 0 : row.taxaAppPercent;
        const taxaAppValor = Number(
          ((row.valorBruto * taxaEfetiva) / 100).toFixed(2)
        );
        const valorLiquido = Math.max(
          0,
          Number((row.valorBruto - taxaAppValor).toFixed(2))
        );
        const d = row.dataVenda ? new Date(`${row.dataVenda}T12:00:00`) : new Date();
        const finalDate = Number.isNaN(d.getTime()) ? new Date() : d;

        await tx.venda.create({
          data: {
            codigo,
            cliente: row.descricao,
            canal: row.canal,
            formaPagamento: row.formaPagamento,
            subtotal: row.valorBruto,
            desconto: 0,
            valorTotal: row.valorBruto,
            taxaAppPercent: taxaEfetiva,
            taxaAppValor,
            valorLiquido,
            dataVenda: finalDate,
            observacoes: "Importado via CSV",
          },
        });
      }
    });

    revalidatePath("/vendas");
    revalidatePath("/relatorios");
    revalidatePath("/");
    return { ok: true, count: parsed.data.length };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao importar CSV",
    };
  }
}

export async function estornarVendaAction(vendaId: string) {
  try {
    await prisma.$transaction(async (tx) => {
      const venda = await tx.venda.findUniqueOrThrow({
        where: { id: vendaId },
        include: { itens: true },
      });

      for (const item of venda.itens) {
        await tx.produto.update({
          where: { id: item.produtoId },
          data: { estoqueAtual: { increment: item.quantidade } },
        });
        await tx.movimentacaoEstoque.create({
          data: {
            estagio: "LOJA",
            tipo: "AJUSTE",
            produtoId: item.produtoId,
            quantidade: item.quantidade,
            referencia: `ESTORNO ${venda.codigo}`,
          },
        });
      }

      await tx.venda.delete({ where: { id: vendaId } });
    });

    revalidatePath("/vendas");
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
