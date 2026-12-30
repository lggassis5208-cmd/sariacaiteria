import assert from "node:assert/strict";
import {
  buildSaoPauloDate,
  getOperationalWeekRange,
  getSaoPauloDateParts,
  isDateInOperationalWeek,
  shiftOperationalWeek,
} from "../operational-week";
import {
  calcularConsumoBrutoUnitario,
  calcularDesvioOrdemProducao,
  calcularRendimentoLote,
} from "../production-math";
import { buildPeriodBuckets, getReportPeriodRange } from "../report-periods";
import { addMoney, mulMoney, percentOfMoney, subMoney } from "../money";
import { buildChannelBreakdown } from "../channel-breakdown";
import { calcularCmvPeriodo, calcularCurvaABC } from "../curva-abc";
import { pluralize } from "../formatters";

function runTests() {
  // 1. Semana Operacional em America/Sao_Paulo: Quinta 00:00 até Quarta 23:59:59.999
  // 2026-12-24 é uma Quinta-feira
  const thursday = buildSaoPauloDate(2026, 12, 24, "start");
  assert.equal(getSaoPauloDateParts(thursday).weekday, 4, "24/12/2026 deve ser quinta-feira");

  const weekFromThu = getOperationalWeekRange(thursday);
  assert.equal(getSaoPauloDateParts(weekFromThu.start).weekday, 4, "Início deve ser Quinta-feira");
  assert.equal(getSaoPauloDateParts(weekFromThu.start).day, 24);

  assert.equal(getSaoPauloDateParts(weekFromThu.end).weekday, 3, "Fim deve ser Quarta-feira");
  assert.equal(getSaoPauloDateParts(weekFromThu.end).day, 30);

  // Quarta-feira às 23:30 em Brasília = Quinta-feira 02:30 UTC! Deve permanecer na semana de 24/12–30/12.
  const wednesdayLateNightUtc = new Date("2026-12-31T02:30:00.000Z");
  assert.equal(
    isDateInOperationalWeek(wednesdayLateNightUtc, thursday),
    true,
    "Quarta 23:30 BRT (02:30Z) deve pertencer à semana de 24/12–30/12"
  );

  // Quinta-feira às 00:01 em Brasília = Quinta-feira 03:01 UTC -> já abre nova semana operacional
  const nextThursdayBrt = new Date("2026-12-31T03:01:00.000Z");
  assert.equal(
    isDateInOperationalWeek(nextThursdayBrt, thursday),
    false,
    "Quinta 00:01 BRT (03:01Z) deve iniciar nova semana"
  );

  // Deslocamento de semana
  const prevWeek = shiftOperationalWeek(thursday, -1);
  assert.equal(getSaoPauloDateParts(prevWeek.start).day, 17);
  assert.equal(getSaoPauloDateParts(prevWeek.end).day, 23);

  // 1b. Aritmética monetária sem erro de arredondamento
  assert.equal(addMoney(0.1, 0.2), 0.3);
  assert.equal(mulMoney(21.99, 3), 65.97);
  assert.equal(percentOfMoney(136.0, 12), 16.32);
  assert.equal(subMoney(136.0, 16.32), 119.68);

  // 2. Engenharia de Produto e Rendimento Teórico
  // Copo 300ml com 5% de perda -> consumo bruto = 315ml -> 1 caixa de 10.000ml gera até 31 copos
  const consumoBruto = calcularConsumoBrutoUnitario(300, 5);
  assert.equal(consumoBruto, 315);

  const rendimento = calcularRendimentoLote(10000, 300, 5);
  assert.equal(rendimento.inteiro, 31);
  assert.equal(rendimento.exato, 31.75);

  // 3. Desvio de Rendimento em Ordem de Produção
  const desvioCritico = calcularDesvioOrdemProducao(
    [
      {
        insumoId: "acai",
        unidadeMedida: "ML",
        quantidadeConsumida: 300,
        taxaPerdaPercent: 5,
        insumoPrincipal: true,
      },
    ],
    [{ insumoId: "acai", quantidadeBaixada: 10000 }],
    29
  );
  assert.equal(desvioCritico.rendimentoTeoricoInteiro, 31);
  assert.equal(desvioCritico.classificacao, "CRITICO");
  assert.ok(desvioCritico.desvioPercent < -5);

  const desvioEficiente = calcularDesvioOrdemProducao(
    [
      {
        insumoId: "acai",
        unidadeMedida: "ML",
        quantidadeConsumida: 300,
        taxaPerdaPercent: 5,
        insumoPrincipal: true,
      },
    ],
    [{ insumoId: "acai", quantidadeBaixada: 10000 }],
    32
  );
  assert.equal(desvioEficiente.classificacao, "EFICIENTE");
  assert.ok(desvioEficiente.desvioPercent > 0);

  // 4. Motor de Relatórios: Diário, Semanal (Qui-Qua), Mensal, Trimestral e Semestral
  const ref = buildSaoPauloDate(2026, 12, 24, "noon"); // 24/12/2026 (Qui)
  const diario = getReportPeriodRange("DIARIO", ref);
  assert.equal(getSaoPauloDateParts(diario.start).day, 24);
  assert.equal(getSaoPauloDateParts(diario.end).day, 24);
  assert.equal(buildPeriodBuckets(diario).length, 4);

  const semanal = getReportPeriodRange("SEMANAL", ref);
  assert.equal(getSaoPauloDateParts(semanal.start).weekday, 4);
  assert.equal(getSaoPauloDateParts(semanal.end).weekday, 3);
  assert.equal(buildPeriodBuckets(semanal).length, 7);

  const mensal = getReportPeriodRange("MENSAL", ref);
  assert.equal(getSaoPauloDateParts(mensal.start).day, 1);
  assert.equal(getSaoPauloDateParts(mensal.end).day, 31);

  const trimestral = getReportPeriodRange("TRIMESTRAL", ref);
  assert.equal(getSaoPauloDateParts(trimestral.start).month, 10); // Outubro (Q4)
  assert.equal(getSaoPauloDateParts(trimestral.end).month, 12); // Dezembro
  assert.equal(buildPeriodBuckets(trimestral).length, 3);

  const semestral = getReportPeriodRange("SEMESTRAL", ref);
  assert.equal(getSaoPauloDateParts(semestral.start).month, 7); // Julho (S2)
  assert.equal(getSaoPauloDateParts(semestral.end).month, 12); // Dezembro
  assert.equal(buildPeriodBuckets(semestral).length, 6);

  // 5. Detalhamento por Canal (itens vendidos + insumos da ficha técnica + complementos)
  const breakdownIfood = buildChannelBreakdown(
    [
      {
        canal: "IFOOD",
        valorTotal: 43.98,
        taxaAppValor: 5.28,
        valorLiquido: 38.7,
        itens: [
          {
            produtoId: "copo300",
            quantidade: 2,
            subtotal: 43.98,
            produto: {
              nome: "Copo Sari 300ml",
              categoria: "COPO",
              fichaTecnica: [
                {
                  insumoId: "acai",
                  quantidadeConsumida: 300,
                  taxaPerdaPercent: 5, // 315ml por copo -> 630ml para 2 copos
                  insumo: {
                    nome: "Açaí Tradicional",
                    categoria: "ACAI_BASE",
                    unidadeMedida: "ML",
                    custoMedioUnitario: 0.0155,
                  },
                },
              ],
            },
            complementos: [
              {
                insumoId: "nutella",
                quantidade: 30,
                complemento: {
                  insumo: {
                    nome: "Nutella",
                    categoria: "ACOMPANHAMENTO",
                    unidadeMedida: "G",
                    custoMedioUnitario: 0.115,
                  },
                },
              },
            ],
          },
        ],
      },
      {
        canal: "IFOOD",
        valorTotal: 100,
        taxaAppValor: 12,
        valorLiquido: 88,
        itens: [], // fechamento consolidado
      },
    ],
    "IFOOD"
  );
  assert.equal(breakdownIfood.pedidos, 2);
  assert.equal(breakdownIfood.pedidosSemItens, 1);
  assert.equal(breakdownIfood.totalUnidadesVendidas, 2);
  assert.equal(breakdownIfood.itensVendidos[0]?.quantidade, 2);
  assert.equal(breakdownIfood.insumosUsados.find((i) => i.insumoId === "acai")?.quantidadeUsada, 630);
  assert.equal(breakdownIfood.insumosUsados.find((i) => i.insumoId === "nutella")?.quantidadeUsada, 30);

  // 6. Pluralização correta
  assert.equal(pluralize(0, "venda", "vendas"), "0 vendas");
  assert.equal(pluralize(1, "venda", "vendas"), "1 venda");
  assert.equal(pluralize(4, "venda", "vendas"), "4 vendas");
  assert.equal(pluralize(1, "item", "itens"), "1 item");
  assert.equal(pluralize(4, "item", "itens"), "4 itens");
  assert.equal(pluralize(1, "insumo", "insumos"), "1 insumo");
  assert.equal(pluralize(8, "insumo", "insumos"), "8 insumos");

  // 7. CMV Operacional & Curva ABC (Saipos)
  const vendasAbc = [
    {
      canal: "IFOOD",
      valorTotal: 100,
      taxaAppValor: 12,
      valorLiquido: 88,
      itens: [
        {
          produtoId: "p1",
          quantidade: 2,
          subtotal: 80,
          // custoUnitarioSnapshot já inclui o custo do complemento (10 + 1.5 = 11.5 -> 2 * 11.5 = 23)
          custoUnitarioSnapshot: 11.5,
          produto: { nome: "Copo 500ml", categoria: "COPO" },
          complementos: [
            { quantidade: 30, complemento: { insumo: { custoMedioUnitario: 0.1 } } },
          ],
        },
        {
          produtoId: "p2",
          quantidade: 1,
          subtotal: 20,
          custoUnitarioSnapshot: 5,
          produto: { nome: "Garrafinha 300ml", categoria: "BEBIDA" },
          complementos: [],
        },
      ],
    },
  ];
  assert.equal(calcularCmvPeriodo(vendasAbc), 28); // (2*10 + 3) + (1*5) = 28
  const abc = calcularCurvaABC(vendasAbc, "IFOOD");
  assert.equal(abc.length, 2);
  assert.equal(abc[0]?.produtoId, "p1");
  assert.equal(abc[0]?.classe, "A");
  assert.equal(abc[0]?.receitaLiquida, 70.4); // 80 * 0.88
  assert.equal(abc[0]?.margemBruta, 47.4); // 70.4 - 23

  console.log("✅ Todos os testes de domínio (Fuso SP, Centavos, Semana Qui–Qua, Períodos, Produção, Canais, Pluralização e Curva ABC/CMV) passaram!");
}

runTests();
