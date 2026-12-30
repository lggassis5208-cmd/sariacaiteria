"use client";

import { useState, useTransition } from "react";
import { AlertOctagon, X } from "lucide-react";
import { toast } from "sonner";
import { registrarPerdaAction } from "@/actions/perdas.actions";
import { formatDateTimeBR, formatUnidade, pluralize } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export interface PerdaHistoricoRow {
  id: string;
  estagio: string;
  tipo: string;
  itemNome: string;
  unidadeMedida: string;
  quantidade: number;
  referencia: string | null;
  createdAt: string;
}

const MOTIVO_OPTIONS = [
  { value: "PERDA_DERRETIMENTO", label: "Perda / Derretimento" },
  { value: "CONSUMO_EQUIPE", label: "Consumo da Equipe" },
  { value: "CORTESIA", label: "Cortesia" },
] as const;

const MOTIVO_BADGE: Record<string, string> = {
  PERDA_DERRETIMENTO: "Perda / Derretimento",
  CONSUMO_EQUIPE: "Consumo Equipe",
  CORTESIA: "Cortesia",
};

export function PerdaConsumoPanel({
  insumos,
  produtos,
  perdasSemana,
  weekLabel,
}: {
  insumos: Array<{
    id: string;
    nome: string;
    unidadeMedida: string;
    estoqueAtual: number;
  }>;
  produtos: Array<{
    id: string;
    nome: string;
    estoqueAtual: number;
  }>;
  perdasSemana: PerdaHistoricoRow[];
  weekLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [showList, setShowList] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [estagio, setEstagio] = useState<"COZINHA" | "LOJA">("COZINHA");
  const [insumoId, setInsumoId] = useState(insumos[0]?.id ?? "");
  const [produtoId, setProdutoId] = useState(produtos[0]?.id ?? "");
  const [motivoTipo, setMotivoTipo] = useState<
    "PERDA_DERRETIMENTO" | "CONSUMO_EQUIPE" | "CORTESIA"
  >("PERDA_DERRETIMENTO");
  const [quantidade, setQuantidade] = useState("");
  const [observacao, setObservacao] = useState("");

  const insumoSel = insumos.find((i) => i.id === insumoId);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await registrarPerdaAction({
        estagio,
        insumoId: estagio === "COZINHA" ? insumoId : undefined,
        produtoId: estagio === "LOJA" ? produtoId : undefined,
        quantidade: Number(quantidade),
        motivoTipo,
        observacao,
      });
      if (res.ok) {
        toast.success(
          "Baixa registrada no estoque sem distorcer o faturamento de vendas!"
        );
        setQuantidade("");
        setObservacao("");
        setOpen(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs text-[#63636B]">
          <AlertOctagon className="h-4 w-4 text-[#B45309] shrink-0" />
          <span>
            <span className="font-semibold text-[#18181B]">
              Perdas, Consumo da Equipe e Cortesias
            </span>{" "}
            ({weekLabel}):{" "}
            <span className="font-semibold text-[#18181B] tabular-nums">
              {pluralize(perdasSemana.length, "registro", "registros")}
            </span>
          </span>
          {perdasSemana.length > 0 && (
            <button
              type="button"
              onClick={() => setShowList((v) => !v)}
              className="font-medium text-[#5B21B6] hover:underline cursor-pointer"
            >
              {showList ? "Ocultar" : "Ver baixas"}
            </button>
          )}
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setOpen(true)}
        >
          <AlertOctagon className="h-3.5 w-3.5 text-[#B45309]" />
          Registrar Perda / Consumo
        </Button>
      </div>

      {showList && perdasSemana.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 text-xs space-y-2">
          {perdasSemana.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 last:border-0 last:pb-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Badge variant="warning" className="text-[10px]">
                  {MOTIVO_BADGE[p.tipo] ?? p.tipo}
                </Badge>
                <span className="font-semibold text-slate-900">
                  {p.itemNome}
                </span>
                <span className="text-slate-400">
                  ({p.estagio === "LOJA" ? "Loja" : "Cozinha"})
                </span>
                {p.referencia && (
                  <span className="text-slate-500 truncate">
                    · {p.referencia}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-bold text-rose-700">
                  −{formatUnidade(Math.abs(p.quantidade), p.unidadeMedida)}
                </span>
                <span className="text-slate-400">
                  {formatDateTimeBR(p.createdAt)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Rápido de Baixa por Perda / Consumo / Cortesia */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E4E4E7] bg-white px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-[#18181B]">
                  Registrar Perda, Consumo ou Cortesia
                </h3>
                <p className="text-xs text-[#63636B]">
                  Dá baixa no estoque sem alterar o faturamento de vendas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[#63636B] hover:bg-[#F7F7F8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEstagio("COZINHA")}
                  className={`rounded-xl border-2 py-2.5 text-xs font-bold cursor-pointer ${
                    estagio === "COZINHA"
                      ? "border-purple-800 bg-purple-50 text-purple-950"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  Cozinha (Matéria-Prima)
                </button>
                <button
                  type="button"
                  onClick={() => setEstagio("LOJA")}
                  className={`rounded-xl border-2 py-2.5 text-xs font-bold cursor-pointer ${
                    estagio === "LOJA"
                      ? "border-purple-800 bg-purple-50 text-purple-950"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  Loja (Produto Pronto)
                </button>
              </div>

              <div className="space-y-1.5">
                <Label>Motivo da Baixa</Label>
                <div className="grid grid-cols-3 gap-2">
                  {MOTIVO_OPTIONS.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => setMotivoTipo(m.value)}
                      className={`rounded-xl border px-2.5 py-2 text-xs font-bold cursor-pointer ${
                        motivoTipo === m.value
                          ? "border-rose-600 bg-rose-50 text-rose-900"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {estagio === "COZINHA" ? (
                <div className="space-y-1.5">
                  <Label>Insumo da Cozinha</Label>
                  <Select
                    value={insumoId}
                    onChange={(e) => setInsumoId(e.target.value)}
                    required
                  >
                    {insumos.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.nome} (saldo:{" "}
                        {formatUnidade(i.estoqueAtual, i.unidadeMedida)})
                      </option>
                    ))}
                  </Select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label>Produto da Loja</Label>
                  <Select
                    value={produtoId}
                    onChange={(e) => setProdutoId(e.target.value)}
                    required
                  >
                    {produtos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome} (saldo: {p.estoqueAtual} un)
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>
                    Quantidade (
                    {estagio === "COZINHA"
                      ? (insumoSel?.unidadeMedida ?? "UN")
                      : "UN"}
                    )
                  </Label>
                  <Input
                    type="number"
                    step={estagio === "LOJA" ? "1" : "any"}
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                    placeholder={estagio === "LOJA" ? "1" : "500"}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Observação (opcional)</Label>
                  <Input
                    value={observacao}
                    onChange={(e) => setObservacao(e.target.value)}
                    placeholder="Ex: Freezer aberto, lanche equipe"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setOpen(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  className="flex-1 bg-rose-700 hover:bg-rose-800"
                  disabled={isPending}
                >
                  {isPending ? "Salvando..." : "Confirmar Baixa"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
