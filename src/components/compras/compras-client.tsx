"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RotateCcw,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";
import {
  estornarCompraAction,
  registrarCompraAction,
} from "@/actions/cozinha.actions";
import { formatBRL, formatDateTimeBR, formatUnidade } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface InsumoRow {
  id: string;
  nome: string;
  categoria: string;
  unidadeMedida: string;
  estoqueAtual: number;
  estoqueMinimo: number;
  valorPago: number;
  qtdValorPago: number;
}

interface CompraRow {
  id: string;
  fornecedor: string;
  notaFiscal: string | null;
  quantidadeComprada: number;
  valorTotal: number;
  dataCompra: string;
  insumo: { nome: string; unidadeMedida: string };
}

export function ComprasClient({
  insumos,
  compras,
  weekLabel,
}: {
  insumos: InsumoRow[];
  compras: CompraRow[];
  weekLabel: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [insumoId, setInsumoId] = useState(insumos[0]?.id ?? "");
  const [fornecedor, setFornecedor] = useState("");
  const [notaFiscal, setNotaFiscal] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [valorPago, setValorPago] = useState("");

  const alertasBaixo = insumos.filter((i) => i.estoqueAtual <= i.estoqueMinimo);
  const insumoSelecionado = insumos.find((i) => i.id === insumoId);

  function selecionarParaReposicao(item: InsumoRow) {
    setInsumoId(item.id);
    setQuantidade(String(item.qtdValorPago || item.estoqueMinimo || ""));
    setValorPago(item.valorPago > 0 ? String(item.valorPago) : "");
    toast.info(`"${item.nome}" selecionado no formulário de entrada.`);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await registrarCompraAction({
        insumoId,
        fornecedor,
        notaFiscal,
        quantidadeComprada: Number(quantidade),
        valorTotal: Number(valorPago),
      });
      if (res.ok) {
        toast.success("Entrada registrada! Estoque Bruto (Cozinha) atualizado.");
        setFornecedor("");
        setNotaFiscal("");
        setQuantidade("");
        setValorPago("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleEstornar(c: CompraRow) {
    if (!confirm(`Estornar compra de ${c.insumo.nome} (${formatBRL(c.valorTotal)})?`))
      return;
    startTransition(async () => {
      const res = await estornarCompraAction(c.id);
      if (res.ok) toast.success("Compra estornada e estoque revertido!");
      else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-6">
      {/* Destaque no Topo: Alertas de Estoque Baixo */}
      <Card
        className={
          alertasBaixo.length > 0
            ? "border-amber-300 bg-amber-50/60"
            : "border-emerald-200 bg-emerald-50/40"
        }
      >
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              {alertasBaixo.length > 0 ? (
                <>
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  Alertas de Estoque Baixo ({alertasBaixo.length})
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  Estoque da Cozinha em Dia
                </>
              )}
            </CardTitle>
            {alertasBaixo.length > 0 && (
              <Badge variant="warning">Reposição Recomendada</Badge>
            )}
          </div>
          <CardDescription>
            {alertasBaixo.length > 0
              ? "Insumos abaixo ou no limite do estoque mínimo. Clique em Repor Agora para lançar a compra."
              : "Nenhuma matéria-prima abaixo do estoque mínimo no momento."}
          </CardDescription>
        </CardHeader>
        {alertasBaixo.length > 0 && (
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {alertasBaixo.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5 shadow-2xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900 text-sm">
                      {item.nome}
                    </p>
                    <p className="text-xs text-rose-600 font-semibold">
                      Atual: {formatUnidade(item.estoqueAtual, item.unidadeMedida)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Mínimo: {formatUnidade(item.estoqueMinimo, item.unidadeMedida)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => selecionarParaReposicao(item)}
                  >
                    Repor
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        )}
      </Card>

      {/* Formulário Rápido: Nova Entrada de Matéria-Prima */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShoppingBag className="h-5 w-5 text-purple-700" />
            Nova Entrada de Matéria-Prima (Alimenta Estoque Cozinha)
          </CardTitle>
          <CardDescription>
            Informe o fornecedor, o insumo, a quantidade comprada e o valor pago
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-12 items-end">
            <div className="sm:col-span-3 space-y-1.5">
              <Label>Fornecedor</Label>
              <Input
                value={fornecedor}
                onChange={(e) => setFornecedor(e.target.value)}
                placeholder="Ex: Amazônia Polpas"
                required
              />
            </div>

            <div className="sm:col-span-4 space-y-1.5">
              <Label>Insumo (Matéria-Prima)</Label>
              <Select
                value={insumoId}
                onChange={(e) => setInsumoId(e.target.value)}
                required
              >
                {insumos.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nome} ({i.unidadeMedida})
                  </option>
                ))}
              </Select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label>Qtd ({insumoSelecionado?.unidadeMedida ?? "UN"})</Label>
              <Input
                type="number"
                step="any"
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                placeholder={
                  insumoSelecionado?.unidadeMedida === "ML" ? "10000" : "1000"
                }
                required
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label>Custo / Valor Pago (R$)</Label>
              <Input
                type="number"
                step="0.01"
                value={valorPago}
                onChange={(e) => setValorPago(e.target.value)}
                placeholder="155.00"
                required
              />
            </div>

            <div className="sm:col-span-1">
              <Button type="submit" className="w-full" disabled={isPending}>
                <Plus className="h-4 w-4" />
                {isPending ? "..." : "Lançar"}
              </Button>
            </div>

            {insumoSelecionado?.unidadeMedida === "ML" && (
              <div className="sm:col-span-12 flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs text-slate-500">Atalhos rápidos:</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setQuantidade("10000")}
                >
                  1 Caixa (10.000 ml)
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setQuantidade("20000")}
                >
                  2 Caixas (20.000 ml)
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setQuantidade("50000")}
                >
                  5 Caixas (50.000 ml)
                </Button>
                <div className="ml-auto flex items-center gap-2">
                  <Label className="text-[11px] text-slate-400">NF:</Label>
                  <Input
                    value={notaFiscal}
                    onChange={(e) => setNotaFiscal(e.target.value)}
                    placeholder="Opcional"
                    className="h-7 w-28 text-xs"
                  />
                </div>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Histórico de Compras */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Entradas da Semana ({weekLabel})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Insumo</TableHead>
                <TableHead>Fornecedor</TableHead>
                <TableHead>Quantidade</TableHead>
                <TableHead className="text-right">Valor Pago</TableHead>
                <TableHead className="text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {compras.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-slate-400">
                    Nenhuma compra lançada nesta semana.
                  </TableCell>
                </TableRow>
              ) : (
                compras.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-xs text-slate-500">
                      {formatDateTimeBR(c.dataCompra)}
                    </TableCell>
                    <TableCell className="font-semibold text-slate-900">
                      {c.insumo.nome}
                    </TableCell>
                    <TableCell className="text-xs">
                      {c.fornecedor} {c.notaFiscal ? `· ${c.notaFiscal}` : ""}
                    </TableCell>
                    <TableCell className="font-medium">
                      {formatUnidade(c.quantidadeComprada, c.insumo.unidadeMedida)}
                    </TableCell>
                    <TableCell className="text-right font-bold text-purple-900">
                      {formatBRL(c.valorTotal)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-rose-600 hover:text-rose-700"
                        onClick={() => handleEstornar(c)}
                        disabled={isPending}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
