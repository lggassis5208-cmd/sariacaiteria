"use client";

import { useState } from "react";
import { ChefHat, Sparkles, Store } from "lucide-react";
import { CozinhaClient } from "@/components/cozinha/cozinha-client";
import { EstoqueLojaClient } from "@/components/estoque-loja/estoque-loja-client";
import {
  ComplementosClient,
  type ComplementoRow,
} from "@/components/estoque/complementos-client";
import {
  PerdaConsumoPanel,
  type PerdaHistoricoRow,
} from "@/components/estoque/perda-consumo-panel";
import { TransferenciaPanel } from "@/components/estoque/transferencia-panel";

interface InsumoFull {
  id: string;
  nome: string;
  categoria: string;
  unidadeMedida: string;
  estoqueAtual: number;
  estoqueMinimo: number;
  valorPago: number;
  qtdValorPago: number;
  custoMedioUnitario: number;
}

interface CompraRow {
  id: string;
  fornecedor: string;
  notaFiscal: string | null;
  quantidadeComprada: number;
  valorTotal: number;
  custoUnitario: number;
  dataCompra: string;
  insumo: { nome: string; unidadeMedida: string };
}

interface ProdutoComFicha {
  id: string;
  nome: string;
  categoria: string;
  volumeMl: number | null;
  precoVenda: number;
  complementosGratis: number;
  estoqueAtual: number;
  estoqueMinimo: number;
  fichaTecnica: Array<{
    id: string;
    insumoId: string;
    quantidadeConsumida: number;
    taxaPerdaPercent: number;
    insumoPrincipal: boolean;
    insumo: {
      id: string;
      nome: string;
      unidadeMedida: string;
      custoMedioUnitario: number;
    };
  }>;
}

export function EstoqueUnificadoClient({
  initialTab,
  insumos,
  compras,
  produtos,
  complementos,
  perdasSemana,
  weekLabel,
}: {
  initialTab: "cozinha" | "loja" | "complementos";
  insumos: InsumoFull[];
  compras: CompraRow[];
  produtos: ProdutoComFicha[];
  complementos: ComplementoRow[];
  perdasSemana: PerdaHistoricoRow[];
  weekLabel: string;
}) {
  const [aba, setAba] = useState<"cozinha" | "loja" | "complementos">(
    initialTab
  );

  const alertasCozinha = insumos.filter(
    (i) => i.estoqueAtual <= i.estoqueMinimo
  ).length;
  const alertasLoja = produtos.filter(
    (p) => p.estoqueAtual <= p.estoqueMinimo
  ).length;

  return (
    <div className="space-y-6">
      {/* Ações rápidas: Transferência Direta Cozinha -> Loja + Perdas/Consumo */}
      <div className="grid gap-3 lg:grid-cols-2">
        <TransferenciaPanel insumos={insumos} produtos={produtos} />
        <PerdaConsumoPanel
          insumos={insumos}
          produtos={produtos}
          perdasSemana={perdasSemana}
          weekLabel={weekLabel}
        />
      </div>

      {/* 3 Abas Internas Claras (sóbrio) */}
      <div className="grid gap-3 md:grid-cols-3">
        <button
          type="button"
          onClick={() => setAba("cozinha")}
          className={`flex items-center justify-between rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
            aba === "cozinha"
              ? "border-[#5B21B6] bg-[#5B21B6] text-white"
              : "border-[#E4E4E7] bg-white text-[#18181B] hover:bg-[#F7F7F8]"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <ChefHat
              className={`h-4 w-4 shrink-0 ${
                aba === "cozinha" ? "text-white" : "text-[#63636B]"
              }`}
            />
            <div>
              <p className="font-semibold text-sm">Ingredientes (Cozinha)</p>
              <p
                className={`text-xs ${
                  aba === "cozinha" ? "text-white/80" : "text-[#63636B]"
                }`}
              >
                {insumos.length} ingredientes cadastrados
              </p>
            </div>
          </div>
          {alertasCozinha > 0 && (
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-medium tabular-nums ${
                aba === "cozinha"
                  ? "bg-white/15 text-white"
                  : "border border-[#E4E4E7] bg-[#F7F7F8] text-[#B45309]"
              }`}
            >
              {alertasCozinha} baixo
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setAba("loja")}
          className={`flex items-center justify-between rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
            aba === "loja"
              ? "border-[#5B21B6] bg-[#5B21B6] text-white"
              : "border-[#E4E4E7] bg-white text-[#18181B] hover:bg-[#F7F7F8]"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Store
              className={`h-4 w-4 shrink-0 ${
                aba === "loja" ? "text-white" : "text-[#63636B]"
              }`}
            />
            <div>
              <p className="font-semibold text-sm">Prontos para vender (Loja)</p>
              <p
                className={`text-xs ${
                  aba === "loja" ? "text-white/80" : "text-[#63636B]"
                }`}
              >
                {produtos.length} produtos + receitas
              </p>
            </div>
          </div>
          {alertasLoja > 0 && (
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-medium tabular-nums ${
                aba === "loja"
                  ? "bg-white/15 text-white"
                  : "border border-[#E4E4E7] bg-[#F7F7F8] text-[#B45309]"
              }`}
            >
              {alertasLoja} baixo
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setAba("complementos")}
          className={`flex items-center justify-between rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
            aba === "complementos"
              ? "border-[#5B21B6] bg-[#5B21B6] text-white"
              : "border-[#E4E4E7] bg-white text-[#18181B] hover:bg-[#F7F7F8]"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Sparkles
              className={`h-4 w-4 shrink-0 ${
                aba === "complementos" ? "text-white" : "text-[#63636B]"
              }`}
            />
            <div>
              <p className="font-semibold text-sm">Acompanhamentos</p>
              <p
                className={`text-xs ${
                  aba === "complementos" ? "text-white/80" : "text-[#63636B]"
                }`}
              >
                {complementos.filter((c) => c.ativo).length} ativos no PDV
              </p>
            </div>
          </div>
        </button>
      </div>

      {aba === "cozinha" ? (
        <CozinhaClient
          insumos={insumos}
          compras={compras}
          weekLabel={weekLabel}
        />
      ) : aba === "loja" ? (
        <EstoqueLojaClient
          produtos={produtos}
          insumos={insumos.map((i) => ({
            id: i.id,
            nome: i.nome,
            unidadeMedida: i.unidadeMedida,
            custoMedioUnitario: i.custoMedioUnitario,
          }))}
        />
      ) : (
        <ComplementosClient
          complementos={complementos}
          insumos={insumos.map((i) => ({
            id: i.id,
            nome: i.nome,
            unidadeMedida: i.unidadeMedida,
          }))}
        />
      )}
    </div>
  );
}
