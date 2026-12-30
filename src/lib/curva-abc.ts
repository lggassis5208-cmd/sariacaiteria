import { addMoney, mulMoney, roundMoney, subMoney } from "@/lib/money";

export interface VendaParaCmvAbc {
  canal: string;
  valorTotal: number;
  valorLiquido: number;
  taxaAppValor: number;
  itens: Array<{
    produtoId: string;
    quantidade: number;
    subtotal: number;
    custoUnitarioSnapshot: number;
    produto: {
      nome: string;
      categoria: string;
    };
    complementos: Array<{
      quantidade: number;
      complemento: {
        insumo: {
          custoMedioUnitario: number;
        };
      };
    }>;
  }>;
}

export interface CurvaAbcItem {
  produtoId: string;
  nome: string;
  categoria: string;
  quantidade: number;
  receitaBruta: number;
  receitaLiquida: number;
  cmv: number;
  margemBruta: number;
  margemPercent: number;
  participacaoPercent: number;
  classe: "A" | "B" | "C";
}

export function calcularCmvItem(
  item: VendaParaCmvAbc["itens"][number]
): number {
  // custoUnitarioSnapshot já inclui (custoTeorico da ficha técnica + custo dos complementos)
  // gravado em registrarVendaService; não somar complementos novamente.
  return roundMoney(item.custoUnitarioSnapshot * item.quantidade);
}

export function calcularCmvPeriodo(vendas: VendaParaCmvAbc[]): number {
  let total = 0;
  for (const venda of vendas) {
    for (const item of venda.itens) {
      total = addMoney(total, calcularCmvItem(item));
    }
  }
  return total;
}

export function calcularCurvaABC(
  vendas: VendaParaCmvAbc[],
  canalFiltro: string = "TODOS"
): CurvaAbcItem[] {
  const filtradas =
    canalFiltro === "TODOS"
      ? vendas
      : vendas.filter((v) => v.canal === canalFiltro);

  const map = new Map<
    string,
    {
      produtoId: string;
      nome: string;
      categoria: string;
      quantidade: number;
      receitaBruta: number;
      receitaLiquida: number;
      cmv: number;
    }
  >();

  for (const venda of filtradas) {
    const fatorLiquido =
      venda.valorTotal > 0
        ? (venda.valorLiquido ?? subMoney(venda.valorTotal, venda.taxaAppValor)) /
          venda.valorTotal
        : 1;

    for (const item of venda.itens) {
      const cur = map.get(item.produtoId) ?? {
        produtoId: item.produtoId,
        nome: item.produto.nome,
        categoria: item.produto.categoria,
        quantidade: 0,
        receitaBruta: 0,
        receitaLiquida: 0,
        cmv: 0,
      };
      const liqItem = mulMoney(item.subtotal, fatorLiquido);
      const cmvItem = calcularCmvItem(item);

      cur.quantidade += item.quantidade;
      cur.receitaBruta = addMoney(cur.receitaBruta, item.subtotal);
      cur.receitaLiquida = addMoney(cur.receitaLiquida, liqItem);
      cur.cmv = addMoney(cur.cmv, cmvItem);
      map.set(item.produtoId, cur);
    }
  }

  const sorted = Array.from(map.values()).sort(
    (a, b) => b.receitaLiquida - a.receitaLiquida
  );

  const totalLiquido = addMoney(0, ...sorted.map((s) => s.receitaLiquida));
  let acumulado = 0;

  return sorted.map((row, idx) => {
    const part =
      totalLiquido > 0 ? (row.receitaLiquida / totalLiquido) * 100 : 0;
    const prevAcum = acumulado;
    acumulado += part;

    const classe: "A" | "B" | "C" =
      idx === 0 || prevAcum < 80 ? "A" : prevAcum < 95 ? "B" : "C";

    const margemBruta = subMoney(row.receitaLiquida, row.cmv);
    const margemPercent =
      row.receitaLiquida > 0 ? (margemBruta / row.receitaLiquida) * 100 : 0;

    return {
      ...row,
      margemBruta,
      margemPercent: Number(margemPercent.toFixed(1)),
      participacaoPercent: Number(part.toFixed(1)),
      classe,
    };
  });
}
