"use client";

import { useMemo, useState, useTransition } from "react";
import { ArrowRightLeft, Calculator, Factory, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  cancelarOrdemProducaoAction,
  registrarOrdemProducaoAction,
} from "@/actions/producao.actions";
import {
  calcularConsumoBrutoUnitario,
  calcularDesvioOrdemProducao,
} from "@/lib/production-math";
import {
  formatBRL,
  formatDateTimeBR,
  formatNumber,
  formatUnidade,
} from "@/lib/formatters";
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

interface ProdutoProducao {
  id: string;
  nome: string;
  estoqueAtual: number;
  fichaTecnica: Array<{
    insumoId: string;
    quantidadeConsumida: number;
    taxaPerdaPercent: number;
    insumoPrincipal: boolean;
    insumo: {
      id: string;
      nome: string;
      unidadeMedida: string;
      estoqueAtual: number;
      custoMedioUnitario: number;
    };
  }>;
}

interface OrdemRow {
  id: string;
  codigo: string;
  operador: string;
  status: string;
  rendimentoTeorico: number;
  quantidadeProduzidaReal: number;
  desvioRendimentoQtd: number;
  desvioRendimentoPercent: number;
  custoTotalProducao: number;
  custoUnitarioReal: number;
  dataProducao: string;
  produto: { nome: string };
}

export function ProducaoClient({
  produtos,
  ordens,
  weekLabel,
}: {
  produtos: ProdutoProducao[];
  ordens: OrdemRow[];
  weekLabel: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [produtoId, setProdutoId] = useState(produtos[0]?.id ?? "");
  const [operador, setOperador] = useState("");
  const [quantidadeReal, setQuantidadeReal] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [baixasMap, setBaixasMap] = useState<Record<string, string>>({});

  const produtoAtual = produtos.find((p) => p.id === produtoId);

  function preencherLotePadraoCaixa10L() {
    if (!produtoAtual) return;
    const base = produtoAtual.fichaTecnica.find((f) => f.insumoPrincipal);
    if (!base) return;
    const brutoBase = calcularConsumoBrutoUnitario(
      base.quantidadeConsumida,
      base.taxaPerdaPercent
    );
    const unidadesEstimadas = Math.floor(10000 / brutoBase);

    const next: Record<string, string> = {};
    for (const item of produtoAtual.fichaTecnica) {
      if (item.insumoPrincipal) {
        next[item.insumoId] = "10000";
      } else {
        const qtd = Math.round(
          calcularConsumoBrutoUnitario(
            item.quantidadeConsumida,
            item.taxaPerdaPercent
          ) * unidadesEstimadas
        );
        next[item.insumoId] = String(qtd);
      }
    }
    setBaixasMap(next);
    setQuantidadeReal(String(unidadesEstimadas));
  }

  function preencherPelaQuantidadeInformada() {
    if (!produtoAtual) return;
    const qtdAlvo = Number(quantidadeReal || 0);
    if (qtdAlvo <= 0) {
      toast.warning("Digite primeiro a quantidade produzida.");
      return;
    }
    const next: Record<string, string> = {};
    for (const item of produtoAtual.fichaTecnica) {
      const qtd = Math.round(
        calcularConsumoBrutoUnitario(
          item.quantidadeConsumida,
          item.taxaPerdaPercent
        ) * qtdAlvo
      );
      next[item.insumoId] = String(qtd);
    }
    setBaixasMap(next);
    toast.success("Baixa automática preenchida conforme a Ficha Técnica!");
  }

  const previewCalculo = useMemo(() => {
    if (!produtoAtual) return null;
    const baixas = produtoAtual.fichaTecnica.map((f) => ({
      insumoId: f.insumoId,
      quantidadeBaixada: Number(baixasMap[f.insumoId] ?? 0),
    }));
    const temBaixa = baixas.some((b) => b.quantidadeBaixada > 0);
    if (!temBaixa) return null;

    return calcularDesvioOrdemProducao(
      produtoAtual.fichaTecnica.map((f) => ({
        insumoId: f.insumoId,
        unidadeMedida: f.insumo.unidadeMedida,
        quantidadeConsumida: f.quantidadeConsumida,
        taxaPerdaPercent: f.taxaPerdaPercent,
        insumoPrincipal: f.insumoPrincipal,
      })),
      baixas,
      Number(quantidadeReal || 0)
    );
  }, [produtoAtual, baixasMap, quantidadeReal]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!produtoAtual) return;

    const baixas = produtoAtual.fichaTecnica.map((f) => ({
      insumoId: f.insumoId,
      quantidadeBaixada: Number(baixasMap[f.insumoId] ?? 0),
    }));

    startTransition(async () => {
      const res = await registrarOrdemProducaoAction({
        produtoId: produtoAtual.id,
        operador,
        quantidadeProduzidaReal: Number(quantidadeReal),
        observacoes,
        baixas,
      });
      if (res.ok) {
        toast.success(
          `Produção ${res.data?.codigo} registrada. Entraram ${quantidadeReal} un de ${produtoAtual.nome} na Loja e os ingredientes saíram da Cozinha.`
        );
        setBaixasMap({});
        setQuantidadeReal("");
        setObservacoes("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleCancelarOrdem(op: OrdemRow) {
    if (
      !confirm(
        `Estornar ${op.codigo} (${op.produto.nome})? Os insumos voltarão à Cozinha e ${op.quantidadeProduzidaReal} un sairão do Estoque Loja.`
      )
    )
      return;
    startTransition(async () => {
      const res = await cancelarOrdemProducaoAction(op.id);
      if (res.ok) toast.success(`Ordem ${op.codigo} estornada com sucesso!`);
      else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Formulário de Ordem de Produção */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <ArrowRightLeft className="h-4 w-4 text-[#63636B]" />
                  Nova Ordem de Produção (Cozinha → Loja)
                </CardTitle>
                <CardDescription>
                  Informe a matéria-prima baixada da Cozinha e a quantidade real entregue na Loja
                </CardDescription>
              </div>
              {produtoAtual && produtoAtual.fichaTecnica.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={preencherLotePadraoCaixa10L}
                  >
                    1 Caixa 10L
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={preencherPelaQuantidadeInformada}
                  >
                    Calcular Insumos pela Qtd
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Produto Manufaturado (Destino Loja)</Label>
                  <Select
                    value={produtoId}
                    onChange={(e) => {
                      setProdutoId(e.target.value);
                      setBaixasMap({});
                      setQuantidadeReal("");
                    }}
                  >
                    {produtos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome} (Loja: {p.estoqueAtual} un)
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Operador Responsável</Label>
                  <Input
                    value={operador}
                    onChange={(e) => setOperador(e.target.value)}
                    placeholder="Ex: Mariana Silva"
                    required
                  />
                </div>
              </div>

              {/* Insumos da Ficha Técnica para baixa */}
              <div className="space-y-2">
                <Label>Baixa de Matéria-Prima (Estoque Cozinha)</Label>
                {produtoAtual && produtoAtual.fichaTecnica.length > 0 ? (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60">
                    {produtoAtual.fichaTecnica.map((item) => (
                      <div
                        key={item.insumoId}
                        className="flex flex-wrap items-center justify-between gap-3 p-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900">
                            {item.insumo.nome}
                            {item.insumoPrincipal && (
                              <span className="ml-2 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-900">
                                Base
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Disponível:{" "}
                            {formatUnidade(
                              item.insumo.estoqueAtual,
                              item.insumo.unidadeMedida
                            )}{" "}
                            · Receita: {item.quantidadeConsumida}{" "}
                            {item.insumo.unidadeMedida.toLowerCase()} (+
                            {item.taxaPerdaPercent}% perda)
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            step="any"
                            className="w-32 text-right bg-white"
                            placeholder="0"
                            value={baixasMap[item.insumoId] ?? ""}
                            onChange={(e) =>
                              setBaixasMap((prev) => ({
                                ...prev,
                                [item.insumoId]: e.target.value,
                              }))
                            }
                          />
                          <span className="w-8 text-xs font-semibold text-slate-500">
                            {item.insumo.unidadeMedida}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    Este produto ainda não possui Ficha Técnica. Cadastre a receita em Estoque Loja.
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Quantidade REAL Produzida (Entrada na Loja)</Label>
                  <Input
                    type="number"
                    min="1"
                    value={quantidadeReal}
                    onChange={(e) => setQuantidadeReal(e.target.value)}
                    placeholder="Ex: 30"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Observações (opcional)</Label>
                  <Input
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    placeholder="Ex: Lote da tarde"
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="w-full min-h-[48px] text-base font-semibold"
                disabled={isPending}
              >
                <Factory className="h-4 w-4" />
                {isPending ? "Registrando produção..." : "Registrar produção"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Painel ao vivo de Quanto deveria render vs. Real */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Calculator className="h-4 w-4 text-[#63636B]" />
              Conferência de Rendimento
            </CardTitle>
            <CardDescription className="text-sm">
              Quanto deveria render comparado ao que realmente rendeu
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {previewCalculo ? (
              <>
                <div className="grid grid-cols-2 gap-3 tabular-nums">
                  <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                    <p className="text-xs font-medium text-[#63636B]">
                      Quanto deveria render
                    </p>
                    <p className="mt-1 text-2xl font-semibold text-[#18181B]">
                      {formatNumber(previewCalculo.rendimentoTeoricoExato, 2)}
                    </p>
                    <p className="text-xs text-[#63636B]">
                      ≈ {previewCalculo.rendimentoTeoricoInteiro} un inteiras
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                    <p className="text-xs font-medium text-[#63636B]">
                      Rendeu de verdade
                    </p>
                    <p className="mt-1 text-2xl font-semibold text-[#18181B]">
                      {quantidadeReal || 0} un
                    </p>
                    <p className="text-xs text-[#63636B]">
                      Entra no estoque da Loja
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#63636B]">
                      Diferença / Perda
                    </span>
                    <Badge
                      variant={
                        previewCalculo.classificacao === "CRITICO"
                          ? "destructive"
                          : previewCalculo.classificacao === "ALERTA"
                            ? "warning"
                            : "success"
                      }
                    >
                      {previewCalculo.classificacao}
                    </Badge>
                  </div>
                  <p className="mt-2 text-3xl font-bold">
                    {previewCalculo.desvioPercent > 0 ? "+" : ""}
                    {formatNumber(previewCalculo.desvioPercent, 2)}%
                  </p>
                  <p className="mt-1 text-xs opacity-90">
                    Diferença de{" "}
                    <strong>
                      {previewCalculo.desvioQtd > 0 ? "+" : ""}
                      {formatNumber(previewCalculo.desvioQtd, 2)} un
                    </strong>{" "}
                    em relação ao rendimento teórico esperado pela Ficha Técnica.
                  </p>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                Preencha as quantidades baixadas da Cozinha (ou clique em{" "}
                <strong>Simular 1 Caixa 10L</strong>) para ver o cálculo do
                Rendimento Teórico e Desvio em tempo real.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Histórico de OPs da Semana Operacional */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Ordens de Produção — Semana Operacional ({weekLabel})
          </CardTitle>
          <CardDescription>
            Histórico de transformações Cozinha → Loja dentro da semana ativa (Qui–Qua)
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código / Data</TableHead>
                <TableHead>Produto</TableHead>
                <TableHead>Operador</TableHead>
                <TableHead>Teórico vs. Real</TableHead>
                <TableHead>Desvio</TableHead>
                <TableHead>Custo Unit. Real</TableHead>
                <TableHead className="text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ordens.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-slate-400">
                    Nenhuma Ordem de Produção nesta semana operacional.
                  </TableCell>
                </TableRow>
              ) : (
                ordens.map((op) => {
                  const isCancelada = op.status === "CANCELADA";
                  const badgeVariant = isCancelada
                    ? "secondary"
                    : op.desvioRendimentoPercent < -5
                      ? "destructive"
                      : op.desvioRendimentoPercent < 0
                        ? "warning"
                        : "success";
                  return (
                    <TableRow
                      key={op.id}
                      className={isCancelada ? "opacity-55" : ""}
                    >
                      <TableCell>
                        <p className="font-semibold text-slate-900">
                          {op.codigo}
                          {isCancelada && (
                            <span className="ml-2 text-[10px] uppercase text-rose-600">
                              (Estornada)
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatDateTimeBR(op.dataProducao)}
                        </p>
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">
                        {op.produto.nome}
                      </TableCell>
                      <TableCell className="text-xs">{op.operador}</TableCell>
                      <TableCell className="text-xs">
                        {formatNumber(op.rendimentoTeorico, 1)} un →{" "}
                        <strong className="text-slate-900">
                          {op.quantidadeProduzidaReal} un
                        </strong>
                      </TableCell>
                      <TableCell>
                        <Badge variant={badgeVariant}>
                          {op.desvioRendimentoPercent > 0 ? "+" : ""}
                          {formatNumber(op.desvioRendimentoPercent, 1)}% (
                          {op.desvioRendimentoQtd > 0 ? "+" : ""}
                          {formatNumber(op.desvioRendimentoQtd, 1)} un)
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">
                        {formatBRL(op.custoUnitarioReal)}
                      </TableCell>
                      <TableCell className="text-right">
                        {!isCancelada && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-rose-600 hover:text-rose-700"
                            onClick={() => handleCancelarOrdem(op)}
                            disabled={isPending}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Estornar
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
