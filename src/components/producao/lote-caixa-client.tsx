"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Lock,
  Plus,
  RotateCcw,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import {
  abrirLoteCaixaAction,
  adicionarProdutoLoteCaixaAction,
  estornarLoteCaixaAction,
  fecharLoteCaixaAction,
} from "@/actions/lote-caixa.actions";
import {
  formatBRL,
  formatDateTimeBR,
  formatNumber,
  formatUnidade,
  pluralize,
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

export interface InsumoBaseRow {
  id: string;
  nome: string;
  unidadeMedida: string;
  estoqueAtual: number;
  custoMedioUnitario: number;
}

export interface ProdutoLoteRow {
  id: string;
  nome: string;
  categoria: string;
  volumeMl: number | null;
  estoqueAtual: number;
}

export interface LoteCaixaView {
  id: string;
  codigo: string;
  operador: string;
  status: string;
  volumeCaixaMl: number;
  volumeAproveitadoMl: number;
  perdaMl: number;
  perdaPercent: number;
  totalProdutosGerados: number;
  custoCaixa: number;
  notaReferencia: string | null;
  abertaEm: string;
  fechadaEm: string | null;
  insumoBase: { nome: string; unidadeMedida: string };
  itens: Array<{
    id: string;
    quantidade: number;
    volumeUnitarioMl: number;
    volumeTotalMl: number;
    criadoEm: string;
    produto: { nome: string };
  }>;
}

export function LoteCaixaClient({
  insumosBase,
  produtos,
  lotesAbertos,
  lotesHistorico,
  weekLabel,
}: {
  insumosBase: InsumoBaseRow[];
  produtos: ProdutoLoteRow[];
  lotesAbertos: LoteCaixaView[];
  lotesHistorico: LoteCaixaView[];
  weekLabel: string;
}) {
  const [isPending, startTransition] = useTransition();

  // Form abrir caixa
  const [insumoBaseId, setInsumoBaseId] = useState(insumosBase[0]?.id ?? "");
  const [volumeCaixaMl, setVolumeCaixaMl] = useState("10000");
  const [operador, setOperador] = useState("");
  const [notaReferencia, setNotaReferencia] = useState("");

  // Form adicionar produto à caixa aberta (por loteId)
  const [produtoPorLote, setProdutoPorLote] = useState<Record<string, string>>(
    {}
  );
  const [qtdPorLote, setQtdPorLote] = useState<Record<string, string>>({});

  // Modal estorno explicativo
  const [estornoAlvo, setEstornoAlvo] = useState<LoteCaixaView | null>(null);

  const baseSel = insumosBase.find((i) => i.id === insumoBaseId);

  function handleAbrirCaixa(e: React.FormEvent) {
    e.preventDefault();
    const vol = Number(volumeCaixaMl);
    startTransition(async () => {
      const res = await abrirLoteCaixaAction({
        insumoBaseId,
        operador,
        volumeCaixaMl: vol,
        notaReferencia,
      });
      if (res.ok) {
        toast.success(
          `Caixa ${res.codigo} aberta! Saíram ${formatUnidade(vol, "ML")} de ${baseSel?.nome ?? "açaí"} da Cozinha. Agora lance os produtos prontos abaixo.`
        );
        setNotaReferencia("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleAdicionarProduto(lote: LoteCaixaView) {
    const prodId = produtoPorLote[lote.id] || produtos[0]?.id;
    const qtd = Number(qtdPorLote[lote.id] || 1);
    if (!prodId || qtd <= 0) {
      toast.error("Escolha o produto e informe ao menos 1 unidade.");
      return;
    }

    startTransition(async () => {
      const res = await adicionarProdutoLoteCaixaAction({
        loteCaixaId: lote.id,
        produtoId: prodId,
        quantidade: qtd,
        operador: lote.operador,
      });
      if (res.ok) {
        toast.success(
          `+${qtd} ${res.produtoNome} enviados para a Loja (${formatUnidade(res.volumeTotalMl ?? 0, "ML")} usados da caixa ${lote.codigo}).`
        );
        setQtdPorLote((prev) => ({ ...prev, [lote.id]: "1" }));
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleFecharCaixa(lote: LoteCaixaView) {
    startTransition(async () => {
      const res = await fecharLoteCaixaAction(lote.id);
      if (res.ok) {
        toast.success(
          `Caixa ${res.codigo} fechada! Rendeu ${pluralize(res.totalProdutos ?? 0, "produto final", "produtos finais")} com ${formatNumber(res.perdaPercent ?? 0, 1)}% de diferença/perda.`
        );
      } else {
        toast.error(res.error);
      }
    });
  }

  function confirmarEstorno() {
    if (!estornoAlvo) return;
    const alvo = estornoAlvo;
    startTransition(async () => {
      const res = await estornarLoteCaixaAction(alvo.id);
      if (res.ok) {
        toast.success(
          `Caixa ${alvo.codigo} estornada. Os ${formatUnidade(alvo.volumeCaixaMl, "ML")} voltaram para a Cozinha e os produtos saíram da Loja.`
        );
        setEstornoAlvo(null);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-6 text-sm">
      {/* 1. Caixas ABERTAS agora na Cozinha */}
      {lotesAbertos.length > 0 && (
        <div className="space-y-4">
          {lotesAbertos.map((lote) => {
            const pctAproveitado =
              lote.volumeCaixaMl > 0
                ? Math.min(
                    100,
                    Math.round(
                      (lote.volumeAproveitadoMl / lote.volumeCaixaMl) * 100
                    )
                  )
                : 0;
            const restanteMl = Math.max(
              0,
              Number((lote.volumeCaixaMl - lote.volumeAproveitadoMl).toFixed(0))
            );
            const prodSelecionado = produtoPorLote[lote.id] || produtos[0]?.id || "";
            const qtdAtual = qtdPorLote[lote.id] ?? "1";

            return (
              <Card key={lote.id} className="border-[#5B21B6]">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Unlock className="h-4 w-4 text-[#15803D]" />
                      <CardTitle className="text-base font-semibold">
                        Caixa Aberta: {lote.insumoBase.nome} ({lote.codigo})
                      </CardTitle>
                      <Badge variant="success">Em uso</Badge>
                    </div>
                    <CardDescription className="mt-1 text-sm">
                      Aberta por {lote.operador} em{" "}
                      {formatDateTimeBR(lote.abertaEm)}
                      {lote.notaReferencia ? ` · NF ${lote.notaReferencia}` : ""}
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-[44px] text-[#B91C1C]"
                      onClick={() => setEstornoAlvo(lote)}
                      disabled={isPending}
                    >
                      <RotateCcw className="h-4 w-4" />
                      Estornar
                    </Button>
                    <Button
                      type="button"
                      className="min-h-[48px] px-5 text-base font-semibold"
                      onClick={() => handleFecharCaixa(lote)}
                      disabled={isPending}
                    >
                      <Lock className="h-4 w-4" />
                      {isPending ? "Fechando..." : "Fechar caixa"}
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-5">
                  {/* Medidor em tempo real da caixa */}
                  <div className="space-y-2 tabular-nums">
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-3">
                        <p className="text-xs text-[#63636B]">Total da caixa</p>
                        <p className="mt-0.5 text-lg font-semibold text-[#18181B]">
                          {formatUnidade(lote.volumeCaixaMl, "ML")}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E4E4E7] bg-white p-3">
                        <p className="text-xs text-[#63636B]">
                          Já transformado em produtos
                        </p>
                        <p className="mt-0.5 text-lg font-semibold text-[#15803D]">
                          {formatUnidade(lote.volumeAproveitadoMl, "ML")}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E4E4E7] bg-white p-3">
                        <p className="text-xs text-[#63636B]">
                          Restante na caixa
                        </p>
                        <p className="mt-0.5 text-lg font-semibold text-[#18181B]">
                          {formatUnidade(restanteMl, "ML")}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E4E4E7] bg-white p-3">
                        <p className="text-xs text-[#63636B]">
                          Produtos prontos gerados
                        </p>
                        <p className="mt-0.5 text-lg font-semibold text-[#5B21B6]">
                          {pluralize(
                            lote.totalProdutosGerados,
                            "produto",
                            "produtos"
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Barra de progresso limpa */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-[#63636B]">
                        <span>Aproveitamento da caixa</span>
                        <span className="font-semibold text-[#18181B]">
                          {pctAproveitado}% aproveitado
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#E4E4E7] overflow-hidden">
                        <div
                          className="h-full bg-[#5B21B6] transition-all"
                          style={{ width: `${pctAproveitado}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Lançar produto pronto feito desta caixa -> entra na Loja na hora */}
                  <div className="rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-4 space-y-3">
                    <p className="text-sm font-semibold text-[#18181B]">
                      O que você acabou de montar com esta caixa? (Entra direto
                      na Loja para venda)
                    </p>
                    <div className="grid gap-3 sm:grid-cols-12 items-end">
                      <div className="sm:col-span-6 space-y-1.5">
                        <Label className="text-sm">Produto pronto (Loja)</Label>
                        <Select
                          value={prodSelecionado}
                          onChange={(e) =>
                            setProdutoPorLote((prev) => ({
                              ...prev,
                              [lote.id]: e.target.value,
                            }))
                          }
                          className="h-11 text-sm bg-white"
                        >
                          {produtos.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nome}
                              {p.volumeMl ? ` (${p.volumeMl} ml)` : ""} · Loja:{" "}
                              {p.estoqueAtual} un
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div className="sm:col-span-2 space-y-1.5">
                        <Label className="text-sm">Quantidade</Label>
                        <Input
                          type="number"
                          min="1"
                          step="1"
                          value={qtdAtual}
                          onChange={(e) =>
                            setQtdPorLote((prev) => ({
                              ...prev,
                              [lote.id]: e.target.value,
                            }))
                          }
                          className="h-11 text-sm bg-white"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full min-h-[44px] border-[#5B21B6] text-[#5B21B6] hover:bg-white text-sm font-semibold"
                          onClick={() => handleAdicionarProduto(lote)}
                          disabled={isPending}
                        >
                          <Plus className="h-4 w-4" />
                          Enviar para a Loja
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Lista dos produtos já feitos nesta caixa */}
                  {lote.itens.length > 0 && (
                    <div className="rounded-lg border border-[#E4E4E7] overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Horário</TableHead>
                            <TableHead>Produto enviado para a Loja</TableHead>
                            <TableHead className="text-right">Qtd</TableHead>
                            <TableHead className="text-right">
                              Volume usado
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {lote.itens.map((it) => (
                            <TableRow key={it.id}>
                              <TableCell className="text-xs text-[#63636B]">
                                {formatDateTimeBR(it.criadoEm)}
                              </TableCell>
                              <TableCell className="font-medium text-sm text-[#18181B]">
                                {it.produto.nome}
                              </TableCell>
                              <TableCell className="text-right font-semibold text-sm text-[#15803D]">
                                +{it.quantidade} un
                              </TableCell>
                              <TableCell className="text-right text-sm text-[#63636B]">
                                {formatUnidade(it.volumeTotalMl, "ML")}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* 2. Abrir nova caixa de 10L na Cozinha */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <Box className="h-4 w-4 text-[#5B21B6]" />
            Abrir nova caixa na Cozinha (10L → Produtos da Loja)
          </CardTitle>
          <CardDescription className="text-sm">
            Retire a caixa bruta da Cozinha para ir anotando copos, barcas,
            bombas e potes feitos com ela até o fim.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {insumosBase.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#E4E4E7] bg-[#F7F7F8] p-6 text-center space-y-2">
              <p className="font-semibold text-[#18181B]">
                Nenhuma base de açaí cadastrada na Cozinha
              </p>
              <Link
                href="/compras"
                className="inline-flex min-h-[44px] items-center rounded-lg bg-[#5B21B6] px-4 text-sm font-semibold text-white"
              >
                Lançar nota de entrada em Compras
              </Link>
            </div>
          ) : (
            <form
              onSubmit={handleAbrirCaixa}
              className="grid gap-4 sm:grid-cols-12 items-end"
            >
              <div className="sm:col-span-4 space-y-1.5">
                <Label className="text-sm">Base na Cozinha</Label>
                <Select
                  value={insumoBaseId}
                  onChange={(e) => setInsumoBaseId(e.target.value)}
                  className="h-11 text-sm"
                  required
                >
                  {insumosBase.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.nome} (saldo:{" "}
                      {formatUnidade(i.estoqueAtual, i.unidadeMedida)})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <Label className="text-sm">Volume (ml)</Label>
                <Input
                  type="number"
                  min="100"
                  step="100"
                  value={volumeCaixaMl}
                  onChange={(e) => setVolumeCaixaMl(e.target.value)}
                  className="h-11 text-sm"
                  required
                />
              </div>

              <div className="sm:col-span-3 space-y-1.5">
                <Label className="text-sm">Quem está abrindo</Label>
                <Input
                  value={operador}
                  onChange={(e) => setOperador(e.target.value)}
                  placeholder="Ex: Lucas"
                  className="h-11 text-sm"
                  required
                />
              </div>

              <div className="sm:col-span-3 space-y-1.5">
                <Label className="text-sm">Nota Fiscal (opcional)</Label>
                <Input
                  value={notaReferencia}
                  onChange={(e) => setNotaReferencia(e.target.value)}
                  placeholder="Ex: NF 1234"
                  className="h-11 text-sm"
                />
              </div>

              <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setVolumeCaixaMl("10000")}
                    className="min-h-[40px] rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-3 text-xs font-medium text-[#18181B] hover:border-[#5B21B6] cursor-pointer"
                  >
                    1 Caixa (10 L)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVolumeCaixaMl("5000")}
                    className="min-h-[40px] rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-3 text-xs font-medium text-[#18181B] hover:border-[#5B21B6] cursor-pointer"
                  >
                    Meia Caixa (5 L)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVolumeCaixaMl("20000")}
                    className="min-h-[40px] rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-3 text-xs font-medium text-[#18181B] hover:border-[#5B21B6] cursor-pointer"
                  >
                    2 Caixas (20 L)
                  </button>
                </div>

                <Button
                  type="submit"
                  variant={lotesAbertos.length === 0 ? "default" : "outline"}
                  className="min-h-[48px] px-6 text-base font-semibold"
                  disabled={isPending}
                >
                  <Unlock className="h-4 w-4" />
                  {isPending
                    ? "Abrindo..."
                    : `Abrir caixa de ${formatUnidade(Number(volumeCaixaMl || 0), "ML")}`}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* 3. Histórico de Caixas Fechadas da Semana (controle à risca) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Rendimento das Caixas na Semana ({weekLabel})
          </CardTitle>
          <CardDescription className="text-sm">
            Quantos produtos finais cada caixa de 10L rendeu e qual foi a perda
            real.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Caixa / Data</TableHead>
                <TableHead>Base</TableHead>
                <TableHead>Produtos finais gerados</TableHead>
                <TableHead className="text-right">Aproveitado</TableHead>
                <TableHead className="text-right">Perda real</TableHead>
                <TableHead className="text-right">Custo caixa</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lotesHistorico.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-10 text-center text-sm text-[#63636B]"
                  >
                    Nenhuma caixa fechada nesta semana ainda. Abra uma caixa
                    acima para começar o controle.
                  </TableCell>
                </TableRow>
              ) : (
                lotesHistorico.map((l) => {
                  const perdaCritica = l.perdaPercent > 5;
                  return (
                    <TableRow
                      key={l.id}
                      className={l.status === "CANCELADA" ? "opacity-55" : ""}
                    >
                      <TableCell>
                        <p className="font-semibold text-[#18181B]">
                          {l.codigo}
                          {l.status === "CANCELADA" && (
                            <span className="ml-2 text-xs text-[#B91C1C]">
                              (Estornada)
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#63636B]">
                          {formatDateTimeBR(l.abertaEm)} · {l.operador}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm">
                        <p className="font-medium text-[#18181B]">
                          {l.insumoBase.nome}
                        </p>
                        <p className="text-xs text-[#63636B]">
                          {formatUnidade(l.volumeCaixaMl, "ML")}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm">
                        <p className="font-semibold text-[#18181B]">
                          {pluralize(
                            l.totalProdutosGerados,
                            "produto final",
                            "produtos finais"
                          )}
                        </p>
                        {l.itens.length > 0 && (
                          <p className="text-xs text-[#63636B]">
                            {l.itens
                              .map((i) => `${i.quantidade}× ${i.produto.nome}`)
                              .join(", ")}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium text-[#15803D]">
                        {formatUnidade(l.volumeAproveitadoMl, "ML")}
                      </TableCell>
                      <TableCell className="text-right">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            perdaCritica
                              ? "text-[#B91C1C]"
                              : l.perdaPercent > 0
                                ? "text-[#B45309]"
                                : "text-[#15803D]"
                          }`}
                        >
                          {perdaCritica ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {formatNumber(l.perdaPercent, 1)}% (
                          {formatUnidade(l.perdaMl, "ML")})
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-sm font-medium text-[#18181B]">
                        {formatBRL(l.custoCaixa)}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal de confirmação explicativa para estornar caixa */}
      {estornoAlvo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setEstornoAlvo(null)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-[#E4E4E7] bg-white p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-[#B45309] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-semibold text-[#18181B]">
                  Estornar a caixa {estornoAlvo.codigo}?
                </h3>
                <p className="mt-1 text-sm text-[#63636B]">
                  Ao confirmar este estorno:
                </p>
              </div>
            </div>
            <ul className="space-y-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-3.5 text-sm text-[#18181B] list-disc list-inside">
              <li>
                Os {formatUnidade(estornoAlvo.volumeCaixaMl, "ML")} de{" "}
                {estornoAlvo.insumoBase.nome} voltam para a Cozinha.
              </li>
              <li>
                Os{" "}
                {pluralize(
                  estornoAlvo.totalProdutosGerados,
                  "produto",
                  "produtos"
                )}{" "}
                lançados desta caixa saem da Loja (se ainda não foram vendidos).
              </li>
              <li>Tudo fica registrado no Histórico do estoque.</li>
            </ul>
            <div className="flex gap-2.5">
              <Button
                type="button"
                variant="outline"
                className="flex-1 min-h-[44px]"
                onClick={() => setEstornoAlvo(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="flex-1 min-h-[44px]"
                disabled={isPending}
                onClick={confirmarEstorno}
              >
                {isPending ? "Estornando..." : "Sim, estornar caixa"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
