import type { Prisma } from "@prisma/client";

export type KardexTipo =
  | "ENTRADA_INICIAL"
  | "ENTRADA_COMPRA"
  | "SAIDA_PRODUCAO"
  | "ENTRADA_PRODUCAO"
  | "SAIDA_TRANSFERENCIA"
  | "ENTRADA_TRANSFERENCIA"
  | "SAIDA_VENDA"
  | "PERDA_DERRETIMENTO"
  | "CONSUMO_EQUIPE"
  | "CORTESIA"
  | "AJUSTE"
  | "ESTORNO";

export interface RegistrarKardexInput {
  estagio: "COZINHA" | "LOJA";
  tipo: KardexTipo;
  setorOrigem: string;
  setorDestino: string;
  insumoId?: string | null;
  produtoId?: string | null;
  quantidade: number; // positivo = entrada, negativo = saída
  unidade: string;
  saldoAntes: number;
  saldoDepois: number;
  responsavel?: string;
  motivo: string;
  referencia?: string | null;
}

/**
 * Grava um registro rastreável completo no Kardex (MovimentacaoEstoque).
 * Toda alteração de saldo no sistema deve passar por aqui dentro da mesma transação.
 */
export async function registrarMovimentoKardex(
  tx: Prisma.TransactionClient,
  input: RegistrarKardexInput
) {
  return tx.movimentacaoEstoque.create({
    data: {
      estagio: input.estagio,
      tipo: input.tipo,
      setorOrigem: input.setorOrigem,
      setorDestino: input.setorDestino,
      insumoId: input.insumoId ?? null,
      produtoId: input.produtoId ?? null,
      quantidade: Number(input.quantidade.toFixed(4)),
      unidade: input.unidade,
      saldoAntes: Number(input.saldoAntes.toFixed(4)),
      saldoDepois: Number(input.saldoDepois.toFixed(4)),
      responsavel: input.responsavel?.trim() || "Operador",
      motivo: input.motivo,
      referencia: input.referencia ?? null,
    },
  });
}
