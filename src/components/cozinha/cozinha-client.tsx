"use client";

import { useState, useTransition } from "react";
import {
  Plus,
  ShoppingBag,
  PackagePlus,
  Pencil,
  SlidersHorizontal,
  Trash2,
  RotateCcw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  ajustarEstoqueInsumoAction,
  criarInsumoAction,
  desativarInsumoAction,
  editarInsumoAction,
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

export function CozinhaClient({
  insumos,
  compras,
  weekLabel,
}: {
  insumos: InsumoRow[];
  compras: CompraRow[];
  weekLabel: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<"compra" | "insumo">("compra");

  // Form Compra
  const [compraInsumoId, setCompraInsumoId] = useState(insumos[0]?.id ?? "");
  const [fornecedor, setFornecedor] = useState("");
  const [notaFiscal, setNotaFiscal] = useState("");
  const [qtdCompra, setQtdCompra] = useState("");
  const [valorTotal, setValorTotal] = useState("");

  // Form Novo Insumo
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState("ACAI_BASE");
  const [unidadeMedida, setUnidadeMedida] = useState("ML");
  const [estoqueAtual, setEstoqueAtual] = useState("0");
  const [estoqueMinimo, setEstoqueMinimo] = useState("0");
  const [valorPagoInicial, setValorPagoInicial] = useState("");

  // Modal Editar Insumo
  const [editingInsumo, setEditingInsumo] = useState<InsumoRow | null>(null);
  const [editNome, setEditNome] = useState("");
  const [editCategoria, setEditCategoria] = useState("ACAI_BASE");
  const [editMinimo, setEditMinimo] = useState("");
  const [editValorPago, setEditValorPago] = useState("");
  const [editQtdValorPago, setEditQtdValorPago] = useState("");

  // Modal Ajuste de Inventário
  const [adjustInsumo, setAdjustInsumo] = useState<InsumoRow | null>(null);
  const [novoEstoque, setNovoEstoque] = useState("");
  const [motivoAjuste, setMotivoAjuste] = useState("");

  const insumoSelecionado = insumos.find((i) => i.id === compraInsumoId);

  function openEditModal(item: InsumoRow) {
    setEditingInsumo(item);
    setEditNome(item.nome);
    setEditCategoria(item.categoria);
    setEditMinimo(String(item.estoqueMinimo));
    setEditValorPago(String(item.valorPago || 0));
    setEditQtdValorPago(String(item.qtdValorPago || 1));
  }

  function openAdjustModal(item: InsumoRow) {
    setAdjustInsumo(item);
    setNovoEstoque(String(item.estoqueAtual));
    setMotivoAjuste("");
  }

  function handleRegistrarCompra(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await registrarCompraAction({
        insumoId: compraInsumoId,
        fornecedor,
        notaFiscal,
        quantidadeComprada: Number(qtdCompra),
        valorTotal: Number(valorTotal),
      });
      if (res.ok) {
        toast.success("Compra registrada! Estoque Cozinha e Valor Pago atualizados.");
        setFornecedor("");
        setNotaFiscal("");
        setQtdCompra("");
        setValorTotal("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleCriarInsumo(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await criarInsumoAction({
        nome,
        categoria: categoria as "ACAI_BASE" | "ACOMPANHAMENTO" | "EMBALAGEM" | "OUTROS",
        unidadeMedida: unidadeMedida as "ML" | "G" | "UN",
        estoqueAtual: Number(estoqueAtual),
        estoqueMinimo: Number(estoqueMinimo),
        valorPago: Number(valorPagoInicial || 0),
      });
      if (res.ok) {
        toast.success("Insumo cadastrado no Estoque Cozinha!");
        setNome("");
        setEstoqueAtual("0");
        setEstoqueMinimo("0");
        setValorPagoInicial("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleSalvarEdicao(e: React.FormEvent) {
    e.preventDefault();
    if (!editingInsumo) return;
    startTransition(async () => {
      const res = await editarInsumoAction({
        id: editingInsumo.id,
        nome: editNome,
        categoria: editCategoria as
          | "ACAI_BASE"
          | "ACOMPANHAMENTO"
          | "EMBALAGEM"
          | "OUTROS",
        estoqueMinimo: Number(editMinimo),
        valorPago: Number(editValorPago || 0),
        qtdValorPago: Number(editQtdValorPago || 1),
      });
      if (res.ok) {
        toast.success("Insumo atualizado com sucesso!");
        setEditingInsumo(null);
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleAjustarEstoque(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustInsumo) return;
    startTransition(async () => {
      const res = await ajustarEstoqueInsumoAction({
        insumoId: adjustInsumo.id,
        novoEstoque: Number(novoEstoque),
        motivo: motivoAjuste,
      });
      if (res.ok) {
        toast.success("Inventário da Cozinha ajustado e registrado no histórico!");
        setAdjustInsumo(null);
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleDesativarInsumo(item: InsumoRow) {
    if (!confirm(`Remover "${item.nome}" da lista ativa da Cozinha?`)) return;
    startTransition(async () => {
      const res = await desativarInsumoAction(item.id);
      if (res.ok) toast.success("Insumo removido da lista ativa.");
      else toast.error(res.error);
    });
  }

  function handleEstornarCompra(compra: CompraRow) {
    if (
      !confirm(
        `Estornar esta compra de ${compra.insumo.nome}? A quantidade será debitada do Estoque Cozinha.`
      )
    )
      return;
    startTransition(async () => {
      const res = await estornarCompraAction(compra.id);
      if (res.ok) toast.success("Compra estornada e estoque revertido!");
      else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Tabela Estoque Cozinha */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">
              Estoque Cozinha (Matéria-Prima Bruta)
            </CardTitle>
            <CardDescription>
              Controle em ml, g ou unidades com edição, ajuste de inventário e valor pago
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Insumo</TableHead>
                  <TableHead>Estoque Atual</TableHead>
                  <TableHead>Valor Pago</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {insumos.map((item) => {
                  const baixo = item.estoqueAtual <= item.estoqueMinimo;
                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <p className="font-medium text-slate-900">{item.nome}</p>
                        <p className="text-[11px] text-slate-400">
                          {item.categoria.replace("_", " ")} · Mín:{" "}
                          {formatUnidade(item.estoqueMinimo, item.unidadeMedida)}
                        </p>
                      </TableCell>
                      <TableCell className="font-semibold text-slate-900">
                        {formatUnidade(item.estoqueAtual, item.unidadeMedida)}
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold text-slate-900">
                          {formatBRL(item.valorPago)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          p/ {formatUnidade(item.qtdValorPago, item.unidadeMedida)}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={baixo ? "destructive" : "success"}>
                          {baixo ? "Repor" : "Normal"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openAdjustModal(item)}
                            title="Ajuste de Inventário"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5 text-purple-700" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openEditModal(item)}
                            title="Editar Insumo"
                          >
                            <Pencil className="h-3.5 w-3.5 text-slate-600" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => handleDesativarInsumo(item)}
                            title="Remover Insumo"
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

        {/* Formulário lateral: Compra ou Novo Insumo */}
        <Card>
          <CardHeader>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={tab === "compra" ? "default" : "outline"}
                onClick={() => setTab("compra")}
                className="flex-1"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                Nova Compra
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tab === "insumo" ? "default" : "outline"}
                onClick={() => setTab("insumo")}
                className="flex-1"
              >
                <PackagePlus className="h-3.5 w-3.5" />
                Novo Insumo
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {tab === "compra" ? (
              <form onSubmit={handleRegistrarCompra} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label>Matéria-Prima (Insumo)</Label>
                  <Select
                    value={compraInsumoId}
                    onChange={(e) => setCompraInsumoId(e.target.value)}
                    required
                  >
                    {insumos.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.nome} ({i.unidadeMedida})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Fornecedor</Label>
                  <Input
                    value={fornecedor}
                    onChange={(e) => setFornecedor(e.target.value)}
                    placeholder="Ex: Amazônia Polpas Ltda"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>
                      Qtd ({insumoSelecionado?.unidadeMedida ?? "UN"})
                    </Label>
                    <Input
                      type="number"
                      step="any"
                      value={qtdCompra}
                      onChange={(e) => setQtdCompra(e.target.value)}
                      placeholder={
                        insumoSelecionado?.unidadeMedida === "ML"
                          ? "Ex: 10000"
                          : "Ex: 1000"
                      }
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Valor Pago (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={valorTotal}
                      onChange={(e) => setValorTotal(e.target.value)}
                      placeholder="Ex: 185.00"
                      required
                    />
                  </div>
                </div>

                {insumoSelecionado?.unidadeMedida === "ML" && (
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="text-[11px] h-7"
                      onClick={() => setQtdCompra("10000")}
                    >
                      + 1 Cx (10.000 ml)
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="text-[11px] h-7"
                      onClick={() => setQtdCompra("20000")}
                    >
                      + 2 Cx (20.000 ml)
                    </Button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Nota Fiscal (opcional)</Label>
                  <Input
                    value={notaFiscal}
                    onChange={(e) => setNotaFiscal(e.target.value)}
                    placeholder="Ex: NF-90123"
                  />
                </div>

                <Button type="submit" className="w-full" disabled={isPending}>
                  <Plus className="h-4 w-4" />
                  {isPending ? "Registrando..." : "Dar Entrada na Cozinha"}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleCriarInsumo} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label>Nome do Insumo</Label>
                  <Input
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: Paçoca Triturada"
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
                      <option value="ACAI_BASE">Açaí Base</option>
                      <option value="ACOMPANHAMENTO">Acompanhamento</option>
                      <option value="EMBALAGEM">Embalagem</option>
                      <option value="OUTROS">Outros</option>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Unidade</Label>
                    <Select
                      value={unidadeMedida}
                      onChange={(e) => setUnidadeMedida(e.target.value)}
                    >
                      <option value="ML">Mililitros (ML)</option>
                      <option value="G">Gramas (G)</option>
                      <option value="UN">Unidades (UN)</option>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Estoque Inicial</Label>
                    <Input
                      type="number"
                      step="any"
                      value={estoqueAtual}
                      onChange={(e) => setEstoqueAtual(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Estoque Mínimo</Label>
                    <Input
                      type="number"
                      step="any"
                      value={estoqueMinimo}
                      onChange={(e) => setEstoqueMinimo(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Valor Pago pelo Lote/Produto (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={valorPagoInicial}
                    onChange={(e) => setValorPagoInicial(e.target.value)}
                    placeholder="Ex: 185.00"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={isPending}>
                  <Plus className="h-4 w-4" />
                  {isPending ? "Salvando..." : "Cadastrar Insumo"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Histórico de Compras da Semana Operacional */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Compras Registradas — Semana Operacional ({weekLabel})
          </CardTitle>
          <CardDescription>
            Entradas de matéria-prima realizadas entre Quinta (00:00) e Quarta (23:59)
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Insumo</TableHead>
                <TableHead>Fornecedor / NF</TableHead>
                <TableHead>Quantidade</TableHead>
                <TableHead>Valor Total</TableHead>
                <TableHead className="text-right">Estorno</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {compras.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-slate-400">
                    Nenhuma compra registrada nesta semana operacional.
                  </TableCell>
                </TableRow>
              ) : (
                compras.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-xs text-slate-500">
                      {formatDateTimeBR(c.dataCompra)}
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {c.insumo.nome}
                    </TableCell>
                    <TableCell>
                      <p className="text-sm">{c.fornecedor}</p>
                      {c.notaFiscal && (
                        <p className="text-[11px] text-slate-400">{c.notaFiscal}</p>
                      )}
                    </TableCell>
                    <TableCell className="font-medium">
                      {formatUnidade(c.quantidadeComprada, c.insumo.unidadeMedida)}
                    </TableCell>
                    <TableCell className="font-semibold text-purple-900">
                      {formatBRL(c.valorTotal)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-rose-600 hover:text-rose-700"
                        onClick={() => handleEstornarCompra(c)}
                        disabled={isPending}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Estornar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal: Editar Insumo */}
      {editingInsumo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-semibold text-slate-900">Editar Insumo</h3>
              <button
                type="button"
                onClick={() => setEditingInsumo(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSalvarEdicao} className="mt-4 space-y-3.5">
              <div className="space-y-1.5">
                <Label>Nome</Label>
                <Input
                  value={editNome}
                  onChange={(e) => setEditNome(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select
                  value={editCategoria}
                  onChange={(e) => setEditCategoria(e.target.value)}
                >
                  <option value="ACAI_BASE">Açaí Base</option>
                  <option value="ACOMPANHAMENTO">Acompanhamento</option>
                  <option value="EMBALAGEM">Embalagem</option>
                  <option value="OUTROS">Outros</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Estoque Mínimo ({editingInsumo.unidadeMedida})</Label>
                <Input
                  type="number"
                  step="any"
                  value={editMinimo}
                  onChange={(e) => setEditMinimo(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Valor Pago (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={editValorPago}
                    onChange={(e) => setEditValorPago(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Ref. Qtd ({editingInsumo.unidadeMedida})</Label>
                  <Input
                    type="number"
                    step="any"
                    value={editQtdValorPago}
                    onChange={(e) => setEditQtdValorPago(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingInsumo(null)}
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

      {/* Modal: Ajuste de Inventário Cozinha */}
      {adjustInsumo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-semibold text-slate-900">
                Ajuste de Inventário — Cozinha
              </h3>
              <button
                type="button"
                onClick={() => setAdjustInsumo(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAjustarEstoque} className="mt-4 space-y-3.5">
              <p className="text-xs text-slate-600">
                Insumo: <strong>{adjustInsumo.nome}</strong> · Saldo atual:{" "}
                <strong>
                  {formatUnidade(
                    adjustInsumo.estoqueAtual,
                    adjustInsumo.unidadeMedida
                  )}
                </strong>
              </p>
              <div className="space-y-1.5">
                <Label>
                  Contagem Real / Novo Saldo ({adjustInsumo.unidadeMedida})
                </Label>
                <Input
                  type="number"
                  step="any"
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
                  placeholder="Ex: Contagem de fechamento quarta-feira / Quebra"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAdjustInsumo(null)}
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
