import assert from "node:assert/strict";
import {
  getOperationalWeekRange,
  isDateInOperationalWeek,
  shiftOperationalWeek,
} from "../operational-week";
import {
  calcularConsumoBrutoUnitario,
  calcularDesvioOrdemProducao,
  calcularRendimentoLote,
} from "../production-math";
import { buildPeriodBuckets, getReportPeriodRange } from "../report-periods";

function runTests() {
  // 1. Semana Operacional: Quinta 00:00 até Quarta 23:59:59.999
  // 2026-12-24 é uma Quinta-feira
  const thursday = new Date(2026, 11, 24, 0, 0, 0, 0);
  assert.equal(thursday.getDay(), 4, "24/12/2026 deve ser quinta-feira");

  const weekFromThu = getOperationalWeekRange(thursday);
  assert.equal(weekFromThu.start.getDay(), 4, "Início deve ser Quinta-feira");
  assert.equal(weekFromThu.start.getDate(), 24);
  assert.equal(weekFromThu.start.getHours(), 0);
  assert.equal(weekFromThu.start.getMinutes(), 0);

  assert.equal(weekFromThu.end.getDay(), 3, "Fim deve ser Quarta-feira");
  assert.equal(weekFromThu.end.getDate(), 30);
  assert.equal(weekFromThu.end.getHours(), 23);
  assert.equal(weekFromThu.end.getMinutes(), 59);
  assert.equal(weekFromThu.end.getSeconds(), 59);

  // Quarta-feira às 23:59 ainda pertence à mesma semana operacional
  const wednesdayNight = new Date(2026, 11, 30, 23, 59, 0, 0);
  assert.equal(
    isDateInOperationalWeek(wednesdayNight, thursday),
    true,
    "Quarta 23:59 deve pertencer à semana aberta na quinta anterior"
  );

  // Quarta-feira deve resolver para a quinta-feira 6 dias antes
  const weekFromWed = getOperationalWeekRange(wednesdayNight);
  assert.equal(weekFromWed.isoStart, weekFromThu.isoStart);

  // Próxima quinta-feira às 00:00 já abre nova semana operacional
  const nextThursday = new Date(2026, 11, 31, 0, 0, 0, 0);
  assert.equal(
    isDateInOperationalWeek(nextThursday, thursday),
    false,
    "Próxima quinta 00:00 deve iniciar nova semana"
  );

  // Deslocamento de semana
  const prevWeek = shiftOperationalWeek(thursday, -1);
  assert.equal(prevWeek.start.getDate(), 17);
  assert.equal(prevWeek.end.getDate(), 23);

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
  const ref = new Date(2026, 11, 24, 15, 0, 0, 0); // 24/12/2026 (Qui)
  const diario = getReportPeriodRange("DIARIO", ref);
  assert.equal(diario.start.getDate(), 24);
  assert.equal(diario.end.getDate(), 24);
  assert.equal(buildPeriodBuckets(diario).length, 4);

  const semanal = getReportPeriodRange("SEMANAL", ref);
  assert.equal(semanal.start.getDay(), 4);
  assert.equal(semanal.end.getDay(), 3);
  assert.equal(buildPeriodBuckets(semanal).length, 7);

  const mensal = getReportPeriodRange("MENSAL", ref);
  assert.equal(mensal.start.getDate(), 1);
  assert.equal(mensal.end.getDate(), 31);

  const trimestral = getReportPeriodRange("TRIMESTRAL", ref);
  assert.equal(trimestral.start.getMonth(), 9); // Outubro (Q4)
  assert.equal(trimestral.end.getMonth(), 11); // Dezembro
  assert.equal(buildPeriodBuckets(trimestral).length, 3);

  const semestral = getReportPeriodRange("SEMESTRAL", ref);
  assert.equal(semestral.start.getMonth(), 6); // Julho (S2)
  assert.equal(semestral.end.getMonth(), 11); // Dezembro
  assert.equal(buildPeriodBuckets(semestral).length, 6);

  console.log("✅ Todos os testes de domínio (Semana Operacional Qui–Qua, Períodos de Relatório e Produção) passaram!");
}

runTests();
