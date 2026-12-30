"use client";

import { useState, useTransition } from "react";
import { ArrowRightLeft, X } from "lucide-react";
import { toast } from "sonner";
import { transferirEstoqueAction } from "@/actions/transferencia.actions";
import { formatUnidade } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";

export function TransferenciaPanel({
  insumos,
  produtos,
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
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [insumoId, setInsumoId] = useState(insumos[0]?.id ?? "");
  const [produtoId, setProdutoId] = useState(produtos[0]?.id ?? "");
  const [qtdSaida, setQtdSaida] = useState("");
  const [qtdEntrada, setQtdEntrada] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [motivo, setMotivo] = useState("Reposição direta Loja");

  const insSel = insumos.find((i) => i.id === insumoId);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await transferirEstoqueAction({
        insumoId,
        produtoId,
        quantidadeSaidaCozinha: Number(qtdSaida),
        quantidadeEntradaLoja: Number(qtdEntrada),
        responsavel,
        motivo,
      });
      if (res.ok) {
        toast.success(
          `Transferência ${res.codigo} registrada. Saída na Cozinha e entrada na Loja salvas no Histórico do estoque.`
        );
        setQtdSaida("");
        setQtdEntrada("");
        setOpen(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs text-[#63636B]">
          <ArrowRightLeft className="h-4 w-4 text-[#5B21B6] shrink-0" />
          <span>
            <span className="font-semibold text-[#18181B]">
              Transferência Direta (Cozinha → Loja)
            </span>{" "}
            para bebidas, embalagens e itens sem produção
          </span>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setOpen(true)}
        >
          <ArrowRightLeft className="h-3.5 w-3.5 text-[#5B21B6]" />
          Transferir Cozinha → Loja
        </Button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-lg border border-[#E4E4E7] bg-white overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E4E4E7] px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-[#18181B]">
                  Transferência Interna (Cozinha → Loja)
                </h3>
                <p className="text-xs text-[#63636B]">
                  Dá saída na Cozinha e entrada na Loja na mesma transação (sem
                  impacto financeiro)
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
              <div className="space-y-1.5">
                <Label>Item de Origem (Cozinha)</Label>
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

              <div className="space-y-1.5">
                <Label>Produto de Destino (Loja)</Label>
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

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>
                    Saída Cozinha ({insSel?.unidadeMedida ?? "UN"})
                  </Label>
                  <Input
                    type="number"
                    step="any"
                    value={qtdSaida}
                    onChange={(e) => setQtdSaida(e.target.value)}
                    placeholder="10"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Entrada Loja (UN)</Label>
                  <Input
                    type="number"
                    step="1"
                    value={qtdEntrada}
                    onChange={(e) => setQtdEntrada(e.target.value)}
                    placeholder="10"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Responsável</Label>
                  <Input
                    value={responsavel}
                    onChange={(e) => setResponsavel(e.target.value)}
                    placeholder="Ex: Lucas"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Motivo</Label>
                  <Input
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="Ex: Reposição de bebidas"
                    required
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
                <Button type="submit" className="flex-1" disabled={isPending}>
                  {isPending ? "Transferindo..." : "Confirmar Transferência"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
