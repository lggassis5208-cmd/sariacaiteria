/**
 * Validação da Etapa 1 (Complementos + Venda + Estorno + Mesmo produto em 2 linhas):
 * - Copia o prisma/dev.db real para prisma/test-etapa1-copy.db (nunca altera o banco real).
 * - Roda `prisma db push` nessa cópia.
 * - Executa o serviço real (`registrarVendaService` e `estornarVendaService`) testando:
 *   1. Venda com complementos grátis, extra normal e premium (estoque, custo, valores e movimentações).
 *   2. Mesmo produto em duas linhas da mesma venda com combinações diferentes (sucesso e bloqueio quando a soma estoura o estoque).
 *   3. Estorno da venda devolvendo Loja + Cozinha e gravando MovimentacaoEstoque, sem permitir duplo estorno.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { estornarVendaService, registrarVendaService } from "../vendas.service";
import { roundMoney } from "../money";

const REAL_DB = path.resolve(process.cwd(), "prisma", "dev.db");
const COPY_DB = path.resolve(process.cwd(), "prisma", "test-etapa1-copy.db");
const COPY_DB_URL = `file:${COPY_DB.replace(/\\/g, "/")}`;

async function main() {
  assert.ok(fs.existsSync(REAL_DB), "prisma/dev.db deve existir para criar a cópia de teste");
  if (fs.existsSync(COPY_DB)) fs.unlinkSync(COPY_DB);
  fs.copyFileSync(REAL_DB, COPY_DB);

  // 1. Rodar db push na cópia do banco
  execSync("npx prisma db push --skip-generate", {
    env: { ...process.env, DATABASE_URL: COPY_DB_URL },
    stdio: "pipe",
  });

  const db = new PrismaClient({
    datasources: { db: { url: COPY_DB_URL } },
  });

  try {
    // Busca dados reais existentes na cópia do banco (Copo Sari 300ml + insumos reais)
    const produto = await db.produto.findFirstOrThrow({
      where: { nome: { contains: "Copo Sari 300ml" } },
      include: { fichaTecnica: { include: { insumo: true } } },
    });
    const insumoGranola = await db.insumo.findFirstOrThrow({
      where: { nome: "Granola" },
    });
    const insumoLeitePo = await db.insumo.findFirstOrThrow({
      where: { nome: "Leite em Pó" },
    });
    const insumoNutella = await db.insumo.findFirstOrThrow({
      where: { nome: "Nutella" },
    });

    // Configura 1 complemento grátis no produto de teste e cadastra 3 complementos
    await db.produto.update({
      where: { id: produto.id },
      data: { complementosGratis: 1, estoqueAtual: 5 },
    });

    const compGranola = await db.complemento.create({
      data: {
        nome: "Granola Teste",
        insumoId: insumoGranola.id,
        quantidade: 20, // 20g
        precoExtra: 4.0,
        premium: false,
        ativo: true,
      },
    });
    const compLeitePo = await db.complemento.create({
      data: {
        nome: "Leite em Pó Teste",
        insumoId: insumoLeitePo.id,
        quantidade: 25, // 25g
        precoExtra: 4.0,
        premium: false,
        ativo: true,
      },
    });
    const compNutella = await db.complemento.create({
      data: {
        nome: "Nutella Premium Teste",
        insumoId: insumoNutella.id,
        quantidade: 30, // 30g
        precoExtra: 7.0,
        premium: true, // sempre cobrado
        ativo: true,
      },
    });

    const estGranolaAntes = insumoGranola.estoqueAtual;
    const estLeitePoAntes = insumoLeitePo.estoqueAtual;
    const estNutellaAntes = insumoNutella.estoqueAtual;

    // 2. Teste: MESMO produto em DUAS linhas com combinações diferentes de complementos
    // Linha 1: 2x Copo 300ml (R$ 21,99) + Granola (grátis) + Leite em Pó (extra R$ 4) + Nutella (premium R$ 7)
    //   -> precoUnit = 21.99 + 0 + 4 + 7 = 32.99 -> subtotal linha 1 = 65.98
    // Linha 2: 1x Copo 300ml (R$ 21,99) + Nutella (premium R$ 7)
    //   -> precoUnit = 21.99 + 7 = 28.99 -> subtotal linha 2 = 28.99
    // Total bruto = 65.98 + 28.99 = 94.97 | iFood 12% -> taxa = 11.40 | líquido = 83.57
    const venda = await registrarVendaService(db, {
      cliente: "Cliente Teste Duas Linhas",
      canal: "IFOOD",
      formaPagamento: "CREDITO",
      desconto: 0,
      taxaAppPercent: 12,
      itens: [
        {
          produtoId: produto.id,
          quantidade: 2,
          complementoIds: [compGranola.id, compLeitePo.id, compNutella.id],
        },
        {
          produtoId: produto.id,
          quantidade: 1,
          complementoIds: [compNutella.id],
        },
      ],
    });

    // Valida valores financeiros
    assert.equal(venda.itens.length, 2, "Deve manter 2 linhas separadas para o mesmo produto");
    assert.equal(venda.subtotal, 94.97);
    assert.equal(venda.valorTotal, 94.97);
    assert.equal(venda.taxaAppValor, 11.4);
    assert.equal(venda.valorLiquido, 83.57);
    assert.equal(venda.itens[0].precoUnitario, 32.99);
    assert.equal(venda.itens[1].precoUnitario, 28.99);

    // Valida custoUnitarioSnapshot inclui custo dos complementos
    assert.ok(
      venda.itens[0].custoUnitarioSnapshot > venda.itens[1].custoUnitarioSnapshot,
      "Linha com 3 complementos deve ter custo unitário maior que linha com 1 complemento"
    );

    // Valida estoque Loja (5 - 2 - 1 = 2)
    const prodDepois = await db.produto.findUniqueOrThrow({ where: { id: produto.id } });
    assert.equal(prodDepois.estoqueAtual, 2, "Estoque Loja deve ter baixado 3 unidades (2 + 1)");

    // Valida estoque Cozinha dos complementos:
    // Granola: -40g (20g * 2) | Leite em Pó: -50g (25g * 2) | Nutella: -90g (30g * 2 + 30g * 1)
    assert.equal(
      (await db.insumo.findUniqueOrThrow({ where: { id: insumoGranola.id } })).estoqueAtual,
      roundMoney(estGranolaAntes - 40)
    );
    assert.equal(
      (await db.insumo.findUniqueOrThrow({ where: { id: insumoLeitePo.id } })).estoqueAtual,
      roundMoney(estLeitePoAntes - 50)
    );
    assert.equal(
      (await db.insumo.findUniqueOrThrow({ where: { id: insumoNutella.id } })).estoqueAtual,
      roundMoney(estNutellaAntes - 90)
    );

    // Valida MovimentacaoEstoque gravadas para a venda (2 LOJA + 4 COZINHA = 6)
    const movsVenda = await db.movimentacaoEstoque.findMany({
      where: { referencia: venda.codigo },
    });
    assert.equal(movsVenda.filter((m) => m.estagio === "LOJA").length, 2);
    assert.equal(movsVenda.filter((m) => m.estagio === "COZINHA").length, 4);

    // 3. Teste: MESMO produto em duas linhas estourando estoque (disponível = 2; tenta 2 + 1 = 3)
    await assert.rejects(
      () =>
        registrarVendaService(db, {
          canal: "BALCAO",
          formaPagamento: "PIX",
          desconto: 0,
          taxaAppPercent: 0,
          itens: [
            { produtoId: produto.id, quantidade: 2, complementoIds: [] },
            { produtoId: produto.id, quantidade: 1, complementoIds: [] },
          ],
        }),
      /Estoque insuficiente na Loja/
    );
    // Estoque não pode ter mudado após falha
    assert.equal(
      (await db.produto.findUniqueOrThrow({ where: { id: produto.id } })).estoqueAtual,
      2
    );

    // 4. Teste: ESTORNO da venda devolve Loja (2 -> 5) e Cozinha (Granola, Leite em Pó, Nutella)
    await estornarVendaService(db, venda.id);

    const vendaEstornada = await db.venda.findUniqueOrThrow({ where: { id: venda.id } });
    assert.equal(vendaEstornada.status, "CANCELADA");

    assert.equal(
      (await db.produto.findUniqueOrThrow({ where: { id: produto.id } })).estoqueAtual,
      5,
      "Estorno deve devolver 3 unidades para o Estoque Loja"
    );
    assert.equal(
      (await db.insumo.findUniqueOrThrow({ where: { id: insumoGranola.id } })).estoqueAtual,
      estGranolaAntes
    );
    assert.equal(
      (await db.insumo.findUniqueOrThrow({ where: { id: insumoLeitePo.id } })).estoqueAtual,
      estLeitePoAntes
    );
    assert.equal(
      (await db.insumo.findUniqueOrThrow({ where: { id: insumoNutella.id } })).estoqueAtual,
      estNutellaAntes
    );

    // Valida MovimentacaoEstoque do estorno (2 LOJA + 4 COZINHA)
    const movsEstorno = await db.movimentacaoEstoque.findMany({
      where: { referencia: `ESTORNO ${venda.codigo}` },
    });
    assert.equal(movsEstorno.filter((m) => m.estagio === "LOJA").length, 2);
    assert.equal(movsEstorno.filter((m) => m.estagio === "COZINHA").length, 4);

    // Valida bloqueio de duplo estorno
    await assert.rejects(() => estornarVendaService(db, venda.id), /já foi estornada/);

    console.log(
      "✅ Etapa 1 validada na cópia do banco: venda + complementos (grátis/extra/premium) + 2 linhas mesmo produto + bloqueio de saldo + estorno + Kardex!"
    );
  } finally {
    await db.$disconnect();
    if (fs.existsSync(COPY_DB)) fs.unlinkSync(COPY_DB);
  }
}

main().catch((err) => {
  console.error("❌ Falha na validação da Etapa 1:", err);
  process.exit(1);
});
