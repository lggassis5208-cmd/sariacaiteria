/**
 * Motor Matemático de Engenharia de Produto e Produção — Sari Açaiteria
 */

export interface FichaItemInput {
  insumoId: string;
  insumoNome?: string;
  unidadeMedida: string; // "ML" | "G" | "UN"
  quantidadeConsumida: number; // Consumo líquido por 1 unidade do produto
  taxaPerdaPercent: number; // Ex: 5 = 5% de perda/quebra
  custoMedioUnitario?: number;
  insumoPrincipal?: boolean;
}

export interface BaixaInsumoInput {
  insumoId: string;
  quantidadeBaixada: number;
}

export interface RendimentoCalculado {
  rendimentoTeoricoExato: number;
  rendimentoTeoricoInteiro: number;
  desvioQtd: number;
  desvioPercent: number;
  classificacao: "EFICIENTE" | "ALERTA" | "CRITICO";
}

/**
 * Consumo bruto unitário considerando a taxa de quebra/perda (%).
 * Fórmula: quantidadeConsumida * (1 + taxaPerdaPercent / 100)
 */
export function calcularConsumoBrutoUnitario(
  quantidadeConsumida: number,
  taxaPerdaPercent: number
): number {
  if (quantidadeConsumida <= 0) return 0;
  const fatorPerda = 1 + Math.max(0, taxaPerdaPercent) / 100;
  return quantidadeConsumida * fatorPerda;
}

/**
 * Calcula quantas unidades de um produto podem ser geradas a partir de uma
 * quantidade de matéria-prima (ex.: 1 caixa de 10.000 ml de açaí).
 */
export function calcularRendimentoLote(
  quantidadeMateriaPrima: number,
  quantidadeConsumidaPorUnidade: number,
  taxaPerdaPercent: number
): { exato: number; inteiro: number; consumoBrutoUnitario: number } {
  const consumoBrutoUnitario = calcularConsumoBrutoUnitario(
    quantidadeConsumidaPorUnidade,
    taxaPerdaPercent
  );
  if (consumoBrutoUnitario <= 0 || quantidadeMateriaPrima <= 0) {
    return { exato: 0, inteiro: 0, consumoBrutoUnitario };
  }
  const exato = quantidadeMateriaPrima / consumoBrutoUnitario;
  return {
    exato: Number(exato.toFixed(2)),
    inteiro: Math.floor(exato),
    consumoBrutoUnitario: Number(consumoBrutoUnitario.toFixed(4)),
  };
}

/**
 * Calcula o custo teórico unitário (CMV) de um produto com base na sua Ficha Técnica.
 */
export function calcularCustoTeoricoProduto(ficha: FichaItemInput[]): number {
  const total = ficha.reduce((acc, item) => {
    const consumoBruto = calcularConsumoBrutoUnitario(
      item.quantidadeConsumida,
      item.taxaPerdaPercent
    );
    return acc + consumoBruto * (item.custoMedioUnitario ?? 0);
  }, 0);
  return Number(total.toFixed(4));
}

/**
 * Calcula o Rendimento Teórico e o Desvio de Rendimento de uma Ordem de Produção.
 * Usa o insumo marcado como `insumoPrincipal` (ex: Açaí Base). Caso nenhum esteja
 * marcado, utiliza o insumo limitante (menor rendimento entre os baixados).
 */
export function calcularDesvioOrdemProducao(
  ficha: FichaItemInput[],
  baixas: BaixaInsumoInput[],
  quantidadeProduzidaReal: number
): RendimentoCalculado {
  const baixaMap = new Map(baixas.map((b) => [b.insumoId, b.quantidadeBaixada]));

  const principal = ficha.find((f) => f.insumoPrincipal && (baixaMap.get(f.insumoId) ?? 0) > 0);

  let rendimentoTeoricoExato = 0;

  if (principal) {
    const qtdBaixada = baixaMap.get(principal.insumoId) ?? 0;
    rendimentoTeoricoExato = calcularRendimentoLote(
      qtdBaixada,
      principal.quantidadeConsumida,
      principal.taxaPerdaPercent
    ).exato;
  } else {
    const rendimentos = ficha
      .map((item) => {
        const qtdBaixada = baixaMap.get(item.insumoId) ?? 0;
        if (qtdBaixada <= 0) return null;
        return calcularRendimentoLote(
          qtdBaixada,
          item.quantidadeConsumida,
          item.taxaPerdaPercent
        ).exato;
      })
      .filter((v): v is number => v !== null && v > 0);

    rendimentoTeoricoExato = rendimentos.length > 0 ? Math.min(...rendimentos) : 0;
  }

  const rendimentoTeoricoInteiro = Math.floor(rendimentoTeoricoExato);
  const desvioQtd = Number((quantidadeProduzidaReal - rendimentoTeoricoExato).toFixed(2));
  const desvioPercent =
    rendimentoTeoricoExato > 0
      ? Number((((quantidadeProduzidaReal - rendimentoTeoricoExato) / rendimentoTeoricoExato) * 100).toFixed(2))
      : 0;

  let classificacao: RendimentoCalculado["classificacao"] = "EFICIENTE";
  if (desvioPercent < -5) {
    classificacao = "CRITICO";
  } else if (desvioPercent < 0) {
    classificacao = "ALERTA";
  }

  return {
    rendimentoTeoricoExato,
    rendimentoTeoricoInteiro,
    desvioQtd,
    desvioPercent,
    classificacao,
  };
}
