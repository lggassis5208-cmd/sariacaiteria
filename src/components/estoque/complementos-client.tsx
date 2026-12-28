"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus, Power, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import {
  alternarAtivoComplementoAction,
  criarComplementoAction,
  editarComplementoAction,
} from "@/actions/complementos.actions";
import { formatBRL, formatUnidade } from "@/lib/formatters";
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

export interface ComplementoRow {
  id: string;
  nome: string;
  insumoId: string;
  quantidade: number;
  precoExtra: number;
  premium: boolean;
  ativo: boolean;
  insumo: {
    id: string;
    nome: string;
    unidadeMedida: string;
    estoqueAtual: number;
  };
}

interface InsumoOption {
  id: string;
  nome: string;
  unidadeMedida: string;
}

export function ComplementosClient({
  complementos,
  insumos,
}: {
  complementos: ComplementoRow[];
  insumos: InsumoOption[];
}) {
  const [isPending, startTransition] = useTransition();

  // Form Novo Complemento
  const [nome, setNome] = useState("");
  const [insumoId, setInsumoId] = useState(insumos[0]?.id ?? "");
  const [quantidade, setQuantidade] = useState("25");
  const [precoExtra, setPrecoExtra] = useState("4.00");
  const [premium, setPremium] = useState(false);

  // Modal Edição
  const [editing, setEditing] = useState<ComplementoRow | null>(null);
  const [editNome, setEditNome] = useState("");
  const [editInsumoId, setEditInsumoId] = useState("");
  const [editQtd, setEditQtd] = useState("");
  const [editPreco, setEditPreco] = useState("");
  const [editPremium, setEditPremium] = useState(false);
  const [editAtivo, setEditAtivo] = useState(true);

  const insumoSelecionado = insumos.find((i) => i.id === insumoId);

  function openEdit(c: ComplementoRow) {
    setEditing(c);
    setEditNome(c.nome);
    setEditInsumoId(c.insumoId);
    setEditQtd(String(c.quantidade));
    setEditPreco(String(c.precoExtra));
    setEditPremium(c.premium);
    setEditAtivo(c.ativo);
  }

  function handleCriar(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await criarComplementoAction({
        nome,
        insumoId,
        quantidade: Number(quantidade),
        precoExtra: Number(precoExtra),
        premium,
        ativo: true,
      });
      if (res.ok) {
        toast.success("Complemento cadastrado!");
        setNome("");
        setQuantidade("25");
        setPrecoExtra("4.00");
        setPremium(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleSalvarEdicao(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      const res = await editarComplementoAction({
        id: editing.id,
        nome: editNome,
        insumoId: editInsumoId,
        quantidade: Number(editQtd),
        precoExtra: Number(editPreco),
        premium: editPremium,
        ativo: editAtivo,
      });
      if (res.ok) {
        toast.success("Complemento atualizado!");
        setEditing(null);
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleToggleAtivo(c: ComplementoRow) {
    startTransition(async () => {
      const res = await alternarAtivoComplementoAction(c.id, !c.ativo);
      if (res.ok) {
        toast.success(
          !c.ativo ? `"${c.nome}" ativado no PDV.` : `"${c.nome}" desativado no PDV.`
        );
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Lista de Complementos */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-purple-700" />
            Complementos e Adicionais ({complementos.length})
          </CardTitle>
          <CardDescription>
            Cada complemento baixa automaticamente o insumo da Cozinha na hora da venda. Itens marcados como Premium são sempre cobrados.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Complemento</TableHead>
                <TableHead>Insumo / Porção</TableHead>
                <TableHead>Preço Extra</TableHead>
                <TableHead>Tipo / Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {complementos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-slate-400">
                    Nenhum complemento cadastrado ainda. Cadastre ao lado para usar no PDV.
                  </TableCell>
                </TableRow>
              ) : (
                complementos.map((c) => (
                  <TableRow
                    key={c.id}
                    className={!c.ativo ? "opacity-55" : ""}
                  >
                    <TableCell className="font-semibold text-slate-900">
                      {c.nome}
                    </TableCell>
                    <TableCell className="text-xs">
                      <p className="font-medium text-slate-800">
                        {c.insumo.nome}
                      </p>
                      <p className="text-slate-400">
                        Porção:{" "}
                        {formatUnidade(c.quantidade, c.insumo.unidadeMedida)}
                      </p>
                    </TableCell>
                    <TableCell className="font-bold text-purple-900">
                      {formatBRL(c.precoExtra)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={c.premium ? "warning" : "secondary"}>
                          {c.premium ? "Premium" : "Normal"}
                        </Badge>
                        <Badge variant={c.ativo ? "success" : "outline"}>
                          {c.ativo ? "Ativo" : "Inativo"}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEdit(c)}
                          title="Editar complemento"
                        >
                          <Pencil className="h-3.5 w-3.5 text-slate-600" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => handleToggleAtivo(c)}
                          disabled={isPending}
                          title={c.ativo ? "Desativar" : "Ativar"}
                        >
                          <Power
                            className={`h-3.5 w-3.5 ${
                              c.ativo ? "text-emerald-600" : "text-slate-400"
                            }`}
                          />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Form Novo Complemento */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Novo Complemento</CardTitle>
          <CardDescription>
            Vincule a um insumo da Cozinha e defina a porção e o preço extra
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCriar} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Nome no PDV</Label>
              <Input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Nutella, Leite em Pó, Granola"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Insumo da Cozinha</Label>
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>
                  Porção ({insumoSelecionado?.unidadeMedida ?? "G"})
                </Label>
                <Input
                  type="number"
                  step="any"
                  min="0.1"
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                  placeholder="25"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Preço Extra (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={precoExtra}
                  onChange={(e) => setPrecoExtra(e.target.value)}
                  placeholder="4.00"
                  required
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={premium}
                onChange={(e) => setPremium(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-purple-800 rounded"
              />
              <span className="text-xs text-amber-950">
                <strong className="block">Complemento Premium</strong>
                Sempre cobrado à parte (não entra nos grátis do copo).
              </span>
            </label>

            <Button type="submit" className="w-full h-10" disabled={isPending}>
              <Plus className="h-4 w-4" />
              {isPending ? "Salvando..." : "Cadastrar Complemento"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Modal Editar Complemento */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-semibold text-slate-900">
                Editar Complemento
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSalvarEdicao} className="mt-4 space-y-3.5">
              <div className="space-y-1.5">
                <Label>Nome no PDV</Label>
                <Input
                  value={editNome}
                  onChange={(e) => setEditNome(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Insumo da Cozinha</Label>
                <Select
                  value={editInsumoId}
                  onChange={(e) => setEditInsumoId(e.target.value)}
                >
                  {insumos.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.nome} ({i.unidadeMedida})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Porção</Label>
                  <Input
                    type="number"
                    step="any"
                    value={editQtd}
                    onChange={(e) => setEditQtd(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Preço Extra (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={editPreco}
                    onChange={(e) => setEditPreco(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editPremium}
                    onChange={(e) => setEditPremium(e.target.checked)}
                    className="h-4 w-4 accent-purple-800"
                  />
                  <strong>Premium</strong> (sempre cobrado, não usa cota grátis)
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editAtivo}
                    onChange={(e) => setEditAtivo(e.target.checked)}
                    className="h-4 w-4 accent-purple-800"
                  />
                  <strong>Ativo</strong> (visível no PDV)
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Salvando..." : "Salvar"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
