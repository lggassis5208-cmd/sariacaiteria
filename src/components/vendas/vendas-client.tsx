"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  CheckCircle2,
  RotateCcw,
  Upload,
  FileSpreadsheet,
  Search,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import {
  estornarVendaAction,
  importarCsvDeliveryAction,
  registrarFechamentoDeliveryAction,
  registrarVendaAction,
} from "@/actions/vendas.actions";
import {
  CANAIS_VENDA,
  getCanalConfig,
  type CanalVenda,
} from "@/lib/sales-channels";
import { formatBRL, formatDateTimeBR, formatNumber } from "@/lib/formatters";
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

interface ProdutoPdv {
  id: string;
  nome: string;
  categoria: string;
  precoVenda: number;
  estoqueAtual: number;
}

interface VendaRow {
  id: string;
  codigo: string;
  cliente: string | null;
  canal: string;
  formaPagamento: string;
  valorTotal: number;
  taxaAppPercent: number;
  taxaAppValor: number;
  valorLiquido: number;
  dataVenda: string;
  itens: Array<{ quantidade: number; produto: { nome: string } }>;
}

interface CsvPreviewRow {
  canal: CanalVenda;
  descricao: string;
  valorBruto: number;
  taxaAppPercent: number;
  formaPagamento: "PIX" | "CREDITO" | "DEBITO" | "DINHEIRO";
  dataVenda?: string;
}

const CATEGORIA_FILTROS = [
  { value: "TODOS", label: "Todos" },
  { value: "POTE", label: "Clássicos" },
  { value: "COPO", label: "Copos" },
  { value: "BARCA", label: "Barcas" },
  { value: "TACA", label: "Taças & Energia" },
  { value: "BEBIDA", label: "Bebidas" },
  { value: "CAIXA", label: "Caixas" },
  { value: "COMBO", label: "Combos" },
  { value: "ADICIONAL", label: "Adicionais" },
];

export function VendasClient({
  produtos,
  vendas,
  weekLabel,
}: {
  produtos: ProdutoPdv[];
  vendas: VendaRow[];
  weekLabel: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [modo, setModo] = useState<"pdv" | "fechamento">("pdv");

  // Filtros PDV
  const [categoriaFiltro, setCategoriaFiltro] = useState("TODOS");
  const [busca, setBusca] = useState("");

  // Carrinho PDV
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cliente, setCliente] = useState("");
  const [canal, setCanal] = useState<CanalVenda>("BALCAO");
  const [taxaAppPercent, setTaxaAppPercent] = useState("0");
  const [formaPagamento, setFormaPagamento] = useState("PIX");
  const [desconto, setDesconto] = useState("0");

  // Fechamento manual de conta Delivery
  const [fecCanal, setFecCanal] = useState<"IFOOD" | "LOJA_99_1" | "LOJA_99_2">("IFOOD");
  const [fecDescricao, setFecDescricao] = useState("");
  const [fecBruto, setFecBruto] = useState("");
  const [fecTaxa, setFecTaxa] = useState("12");
  const [fecData, setFecData] = useState("");

  // Importação CSV
  const [csvRows, setCsvRows] = useState<CsvPreviewRow[]>([]);

  const produtosFiltrados = useMemo(() => {
    return produtos.filter((p) => {
      const matchCat =
        categoriaFiltro === "TODOS" || p.categoria === categoriaFiltro;
      const matchBusca =
        !busca.trim() ||
        p.nome.toLowerCase().includes(busca.trim().toLowerCase());
      return matchCat && matchBusca;
    });
  }, [produtos, categoriaFiltro, busca]);

  function handleSelectCanal(novoCanal: CanalVenda) {
    setCanal(novoCanal);
    const cfg = getCanalConfig(novoCanal);
    setTaxaAppPercent(String(cfg.defaultTax));
  }

  function addItem(produtoId: string, maxEstoque: number) {
    setCart((prev) => {
      const current = prev[produtoId] ?? 0;
      if (current >= maxEstoque) {
        toast.warning("Limite do Estoque Loja atingido para este produto.");
        return prev;
      }
      return { ...prev, [produtoId]: current + 1 };
    });
  }

  function decrementItem(produtoId: string) {
    setCart((prev) => {
      const current = prev[produtoId] ?? 0;
      if (current <= 1) {
        const copy = { ...prev };
        delete copy[produtoId];
        return copy;
      }
      return { ...prev, [produtoId]: current - 1 };
    });
  }

  const cartItems = Object.entries(cart)
    .map(([produtoId, quantidade]) => {
      const produto = produtos.find((p) => p.id === produtoId);
      return produto ? { produto, quantidade } : null;
    })
    .filter((x): x is { produto: ProdutoPdv; quantidade: number } => x !== null);

  const subtotal = cartItems.reduce(
    (acc, item) => acc + item.produto.precoVenda * item.quantidade,
    0
  );
  const valorBruto = Math.max(0, Number((subtotal - Number(desconto || 0)).toFixed(2)));
  const taxaEfetiva = canal === "BALCAO" ? 0 : Math.max(0, Number(taxaAppPercent || 0));
  const taxaAppValor = Number(((valorBruto * taxaEfetiva) / 100).toFixed(2));
  const valorLiquido = Math.max(0, Number((valorBruto - taxaAppValor).toFixed(2)));

  // Preview fechamento manual
  const fecBrutoNum = Number(fecBruto || 0);
  const fecTaxaNum = Number(fecTaxa || 0);
  const fecTaxaValor = Number(((fecBrutoNum * fecTaxaNum) / 100).toFixed(2));
  const fecLiquido = Math.max(0, Number((fecBrutoNum - fecTaxaValor).toFixed(2)));

  function handleFinalizarVenda(e: React.FormEvent) {
    e.preventDefault();
    if (cartItems.length === 0) {
      toast.error("Toque nos produtos para adicionar ao pedido.");
      return;
    }

    startTransition(async () => {
      const res = await registrarVendaAction({
        cliente: cliente || "Consumidor Balcão",
        canal,
        formaPagamento: formaPagamento as "PIX" | "CREDITO" | "DEBITO" | "DINHEIRO",
        desconto: Number(desconto || 0),
        taxaAppPercent: taxaEfetiva,
        itens: cartItems.map((i) => ({
          produtoId: i.produto.id,
          quantidade: i.quantidade,
        })),
      });
      if (res.ok) {
        toast.success(`Venda ${res.codigo} lançada! Estoque Loja atualizado.`);
        setCart({});
        setCliente("");
        setDesconto("0");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleLancarFechamento(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await registrarFechamentoDeliveryAction({
        canal: fecCanal,
        descricao: fecDescricao,
        valorBruto: fecBrutoNum,
        taxaAppPercent: fecTaxaNum,
        formaPagamento: "CREDITO",
        dataVenda: fecData || undefined,
      });
      if (res.ok) {
        toast.success(`Fechamento ${res.codigo} lançado com sucesso!`);
        setFecDescricao("");
        setFecBruto("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const parsed: CsvPreviewRow[] = [];
      for (let i = 0; i < lines.length; i++) {
        const cols = lines[i].split(/[;,]/).map((c) => c.trim().replace(/^"|"$/g, ""));
        // Pula cabeçalho
        if (i === 0 && cols[0].toLowerCase().includes("canal")) continue;
        if (cols.length < 3) continue;

        const rawCanal = cols[0].toUpperCase();
        const canalVal: CanalVenda =
          rawCanal === "IFOOD"
            ? "IFOOD"
            : rawCanal === "LOJA_99_1" || rawCanal === "99_1"
              ? "LOJA_99_1"
              : rawCanal === "LOJA_99_2" || rawCanal === "99_2"
                ? "LOJA_99_2"
                : "BALCAO";

        const descricao = cols[1] || `Fechamento ${canalVal}`;
        const bruto = Number(cols[2].replace(",", "."));
        const taxa = Number((cols[3] ?? String(getCanalConfig(canalVal).defaultTax)).replace(",", "."));
        const dataVenda = cols[4] || undefined;

        if (!Number.isNaN(bruto) && bruto > 0) {
          parsed.push({
            canal: canalVal,
            descricao,
            valorBruto: bruto,
            taxaAppPercent: Number.isNaN(taxa) ? 0 : taxa,
            formaPagamento: "CREDITO",
            dataVenda,
          });
        }
      }

      if (parsed.length === 0) {
        toast.error("Nenhuma linha válida encontrada. Use o formato: canal;descricao;valor_bruto;taxa_percent;data(YYYY-MM-DD)");
      } else {
        setCsvRows(parsed);
        toast.success(`${parsed.length} lançamento(s) lidos do CSV!`);
      }
    };
    reader.readAsText(file, "UTF-8");
  }

  function handleConfirmarImportacaoCsv() {
    if (csvRows.length === 0) return;
    startTransition(async () => {
      const res = await importarCsvDeliveryAction(csvRows);
      if (res.ok) {
        toast.success(`${res.count} lançamento(s) importados com sucesso!`);
        setCsvRows([]);
      } else {
        toast.error(res.error);
      }
    });
  }

  function downloadCsvModelo() {
    const content =
      "\uFEFFcanal;descricao;valor_bruto;taxa_percent;data\r\n" +
      "IFOOD;Fechamento iFood Dia;480,00;12;2026-12-24\r\n" +
      "LOJA_99_1;Fechamento Loja 99 Conta 1;320,50;10;2026-12-24\r\n" +
      "LOJA_99_2;Fechamento Loja 99 Conta 2;215,00;10;2026-12-24\r\n";
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo-fechamento-delivery-sari.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleEstornarVenda(v: VendaRow) {
    if (!confirm(`Estornar ${v.codigo} (${formatBRL(v.valorTotal)})?`)) return;
    startTransition(async () => {
      const res = await estornarVendaAction(v.id);
      if (res.ok) toast.success(`Venda ${v.codigo} estornada!`);
      else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-6">
      {/* Seletor de Modo: PDV Rápido vs. Fechamento / Importar CSV Delivery */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="lg"
          variant={modo === "pdv" ? "default" : "outline"}
          onClick={() => setModo("pdv")}
        >
          <Store className="h-4 w-4" />
          PDV Rápido (Balcão / Pedido)
        </Button>
        <Button
          type="button"
          size="lg"
          variant={modo === "fechamento" ? "default" : "outline"}
          onClick={() => setModo("fechamento")}
        >
          <FileSpreadsheet className="h-4 w-4" />
          Fechamento & Importar CSV (iFood / 99)
        </Button>
      </div>

      {modo === "pdv" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Cardápio com Botões Grandes */}
          <Card className="lg:col-span-7">
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Cardápio Sari Açaí</CardTitle>
                  <CardDescription>
                    Toque no produto para adicionar ao pedido
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar produto..."
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORIA_FILTROS.map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setCategoriaFiltro(cat.value)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      categoriaFiltro === cat.value
                        ? "bg-purple-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-purple-50"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 max-h-[540px] overflow-y-auto pr-1">
                {produtosFiltrados.map((p) => {
                  const noCarrinho = cart[p.id] ?? 0;
                  const semEstoque = p.estoqueAtual <= 0;
                  return (
                    <div
                      key={p.id}
                      onClick={() => !semEstoque && addItem(p.id, p.estoqueAtual)}
                      className={`flex flex-col justify-between rounded-xl border p-4 transition-all select-none ${
                        semEstoque
                          ? "opacity-50 cursor-not-allowed border-slate-200 bg-slate-50"
                          : noCarrinho > 0
                            ? "cursor-pointer border-purple-500 bg-purple-50/70 shadow-xs"
                            : "cursor-pointer border-slate-200 bg-white hover:border-purple-300 hover:shadow-xs"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-slate-900 text-sm leading-snug">
                          {p.nome}
                        </p>
                        <Badge variant={semEstoque ? "destructive" : "secondary"}>
                          {p.estoqueAtual} un
                        </Badge>
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-lg font-extrabold text-purple-900">
                          {formatBRL(p.precoVenda)}
                        </span>
                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {noCarrinho > 0 ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => decrementItem(p.id)}
                              >
                                <Minus className="h-4 w-4" />
                              </Button>
                              <span className="w-6 text-center text-sm font-extrabold text-purple-900">
                                {noCarrinho}
                              </span>
                              <Button
                                type="button"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => addItem(p.id, p.estoqueAtual)}
                              >
                                <Plus className="h-4 w-4" />
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              disabled={semEstoque}
                              onClick={() => addItem(p.id, p.estoqueAtual)}
                            >
                              <Plus className="h-4 w-4" />
                              Add
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Resumo do Pedido + 4 Canais Oficiais */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShoppingCart className="h-5 w-5 text-purple-700" />
                Fechar Pedido
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleFinalizarVenda} className="space-y-4">
                {/* 4 Canais Obrigatórios */}
                <div className="space-y-1.5">
                  <Label>Canal de Venda (Obrigatório)</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {CANAIS_VENDA.map((c) => {
                      const active = canal === c.value;
                      return (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => handleSelectCanal(c.value)}
                          className={`rounded-xl border-2 px-3 py-2.5 text-left text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? c.activeBtnClass
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span className="block text-sm">{c.label}</span>
                          <span className="text-[10px] font-medium opacity-85">
                            Taxa padrão: {c.defaultTax}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {cartItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-400">
                    Nenhum item no carrinho. Toque nos produtos ao lado.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 max-h-48 overflow-y-auto">
                    {cartItems.map(({ produto, quantidade }) => (
                      <div
                        key={produto.id}
                        className="flex items-center justify-between px-3 py-2 text-sm"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="truncate font-semibold text-slate-900">
                            {quantidade}x {produto.nome}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-slate-900">
                            {formatBRL(produto.precoVenda * quantidade)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = { ...cart };
                              delete next[produto.id];
                              setCart(next);
                            }}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Cliente (opcional)</Label>
                    <Input
                      value={cliente}
                      onChange={(e) => setCliente(e.target.value)}
                      placeholder="Balcão"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Pagamento</Label>
                    <Select
                      value={formaPagamento}
                      onChange={(e) => setFormaPagamento(e.target.value)}
                    >
                      <option value="PIX">PIX</option>
                      <option value="CREDITO">Cartão Crédito</option>
                      <option value="DEBITO">Cartão Débito</option>
                      <option value="DINHEIRO">Dinheiro</option>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Desconto (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={desconto}
                      onChange={(e) => setDesconto(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Taxa do App (%)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={canal === "BALCAO" ? "0" : taxaAppPercent}
                      onChange={(e) => setTaxaAppPercent(e.target.value)}
                      disabled={canal === "BALCAO"}
                    />
                  </div>
                </div>

                <div className="space-y-1.5 rounded-xl bg-purple-950 p-4 text-white">
                  <div className="flex items-center justify-between text-xs text-purple-200">
                    <span>Valor Bruto</span>
                    <span className="font-semibold text-white">
                      {formatBRL(valorBruto)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-rose-200">
                    <span>Taxa do App ({formatNumber(taxaEfetiva, 1)}%)</span>
                    <span>− {formatBRL(taxaAppValor)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-purple-800 pt-2 text-lg font-bold">
                    <span>Valor Líquido</span>
                    <span className="text-emerald-300">
                      {formatBRL(valorLiquido)}
                    </span>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full h-11 text-base font-bold"
                  disabled={isPending || cartItems.length === 0}
                >
                  <CheckCircle2 className="h-5 w-5" />
                  {isPending ? "Salvando..." : "Finalizar Venda"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : (
        /* Modo 2: Fechamento de Delivery por Conta + Importação CSV */
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Lançar Fechamento por Conta de Delivery
              </CardTitle>
              <CardDescription>
                Lance o total vendido separadamente no iFood, Loja 99 1 ou Loja 99 2
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLancarFechamento} className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {CANAIS_VENDA.filter((c) => c.value !== "BALCAO").map((c) => {
                    const active = fecCanal === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => {
                          setFecCanal(c.value as "IFOOD" | "LOJA_99_1" | "LOJA_99_2");
                          setFecTaxa(String(c.defaultTax));
                        }}
                        className={`rounded-xl border-2 px-3 py-2.5 text-center text-xs font-bold cursor-pointer ${
                          active
                            ? c.activeBtnClass
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <Label>Descrição do Fechamento</Label>
                  <Input
                    value={fecDescricao}
                    onChange={(e) => setFecDescricao(e.target.value)}
                    placeholder="Ex: Fechamento Quarta-feira iFood"
                    required
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label>Valor Bruto (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={fecBruto}
                      onChange={(e) => setFecBruto(e.target.value)}
                      placeholder="450.00"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Taxa App (%)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={fecTaxa}
                      onChange={(e) => setFecTaxa(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Data (opcional)</Label>
                    <Input
                      type="date"
                      value={fecData}
                      onChange={(e) => setFecData(e.target.value)}
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-slate-900 p-4 text-white space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Valor Bruto:</span>
                    <strong>{formatBRL(fecBrutoNum)}</strong>
                  </div>
                  <div className="flex justify-between text-rose-300">
                    <span>Taxa do App ({fecTaxaNum}%):</span>
                    <strong>− {formatBRL(fecTaxaValor)}</strong>
                  </div>
                  <div className="flex justify-between border-t border-slate-700 pt-2 text-base font-bold text-emerald-300">
                    <span>Valor Líquido:</span>
                    <span>{formatBRL(fecLiquido)}</span>
                  </div>
                </div>

                <Button type="submit" className="w-full h-10" disabled={isPending}>
                  <CheckCircle2 className="h-4 w-4" />
                  {isPending ? "Lançando..." : "Salvar Fechamento da Conta"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    Importar Planilha CSV / Excel
                  </CardTitle>
                  <CardDescription>
                    Importe várias vendas/fechamentos de uma vez por conta
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={downloadCsvModelo}
                >
                  Baixar Modelo
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-purple-200 bg-purple-50/40 p-6 text-center cursor-pointer hover:bg-purple-50 transition-colors">
                <Upload className="h-7 w-7 text-purple-700" />
                <span className="mt-2 text-sm font-semibold text-purple-950">
                  Clique para selecionar arquivo .CSV
                </span>
                <span className="mt-1 text-[11px] text-slate-500">
                  Colunas: canal;descricao;valor_bruto;taxa_percent;data
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFile}
                  className="hidden"
                />
              </label>

              {csvRows.length > 0 && (
                <div className="space-y-3">
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Canal</TableHead>
                          <TableHead>Descrição</TableHead>
                          <TableHead className="text-right">Bruto</TableHead>
                          <TableHead className="text-right">Taxa</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {csvRows.map((r, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="text-xs font-bold">
                              {getCanalConfig(r.canal).label}
                            </TableCell>
                            <TableCell className="text-xs">{r.descricao}</TableCell>
                            <TableCell className="text-right text-xs font-semibold">
                              {formatBRL(r.valorBruto)}
                            </TableCell>
                            <TableCell className="text-right text-xs text-rose-600">
                              {r.taxaAppPercent}%
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <Button
                    type="button"
                    className="w-full"
                    onClick={handleConfirmarImportacaoCsv}
                    disabled={isPending}
                  >
                    Importar {csvRows.length} Lançamento(s)
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Histórico de Vendas da Semana */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Vendas da Semana ({weekLabel})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pedido / Data</TableHead>
                <TableHead>Canal</TableHead>
                <TableHead>Detalhes</TableHead>
                <TableHead className="text-right">Bruto</TableHead>
                <TableHead className="text-right">Taxa</TableHead>
                <TableHead className="text-right">Líquido</TableHead>
                <TableHead className="text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vendas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-slate-400">
                    Nenhuma venda nesta semana.
                  </TableCell>
                </TableRow>
              ) : (
                vendas.map((v) => {
                  const cfg = getCanalConfig(v.canal);
                  return (
                    <TableRow key={v.id}>
                      <TableCell>
                        <p className="font-semibold text-slate-900">{v.codigo}</p>
                        <p className="text-[11px] text-slate-400">
                          {formatDateTimeBR(v.dataVenda)} · {v.formaPagamento}
                        </p>
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${cfg.badgeClass}`}
                        >
                          {cfg.label}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {v.itens.length > 0
                          ? v.itens
                              .map((it) => `${it.quantidade}x ${it.produto.nome}`)
                              .join(", ")
                          : v.cliente}
                      </TableCell>
                      <TableCell className="text-right font-medium text-slate-900">
                        {formatBRL(v.valorTotal)}
                      </TableCell>
                      <TableCell className="text-right text-xs text-rose-600">
                        {v.taxaAppValor > 0
                          ? `-${formatBRL(v.taxaAppValor)} (${formatNumber(v.taxaAppPercent, 1)}%)`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right font-bold text-emerald-700">
                        {formatBRL(v.valorLiquido || v.valorTotal - v.taxaAppValor)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-rose-600 hover:text-rose-700"
                          onClick={() => handleEstornarVenda(v)}
                          disabled={isPending}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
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
