/**
 * Teste automatizado do Controle à Risca por Caixa de 10L (Lote Misto Cozinha -> Loja):
 * Roda em banco SQLite temporário isolado (prisma/test-lote-caixa.db).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  abrirLoteCaixaService,
  adicionarProdutoLoteCaixaService,
  estornarLoteCaixaService,
  fecharLoteCaixaService,
} from "../lote-caixa.service";
import { registrarMovimentoKardex } from "../kardex";

const TEST_DB = path.resolve(process.cwd(), "prisma", "test-lote-caixa.db");
const TEST_DB_URL = `file:${TEST_DB.replace(/\\/g, "/")}`;

async function main() {
  if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);

  execSync("npx prisma db push --skip-generate", {
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
    stdio: "pipe",
  });

  const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });

  try {
    // 1. Nota de entrada: 1 Caixa de Açaí 10L (10.000 ml) na Cozinha
    const acai = await db.$transaction(async (tx) => {
      const ins = await tx.insumo.create({
        data: {
          nome: "Açaí Tradicional",
          categoria: "ACAI_BASE",
          unidadeMedida: "ML",
          estoqueAtual: 10000,
          estoqueMinimo: 5000,
          valorPago: 150,
          qtdValorPago: 10000,
          custoMedioUnitario: 0.015,
        },
      });
      await registrarMovimentoKardex(tx, {
        estagio: "COZINHA",
        tipo: "ENTRADA_COMPRA",
        setorOrigem: "FORNECEDOR",
        setorDestino: "COZINHA",
        insumoId: ins.id,
        quantidade: 10000,
        unidade: "ML",
        saldoAntes: 0,
        saldoDepois: 10000,
        responsavel: "Gestor",
        motivo: "Nota de entrada 1 Caixa 10L",
        referencia: "NF-001",
      });
      return ins;
    });

    // Produtos finais do cardápio (estoque Loja inicial = 0)
    const copo300 = await db.produto.create({
      data: { nome: "Copo Sari 300ml", categoria: "COPO", volumeMl: 300, precoVenda: 21.99, estoqueAtual: 0 },
    });
    const copo500 = await db.produto.create({
      data: { nome: "Copo Sari 500ml", categoria: "COPO", volumeMl: 500, precoVenda: 27.99, estoqueAtual: 0 },
    });
    const barca600 = await db.produto.create({
      data: { nome: "Barca 600ml", categoria: "BARCA", volumeMl: 600, precoVenda: 34.99, estoqueAtual: 0 },
    });
    const bomba500 = await db.produto.create({
      data: { nome: "Bomba 500ml", categoria: "TACA", volumeMl: 500, precoVenda: 27.99, estoqueAtual: 0 },
    });

    // 2. Abrir a Caixa de 10L na Cozinha (saem 10.000 ml da Cozinha)
    const lote = await abrirLoteCaixaService(db, {
      insumoBaseId: acai.id,
      operador: "Lucas",
      volumeCaixaMl: 10000,
      notaReferencia: "NF-001",
    });
    assert.equal(lote.status, "ABERTA");
    assert.equal((await db.insumo.findUniqueOrThrow({ where: { id: acai.id } })).estoqueAtual, 0);

    // 3. Ao longo do turno, produzir vários itens diferentes da MESMA caixa:
    // 10x Copo 300ml (3.000) + 8x Copo 500ml (4.000) + 3x Barca 600ml (1.800) + 2x Bomba 500ml (1.000) = 9.800 ml (23 produtos)
    await adicionarProdutoLoteCaixaService(db, { loteCaixaId: lote.id, produtoId: copo300.id, quantidade: 10 });
    await adicionarProdutoLoteCaixaService(db, { loteCaixaId: lote.id, produtoId: copo500.id, quantidade: 8 });
    await adicionarProdutoLoteCaixaService(db, { loteCaixaId: lote.id, produtoId: barca600.id, quantidade: 3 });
    await adicionarProdutoLoteCaixaService(db, { loteCaixaId: lote.id, produtoId: bomba500.id, quantidade: 2 });

    // 4. Fechar a caixa e conferir o rendimento à risca
    const fechado = await fecharLoteCaixaService(db, { loteCaixaId: lote.id });
    assert.equal(fechado.status, "FECHADA");
    assert.equal(fechado.totalProdutosGerados, 23);
    assert.equal(fechado.volumeAproveitadoMl, 9800);
    assert.equal(fechado.perdaMl, 200);
    assert.equal(fechado.perdaPercent, 2);

    // Confirma entrada na Loja
    assert.equal((await db.produto.findUniqueOrThrow({ where: { id: copo300.id } })).estoqueAtual, 10);
    assert.equal((await db.produto.findUniqueOrThrow({ where: { id: copo500.id } })).estoqueAtual, 8);
    assert.equal((await db.produto.findUniqueOrThrow({ where: { id: barca600.id } })).estoqueAtual, 3);
    assert.equal((await db.produto.findUniqueOrThrow({ where: { id: bomba500.id } })).estoqueAtual, 2);

    // Confirma rastreabilidade 100% no Kardex (saldo = soma entradas - saídas)
    const movsAcai = await db.movimentacaoEstoque.findMany({ where: { insumoId: acai.id } });
    assert.equal(movsAcai.reduce((s, m) => s + m.quantidade, 0), 0);

    for (const p of [copo300, copo500, barca600, bomba500]) {
      const prodDb = await db.produto.findUniqueOrThrow({ where: { id: p.id } });
      const movsP = await db.movimentacaoEstoque.findMany({ where: { produtoId: p.id } });
      assert.equal(movsP.reduce((s, m) => s + m.quantidade, 0), prodDb.estoqueAtual);
    }

    // 5. Estornar a caixa devolve 10.000 ml à Cozinha e zera os produtos na Loja
    await estornarLoteCaixaService(db, lote.id);
    assert.equal((await db.insumo.findUniqueOrThrow({ where: { id: acai.id } })).estoqueAtual, 10000);
    assert.equal((await db.produto.findUniqueOrThrow({ where: { id: copo300.id } })).estoqueAtual, 0);
    assert.equal((await db.produto.findUniqueOrThrow({ where: { id: barca600.id } })).estoqueAtual, 0);

    console.log("✅ Controle por Caixa 10L (Nota -> Abrir Caixa -> 23 produtos mistos na Loja -> 2% perda -> Kardex 100% -> Estorno) passou!");
  } finally {
    await db.$disconnect();
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  }
}

main().catch((err) => {
  console.error("❌ Falha no teste de Lote por Caixa:", err);
  process.exit(1);
});
