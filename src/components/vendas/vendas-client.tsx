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
  Sparkles,
  X,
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
import { cobrarComplementos } from "@/lib/complementos";
import {
  addMoney,
  mulMoney,
  percentOfMoney,
  subMoney,
} from "@/lib/money";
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

interface ProdutoPdv {
  id: string;
  nome: string;
  categoria: string;
  precoVenda: number;
  complementosGratis: number;
  estoqueAtual: number;
}

interface ComplementoPdv {
  id: string;
  nome: string;
  quantidade: number;
  precoExtra: number;
  premium: boolean;
  insumo: {
    unidadeMedida: string;
    estoqueAtual: number;
  };
}

interface CartLine {
  key: string;
  produtoId: string;
  quantidade: number;
  complementoIds: string[];
}

interface VendaRow {
  id: string;
  codigo: string;
  status: string;
  cliente: string | null;
  canal: string;
  formaPagamento: string;
  valorTotal: number;
  taxaAppPercent: number;
  taxaAppValor: number;
  valorLiquido: number;
  dataVenda: string;
  itens: Array<{
    quantidade: number;
    produto: { nome: string };
    complementos: Array<{
      id: string;
      valorCobrado: number;
      complemento: { nome: string; premium: boolean };
    }>;
  }>;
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

function makeLineKey(produtoId: string, complementoIds: string[]): string {
  const sorted = [...complementoIds].sort();
  return `${produtoId}::${sorted.join(",")}`;
}

export function VendasClient({
  produtos,
  complementos,
  vendas,
  weekLabel,
}: {
  produtos: ProdutoPdv[];
  complementos: ComplementoPdv[];
  vendas: VendaRow[];
  weekLabel: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [modo, setModo] = useState<"pdv" | "fechamento">("pdv");

  // Filtros PDV
  const [categoriaFiltro, setCategoriaFiltro] = useState("TODOS");
  const [busca, setBusca] = useState("");

  // Carrinho por linha (cada combinação de complementos é uma linha própria)
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [cliente, setCliente] = useState("");
  const [canal, setCanal] = useState<CanalVenda>("BALCAO");
  const [taxaAppPercent, setTaxaAppPercent] = useState("0");
  const [formaPagamento, setFormaPagamento] = useState("PIX");
  const [desconto, setDesconto] = useState("0");

  // Modal de seleção de complementos
  const [pickingProduto, setPickingProduto] = useState<ProdutoPdv | null>(null);
  const [pickedIds, setPickedIds] = useState<string[]>([]);

  // Fechamento manual de conta Delivery
  const [fecCanal, setFecCanal] = useState<"IFOOD" | "LOJA_99_1" | "LOJA_99_2">(
    "IFOOD"
  );
  const [fecDescricao, setFecDescricao] = useState("");
  const [fecBruto, setFecBruto] = useState("");
  const [fecTaxa, setFecTaxa] = useState("12");
  const [fecData, setFecData] = useState("");

  // Importação CSV
  const [csvRows, setCsvRows] = useState<CsvPreviewRow[]>([]);

  const compMap = useMemo(
    () => new Map(complementos.map((c) => [c.id, c])),
    [complementos]
  );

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

  function getTotalProdutoNoCarrinho(produtoId: string): number {
    return cartLines
      .filter((l) => l.produtoId === produtoId)
      .reduce((acc, l) => acc + l.quantidade, 0);
  }

  function addLineToCart(produto: ProdutoPdv, complementoIds: string[]) {
    const jaNoCarrinho = getTotalProdutoNoCarrinho(produto.id);
    if (jaNoCarrinho >= produto.estoqueAtual) {
      toast.warning(
        `Limite do Estoque Loja atingido para "${produto.nome}" (${produto.estoqueAtual} un).`
      );
      return;
    }

    const key = makeLineKey(produto.id, complementoIds);
    setCartLines((prev) => {
      const idx = prev.findIndex((l) => l.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantidade: next[idx].quantidade + 1 };
        return next;
      }
      return [
        ...prev,
        {
          key,
          produtoId: produto.id,
          quantidade: 1,
          complementoIds: [...complementoIds],
        },
      ];
    });
  }

  function handleProductCardClick(p: ProdutoPdv) {
    if (p.estoqueAtual <= 0) return;
    if (complementos.length > 0 && p.categoria !== "ADICIONAL" && p.categoria !== "COMBO") {
      setPickingProduto(p);
      setPickedIds([]);
    } else {
      addLineToCart(p, []);
    }
  }

  function incrementLine(key: string) {
    const line = cartLines.find((l) => l.key === key);
    if (!line) return;
    const prod = produtos.find((p) => p.id === line.produtoId);
    if (!prod) return;
    addLineToCart(prod, line.complementoIds);
  }

  function decrementLine(key: string) {
    setCartLines((prev) =>
      prev
        .map((l) =>
          l.key === key ? { ...l, quantidade: l.quantidade - 1 } : l
        )
        .filter((l) => l.quantidade > 0)
    );
  }

  function removeLine(key: string) {
    setCartLines((prev) => prev.filter((l) => l.key !== key));
  }

  // Cálculo em tempo real do modal de complementos
  const pickingPreview = useMemo(() => {
    if (!pickingProduto) return null;
    const itens = pickedIds
      .map((id) => compMap.get(id))
      .filter((c): c is ComplementoPdv => Boolean(c));
    const cobrados = cobrarComplementos(itens, pickingProduto.complementosGratis);
    const gratisUsados = cobrados.filter((v) => v === 0).length;
    const totalExtras = addMoney(0, ...cobrados);
    const precoFinalUnit = addMoney(pickingProduto.precoVenda, totalExtras);
    return {
      itens,
      cobrados,
      gratisUsados,
      totalExtras,
      precoFinalUnit,
    };
  }, [pickingProduto, pickedIds, compMap]);

  function handleConfirmPicking() {
    if (!pickingProduto) return;
    addLineToCart(pickingProduto, pickedIds);
    setPickingProduto(null);
    setPickedIds([]);
  }

  function handleSelectCanal(novoCanal: CanalVenda) {
    setCanal(novoCanal);
    const cfg = getCanalConfig(novoCanal);
    setTaxaAppPercent(String(cfg.defaultTax));
  }

  // Linhas enriquecidas do carrinho com cálculo real via cobrarComplementos
  const cartView = useMemo(() => {
    return cartLines
      .map((line) => {
        const produto = produtos.find((p) => p.id === line.produtoId);
        if (!produto) return null;
        const comps = line.complementoIds
          .map((id) => compMap.get(id))
          .filter((c): c is ComplementoPdv => Boolean(c));
        const cobrados = cobrarComplementos(comps, produto.complementosGratis);
        const precoUnitario = addMoney(produto.precoVenda, ...cobrados);
        const lineSubtotal = mulMoney(precoUnitario, line.quantidade);
        return {
          ...line,
          produto,
          comps,
          cobrados,
          precoUnitario,
          lineSubtotal,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cartLines, produtos, compMap]);

  const subtotal = addMoney(0, ...cartView.map((i) => i.lineSubtotal));
  const valorBruto = Math.max(0, subMoney(subtotal, Number(desconto || 0)));
  const taxaEfetiva =
    canal === "BALCAO" ? 0 : Math.max(0, Number(taxaAppPercent || 0));
  const taxaAppValor = percentOfMoney(valorBruto, taxaEfetiva);
  const valorLiquido = Math.max(0, subMoney(valorBruto, taxaAppValor));

  // Preview fechamento manual
  const fecBrutoNum = Number(fecBruto || 0);
  const fecTaxaNum = Number(fecTaxa || 0);
  const fecTaxaValor = percentOfMoney(fecBrutoNum, fecTaxaNum);
  const fecLiquido = Math.max(0, subMoney(fecBrutoNum, fecTaxaValor));

  function handleFinalizarVenda(e: React.FormEvent) {
    e.preventDefault();
    if (cartView.length === 0) {
      toast.error("Toque nos produtos para adicionar ao pedido.");
      return;
    }

    startTransition(async () => {
      const res = await registrarVendaAction({
        cliente: cliente || "Consumidor Balcão",
        canal,
        formaPagamento: formaPagamento as
          | "PIX"
          | "CREDITO"
          | "DEBITO"
          | "DINHEIRO",
        desconto: Number(desconto || 0),
        taxaAppPercent: taxaEfetiva,
        itens: cartView.map((l) => ({
          produtoId: l.produtoId,
          quantidade: l.quantidade,
          complementoIds: l.complementoIds,
        })),
      });
      if (res.ok) {
        toast.success(`Venda ${res.codigo} lançada! Estoques atualizados.`);
        setCartLines([]);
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
        const cols = lines[i]
          .split(/[;,]/)
          .map((c) => c.trim().replace(/^"|"$/g, ""));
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
        const taxa = Number(
          (cols[3] ?? String(getCanalConfig(canalVal).defaultTax)).replace(
            ",",
            "."
          )
        );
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
        toast.error(
          "Nenhuma linha válida encontrada. Use o formato: canal;descricao;valor_bruto;taxa_percent;data(YYYY-MM-DD)"
        );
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
      {/* Seletor de Modo */}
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
          {/* Cardápio */}
          <Card className="lg:col-span-7">
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Cardápio Sari Açaí</CardTitle>
                  <CardDescription>
                    Toque no produto para escolher complementos ou clique em &quot;+ Rápido&quot;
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
                  const qtdNoCarrinho = getTotalProdutoNoCarrinho(p.id);
                  const semEstoque = p.estoqueAtual <= 0;
                  const podeEscolherComp =
                    complementos.length > 0 &&
                    p.categoria !== "ADICIONAL" &&
                    p.categoria !== "COMBO";

                  return (
                    <div
                      key={p.id}
                      onClick={() => handleProductCardClick(p)}
                      className={`flex flex-col justify-between rounded-xl border p-4 transition-all select-none ${
                        semEstoque
                          ? "opacity-50 cursor-not-allowed border-slate-200 bg-slate-50"
                          : qtdNoCarrinho > 0
                            ? "cursor-pointer border-purple-500 bg-purple-50/70 shadow-xs"
                            : "cursor-pointer border-slate-200 bg-white hover:border-purple-300 hover:shadow-xs"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900 text-sm leading-snug">
                            {p.nome}
                          </p>
                          {p.complementosGratis > 0 && (
                            <span className="text-[11px] font-semibold text-purple-700">
                              Até {p.complementosGratis} grátis
                            </span>
                          )}
                        </div>
                        <Badge variant={semEstoque ? "destructive" : "secondary"}>
                          {p.estoqueAtual} un
                        </Badge>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-lg font-extrabold text-purple-900">
                          {formatBRL(p.precoVenda)}
                        </span>
                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {podeEscolherComp && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={semEstoque}
                              onClick={() => handleProductCardClick(p)}
                              className="h-8 text-xs"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-purple-700" />
                              Montar
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            disabled={semEstoque}
                            onClick={() => addLineToCart(p, [])}
                            className="h-8 text-xs"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Rápido
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Resumo do Pedido */}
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

                {cartView.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-400">
                    Nenhum item no carrinho. Toque nos produtos ao lado.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 max-h-56 overflow-y-auto">
                    {cartView.map((line) => (
                      <div
                        key={line.key}
                        className="flex items-start justify-between gap-2 px-3 py-2.5 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-900 leading-tight">
                            {line.quantidade}x {line.produto.nome}
                          </p>
                          {line.comps.length > 0 && (
                            <p className="mt-0.5 text-[11px] text-purple-800 leading-snug">
                              {line.comps
                                .map((c, idx) =>
                                  line.cobrados[idx] === 0
                                    ? `${c.nome} (grátis)`
                                    : `${c.nome} (+${formatBRL(line.cobrados[idx])})`
                                )
                                .join(", ")}
                            </p>
                          )}
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {formatBRL(line.precoUnitario)} un
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="font-bold text-slate-900">
                            {formatBRL(line.lineSubtotal)}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => decrementLine(line.key)}
                              className="rounded border border-slate-200 bg-white p-0.5 text-slate-600 hover:bg-slate-100"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => incrementLine(line.key)}
                              className="rounded border border-slate-200 bg-white p-0.5 text-slate-600 hover:bg-slate-100"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeLine(line.key)}
                              className="p-0.5 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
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
                  disabled={isPending || cartView.length === 0}
                >
                  <CheckCircle2 className="h-5 w-5" />
                  {isPending ? "Salvando..." : "Finalizar Venda"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : (
        /* Modo 2: Fechamento de Delivery + Importar CSV */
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
                          setFecCanal(
                            c.value as "IFOOD" | "LOJA_99_1" | "LOJA_99_2"
                          );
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

                <Button
                  type="submit"
                  className="w-full h-10"
                  disabled={isPending}
                >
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
                            <TableCell className="text-xs">
                              {r.descricao}
                            </TableCell>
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

      {/* Histórico de Vendas da Semana (mostrando complementos por item) */}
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
                <TableHead>Itens e Complementos</TableHead>
                <TableHead className="text-right">Bruto</TableHead>
                <TableHead className="text-right">Taxa</TableHead>
                <TableHead className="text-right">Líquido</TableHead>
                <TableHead className="text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vendas.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-slate-400"
                  >
                    Nenhuma venda nesta semana.
                  </TableCell>
                </TableRow>
              ) : (
                vendas.map((v) => {
                  const cfg = getCanalConfig(v.canal);
                  const isCancelada = v.status === "CANCELADA";
                  return (
                    <TableRow
                      key={v.id}
                      className={isCancelada ? "opacity-55" : ""}
                    >
                      <TableCell>
                        <p className="font-semibold text-slate-900">
                          {v.codigo}
                          {isCancelada && (
                            <span className="ml-2 text-[10px] uppercase text-rose-600">
                              (Estornada)
                            </span>
                          )}
                        </p>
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
                        {v.itens.length > 0 ? (
                          <div className="space-y-1">
                            {v.itens.map((it, idx) => (
                              <div key={idx}>
                                <span className="font-medium text-slate-800">
                                  {it.quantidade}x {it.produto.nome}
                                </span>
                                {it.complementos.length > 0 && (
                                  <span className="block text-[11px] text-purple-800">
                                    +{" "}
                                    {it.complementos
                                      .map((c) =>
                                        c.valorCobrado > 0
                                          ? `${c.complemento.nome} (${formatBRL(c.valorCobrado)})`
                                          : `${c.complemento.nome} (grátis)`
                                      )
                                      .join(", ")}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          v.cliente
                        )}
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
                        {formatBRL(
                          v.valorLiquido ?? v.valorTotal - v.taxaAppValor
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {!isCancelada && (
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

      {/* Modal: Escolher Complementos da Unidade */}
      {pickingProduto && pickingPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-6 backdrop-blur-xs"
          onClick={() => setPickingProduto(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-purple-50/70 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Montar {pickingProduto.nome}
                </h3>
                <p className="text-xs text-purple-800">
                  Preço base: <strong>{formatBRL(pickingProduto.precoVenda)}</strong>
                  {pickingProduto.complementosGratis > 0
                    ? ` · Até ${pickingProduto.complementosGratis} complemento(s) grátis (Premium sempre cobrado)`
                    : " · Todos os complementos cobrados como extra"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickingProduto(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {complementos.map((comp) => {
                  const qtdEscolhida = pickedIds.filter(
                    (id) => id === comp.id
                  ).length;
                  const semEstoque = comp.insumo.estoqueAtual < comp.quantidade;

                  return (
                    <div
                      key={comp.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border-2 p-3 transition-all ${
                        qtdEscolhida > 0
                          ? "border-purple-600 bg-purple-50/70"
                          : "border-slate-200 bg-white"
                      } ${semEstoque ? "opacity-50" : ""}`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate font-bold text-sm text-slate-900">
                            {comp.nome}
                          </p>
                          {comp.premium && (
                            <Badge variant="warning" className="text-[10px] px-1.5 py-0">
                              Premium
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {formatUnidade(
                            comp.quantidade,
                            comp.insumo.unidadeMedida
                          )}{" "}
                          · Extra {formatBRL(comp.precoExtra)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {qtdEscolhida > 0 && (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => {
                                const idx = pickedIds.lastIndexOf(comp.id);
                                if (idx >= 0) {
                                  setPickedIds((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  );
                                }
                              }}
                            >
                              <Minus className="h-4 w-4" />
                            </Button>
                            <span className="w-5 text-center text-sm font-extrabold text-purple-900">
                              {qtdEscolhida}
                            </span>
                          </>
                        )}
                        <Button
                          type="button"
                          size="icon"
                          className="h-8 w-8"
                          disabled={semEstoque}
                          onClick={() =>
                            setPickedIds((prev) => [...prev, comp.id])
                          }
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rodapé com preview ao vivo de Grátis, Extras e Total */}
            <div className="border-t border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-3">
                  <span className="text-emerald-700 font-semibold">
                    Grátis: {pickingPreview.gratisUsados}/
                    {pickingProduto.complementosGratis}
                  </span>
                  <span className="text-amber-700 font-semibold">
                    Extras: +{formatBRL(pickingPreview.totalExtras)}
                  </span>
                </div>
                <span className="text-base font-extrabold text-purple-950">
                  Total da unidade: {formatBRL(pickingPreview.precoFinalUnit)}
                </span>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 h-11"
                  onClick={() => setPickingProduto(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  className="flex-2 h-11 text-sm font-bold"
                  onClick={handleConfirmPicking}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Adicionar ao Pedido ({formatBRL(pickingPreview.precoFinalUnit)})
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
