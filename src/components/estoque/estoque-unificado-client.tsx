"use client";

import { useState } from "react";
import { ChefHat, Sparkles, Store } from "lucide-react";
import { CozinhaClient } from "@/components/cozinha/cozinha-client";
import { EstoqueLojaClient } from "@/components/estoque-loja/estoque-loja-client";
import {
  ComplementosClient,
  type ComplementoRow,
} from "@/components/estoque/complementos-client";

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
  weekLabel,
}: {
  initialTab: "cozinha" | "loja" | "complementos";
  insumos: InsumoFull[];
  compras: CompraRow[];
  produtos: ProdutoComFicha[];
  complementos: ComplementoRow[];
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
      {/* 3 Abas Internas Claras */}
      <div className="grid gap-3 md:grid-cols-3">
        <button
          type="button"
          onClick={() => setAba("cozinha")}
          className={`flex items-center justify-between rounded-xl border-2 p-4 text-left transition-all cursor-pointer ${
            aba === "cozinha"
              ? "border-purple-900 bg-purple-900 text-white shadow-sm"
              : "border-slate-200 bg-white text-slate-700 hover:border-purple-300"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                aba === "cozinha"
                  ? "bg-purple-800 text-purple-100"
                  : "bg-purple-50 text-purple-800"
              }`}
            >
              <ChefHat className="h-5 w-5" />
            </div>
            <div>
              <p className="font-bold text-sm">Matéria-Prima (Cozinha)</p>
              <p
                className={`text-xs ${
                  aba === "cozinha" ? "text-purple-200" : "text-slate-500"
                }`}
              >
                {insumos.length} insumos brutos
              </p>
            </div>
          </div>
          {alertasCozinha > 0 && (
            <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-purple-950">
              {alertasCozinha} baixo
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setAba("loja")}
          className={`flex items-center justify-between rounded-xl border-2 p-4 text-left transition-all cursor-pointer ${
            aba === "loja"
              ? "border-purple-900 bg-purple-900 text-white shadow-sm"
              : "border-slate-200 bg-white text-slate-700 hover:border-purple-300"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                aba === "loja"
                  ? "bg-purple-800 text-purple-100"
                  : "bg-purple-50 text-purple-800"
              }`}
            >
              <Store className="h-5 w-5" />
            </div>
            <div>
              <p className="font-bold text-sm">Produtos (Loja)</p>
              <p
                className={`text-xs ${
                  aba === "loja" ? "text-purple-200" : "text-slate-500"
                }`}
              >
                {produtos.length} produtos + receitas
              </p>
            </div>
          </div>
          {alertasLoja > 0 && (
            <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-purple-950">
              {alertasLoja} baixo
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setAba("complementos")}
          className={`flex items-center justify-between rounded-xl border-2 p-4 text-left transition-all cursor-pointer ${
            aba === "complementos"
              ? "border-purple-900 bg-purple-900 text-white shadow-sm"
              : "border-slate-200 bg-white text-slate-700 hover:border-purple-300"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                aba === "complementos"
                  ? "bg-purple-800 text-purple-100"
                  : "bg-purple-50 text-purple-800"
              }`}
            >
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="font-bold text-sm">Complementos (PDV)</p>
              <p
                className={`text-xs ${
                  aba === "complementos" ? "text-purple-200" : "text-slate-500"
                }`}
              >
                {complementos.filter((c) => c.ativo).length} ativo(s)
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
