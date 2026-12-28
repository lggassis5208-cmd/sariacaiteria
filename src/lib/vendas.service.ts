import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { cobrarComplementos } from "@/lib/complementos";
import { calcularCustoTeoricoProduto } from "@/lib/production-math";
import {
  addMoney,
  mulMoney,
  percentOfMoney,
  roundMoney,
  subMoney,
} from "@/lib/money";
import { getSaoPauloDateParts } from "@/lib/operational-week";

export interface RegistrarVendaServiceInput {
  cliente?: string;
  canal: "BALCAO" | "IFOOD" | "LOJA_99_1" | "LOJA_99_2";
  formaPagamento: "PIX" | "CREDITO" | "DEBITO" | "DINHEIRO";
  desconto: number;
  taxaAppPercent: number;
  observacoes?: string;
  itens: Array<{
    produtoId: string;
    quantidade: number;
    complementoIds: string[];
  }>;
}

export function gerarCodigoVendaUnico(prefixo: "VND" | "FEC" | "IMP"): string {
  const ano = getSaoPauloDateParts(new Date()).year;
  const sufixo = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefixo}-${ano}-${sufixo}`;
}

export async function registrarVendaService(
  db: PrismaClient,
  input: RegistrarVendaServiceInput
) {
  const {
    cliente,
    canal,
    formaPagamento,
    desconto,
    taxaAppPercent,
    observacoes,
    itens,
  } = input;

  return db.$transaction(async (tx) => {
    let subtotal = 0;

    // Acumuladores para validar soma total quando o mesmo produto ou insumo aparece em mais de uma linha
    const totalPorProduto = new Map<string, { nome: string; disponivel: number; solicitado: number }>();
    const totalPorInsumo = new Map<string, { nome: string; unidade: string; disponivel: number; solicitado: number }>();

    const itensProcessados: Array<{
      produtoId: string;
      produtoNome: string;
      quantidade: number;
      precoUnitario: number;
      custoUnitarioSnapshot: number;
      subtotal: number;
      complementos: {
        create: Array<{
          complementoId: string;
          insumoId: string;
          insumoNome: string;
          quantidade: number;
          valorCobrado: number;
        }>;
      };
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

      const accProd = totalPorProduto.get(produto.id) ?? {
        nome: produto.nome,
        disponivel: produto.estoqueAtual,
        solicitado: 0,
      };
      accProd.solicitado += item.quantidade;
      totalPorProduto.set(produto.id, accProd);

      if (accProd.solicitado > accProd.disponivel) {
        throw new Error(
          `Estoque insuficiente na Loja para "${produto.nome}" (disponível: ${accProd.disponivel} un, solicitado: ${accProd.solicitado} un). Registre na aba Produção.`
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

      const escolhidos = [];
      for (const id of item.complementoIds) {
        escolhidos.push(
          await tx.complemento.findFirstOrThrow({
            where: { id, ativo: true },
            include: { insumo: true },
          })
        );
      }

      const cobrados = cobrarComplementos(escolhidos, produto.complementosGratis);
      const precoUnitario = addMoney(produto.precoVenda, ...cobrados);
      const custoComplementos = escolhidos.reduce(
        (t, c) => t + c.quantidade * c.insumo.custoMedioUnitario,
        0
      );

      const itemSubtotal = mulMoney(precoUnitario, item.quantidade);
      subtotal = addMoney(subtotal, itemSubtotal);

      const complementosCreate = escolhidos.map((c, i) => {
        const qtdBaixa = Number((c.quantidade * item.quantidade).toFixed(4));
        const accIns = totalPorInsumo.get(c.insumoId) ?? {
          nome: c.insumo.nome,
          unidade: c.insumo.unidadeMedida,
          disponivel: c.insumo.estoqueAtual,
          solicitado: 0,
        };
        accIns.solicitado = Number((accIns.solicitado + qtdBaixa).toFixed(4));
        totalPorInsumo.set(c.insumoId, accIns);

        if (accIns.solicitado > accIns.disponivel) {
          throw new Error(
            `Estoque insuficiente na Cozinha para o complemento "${c.insumo.nome}" (disponível: ${accIns.disponivel} ${accIns.unidade}, solicitado: ${accIns.solicitado} ${accIns.unidade}).`
          );
        }

        return {
          complementoId: c.id,
          insumoId: c.insumoId,
          insumoNome: c.insumo.nome,
          quantidade: qtdBaixa,
          valorCobrado: mulMoney(cobrados[i], item.quantidade),
        };
      });

      itensProcessados.push({
        produtoId: produto.id,
        produtoNome: produto.nome,
        quantidade: item.quantidade,
        precoUnitario,
        custoUnitarioSnapshot: roundMoney(custoTeorico + custoComplementos),
        subtotal: itemSubtotal,
        complementos: {
          create: complementosCreate,
        },
      });
    }

    const descontoAplicado = Math.min(roundMoney(desconto), subtotal);
    const valorBruto = Math.max(0, subMoney(subtotal, descontoAplicado));
    const taxaEfetivaPercent = canal === "BALCAO" ? 0 : taxaAppPercent;
    const taxaAppValor = percentOfMoney(valorBruto, taxaEfetivaPercent);
    const valorLiquido = Math.max(0, subMoney(valorBruto, taxaAppValor));

    const codigo = gerarCodigoVendaUnico("VND");

    const venda = await tx.venda.create({
      data: {
        codigo,
        status: "CONCLUIDA",
        cliente: cliente || "Consumidor Balcão",
        canal,
        formaPagamento,
        subtotal,
        desconto: descontoAplicado,
        valorTotal: valorBruto,
        taxaAppPercent: taxaEfetivaPercent,
        taxaAppValor,
        valorLiquido,
        observacoes: observacoes || null,
        itens: {
          create: itensProcessados.map((it) => ({
            produtoId: it.produtoId,
            quantidade: it.quantidade,
            precoUnitario: it.precoUnitario,
            custoUnitarioSnapshot: it.custoUnitarioSnapshot,
            subtotal: it.subtotal,
            complementos: {
              create: it.complementos.create.map((c) => ({
                complementoId: c.complementoId,
                insumoId: c.insumoId,
                quantidade: c.quantidade,
                valorCobrado: c.valorCobrado,
              })),
            },
          })),
        },
      },
      include: {
        itens: {
          include: { complementos: true },
        },
      },
    });

    // Baixa atômica Estágio 2 (Estoque Loja)
    for (const item of itensProcessados) {
      const resUpdate = await tx.produto.updateMany({
        where: {
          id: item.produtoId,
          estoqueAtual: { gte: item.quantidade },
        },
        data: { estoqueAtual: { decrement: item.quantidade } },
      });
      if (resUpdate.count === 0) {
        throw new Error(
          `Estoque insuficiente na Loja para "${item.produtoNome}" durante a confirmação da venda.`
        );
      }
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

    // Baixa atômica Estágio 1 (Insumos dos complementos na Cozinha)
    for (const c of itensProcessados.flatMap((i) => i.complementos.create)) {
      const res = await tx.insumo.updateMany({
        where: { id: c.insumoId, estoqueAtual: { gte: c.quantidade } },
        data: { estoqueAtual: { decrement: c.quantidade } },
      });
      if (res.count === 0) {
        throw new Error(
          `Estoque insuficiente de "${c.insumoNome}" na Cozinha durante a confirmação da venda.`
        );
      }
      await tx.movimentacaoEstoque.create({
        data: {
          estagio: "COZINHA",
          tipo: "SAIDA_VENDA",
          insumoId: c.insumoId,
          quantidade: -c.quantidade,
          referencia: venda.codigo,
        },
      });
    }

    return venda;
  });
}

export async function estornarVendaService(db: PrismaClient, vendaId: string) {
  return db.$transaction(async (tx) => {
    const venda = await tx.venda.findUniqueOrThrow({
      where: { id: vendaId },
      include: { itens: { include: { complementos: true } } },
    });

    if (venda.status === "CANCELADA") {
      throw new Error(`A venda ${venda.codigo} já foi estornada.`);
    }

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

    for (const c of venda.itens.flatMap((i) => i.complementos)) {
      await tx.insumo.update({
        where: { id: c.insumoId },
        data: { estoqueAtual: { increment: c.quantidade } },
      });
      await tx.movimentacaoEstoque.create({
        data: {
          estagio: "COZINHA",
          tipo: "AJUSTE",
          insumoId: c.insumoId,
          quantidade: c.quantidade,
          referencia: `ESTORNO ${venda.codigo}`,
        },
      });
    }

    return tx.venda.update({
      where: { id: vendaId },
      data: { status: "CANCELADA" },
    });
  });
}
