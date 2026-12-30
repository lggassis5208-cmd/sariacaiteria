"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Cherry,
  ChevronDown,
  ChevronUp,
  CupSoda,
  FileSpreadsheet,
  IceCreamBowl,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Upload,
  UtensilsCrossed,
  Wine,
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
import { Input, Label } from "@/components/ui/input";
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
  { value: "TACA", label: "Taças" },
  { value: "BEBIDA", label: "Bebidas" },
  { value: "CAIXA", label: "Caixas" },
  { value: "COMBO", label: "Combos" },
  { value: "ADICIONAL", label: "Adicionais" },
];

const FORMAS_PAGAMENTO = [
  { value: "PIX", label: "PIX" },
  { value: "DINHEIRO", label: "Dinheiro" },
  { value: "DEBITO", label: "Débito" },
  { value: "CREDITO", label: "Crédito" },
] as const;

function getCategoryVisual(categoria: string) {
  switch (categoria) {
    case "COPO":
      return { Icon: CupSoda };
    case "POTE":
      return { Icon: IceCreamBowl };
    case "BARCA":
      return { Icon: UtensilsCrossed };
    case "TACA":
      return { Icon: Wine };
    case "BEBIDA":
      return { Icon: CupSoda };
    case "CAIXA":
      return { Icon: Box };
    case "COMBO":
      return { Icon: Sparkles };
    default:
      return { Icon: Cherry };
  }
}

function makeLineKey(produtoId: string, complementoIds: string[]): string {
  const sorted = [...complementoIds].sort();
  return `${produtoId}::${sorted.join(",")}`;
}

function newCheckoutKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `pdv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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

  // Filtros do cardápio
  const [categoriaFiltro, setCategoriaFiltro] = useState("TODOS");
  const [busca, setBusca] = useState("");

  // Carrinho
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [checkoutKey, setCheckoutKey] = useState<string>(newCheckoutKey);
  const [canal, setCanal] = useState<CanalVenda | null>(null);
  const [formaPagamento, setFormaPagamento] = useState<
    "PIX" | "CREDITO" | "DEBITO" | "DINHEIRO"
  >("PIX");
  const [cliente, setCliente] = useState("");
  const [desconto, setDesconto] = useState("0");
  const [taxaAppPercent, setTaxaAppPercent] = useState("0");
  const [maisOpcoes, setMaisOpcoes] = useState(false);

  // Abas inline: Cardápio | Acompanhamentos
  const [catalogoTab, setCatalogoTab] = useState<"produtos" | "complementos">(
    "produtos"
  );
  const [pickingProduto, setPickingProduto] = useState<ProdutoPdv | null>(null);
  const [pickedIds, setPickedIds] = useState<string[]>([]);

  // Confirmação explicativa de estorno
  const [estornoAlvo, setEstornoAlvo] = useState<VendaRow | null>(null);

  // Fechamento manual de apps
  const [fecCanal, setFecCanal] = useState<"IFOOD" | "LOJA_99_1" | "LOJA_99_2">(
    "IFOOD"
  );
  const [fecDescricao, setFecDescricao] = useState("");
  const [fecBruto, setFecBruto] = useState("");
  const [fecTaxa, setFecTaxa] = useState("12");
  const [fecData, setFecData] = useState("");
  const [csvRows, setCsvRows] = useState<CsvPreviewRow[]>([]);

  const compMap = useMemo(
    () => new Map(complementos.map((c) => [c.id, c])),
    [complementos]
  );

  const produtosDisponiveisCount = useMemo(
    () => produtos.filter((p) => p.estoqueAtual > 0).length,
    [produtos]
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
      toast.error(
        `Acabou o estoque de "${produto.nome}" na Loja (${produto.estoqueAtual} un). Vá em Produção ou Estoque para repor.`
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
    setCheckoutKey(newCheckoutKey());
  }

  function handleProductCardClick(p: ProdutoPdv) {
    if (p.estoqueAtual <= 0) {
      toast.error(
        `"${p.nome}" está zerado na Loja. Registre uma produção ou compra para liberar a venda.`
      );
      return;
    }
    if (
      complementos.length > 0 &&
      p.categoria !== "ADICIONAL" &&
      p.categoria !== "COMBO"
    ) {
      setPickingProduto(p);
      setPickedIds([]);
      setCatalogoTab("complementos");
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
    setCheckoutKey(newCheckoutKey());
  }

  function removeLine(key: string) {
    setCartLines((prev) => prev.filter((l) => l.key !== key));
    setCheckoutKey(newCheckoutKey());
  }

  function clearCart() {
    setCartLines([]);
    setCliente("");
    setDesconto("0");
    setCheckoutKey(newCheckoutKey());
  }

  const pickingPreview = useMemo(() => {
    if (!pickingProduto) return null;
    const itens = pickedIds
      .map((id) => compMap.get(id))
      .filter((c): c is ComplementoPdv => Boolean(c));
    const cobrados = cobrarComplementos(
      itens,
      pickingProduto.complementosGratis
    );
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
    setCatalogoTab("produtos");
  }

  function handleSelectCanal(novoCanal: CanalVenda) {
    setCanal(novoCanal);
    const cfg = getCanalConfig(novoCanal);
    setTaxaAppPercent(String(cfg.defaultTax));
  }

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

  const totalItensCarrinho = cartView.reduce((s, i) => s + i.quantidade, 0);
  const totalAcompanhamentosCarrinho = cartView.reduce(
    (s, i) => s + i.complementoIds.length * i.quantidade,
    0
  );
  const subtotal = addMoney(0, ...cartView.map((i) => i.lineSubtotal));
  const descontoNum = Math.max(0, Number(desconto || 0));
  const valorBruto = Math.max(0, subMoney(subtotal, descontoNum));
  const taxaEfetiva =
    !canal || canal === "BALCAO" ? 0 : Math.max(0, Number(taxaAppPercent || 0));
  const taxaAppValor = percentOfMoney(valorBruto, taxaEfetiva);
  const valorLiquido = Math.max(0, subMoney(valorBruto, taxaAppValor));

  const fecBrutoNum = Number(fecBruto || 0);
  const fecTaxaNum = Number(fecTaxa || 0);
  const fecTaxaValor = percentOfMoney(fecBrutoNum, fecTaxaNum);
  const fecLiquido = Math.max(0, subMoney(fecBrutoNum, fecTaxaValor));

  function handleFinalizarVenda(e: React.FormEvent) {
    e.preventDefault();
    if (cartView.length === 0) {
      toast.error(
        "O pedido está vazio. Toque em um produto do Cardápio ao lado para adicionar."
      );
      return;
    }
    if (!canal) {
      toast.error(
        "Escolha onde foi a venda (Balcão, iFood, Loja 99 1 ou Loja 99 2) antes de receber."
      );
      return;
    }

    const itensResumo = pluralize(totalItensCarrinho, "item", "itens");
    const compsResumo =
      totalAcompanhamentosCarrinho > 0
        ? ` e ${pluralize(totalAcompanhamentosCarrinho, "acompanhamento", "acompanhamentos")} da Cozinha`
        : "";

    startTransition(async () => {
      const res = await registrarVendaAction({
        idempotencyKey: checkoutKey,
        cliente: cliente || "Consumidor Balcão",
        canal,
        formaPagamento,
        desconto: descontoNum,
        taxaAppPercent: taxaEfetiva,
        itens: cartView.map((l) => ({
          produtoId: l.produtoId,
          quantidade: l.quantidade,
          complementoIds: l.complementoIds,
        })),
      });
      if (res.ok) {
        toast.success(
          `Venda ${res.codigo} registrada. Saíram ${itensResumo} da Loja${compsResumo}.`
        );
        clearCart();
      } else {
        toast.error(
          `${res.error} Verifique o estoque na aba Estoque ou Produção.`
        );
      }
    });
  }

  function handleLancarFechamento(e: React.FormEvent) {
    e.preventDefault();
    const cfg = getCanalConfig(fecCanal);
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
        toast.success(
          `Fechamento do ${cfg.label} salvo (${formatBRL(fecLiquido)} líquido para a loja).`
        );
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
          "Não encontramos linhas válidas na planilha. Clique em 'Baixar modelo' para ver o formato certo."
        );
      } else {
        setCsvRows(parsed);
        toast.success(
          `${pluralize(parsed.length, "linha pronta", "linhas prontas")} para importar.`
        );
      }
    };
    reader.readAsText(file, "UTF-8");
  }

  function handleConfirmarImportacaoCsv() {
    if (csvRows.length === 0) return;
    startTransition(async () => {
      const res = await importarCsvDeliveryAction(csvRows);
      if (res.ok) {
        const importados = res.count ?? 0;
        const ignorados = "skipped" in res ? (res.skipped ?? 0) : 0;
        toast.success(
          ignorados > 0
            ? `${pluralize(importados, "lançamento importado", "lançamentos importados")}. ${pluralize(ignorados, "repetido foi ignorado", "repetidos foram ignorados")}.`
            : `${pluralize(importados, "lançamento importado", "lançamentos importados")} com sucesso.`
        );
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
    a.download = "modelo-fechamento-apps-sari.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function confirmarEstornoVenda() {
    if (!estornoAlvo) return;
    const alvo = estornoAlvo;
    startTransition(async () => {
      const res = await estornarVendaAction(alvo.id);
      if (res.ok) {
        toast.success(
          `Venda ${alvo.codigo} estornada. Os produtos voltaram para a Loja e o valor saiu das Entradas.`
        );
        setEstornoAlvo(null);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-6 text-sm">
      {/* Alternar entre Vender agora e Fechamento dos apps */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[#E4E4E7] bg-white p-1">
          <button
            type="button"
            onClick={() => setModo("pdv")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors cursor-pointer ${
              modo === "pdv"
                ? "bg-[#F7F7F8] text-[#18181B] font-semibold border border-[#E4E4E7]"
                : "text-[#63636B] hover:text-[#18181B]"
            }`}
          >
            <Store className="h-4 w-4 text-[#5B21B6]" />
            Vender agora
          </button>
          <button
            type="button"
            onClick={() => setModo("fechamento")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors cursor-pointer ${
              modo === "fechamento"
                ? "bg-[#F7F7F8] text-[#18181B] font-semibold border border-[#E4E4E7]"
                : "text-[#63636B] hover:text-[#18181B]"
            }`}
          >
            <FileSpreadsheet className="h-4 w-4 text-[#63636B]" />
            Fechamento dos apps (iFood / 99)
          </button>
        </div>
      </div>

      {modo === "pdv" ? (
        <div className="grid gap-5 lg:grid-cols-12 items-start">
          {/* ESQUERDA: Pedido atual */}
          <Card className="lg:col-span-5 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E4E4E7] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-[#18181B]">
                  Pedido atual
                </h2>
                <p className="text-sm text-[#63636B] tabular-nums">
                  {totalItensCarrinho > 0
                    ? pluralize(
                        totalItensCarrinho,
                        "item no pedido",
                        "itens no pedido"
                      )
                    : "Toque nos produtos ao lado para começar"}
                </p>
              </div>
              {canal && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1 text-sm font-medium text-[#18181B]">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: getCanalConfig(canal).hexColor }}
                  />
                  {getCanalConfig(canal).label}
                </span>
              )}
            </div>

            <form
              onSubmit={handleFinalizarVenda}
              className="flex flex-1 flex-col p-5 space-y-4"
            >
              {/* Passo obrigatório: Onde foi a venda (Canal) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#18181B]">
                    Onde foi a venda?{" "}
                    <span className="text-[#B91C1C]">*</span>
                  </span>
                  {!canal && (
                    <span className="text-xs font-medium text-[#B45309]">
                      Escolha obrigatório
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {CANAIS_VENDA.map((c) => {
                    const active = canal === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => handleSelectCanal(c.value)}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors cursor-pointer ${
                          active
                            ? "border-[#5B21B6] bg-[#F7F7F8] text-[#18181B] font-semibold ring-1 ring-[#5B21B6]"
                            : "border-[#E4E4E7] bg-white text-[#63636B] hover:bg-[#F7F7F8] hover:text-[#18181B]"
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.hexColor }}
                        />
                        <span className="truncate">{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Itens do pedido */}
              {cartView.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#E4E4E7] bg-[#F7F7F8]/50 py-8 px-4 text-center">
                  <ShoppingBag className="h-6 w-6 text-[#63636B]" />
                  <p className="mt-2 text-sm font-medium text-[#18181B]">
                    Nenhum item no pedido
                  </p>
                  <p className="mt-1 text-sm text-[#63636B]">
                    Toque no botão <strong>+</strong> de um produto ao lado para
                    vender rápido.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E4E4E7] max-h-[280px] overflow-y-auto pr-1 tabular-nums">
                  {cartView.map((line) => (
                    <div
                      key={line.key}
                      className="flex items-center gap-2.5 py-3 first:pt-0.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#18181B]">
                          {line.produto.nome}
                        </p>
                        {line.comps.length > 0 ? (
                          <p className="truncate text-xs text-[#5B21B6]">
                            {line.comps
                              .map((c, idx) =>
                                line.cobrados[idx] === 0
                                  ? c.nome
                                  : `${c.nome} (+${formatBRL(line.cobrados[idx])})`
                              )
                              .join(", ")}
                          </p>
                        ) : (
                          <p className="text-xs text-[#63636B]">
                            {formatBRL(line.precoUnitario)} cada
                          </p>
                        )}
                      </div>

                      {/* Controles de toque ≥ 44px */}
                      <div className="flex items-center rounded-lg border border-[#E4E4E7] bg-[#F7F7F8]">
                        <button
                          type="button"
                          onClick={() => decrementLine(line.key)}
                          aria-label="Diminuir quantidade"
                          className="flex h-11 w-10 items-center justify-center text-[#18181B] hover:bg-white cursor-pointer rounded-l-lg"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-7 text-center text-sm font-semibold text-[#18181B]">
                          {line.quantidade}
                        </span>
                        <button
                          type="button"
                          onClick={() => incrementLine(line.key)}
                          aria-label="Aumentar quantidade"
                          className="flex h-11 w-10 items-center justify-center text-[#18181B] hover:bg-white cursor-pointer rounded-r-lg"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="text-right shrink-0 w-20">
                        <p className="text-sm font-semibold text-[#18181B]">
                          {formatBRL(line.lineSubtotal)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        aria-label="Remover item"
                        className="flex h-11 w-9 items-center justify-center rounded-lg text-[#63636B] hover:bg-[#F7F7F8] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Como o cliente pagou */}
              <div className="space-y-2">
                <span className="text-sm font-medium text-[#18181B]">
                  Como o cliente pagou?
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {FORMAS_PAGAMENTO.map((fp) => {
                    const active = formaPagamento === fp.value;
                    return (
                      <button
                        key={fp.value}
                        type="button"
                        onClick={() => setFormaPagamento(fp.value)}
                        className={`min-h-[44px] rounded-lg border px-2 text-sm font-medium transition-colors cursor-pointer ${
                          active
                            ? "border-[#5B21B6] bg-[#F7F7F8] text-[#18181B] font-semibold ring-1 ring-[#5B21B6]"
                            : "border-[#E4E4E7] bg-white text-[#63636B] hover:bg-[#F7F7F8] hover:text-[#18181B]"
                        }`}
                      >
                        {fp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mais opções (Cliente, Desconto, Taxa do app) */}
              <div>
                <button
                  type="button"
                  onClick={() => setMaisOpcoes((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[#5B21B6] hover:underline cursor-pointer"
                >
                  {maisOpcoes ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                  Mais opções (cliente, desconto ou taxa do app)
                </button>

                {maisOpcoes && (
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-3">
                    <div className="space-y-1.5">
                      <Label className="text-sm">Nome do cliente</Label>
                      <Input
                        value={cliente}
                        onChange={(e) => setCliente(e.target.value)}
                        placeholder="Opcional"
                        className="h-11 text-sm bg-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm">Desconto (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={desconto}
                        onChange={(e) => setDesconto(e.target.value)}
                        className="h-11 text-sm bg-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm">Taxa do app (%)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        value={!canal || canal === "BALCAO" ? "0" : taxaAppPercent}
                        onChange={(e) => setTaxaAppPercent(e.target.value)}
                        disabled={!canal || canal === "BALCAO"}
                        className="h-11 text-sm bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Resumo de valores */}
              <div className="border-t border-[#E4E4E7] pt-3 space-y-1.5 tabular-nums">
                {descontoNum > 0 && (
                  <div className="flex items-center justify-between text-sm text-[#15803D]">
                    <span>Desconto</span>
                    <span>− {formatBRL(descontoNum)}</span>
                  </div>
                )}
                {taxaAppValor > 0 && (
                  <div className="flex items-center justify-between text-sm text-[#B91C1C]">
                    <span>Taxa do app ({formatNumber(taxaEfetiva, 1)}%)</span>
                    <span>− {formatBRL(taxaAppValor)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between pt-1">
                  <div>
                    <span className="text-base font-semibold text-[#18181B]">
                      Total a receber
                    </span>
                    {taxaAppValor > 0 && (
                      <span className="block text-xs font-medium text-[#15803D]">
                        Fica para a loja: {formatBRL(valorLiquido)}
                      </span>
                    )}
                  </div>
                  <span className="text-2xl font-semibold tracking-tight text-[#18181B]">
                    {formatBRL(valorBruto)}
                  </span>
                </div>
              </div>

              {/* AÇÃO PRINCIPAL ÚNICA ROXA GRANDE: Receber R$ XX,XX */}
              <div className="grid grid-cols-12 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={clearCart}
                  disabled={isPending || cartView.length === 0}
                  className="col-span-4 min-h-[48px] rounded-lg border border-[#E4E4E7] bg-white text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F7F7F8] disabled:opacity-40 cursor-pointer"
                >
                  Limpar
                </button>
                <button
                  type="submit"
                  disabled={isPending || cartView.length === 0}
                  className="col-span-8 min-h-[48px] rounded-lg bg-[#5B21B6] text-base font-semibold text-white transition-colors hover:bg-[#4C1D95] disabled:opacity-40 cursor-pointer tabular-nums"
                >
                  {isPending
                    ? "Registrando..."
                    : `Receber ${formatBRL(valorBruto)}`}
                </button>
              </div>
            </form>
          </Card>

          {/* DIREITA: Cardápio e Acompanhamentos na mesma tela */}
          <Card className="lg:col-span-7">
            <CardHeader className="space-y-3 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] pb-3">
                <div className="inline-flex rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-1">
                  <button
                    type="button"
                    onClick={() => setCatalogoTab("produtos")}
                    className={`min-h-[44px] rounded-md px-4 text-sm font-medium transition-colors cursor-pointer ${
                      catalogoTab === "produtos"
                        ? "bg-white text-[#18181B] font-semibold"
                        : "text-[#63636B] hover:text-[#18181B]"
                    }`}
                  >
                    Cardápio
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogoTab("complementos")}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-4 text-sm font-medium transition-colors cursor-pointer ${
                      catalogoTab === "complementos"
                        ? "bg-white text-[#18181B] font-semibold"
                        : "text-[#63636B] hover:text-[#18181B]"
                    }`}
                  >
                    <Sparkles className="h-4 w-4 text-[#5B21B6]" />
                    Acompanhamentos
                    {pickingProduto && (
                      <span className="rounded bg-[#5B21B6] px-2 py-0.5 text-xs text-white tabular-nums">
                        {pickedIds.length}
                      </span>
                    )}
                  </button>
                </div>

                {catalogoTab === "produtos" && (
                  <div className="relative w-full sm:w-56">
                    <Search className="absolute left-3 top-3.5 h-4 w-4 text-[#63636B]" />
                    <Input
                      value={busca}
                      onChange={(e) => setBusca(e.target.value)}
                      placeholder="Buscar no cardápio..."
                      className="h-11 pl-9 text-sm"
                    />
                  </div>
                )}
              </div>

              {catalogoTab === "produtos" && (
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIA_FILTROS.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setCategoriaFiltro(cat.value)}
                      className={`min-h-[40px] rounded-lg border px-3 text-sm font-medium transition-colors cursor-pointer ${
                        categoriaFiltro === cat.value
                          ? "border-[#5B21B6] bg-[#F7F7F8] text-[#18181B] font-semibold ring-1 ring-[#5B21B6]"
                          : "border-[#E4E4E7] bg-white text-[#63636B] hover:bg-[#F7F7F8] hover:text-[#18181B]"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              )}
            </CardHeader>

            <CardContent>
              {catalogoTab === "produtos" ? (
                produtosDisponiveisCount === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#E4E4E7] bg-[#F7F7F8]/60 py-12 px-5 text-center space-y-3">
                    <AlertTriangle className="mx-auto h-7 w-7 text-[#B45309]" />
                    <p className="text-base font-semibold text-[#18181B]">
                      Nenhum produto pronto na Loja para vender
                    </p>
                    <p className="text-sm text-[#63636B]">
                      Registre o que foi preparado na tela de Produção ou dê
                      entrada direta em Estoque para liberar as vendas.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      <Link
                        href="/producao"
                        className="inline-flex min-h-[44px] items-center rounded-lg bg-[#5B21B6] px-4 text-sm font-semibold text-white hover:bg-[#4C1D95]"
                      >
                        Ir para Produção
                      </Link>
                      <Link
                        href="/estoque?aba=loja"
                        className="inline-flex min-h-[44px] items-center rounded-lg border border-[#E4E4E7] bg-white px-4 text-sm font-medium text-[#18181B] hover:bg-[#F7F7F8]"
                      >
                        Abrir Estoque da Loja
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[600px] overflow-y-auto pr-1 pb-1 tabular-nums">
                    {produtosFiltrados.map((p) => {
                      const qtdNoCarrinho = getTotalProdutoNoCarrinho(p.id);
                      const semEstoque = p.estoqueAtual <= 0;
                      const visual = getCategoryVisual(p.categoria);
                      const CatIcon = visual.Icon;

                      return (
                        <div
                          key={p.id}
                          onClick={() => handleProductCardClick(p)}
                          className={`relative flex flex-col justify-between rounded-lg border bg-white p-3.5 transition-colors select-none ${
                            semEstoque
                              ? "opacity-50 cursor-not-allowed border-[#E4E4E7]"
                              : qtdNoCarrinho > 0
                                ? "cursor-pointer border-[#5B21B6] ring-1 ring-[#5B21B6]"
                                : "cursor-pointer border-[#E4E4E7] hover:border-[#A1A1AA]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <CatIcon className="h-4 w-4 text-[#63636B] shrink-0" />
                              <span
                                className={`text-xs font-medium ${
                                  semEstoque
                                    ? "text-[#B91C1C]"
                                    : "text-[#63636B]"
                                }`}
                              >
                                {semEstoque
                                  ? "Sem estoque"
                                  : `${p.estoqueAtual} un`}
                              </span>
                            </div>
                            {qtdNoCarrinho > 0 && (
                              <span className="rounded bg-[#5B21B6] px-2 py-0.5 text-xs font-semibold text-white">
                                {qtdNoCarrinho} no pedido
                              </span>
                            )}
                          </div>

                          <div className="mt-2">
                            <p className="line-clamp-2 text-sm font-semibold text-[#18181B] leading-snug">
                              {p.nome}
                            </p>
                            {p.complementosGratis > 0 && (
                              <p className="mt-0.5 text-xs text-[#63636B]">
                                Inclui até {p.complementosGratis} grátis
                              </p>
                            )}
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-[#E4E4E7]">
                            <span className="text-base font-semibold text-[#18181B]">
                              {formatBRL(p.precoVenda)}
                            </span>
                            <button
                              type="button"
                              disabled={semEstoque}
                              onClick={(e) => {
                                e.stopPropagation();
                                addLineToCart(p, []);
                              }}
                              title="Adicionar 1 unidade sem acompanhamentos"
                              className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-3 text-sm font-semibold text-[#18181B] transition-colors hover:border-[#5B21B6] hover:text-[#5B21B6] disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                /* ABA 2: Acompanhamentos na mesma tela */
                <div className="space-y-4">
                  {!pickingProduto || !pickingPreview ? (
                    <div className="rounded-lg border border-dashed border-[#E4E4E7] bg-[#F7F7F8]/60 py-12 px-4 text-center space-y-2">
                      <Sparkles className="mx-auto h-6 w-6 text-[#63636B]" />
                      <p className="text-base font-semibold text-[#18181B]">
                        Escolha primeiro o produto no Cardápio
                      </p>
                      <p className="text-sm text-[#63636B]">
                        Toque em um Copo, Barca, Pote ou Taça na aba Cardápio
                        para montar os acompanhamentos aqui.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-2 min-h-[44px]"
                        onClick={() => setCatalogoTab("produtos")}
                      >
                        Voltar ao Cardápio
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-4 py-3 tabular-nums">
                        <div>
                          <p className="text-sm font-semibold text-[#18181B]">
                            Montando: {pickingProduto.nome}
                          </p>
                          <p className="text-sm text-[#63636B]">
                            Grátis:{" "}
                            <span className="font-semibold text-[#15803D]">
                              {pickingPreview.gratisUsados}/
                              {pickingProduto.complementosGratis}
                            </span>{" "}
                            · Extras:{" "}
                            <span className="font-semibold text-[#18181B]">
                              +{formatBRL(pickingPreview.totalExtras)}
                            </span>
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="block text-xs text-[#63636B]">
                            Valor deste item
                          </span>
                          <span className="text-lg font-semibold text-[#18181B]">
                            {formatBRL(pickingPreview.precoFinalUnit)}
                          </span>
                        </div>
                      </div>

                      <div className="grid gap-2.5 sm:grid-cols-2 max-h-[410px] overflow-y-auto pr-1 tabular-nums">
                        {complementos.map((comp) => {
                          const qtdEscolhida = pickedIds.filter(
                            (id) => id === comp.id
                          ).length;
                          const semEstoque =
                            comp.insumo.estoqueAtual < comp.quantidade;

                          return (
                            <div
                              key={comp.id}
                              className={`flex items-center justify-between gap-2 rounded-lg border p-3 transition-colors ${
                                qtdEscolhida > 0
                                  ? "border-[#5B21B6] bg-[#F7F7F8]"
                                  : "border-[#E4E4E7] bg-white"
                              } ${semEstoque ? "opacity-50" : ""}`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="truncate font-semibold text-sm text-[#18181B]">
                                    {comp.nome}
                                  </p>
                                  {comp.premium && (
                                    <Badge variant="warning" className="text-xs">
                                      Sempre pago
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-xs text-[#63636B]">
                                  {semEstoque
                                    ? "Sem saldo na Cozinha"
                                    : `${formatUnidade(comp.quantidade, comp.insumo.unidadeMedida)} · Extra ${formatBRL(comp.precoExtra)}`}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {qtdEscolhida > 0 && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const idx = pickedIds.lastIndexOf(
                                          comp.id
                                        );
                                        if (idx >= 0) {
                                          setPickedIds((prev) =>
                                            prev.filter((_, i) => i !== idx)
                                          );
                                        }
                                      }}
                                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#18181B] hover:bg-[#F7F7F8] cursor-pointer"
                                    >
                                      <Minus className="h-4 w-4" />
                                    </button>
                                    <span className="w-6 text-center text-sm font-semibold text-[#18181B]">
                                      {qtdEscolhida}
                                    </span>
                                  </>
                                )}
                                <button
                                  type="button"
                                  disabled={semEstoque}
                                  onClick={() =>
                                    setPickedIds((prev) => [...prev, comp.id])
                                  }
                                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#18181B] hover:border-[#5B21B6] hover:text-[#5B21B6] disabled:opacity-40 cursor-pointer"
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[#E4E4E7]">
                        <Button
                          type="button"
                          variant="outline"
                          className="flex-1 min-h-[48px] text-sm"
                          onClick={() => {
                            setPickingProduto(null);
                            setPickedIds([]);
                            setCatalogoTab("produtos");
                          }}
                        >
                          <X className="h-4 w-4" />
                          Voltar ao Cardápio
                        </Button>
                        <Button
                          type="button"
                          className="flex-2 min-h-[48px] text-sm font-semibold tabular-nums"
                          onClick={handleConfirmPicking}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Adicionar ao pedido (
                          {formatBRL(pickingPreview.precoFinalUnit)})
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        /* Modo 2: Fechamento dos apps (iFood / 99) + Planilha CSV */
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                Lançar total vendido no app
              </CardTitle>
              <CardDescription className="text-sm">
                Informe o total do dia de cada conta (iFood, Loja 99 1 ou Loja
                99 2).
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
                        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium cursor-pointer ${
                          active
                            ? "border-[#5B21B6] bg-[#F7F7F8] text-[#18181B] font-semibold ring-1 ring-[#5B21B6]"
                            : "border-[#E4E4E7] bg-white text-[#63636B]"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: c.hexColor }}
                        />
                        {c.label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-sm">Descrição</Label>
                  <Input
                    value={fecDescricao}
                    onChange={(e) => setFecDescricao(e.target.value)}
                    placeholder="Ex: Fechamento de hoje no iFood"
                    className="h-11 text-sm"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-sm">Valor total vendido (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={fecBruto}
                      onChange={(e) => setFecBruto(e.target.value)}
                      placeholder="450.00"
                      className="h-11 text-sm"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm">Taxa do app (%)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={fecTaxa}
                      onChange={(e) => setFecTaxa(e.target.value)}
                      className="h-11 text-sm"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm">Data (opcional)</Label>
                    <Input
                      type="date"
                      value={fecData}
                      onChange={(e) => setFecData(e.target.value)}
                      className="h-11 text-sm"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-4 space-y-1.5 text-sm tabular-nums">
                  <div className="flex justify-between text-[#63636B]">
                    <span>Total vendido</span>
                    <span className="font-medium text-[#18181B]">
                      {formatBRL(fecBrutoNum)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B91C1C]">
                    <span>Taxa do app ({fecTaxaNum}%)</span>
                    <span>− {formatBRL(fecTaxaValor)}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#E4E4E7] pt-2 text-base font-semibold text-[#15803D]">
                    <span>Fica para a loja</span>
                    <span>{formatBRL(fecLiquido)}</span>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full min-h-[48px] text-base font-semibold"
                  disabled={isPending}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {isPending ? "Salvando..." : "Salvar fechamento"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">
                    Importar planilha dos apps (CSV)
                  </CardTitle>
                  <CardDescription className="text-sm">
                    Linhas repetidas são ignoradas automaticamente.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px]"
                  onClick={downloadCsvModelo}
                >
                  Baixar modelo
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#E4E4E7] bg-[#F7F7F8]/70 p-6 text-center cursor-pointer hover:bg-[#F7F7F8] transition-colors">
                <Upload className="h-6 w-6 text-[#5B21B6]" />
                <span className="mt-2 text-sm font-semibold text-[#18181B]">
                  Toque aqui para escolher o arquivo .CSV
                </span>
                <span className="mt-1 text-xs text-[#63636B]">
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
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-[#E4E4E7]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Canal</TableHead>
                          <TableHead>Descrição</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead className="text-right">Taxa</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {csvRows.map((r, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="text-sm font-medium">
                              {getCanalConfig(r.canal).label}
                            </TableCell>
                            <TableCell className="text-sm">
                              {r.descricao}
                            </TableCell>
                            <TableCell className="text-right text-sm font-semibold">
                              {formatBRL(r.valorBruto)}
                            </TableCell>
                            <TableCell className="text-right text-sm text-[#B91C1C]">
                              {r.taxaAppPercent}%
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <Button
                    type="button"
                    className="w-full min-h-[48px] text-base font-semibold"
                    onClick={handleConfirmarImportacaoCsv}
                    disabled={isPending}
                  >
                    Importar{" "}
                    {pluralize(csvRows.length, "lançamento", "lançamentos")}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Histórico de vendas da semana */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Vendas desta semana ({weekLabel})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pedido / Horário</TableHead>
                <TableHead>Onde foi</TableHead>
                <TableHead>Itens vendidos</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Taxa</TableHead>
                <TableHead className="text-right">Ficou na loja</TableHead>
                <TableHead className="text-right">Estornar</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vendas.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-10 text-center text-sm text-[#63636B]"
                  >
                    Nenhuma venda registrada nesta semana ainda. Escolha os
                    produtos acima para registrar a primeira venda.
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
                        <p className="font-semibold text-sm text-[#18181B]">
                          {v.codigo}
                          {isCancelada && (
                            <span className="ml-2 text-xs text-[#B91C1C]">
                              (Estornada)
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#63636B]">
                          {formatDateTimeBR(v.dataVenda)} · {v.formaPagamento}
                        </p>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-2 text-sm font-medium text-[#18181B]">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cfg.hexColor }}
                          />
                          {cfg.label}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm text-[#63636B]">
                        {v.itens.length > 0 ? (
                          <div className="space-y-1">
                            {v.itens.map((it, idx) => (
                              <div key={idx}>
                                <span className="font-medium text-[#18181B]">
                                  {it.quantidade}x {it.produto.nome}
                                </span>
                                {it.complementos.length > 0 && (
                                  <span className="block text-xs text-[#5B21B6]">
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
                      <TableCell className="text-right font-medium text-sm text-[#18181B]">
                        {formatBRL(v.valorTotal)}
                      </TableCell>
                      <TableCell className="text-right text-sm text-[#B91C1C]">
                        {v.taxaAppValor > 0
                          ? `−${formatBRL(v.taxaAppValor)}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-sm text-[#15803D]">
                        {formatBRL(
                          v.valorLiquido ?? v.valorTotal - v.taxaAppValor
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {!isCancelada && (
                          <button
                            type="button"
                            onClick={() => setEstornoAlvo(v)}
                            disabled={isPending}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-medium text-[#B91C1C] hover:bg-[#F7F7F8] cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Estornar
                          </button>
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

      {/* Modal de confirmação explicativa de estorno */}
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
                  Estornar a venda {estornoAlvo.codigo}?
                </h3>
                <p className="mt-1 text-sm text-[#63636B]">
                  Valor de {formatBRL(estornoAlvo.valorTotal)} (
                  {getCanalConfig(estornoAlvo.canal).label}). Ao confirmar:
                </p>
              </div>
            </div>

            <ul className="space-y-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-3.5 text-sm text-[#18181B] list-disc list-inside">
              <li>Os produtos vendidos voltam para o estoque da Loja.</li>
              <li>Os acompanhamentos usados voltam para a Cozinha.</li>
              <li>O valor sai das Entradas e da conferência do Caixa.</li>
            </ul>

            <div className="flex gap-2.5 pt-1">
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
                onClick={confirmarEstornoVenda}
              >
                {isPending ? "Estornando..." : "Sim, estornar venda"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
