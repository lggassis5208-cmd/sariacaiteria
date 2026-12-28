"use client";

import { useState, useTransition } from "react";
import {
  FlaskConical,
  Plus,
  Trash2,
  Calculator,
  Pencil,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  ajustarEstoqueProdutoAction,
  criarProdutoAction,
  desativarProdutoAction,
  editarProdutoAction,
  removerItemFichaTecnicaAction,
  salvarItemFichaTecnicaAction,
} from "@/actions/produtos.actions";
import {
  calcularConsumoBrutoUnitario,
  calcularCustoTeoricoProduto,
  calcularRendimentoLote,
} from "@/lib/production-math";
import { formatBRL, formatNumber } from "@/lib/formatters";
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

interface InsumoOption {
  id: string;
  nome: string;
  unidadeMedida: string;
  custoMedioUnitario: number;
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
    insumo: InsumoOption;
  }>;
}

export function EstoqueLojaClient({
  produtos,
  insumos,
}: {
  produtos: ProdutoComFicha[];
  insumos: InsumoOption[];
}) {
  const [isPending, startTransition] = useTransition();
  const [selectedProdutoId, setSelectedProdutoId] = useState(
    produtos[0]?.id ?? ""
  );

  // Novo Produto
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState("COPO");
  const [volumeMl, setVolumeMl] = useState("300");
  const [precoVenda, setPrecoVenda] = useState("");
  const [complementosGratis, setComplementosGratis] = useState("0");
  const [estoqueMinimo, setEstoqueMinimo] = useState("10");

  // Novo item Ficha Técnica
  const [fichaInsumoId, setFichaInsumoId] = useState(insumos[0]?.id ?? "");
  const [qtdConsumida, setQtdConsumida] = useState("");
  const [taxaPerda, setTaxaPerda] = useState("5");
  const [insumoPrincipal, setInsumoPrincipal] = useState(false);

  // Modal Editar Produto
  const [editingProduto, setEditingProduto] = useState<ProdutoComFicha | null>(
    null
  );
  const [editNome, setEditNome] = useState("");
  const [editCategoria, setEditCategoria] = useState("COPO");
  const [editVolume, setEditVolume] = useState("");
  const [editPreco, setEditPreco] = useState("");
  const [editComplementosGratis, setEditComplementosGratis] = useState("0");
  const [editMargemPercent, setEditMargemPercent] = useState("");
  const [editMinimo, setEditMinimo] = useState("");

  // Modal Ajuste de Inventário Loja
  const [adjustProduto, setAdjustProduto] = useState<ProdutoComFicha | null>(
    null
  );
  const [novoEstoque, setNovoEstoque] = useState("");
  const [motivoAjuste, setMotivoAjuste] = useState("");

  const produtoAtual = produtos.find((p) => p.id === selectedProdutoId);

  function getCustoProduto(p: ProdutoComFicha) {
    return calcularCustoTeoricoProduto(
      p.fichaTecnica.map((f) => ({
        insumoId: f.insumoId,
        unidadeMedida: f.insumo.unidadeMedida,
        quantidadeConsumida: f.quantidadeConsumida,
        taxaPerdaPercent: f.taxaPerdaPercent,
        custoMedioUnitario: f.insumo.custoMedioUnitario,
      }))
    );
  }

  function openEditModal(p: ProdutoComFicha) {
    setEditingProduto(p);
    setEditNome(p.nome);
    setEditCategoria(p.categoria);
    setEditVolume(p.volumeMl ? String(p.volumeMl) : "");
    setEditPreco(String(p.precoVenda));
    setEditComplementosGratis(String(p.complementosGratis ?? 0));
    setEditMinimo(String(p.estoqueMinimo));
    const custo = getCustoProduto(p);
    if (custo > 0) {
      const markup = ((p.precoVenda - custo) / custo) * 100;
      setEditMargemPercent(markup.toFixed(1));
    } else {
      setEditMargemPercent("");
    }
  }

  function handleChangeMargemEdit(margemStr: string) {
    setEditMargemPercent(margemStr);
    if (!editingProduto) return;
    const custo = getCustoProduto(editingProduto);
    const m = Number(margemStr);
    if (custo > 0 && !Number.isNaN(m) && m >= 0) {
      const precoCalc = custo * (1 + m / 100);
      setEditPreco(precoCalc.toFixed(2));
    }
  }

  function openAdjustModal(p: ProdutoComFicha) {
    setAdjustProduto(p);
    setNovoEstoque(String(p.estoqueAtual));
    setMotivoAjuste("");
  }

  function handleCriarProduto(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await criarProdutoAction({
        nome,
        categoria: categoria as
          | "COPO"
          | "POTE"
          | "BARCA"
          | "TIGELA"
          | "TACA"
          | "BEBIDA"
          | "CAIXA"
          | "COMBO"
          | "ADICIONAL",
        volumeMl: volumeMl ? Number(volumeMl) : null,
        precoVenda: Number(precoVenda),
        complementosGratis: Number(complementosGratis || 0),
        estoqueAtual: 0,
        estoqueMinimo: Number(estoqueMinimo),
      });
      if (res.ok) {
        toast.success("Produto cadastrado no Estoque Loja!");
        setNome("");
        setPrecoVenda("");
        setComplementosGratis("0");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleSalvarEdicao(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProduto) return;
    startTransition(async () => {
      const res = await editarProdutoAction({
        id: editingProduto.id,
        nome: editNome,
        categoria: editCategoria as
          | "COPO"
          | "POTE"
          | "BARCA"
          | "TIGELA"
          | "TACA"
          | "BEBIDA"
          | "CAIXA"
          | "COMBO"
          | "ADICIONAL",
        volumeMl: editVolume ? Number(editVolume) : null,
        precoVenda: Number(editPreco),
        complementosGratis: Number(editComplementosGratis || 0),
        estoqueMinimo: Number(editMinimo),
      });
      if (res.ok) {
        toast.success("Produto atualizado!");
        setEditingProduto(null);
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleAjustarEstoque(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustProduto) return;
    startTransition(async () => {
      const res = await ajustarEstoqueProdutoAction({
        produtoId: adjustProduto.id,
        novoEstoque: Number(novoEstoque),
        motivo: motivoAjuste,
      });
      if (res.ok) {
        toast.success("Inventário da Loja ajustado!");
        setAdjustProduto(null);
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleDesativarProduto(p: ProdutoComFicha) {
    if (!confirm(`Remover "${p.nome}" do catálogo ativo da Loja?`)) return;
    startTransition(async () => {
      const res = await desativarProdutoAction(p.id);
      if (res.ok) toast.success("Produto removido do catálogo ativo.");
      else toast.error(res.error);
    });
  }

  function handleSalvarFicha(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProdutoId) return;
    startTransition(async () => {
      const res = await salvarItemFichaTecnicaAction({
        produtoId: selectedProdutoId,
        insumoId: fichaInsumoId,
        quantidadeConsumida: Number(qtdConsumida),
        taxaPerdaPercent: Number(taxaPerda),
        insumoPrincipal,
      });
      if (res.ok) {
        toast.success("Item adicionado/atualizado na Ficha Técnica!");
        setQtdConsumida("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleRemoverItem(id: string) {
    startTransition(async () => {
      const res = await removerItemFichaTecnicaAction(id);
      if (res.ok) toast.success("Item removido da Ficha Técnica.");
      else toast.error(res.error);
    });
  }

  const insumoBaseAtual = produtoAtual?.fichaTecnica.find(
    (f) => f.insumoPrincipal
  );
  const rendimentoCaixa10L = insumoBaseAtual
    ? calcularRendimentoLote(
        10000,
        insumoBaseAtual.quantidadeConsumida,
        insumoBaseAtual.taxaPerdaPercent
      )
    : null;

  return (
    <div className="space-y-6">
      {/* Estoque Loja + Cadastro de Produto */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">
              Estoque Loja / Açaí (Produtos Manufaturados)
            </CardTitle>
            <CardDescription>
              Clique em um produto para gerenciar sua Ficha Técnica ou use as ações para editar e ajustar inventário
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead>Estoque Loja</TableHead>
                  <TableHead>Venda / Margem</TableHead>
                  <TableHead>Rendimento (10L)</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {produtos.map((p) => {
                  const cmv = calcularCustoTeoricoProduto(
                    p.fichaTecnica.map((f) => ({
                      insumoId: f.insumoId,
                      unidadeMedida: f.insumo.unidadeMedida,
                      quantidadeConsumida: f.quantidadeConsumida,
                      taxaPerdaPercent: f.taxaPerdaPercent,
                      custoMedioUnitario: f.insumo.custoMedioUnitario,
                    }))
                  );
                  const margem =
                    p.precoVenda > 0
                      ? ((p.precoVenda - cmv) / p.precoVenda) * 100
                      : 0;
                  const base = p.fichaTecnica.find((f) => f.insumoPrincipal);
                  const rend10L = base
                    ? calcularRendimentoLote(
                        10000,
                        base.quantidadeConsumida,
                        base.taxaPerdaPercent
                      )
                    : null;
                  const baixo = p.estoqueAtual <= p.estoqueMinimo;
                  const isSelected = p.id === selectedProdutoId;

                  return (
                    <TableRow
                      key={p.id}
                      onClick={() => setSelectedProdutoId(p.id)}
                      className={`cursor-pointer ${
                        isSelected ? "bg-purple-50/90" : ""
                      }`}
                    >
                      <TableCell>
                        <p className="font-semibold text-slate-900">{p.nome}</p>
                        <p className="text-[11px] text-slate-400">
                          {p.categoria} · Custo {formatBRL(cmv)}
                          {p.complementosGratis > 0 && (
                            <span className="ml-1.5 font-semibold text-purple-700">
                              · {p.complementosGratis} grátis
                            </span>
                          )}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={baixo ? "destructive" : "success"}>
                          {p.estoqueAtual} un
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold text-slate-900">
                          {formatBRL(p.precoVenda)}
                        </p>
                        <p className="text-[11px] text-emerald-700 font-medium">
                          {formatNumber(margem, 1)}% margem
                        </p>
                      </TableCell>
                      <TableCell>
                        {rend10L ? (
                          <span className="text-xs font-semibold text-purple-900">
                            até {rend10L.inteiro} un
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Sem receita</span>
                        )}
                      </TableCell>
                      <TableCell
                        className="text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openAdjustModal(p)}
                            title="Ajuste de Inventário Loja"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5 text-purple-700" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openEditModal(p)}
                            title="Editar Produto"
                          >
                            <Pencil className="h-3.5 w-3.5 text-slate-600" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => handleDesativarProduto(p)}
                            title="Remover Produto"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Novo Produto */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Novo Produto Final</CardTitle>
            <CardDescription>
              Cadastre itens prontos vendidos na loja
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCriarProduto} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label>Nome do Produto</Label>
                <Input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Taça Sari 700ml"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Categoria</Label>
                  <Select
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                  >
                    <option value="COPO">Copo</option>
                    <option value="POTE">Pote / Clássico</option>
                    <option value="BARCA">Barca</option>
                    <option value="TIGELA">Tigela</option>
                    <option value="TACA">Taça / Energia</option>
                    <option value="BEBIDA">Bebida / Creme</option>
                    <option value="CAIXA">Caixa</option>
                    <option value="COMBO">Combo Adicional</option>
                    <option value="ADICIONAL">Adicional Avulso</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Volume (ml)</Label>
                  <Input
                    type="number"
                    value={volumeMl}
                    onChange={(e) => setVolumeMl(e.target.value)}
                    placeholder="300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Preço Venda (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={precoVenda}
                    onChange={(e) => setPrecoVenda(e.target.value)}
                    placeholder="22.00"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Estoque Mínimo</Label>
                  <Input
                    type="number"
                    value={estoqueMinimo}
                    onChange={(e) => setEstoqueMinimo(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Complementos grátis inclusos</Label>
                <Input
                  type="number"
                  min="0"
                  value={complementosGratis}
                  onChange={(e) => setComplementosGratis(e.target.value)}
                  placeholder="Ex: 5 para Copo Sari"
                />
              </div>
              <Button type="submit" className="w-full" disabled={isPending}>
                <Plus className="h-4 w-4" />
                {isPending ? "Salvando..." : "Cadastrar Produto"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Engenharia de Produto — Ficha Técnica do Produto Selecionado */}
      {produtoAtual && (
        <Card className="border-purple-200/80">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FlaskConical className="h-4 w-4 text-purple-700" />
                  Ficha Técnica — {produtoAtual.nome}
                </CardTitle>
                <CardDescription>
                  Receita vinculada aos insumos da Cozinha com taxa de quebra/perda operacional (%)
                </CardDescription>
              </div>
              {rendimentoCaixa10L && insumoBaseAtual && (
                <div className="flex items-center gap-2 rounded-xl border border-purple-200 bg-purple-50 px-3.5 py-2 text-xs text-purple-950">
                  <Calculator className="h-4 w-4 text-purple-700 shrink-0" />
                  <span>
                    <strong>Rendimento Teórico:</strong> 1 caixa de 10L (10.000 ml)
                    gera até{" "}
                    <strong className="text-purple-800 text-sm">
                      {rendimentoCaixa10L.inteiro} un
                    </strong>{" "}
                    ({formatNumber(rendimentoCaixa10L.exato, 2)} exato ·{" "}
                    {formatNumber(rendimentoCaixa10L.consumoBrutoUnitario, 1)} ml
                    bruto/un)
                  </span>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Insumo (Cozinha)</TableHead>
                  <TableHead>Consumo Líquido</TableHead>
                  <TableHead>Taxa de Perda</TableHead>
                  <TableHead>Consumo Bruto</TableHead>
                  <TableHead>Custo Unitário</TableHead>
                  <TableHead className="text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {produtoAtual.fichaTecnica.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-6 text-center text-slate-400">
                      Nenhum insumo vinculado ainda. Adicione abaixo para habilitar Ordens de Produção.
                    </TableCell>
                  </TableRow>
                ) : (
                  produtoAtual.fichaTecnica.map((item) => {
                    const bruto = calcularConsumoBrutoUnitario(
                      item.quantidadeConsumida,
                      item.taxaPerdaPercent
                    );
                    const custo = bruto * item.insumo.custoMedioUnitario;
                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-900">
                              {item.insumo.nome}
                            </span>
                            {item.insumoPrincipal && (
                              <Badge variant="default">Insumo Base</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {formatNumber(item.quantidadeConsumida, 1)}{" "}
                          {item.insumo.unidadeMedida.toLowerCase()}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {formatNumber(item.taxaPerdaPercent, 1)}%
                          </Badge>
                        </TableCell>
                        <TableCell className="font-semibold text-slate-900">
                          {formatNumber(bruto, 1)}{" "}
                          {item.insumo.unidadeMedida.toLowerCase()}
                        </TableCell>
                        <TableCell>{formatBRL(custo)}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleRemoverItem(item.id)}
                            disabled={isPending}
                            title="Remover insumo"
                          >
                            <Trash2 className="h-4 w-4 text-rose-600" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>

            {/* Form adicionar insumo à ficha */}
            <form
              onSubmit={handleSalvarFicha}
              className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-12 items-end"
            >
              <div className="sm:col-span-4 space-y-1.5">
                <Label>Vincular Insumo da Cozinha</Label>
                <Select
                  value={fichaInsumoId}
                  onChange={(e) => setFichaInsumoId(e.target.value)}
                >
                  {insumos.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.nome} ({i.unidadeMedida})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Qtd Líquida</Label>
                <Input
                  type="number"
                  step="any"
                  value={qtdConsumida}
                  onChange={(e) => setQtdConsumida(e.target.value)}
                  placeholder="Ex: 300"
                  required
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Perda (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={taxaPerda}
                  onChange={(e) => setTaxaPerda(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-2 pb-2">
                <input
                  id="insumo-principal"
                  type="checkbox"
                  checked={insumoPrincipal}
                  onChange={(e) => setInsumoPrincipal(e.target.checked)}
                  className="h-4 w-4 accent-purple-800 rounded"
                />
                <Label htmlFor="insumo-principal" className="cursor-pointer">
                  Insumo Base
                </Label>
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" className="w-full" disabled={isPending}>
                  <Plus className="h-4 w-4" />
                  Salvar
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Modal: Editar Produto */}
      {editingProduto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-semibold text-slate-900">Editar Produto</h3>
              <button
                type="button"
                onClick={() => setEditingProduto(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSalvarEdicao} className="mt-4 space-y-3.5">
              <div className="space-y-1.5">
                <Label>Nome do Produto</Label>
                <Input
                  value={editNome}
                  onChange={(e) => setEditNome(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Categoria</Label>
                  <Select
                    value={editCategoria}
                    onChange={(e) => setEditCategoria(e.target.value)}
                  >
                    <option value="COPO">Copo</option>
                    <option value="POTE">Pote / Clássico</option>
                    <option value="BARCA">Barca</option>
                    <option value="TIGELA">Tigela</option>
                    <option value="TACA">Taça / Energia</option>
                    <option value="BEBIDA">Bebida / Creme</option>
                    <option value="CAIXA">Caixa</option>
                    <option value="COMBO">Combo Adicional</option>
                    <option value="ADICIONAL">Adicional Avulso</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Volume (ml)</Label>
                  <Input
                    type="number"
                    value={editVolume}
                    onChange={(e) => setEditVolume(e.target.value)}
                  />
                </div>
              </div>
              {getCustoProduto(editingProduto) > 0 && (
                <div className="rounded-lg bg-purple-50 p-3 text-xs text-purple-950 space-y-2">
                  <div className="flex items-center justify-between">
                    <span>Custo da Receita (Valor Pago):</span>
                    <strong>{formatBRL(getCustoProduto(editingProduto))}</strong>
                  </div>
                  <div className="space-y-1">
                    <Label>Adicionar Margem de Venda (% sobre o custo)</Label>
                    <Input
                      type="number"
                      step="1"
                      min="0"
                      value={editMargemPercent}
                      onChange={(e) => handleChangeMargemEdit(e.target.value)}
                      placeholder="Ex: 100"
                      className="bg-white"
                    />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Preço Venda (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={editPreco}
                    onChange={(e) => setEditPreco(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Estoque Mínimo (un)</Label>
                  <Input
                    type="number"
                    value={editMinimo}
                    onChange={(e) => setEditMinimo(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Complementos grátis inclusos</Label>
                <Input
                  type="number"
                  min="0"
                  value={editComplementosGratis}
                  onChange={(e) => setEditComplementosGratis(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingProduto(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Salvando..." : "Salvar Alterações"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ajuste de Inventário Loja */}
      {adjustProduto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-semibold text-slate-900">
                Ajuste de Inventário — Loja
              </h3>
              <button
                type="button"
                onClick={() => setAdjustProduto(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAjustarEstoque} className="mt-4 space-y-3.5">
              <p className="text-xs text-slate-600">
                Produto: <strong>{adjustProduto.nome}</strong> · Saldo atual:{" "}
                <strong>{adjustProduto.estoqueAtual} un</strong>
              </p>
              <div className="space-y-1.5">
                <Label>Contagem Real / Novo Saldo (un)</Label>
                <Input
                  type="number"
                  min="0"
                  value={novoEstoque}
                  onChange={(e) => setNovoEstoque(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Motivo do Ajuste</Label>
                <Input
                  value={motivoAjuste}
                  onChange={(e) => setMotivoAjuste(e.target.value)}
                  placeholder="Ex: Contagem quarta-feira / Cortesia / Perda"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAdjustProduto(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Aplicando..." : "Confirmar Ajuste"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
