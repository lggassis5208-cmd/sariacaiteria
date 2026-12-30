/**
 * Teste automatizado da Etapa 3 (Caixa Diário + Despesas + Conferência):
 * Roda em banco SQLite temporário isolado (prisma/test-caixa.db).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  abrirCaixaService,
  darBaixaDespesaService,
  excluirDespesaService,
  fecharCaixaService,
  registrarDespesaService,
  registrarMovimentoCaixaService,
} from "../caixa.service";
import { buildSaoPauloDate } from "../operational-week";
import { addMoney } from "../money";

const TEST_DB = path.resolve(process.cwd(), "prisma", "test-caixa.db");
const TEST_DB_URL = `file:${TEST_DB.replace(/\\/g, "/")}`;

async function main() {
  if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);

  execSync("npx prisma db push --skip-generate", {
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
    stdio: "pipe",
  });

  const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });

  try {
    const dia = "2026-12-24";
    const dataNoon = buildSaoPauloDate(2026, 12, 24, "noon");

    // 1. Abrir caixa do dia com troco R$ 100,00
    const caixa = await abrirCaixaService(db, {
      dataReferencia: dia,
      operadorAbertura: "Lucas",
      valorAbertura: 100.0,
    });

    // 2. Sem troca de turno: deve bloquear segundo caixa no mesmo dia
    await assert.rejects(
      () =>
        abrirCaixaService(db, {
          dataReferencia: dia,
          operadorAbertura: "Outro",
          valorAbertura: 50.0,
        }),
      /Já existe um caixa registrado/
    );

    // 3. Vendas do dia:
    // - R$ 40,00 BALCAO DINHEIRO CONCLUIDA (entra na gaveta)
    // - R$ 30,00 BALCAO DINHEIRO CANCELADA (NÃO entra na gaveta)
    // - R$ 50,00 BALCAO PIX CONCLUIDA (NÃO entra na gaveta)
    // - R$ 80,00 IFOOD CREDITO CONCLUIDA (NÃO entra na gaveta)
    await db.venda.createMany({
      data: [
        {
          codigo: "VND-CX-001",
          status: "CONCLUIDA",
          canal: "BALCAO",
          formaPagamento: "DINHEIRO",
          subtotal: 40,
          valorTotal: 40,
          valorLiquido: 40,
          dataVenda: dataNoon,
        },
        {
          codigo: "VND-CX-002",
          status: "CANCELADA",
          canal: "BALCAO",
          formaPagamento: "DINHEIRO",
          subtotal: 30,
          valorTotal: 30,
          valorLiquido: 30,
          dataVenda: dataNoon,
        },
        {
          codigo: "VND-CX-003",
          status: "CONCLUIDA",
          canal: "BALCAO",
          formaPagamento: "PIX",
          subtotal: 50,
          valorTotal: 50,
          valorLiquido: 50,
          dataVenda: dataNoon,
        },
        {
          codigo: "VND-CX-004",
          status: "CONCLUIDA",
          canal: "IFOOD",
          formaPagamento: "CREDITO",
          subtotal: 80,
          valorTotal: 80,
          taxaAppPercent: 12,
          taxaAppValor: 9.6,
          valorLiquido: 70.4,
          dataVenda: dataNoon,
        },
      ],
    });

    // 4. Suprimento (+20) e Sangria (-50)
    await registrarMovimentoCaixaService(db, {
      caixaSessaoId: caixa.id,
      tipo: "SUPRIMENTO",
      valor: 20,
      motivo: "Troco adicional",
    });
    await registrarMovimentoCaixaService(db, {
      caixaSessaoId: caixa.id,
      tipo: "SANGRIA",
      valor: 50,
      motivo: "Retirada para cofre",
    });

    // 5. Despesa paga da gaveta (-15) e Despesa paga via PIX fora da gaveta (200)
    const despGaveta = await registrarDespesaService(db, {
      descricao: "Gelo de emergência",
      categoria: "MANUTENCAO",
      valor: 15,
      formaPagamento: "DINHEIRO",
      saiuDoCaixa: true,
      dataDespesaIso: dia,
    });
    await registrarDespesaService(db, {
      descricao: "Conta de energia",
      categoria: "ENERGIA_AGUA",
      valor: 200,
      formaPagamento: "PIX",
      saiuDoCaixa: false,
      dataDespesaIso: dia,
    });

    // 6. Fechamento: Esperado = 100 + 40 + 20 - 50 - 15 = 95,00 | Contado = 92,50 | Dif = -2,50
    const fechado = await fecharCaixaService(db, {
      caixaSessaoId: caixa.id,
      operadorFechamento: "Lucas",
      valorContadoDinheiro: 92.5,
    });

    assert.equal(fechado.status, "FECHADO");
    assert.equal(fechado.valorEsperadoDinheiro, 95.0);
    assert.equal(fechado.valorContadoDinheiro, 92.5);
    assert.equal(fechado.diferencaDinheiro, -2.5);

    // 7. Bloqueio após fechamento
    await assert.rejects(
      () =>
        registrarMovimentoCaixaService(db, {
          caixaSessaoId: caixa.id,
          tipo: "SANGRIA",
          valor: 10,
          motivo: "Tentativa após fechamento",
        }),
      /já está fechado/
    );
    await assert.rejects(
      () => excluirDespesaService(db, despGaveta.id),
      /caixa já fechado/
    );

    // 8. Despesa A PAGAR (PENDENTE) não deve somar nas Saídas Pagas nem sair da gaveta até a baixa
    const despPrazo = await registrarDespesaService(db, {
      descricao: "Boleto aluguel",
      categoria: "ALUGUEL",
      valor: 1500,
      formaPagamento: "BOLETO",
      saiuDoCaixa: true, // deve ser ignorado enquanto PENDENTE
      statusPagamento: "PENDENTE",
      dataVencimentoIso: "2026-12-30",
      dataDespesaIso: dia,
    });
    assert.equal(despPrazo.statusPagamento, "PENDENTE");
    assert.equal(despPrazo.saiuDoCaixa, false);
    assert.equal(despPrazo.dataPagamento, null);

    // Confirma que Total de Despesas PAGAS (Dashboard) = 215 (15 + 200), sem sangria (50) e sem pendente (1500)
    const despesasPagasAntes = await db.despesa.findMany({
      where: { statusPagamento: "PAGO" },
    });
    assert.equal(
      addMoney(0, ...despesasPagasAntes.map((d) => d.valor)),
      215.0,
      "Sangria e despesas PENDENTES não podem entrar nas Saídas pagas"
    );

    // 9. Dar baixa na despesa pendente -> passa a contar nas Saídas Pagas (215 + 1500 = 1715)
    const despBaixada = await darBaixaDespesaService(db, despPrazo.id, false);
    assert.equal(despBaixada.statusPagamento, "PAGO");
    assert.ok(despBaixada.dataPagamento !== null);

    const despesasPagasDepois = await db.despesa.findMany({
      where: { statusPagamento: "PAGO" },
    });
    assert.equal(
      addMoney(0, ...despesasPagasDepois.map((d) => d.valor)),
      1715.0
    );

    console.log("✅ Etapa 3 (Caixa Diário + Gaveta + Despesas + Prazo/Baixa + Sem Sangria nas Saídas) passou 100%!");
  } finally {
    await db.$disconnect();
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  }
}

main().catch((err) => {
  console.error("❌ Falha no teste do Caixa:", err);
  process.exit(1);
});
