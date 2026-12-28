/**
 * Teste de integração do ciclo completo:
 * Compra → Estorno de Compra → Produção → Venda → Estorno de Venda → Estorno de Produção
 *
 * Roda em banco SQLite temporário isolado (prisma/test-cycle.db),
 * NUNCA tocando no banco real (prisma/dev.db).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { calcularDesvioOrdemProducao } from "../production-math";
import { addMoney, mulMoney, percentOfMoney, roundMoney, subMoney } from "../money";

const TEST_DB_PATH = path.resolve(process.cwd(), "prisma", "test-cycle.db");
const TEST_DB_URL = `file:${TEST_DB_PATH.replace(/\\/g, "/")}`;

async function runCycleTest() {
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }

  // Cria schema limpo no banco temporário isolado
  execSync("npx prisma db push --skip-generate", {
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
    stdio: "pipe",
  });

  const prisma = new PrismaClient({
    datasources: { db: { url: TEST_DB_URL } },
  });

  try {
    // 1. Criar Insumo (Cozinha) com estoque 0
    const acai = await prisma.insumo.create({
      data: {
        nome: "Açaí Tradicional Teste",
        categoria: "ACAI_BASE",
        unidadeMedida: "ML",
        estoqueAtual: 0,
        estoqueMinimo: 10000,
        valorPago: 0,
        qtdValorPago: 10000,
        custoMedioUnitario: 0,
      },
    });

    // 2. Compra 1 (correta: 10.000ml por R$ 155,00)
    await prisma.$transaction(async (tx) => {
      const c1 = await tx.compra.create({
        data: {
          insumoId: acai.id,
          fornecedor: "Fornecedor A",
          quantidadeComprada: 10000,
          valorTotal: 155.0,
          custoUnitario: 0.0155,
        },
      });
      await tx.insumo.update({
        where: { id: acai.id },
        data: {
          estoqueAtual: { increment: 10000 },
          valorPago: 155.0,
          qtdValorPago: 10000,
          custoMedioUnitario: 0.0155,
        },
      });
      await tx.movimentacaoEstoque.create({
        data: {
          estagio: "COZINHA",
          tipo: "ENTRADA_COMPRA",
          insumoId: acai.id,
          quantidade: 10000,
          referencia: c1.id,
        },
      });
    });

    // 3. Compra 2 (errada: R$ 1.550,00) e Estorno imediato (deve restaurar valorPago = R$ 155,00)
    const compraErrada = await prisma.$transaction(async (tx) => {
      const c2 = await tx.compra.create({
        data: {
          insumoId: acai.id,
          fornecedor: "Fornecedor A",
          quantidadeComprada: 10000,
          valorTotal: 1550.0,
          custoUnitario: 0.155,
        },
      });
      await tx.insumo.update({
        where: { id: acai.id },
        data: {
          estoqueAtual: { increment: 10000 },
          valorPago: 1550.0,
          qtdValorPago: 10000,
          custoMedioUnitario: 0.155,
        },
      });
      return c2;
    });

    await prisma.$transaction(async (tx) => {
      const upd = await tx.insumo.updateMany({
        where: { id: acai.id, estoqueAtual: { gte: compraErrada.quantidadeComprada } },
        data: { estoqueAtual: { decrement: compraErrada.quantidadeComprada } },
      });
      assert.equal(upd.count, 1);
      await tx.compra.delete({ where: { id: compraErrada.id } });
      const anterior = await tx.compra.findFirst({
        where: { insumoId: acai.id },
        orderBy: [{ dataCompra: "desc" }, { createdAt: "desc" }],
      });
      assert.ok(anterior);
      await tx.insumo.update({
        where: { id: acai.id },
        data: {
          valorPago: anterior.valorTotal,
          qtdValorPago: anterior.quantidadeComprada,
          custoMedioUnitario: Number(anterior.custoUnitario.toFixed(6)),
        },
      });
    });

    const acaiPosEstorno = await prisma.insumo.findUniqueOrThrow({ where: { id: acai.id } });
    assert.equal(acaiPosEstorno.estoqueAtual, 10000, "Estoque Cozinha deve voltar a 10.000ml");
    assert.equal(acaiPosEstorno.valorPago, 155.0, "valorPago deve voltar a R$ 155,00 após estorno da compra errada");

    // 4. Produto + Ficha Técnica (300ml + 5% perda)
    const copo300 = await prisma.produto.create({
      data: {
        nome: "Copo Sari 300ml Teste",
        categoria: "COPO",
        volumeMl: 300,
        precoVenda: 21.99,
        estoqueAtual: 0,
        estoqueMinimo: 10,
        fichaTecnica: {
          create: {
            insumoId: acai.id,
            quantidadeConsumida: 300,
            taxaPerdaPercent: 5,
            insumoPrincipal: true,
          },
        },
      },
      include: { fichaTecnica: true },
    });

    // 5. Ordem de Produção: baixa 10.000ml da Cozinha -> entra 30 un na Loja
    const calcOp = calcularDesvioOrdemProducao(
      [{ insumoId: acai.id, unidadeMedida: "ML", quantidadeConsumida: 300, taxaPerdaPercent: 5, insumoPrincipal: true }],
      [{ insumoId: acai.id, quantidadeBaixada: 10000 }],
      30
    );
    assert.equal(calcOp.rendimentoTeoricoInteiro, 31);
    assert.equal(calcOp.classificacao, "CRITICO");

    const op = await prisma.$transaction(async (tx) => {
      const baixa = await tx.insumo.updateMany({
        where: { id: acai.id, estoqueAtual: { gte: 10000 } },
        data: { estoqueAtual: { decrement: 10000 } },
      });
      assert.equal(baixa.count, 1);

      const ordem = await tx.ordemProducao.create({
        data: {
          codigo: `OP-2026-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
          produtoId: copo300.id,
          operador: "Operador Teste",
          status: "CONCLUIDA",
          rendimentoTeorico: calcOp.rendimentoTeoricoExato,
          quantidadeProduzidaReal: 30,
          desvioRendimentoQtd: calcOp.desvioQtd,
          desvioRendimentoPercent: calcOp.desvioPercent,
          custoTotalProducao: 155.0,
          custoUnitarioReal: Number((155.0 / 30).toFixed(4)),
          insumosConsumidos: {
            create: { insumoId: acai.id, quantidadeBaixada: 10000, custoUnitarioSnapshot: 0.0155 },
          },
        },
      });
      await tx.produto.update({
        where: { id: copo300.id },
        data: { estoqueAtual: { increment: 30 } },
      });
      return ordem;
    });

    assert.equal((await prisma.insumo.findUniqueOrThrow({ where: { id: acai.id } })).estoqueAtual, 0);
    assert.equal((await prisma.produto.findUniqueOrThrow({ where: { id: copo300.id } })).estoqueAtual, 30);

    // 6. Venda (2 un no iFood 12% taxa) — centavos exatos
    const subtotal = addMoney(0, mulMoney(21.99, 2)); // 43.98
    const taxa = percentOfMoney(subtotal, 12); // 5.28
    const liquido = subMoney(subtotal, taxa); // 38.70
    assert.equal(subtotal, 43.98);
    assert.equal(taxa, 5.28);
    assert.equal(liquido, 38.7);

    const venda1 = await prisma.$transaction(async (tx) => {
      const dec = await tx.produto.updateMany({
        where: { id: copo300.id, estoqueAtual: { gte: 2 } },
        data: { estoqueAtual: { decrement: 2 } },
      });
      assert.equal(dec.count, 1);
      return tx.venda.create({
        data: {
          codigo: `VND-2026-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
          status: "CONCLUIDA",
          cliente: "Pedido iFood Teste",
          canal: "IFOOD",
          formaPagamento: "CREDITO",
          subtotal,
          desconto: 0,
          valorTotal: subtotal,
          taxaAppPercent: 12,
          taxaAppValor: taxa,
          valorLiquido: liquido,
          itens: {
            create: {
              produtoId: copo300.id,
              quantidade: 2,
              precoUnitario: roundMoney(21.99),
              custoUnitarioSnapshot: 4.8825,
              subtotal,
            },
          },
        },
        include: { itens: true },
      });
    });

    assert.equal((await prisma.produto.findUniqueOrThrow({ where: { id: copo300.id } })).estoqueAtual, 28);

    // 7. Bloqueio de estoque negativo (tenta baixar 29 quando só tem 28)
    const tentativaNegativo = await prisma.produto.updateMany({
      where: { id: copo300.id, estoqueAtual: { gte: 29 } },
      data: { estoqueAtual: { decrement: 29 } },
    });
    assert.equal(tentativaNegativo.count, 0, "Não deve permitir estoque negativo");

    // 8. Estorno da Venda (marca CANCELADA sem deletar + devolve 2 un à Loja)
    await prisma.$transaction(async (tx) => {
      const v = await tx.venda.findUniqueOrThrow({
        where: { id: venda1.id },
        include: { itens: true },
      });
      assert.equal(v.status, "CONCLUIDA");
      for (const it of v.itens) {
        await tx.produto.update({
          where: { id: it.produtoId },
          data: { estoqueAtual: { increment: it.quantidade } },
        });
      }
      await tx.venda.update({
        where: { id: v.id },
        data: { status: "CANCELADA" },
      });
    });

    assert.equal((await prisma.produto.findUniqueOrThrow({ where: { id: copo300.id } })).estoqueAtual, 30);
    const vendaCancelada = await prisma.venda.findUniqueOrThrow({ where: { id: venda1.id } });
    assert.equal(vendaCancelada.status, "CANCELADA", "Venda estornada deve permanecer com status CANCELADA");

    // 9. Estorno da OP (debita 30 da Loja e devolve 10.000ml à Cozinha)
    await prisma.$transaction(async (tx) => {
      const dec = await tx.produto.updateMany({
        where: { id: copo300.id, estoqueAtual: { gte: op.quantidadeProduzidaReal } },
        data: { estoqueAtual: { decrement: op.quantidadeProduzidaReal } },
      });
      assert.equal(dec.count, 1);
      await tx.insumo.update({
        where: { id: acai.id },
        data: { estoqueAtual: { increment: 10000 } },
      });
      await tx.ordemProducao.update({
        where: { id: op.id },
        data: { status: "CANCELADA" },
      });
    });

    assert.equal((await prisma.produto.findUniqueOrThrow({ where: { id: copo300.id } })).estoqueAtual, 0);
    assert.equal((await prisma.insumo.findUniqueOrThrow({ where: { id: acai.id } })).estoqueAtual, 10000);

    console.log("✅ Teste de integração do ciclo completo (Compra → Estorno → Produção → Venda → Estornos) passou 100%!");
  } finally {
    await prisma.$disconnect();
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  }
}

runCycleTest().catch((err) => {
  console.error("❌ Falha no teste do ciclo completo:", err);
  process.exit(1);
});
