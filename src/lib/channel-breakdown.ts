import { addMoney, roundMoney } from "./money";
import { calcularConsumoBrutoUnitario } from "./production-math";

export interface VendaParaDetalhe {
  canal: string;
  valorTotal: number;
  taxaAppValor: number;
  valorLiquido: number;
  itens: Array<{
    produtoId: string;
    quantidade: number;
    subtotal: number;
    produto: {
      nome: string;
      categoria: string;
      fichaTecnica: Array<{
        insumoId: string;
        quantidadeConsumida: number;
        taxaPerdaPercent: number;
        insumo: {
          nome: string;
          categoria: string;
          unidadeMedida: string;
          custoMedioUnitario: number;
        };
      }>;
    };
    complementos?: Array<{
      insumoId: string;
      quantidade: number;
      complemento: {
        insumo: {
          nome: string;
          categoria: string;
          unidadeMedida: string;
          custoMedioUnitario: number;
        };
      };
    }>;
  }>;
}

export interface ItemVendidoResumo {
  produtoId: string;
  nome: string;
  categoria: string;
  quantidade: number;
  faturamento: number;
}

export interface InsumoUsadoResumo {
  insumoId: string;
  nome: string;
  categoria: string;
  unidadeMedida: string;
  quantidadeUsada: number;
  custoEstimado: number;
}

export interface ChannelBreakdown {
  canal: string;
  pedidos: number;
  pedidosSemItens: number;
  totalUnidadesVendidas: number;
  bruto: number;
  taxas: number;
  liquido: number;
  itensVendidos: ItemVendidoResumo[];
  insumosUsados: InsumoUsadoResumo[];
}

export function buildChannelBreakdown(
  vendas: VendaParaDetalhe[],
  canal: string
): ChannelBreakdown {
  const vendasCanal = vendas.filter((v) => v.canal === canal);

  let bruto = 0;
  let taxas = 0;
  let liquido = 0;
  let pedidosSemItens = 0;
  let totalUnidadesVendidas = 0;

  const itensMap = new Map<string, ItemVendidoResumo>();
  const insumosMap = new Map<string, InsumoUsadoResumo>();

  const somarInsumo = (
    insumoId: string,
    insumo: {
      nome: string;
      categoria: string;
      unidadeMedida: string;
      custoMedioUnitario: number;
    },
    qtd: number
  ) => {
    if (qtd <= 0) return;
    const cur = insumosMap.get(insumoId) ?? {
      insumoId,
      nome: insumo.nome,
      categoria: insumo.categoria,
      unidadeMedida: insumo.unidadeMedida,
      quantidadeUsada: 0,
      custoEstimado: 0,
    };
    cur.quantidadeUsada = Number((cur.quantidadeUsada + qtd).toFixed(2));
    cur.custoEstimado = roundMoney(
      cur.custoEstimado + qtd * insumo.custoMedioUnitario
    );
    insumosMap.set(insumoId, cur);
  };

  for (const venda of vendasCanal) {
    bruto = addMoney(bruto, venda.valorTotal);
    taxas = addMoney(taxas, venda.taxaAppValor);
    liquido = addMoney(
      liquido,
      venda.valorLiquido ?? venda.valorTotal - venda.taxaAppValor
    );

    if (venda.itens.length === 0) {
      pedidosSemItens += 1;
      continue;
    }

    for (const item of venda.itens) {
      totalUnidadesVendidas += item.quantidade;

      const curItem = itensMap.get(item.produtoId) ?? {
        produtoId: item.produtoId,
        nome: item.produto.nome,
        categoria: item.produto.categoria,
        quantidade: 0,
        faturamento: 0,
      };
      curItem.quantidade += item.quantidade;
      curItem.faturamento = addMoney(curItem.faturamento, item.subtotal);
      itensMap.set(item.produtoId, curItem);

      // Soma insumos da Ficha Técnica (com taxa de perda)
      for (const f of item.produto.fichaTecnica) {
        const consumoUnit = calcularConsumoBrutoUnitario(
          f.quantidadeConsumida,
          f.taxaPerdaPercent
        );
        somarInsumo(f.insumoId, f.insumo, consumoUnit * item.quantidade);
      }

      // Soma insumos de complementos escolhidos (se houver)
      if (item.complementos) {
        for (const comp of item.complementos) {
          somarInsumo(comp.insumoId, comp.complemento.insumo, comp.quantidade);
        }
      }
    }
  }

  const itensVendidos = Array.from(itensMap.values()).sort(
    (a, b) => b.quantidade - a.quantidade || b.faturamento - a.faturamento
  );

  const categoriaOrdem: Record<string, number> = {
    ACAI_BASE: 1,
    ACOMPANHAMENTO: 2,
    EMBALAGEM: 3,
    OUTROS: 4,
  };

  const insumosUsados = Array.from(insumosMap.values()).sort(
    (a, b) =>
      (categoriaOrdem[a.categoria] ?? 9) - (categoriaOrdem[b.categoria] ?? 9) ||
      b.quantidadeUsada - a.quantidadeUsada
  );

  return {
    canal,
    pedidos: vendasCanal.length,
    pedidosSemItens,
    totalUnidadesVendidas,
    bruto,
    taxas,
    liquido,
    itensVendidos,
    insumosUsados,
  };
}
