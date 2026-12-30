"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowDownCircle,
  Check,
  CheckCircle2,
  Clock,
  Plus,
  Receipt,
  RotateCcw,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  darBaixaCompraAction,
  estornarCompraAction,
  registrarCompraAction,
} from "@/actions/cozinha.actions";
import {
  darBaixaDespesaAction,
  excluirDespesaAction,
  registrarDespesaAction,
  registrarMovimentoCaixaAction,
} from "@/actions/caixa.actions";
import { CATEGORIAS_DESPESA } from "@/lib/caixa.service";
import {
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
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

interface InsumoRow {
  id: string;
  nome: string;
  categoria: string;
  unidadeMedida: string;
  estoqueAtual: number;
  estoqueMinimo: number;
  valorPago: number;
  qtdValorPago: number;
  giroSemanal: number;
  sugestaoCompra: number;
}

interface ProdutoRow {
  id: string;
  nome: string;
  categoria: string;
  estoqueAtual: number;
  estoqueMinimo: number;
}

interface CompraRow {
  id: string;
  destinoEstoque: string;
  fornecedor: string;
  notaFiscal: string | null;
  quantidadeComprada: number;
  valorTotal: number;
  statusPagamento: string;
  dataVencimento: string | null;
  dataPagamento: string | null;
  dataCompra: string;
  itemNome: string;
  unidadeMedida: string;
}

interface DespesaRow {
  id: string;
  descricao: string;
  categoria: string;
  valor: number;
  formaPagamento: string;
  statusPagamento: string;
  dataVencimento: string | null;
  dataPagamento: string | null;
  saiuDoCaixa: boolean;
  caixaFechado: boolean;
  dataDespesa: string;
}

type TipoSaida = "COMPRA" | "DESPESA" | "SANGRIA";

const CATEGORIA_LABEL: Record<string, string> = Object.fromEntries(
  CATEGORIAS_DESPESA.map((c) => [c.value, c.label])
);

export function ComprasClient({
  insumos,
  produtos,
  compras,
  despesas,
  caixaAbertoHoje,
  weekLabel,
}: {
  insumos: InsumoRow[];
  produtos: ProdutoRow[];
  compras: CompraRow[];
  despesas: DespesaRow[];
  caixaAbertoHoje: { id: string; dataReferencia: string } | null;
  weekLabel: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [tipoSaida, setTipoSaida] = useState<TipoSaida>("COMPRA");

  // Estado: Compra de Estoque (Cozinha ou Loja)
  const [destinoEstoque, setDestinoEstoque] = useState<"COZINHA" | "LOJA">(
    "COZINHA"
  );
  const [insumoId, setInsumoId] = useState(insumos[0]?.id ?? "");
  const [produtoId, setProdutoId] = useState(produtos[0]?.id ?? "");
  const [fornecedor, setFornecedor] = useState("");
  const [notaFiscal, setNotaFiscal] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [valorPago, setValorPago] = useState("");
  const [statusPagamentoCompra, setStatusPagamentoCompra] = useState<
    "PAGO" | "PENDENTE"
  >("PAGO");
  const [vencimentoCompra, setVencimentoCompra] = useState("");

  // Estado: Despesa Operacional
  const [despDescricao, setDespDescricao] = useState("");
  const [despCategoria, setDespCategoria] = useState<
    "ALUGUEL" | "ENERGIA_AGUA" | "EQUIPE" | "MOTOBOY" | "MANUTENCAO" | "OUTROS"
  >("OUTROS");
  const [despValor, setDespValor] = useState("");
  const [despForma, setDespForma] = useState<
    "PIX" | "DINHEIRO" | "DEBITO" | "CREDITO" | "BOLETO"
  >("PIX");
  const [despStatus, setDespStatus] = useState<"PAGO" | "PENDENTE">("PAGO");
  const [despVencimento, setDespVencimento] = useState("");
  const [despSaiuCaixa, setDespSaiuCaixa] = useState(false);

  // Estado: Sangria / Retirada
  const [sangriaValor, setSangriaValor] = useState("");
  const [sangriaMotivo, setSangriaMotivo] = useState("");

  const alertasCozinha = insumos.filter((i) => i.estoqueAtual <= i.estoqueMinimo);
  const alertasLoja = produtos.filter((p) => p.estoqueAtual <= p.estoqueMinimo);
  const totalAlertas = alertasCozinha.length + alertasLoja.length;
  const insumoSelecionado = insumos.find((i) => i.id === insumoId);

  function selecionarParaReposicaoCozinha(item: InsumoRow) {
    setTipoSaida("COMPRA");
    setDestinoEstoque("COZINHA");
    setInsumoId(item.id);
    setQuantidade(String(item.sugestaoCompra || item.qtdValorPago || item.estoqueMinimo || ""));
    setValorPago(item.valorPago > 0 ? String(item.valorPago) : "");
    toast.info(`"${item.nome}" selecionado com sugestão de compra preenchida.`);
  }

  function selecionarParaReposicaoLoja(prod: ProdutoRow) {
    setTipoSaida("COMPRA");
    setDestinoEstoque("LOJA");
    setProdutoId(prod.id);
    setQuantidade(String(Math.max(1, prod.estoqueMinimo - prod.estoqueAtual)));
    setValorPago("");
    toast.info(`"${prod.nome}" selecionado para compra direta (Loja).`);
  }

  function handleSubmitCompra(e: React.FormEvent) {
    e.preventDefault();
    const nomeItem =
      destinoEstoque === "COZINHA"
        ? (insumos.find((i) => i.id === insumoId)?.nome ?? "item")
        : (produtos.find((p) => p.id === produtoId)?.nome ?? "produto");
    const unid =
      destinoEstoque === "COZINHA"
        ? (insumos.find((i) => i.id === insumoId)?.unidadeMedida ?? "UN")
        : "UN";
    const qtdNum = Number(quantidade);
    const valNum = Number(valorPago);

    startTransition(async () => {
      const res = await registrarCompraAction({
        destinoEstoque,
        insumoId: destinoEstoque === "COZINHA" ? insumoId : undefined,
        produtoId: destinoEstoque === "LOJA" ? produtoId : undefined,
        fornecedor,
        notaFiscal,
        quantidadeComprada: qtdNum,
        valorTotal: valNum,
        statusPagamento: statusPagamentoCompra,
        dataVencimentoIso:
          statusPagamentoCompra === "PENDENTE" && vencimentoCompra
            ? vencimentoCompra
            : undefined,
      });
      if (res.ok) {
        toast.success(
          statusPagamentoCompra === "PAGO"
            ? `Compra registrada. Entraram ${formatUnidade(qtdNum, unid)} de ${nomeItem} na ${destinoEstoque === "COZINHA" ? "Cozinha" : "Loja"} e saíram ${formatBRL(valNum)}.`
            : `Compra a prazo registrada. Entraram ${formatUnidade(qtdNum, unid)} de ${nomeItem} hoje; o pagamento de ${formatBRL(valNum)} ficou em "A pagar".`
        );
        setFornecedor("");
        setNotaFiscal("");
        setQuantidade("");
        setValorPago("");
        setVencimentoCompra("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleSubmitDespesa(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await registrarDespesaAction({
        descricao: despDescricao,
        categoria: despCategoria,
        valor: Number(despValor),
        formaPagamento:
          despStatus === "PAGO" && despSaiuCaixa ? "DINHEIRO" : despForma,
        saiuDoCaixa: despStatus === "PAGO" ? despSaiuCaixa : false,
        statusPagamento: despStatus,
        dataVencimentoIso:
          despStatus === "PENDENTE" && despVencimento
            ? despVencimento
            : undefined,
      });
      if (res.ok) {
        toast.success(
          despStatus === "PAGO"
            ? "Despesa paga registrada no financeiro!"
            : "Despesa a pagar registrada! Só entra nas Saídas quando der baixa."
        );
        setDespDescricao("");
        setDespValor("");
        setDespVencimento("");
        setDespSaiuCaixa(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleSubmitSangria(e: React.FormEvent) {
    e.preventDefault();
    if (!caixaAbertoHoje) {
      toast.error("Abra o caixa de hoje primeiro na aba Caixa para fazer sangria.");
      return;
    }
    startTransition(async () => {
      const res = await registrarMovimentoCaixaAction({
        caixaSessaoId: caixaAbertoHoje.id,
        tipo: "SANGRIA",
        valor: Number(sangriaValor),
        motivo: sangriaMotivo,
      });
      if (res.ok) {
        toast.success(
          "Sangria registrada! Abatida da gaveta sem contar como despesa no Dashboard."
        );
        setSangriaValor("");
        setSangriaMotivo("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleDarBaixaCompra(c: CompraRow) {
    startTransition(async () => {
      const res = await darBaixaCompraAction(c.id);
      if (res.ok) {
        toast.success(
          `Compra de ${c.itemNome} (${formatBRL(c.valorTotal)}) marcada como PAGA!`
        );
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleDarBaixaDespesa(d: DespesaRow) {
    startTransition(async () => {
      const res = await darBaixaDespesaAction(d.id, false);
      if (res.ok) {
        toast.success(`Despesa "${d.descricao}" marcada como PAGA!`);
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleEstornarCompra(c: CompraRow) {
    if (
      !confirm(
        `Estornar compra de ${c.itemNome} (${formatBRL(c.valorTotal)})?`
      )
    )
      return;
    startTransition(async () => {
      const res = await estornarCompraAction(c.id);
      if (res.ok) toast.success("Compra estornada e estoque revertido!");
      else toast.error(res.error);
    });
  }

  function handleExcluirDespesa(d: DespesaRow) {
    if (!confirm(`Excluir despesa "${d.descricao}" (${formatBRL(d.valor)})?`))
      return;
    startTransition(async () => {
      const res = await excluirDespesaAction(d.id);
      if (res.ok) toast.success("Despesa removida!");
      else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-6">
      {/* Destaque no Topo: Alertas de Estoque Baixo (sóbrio) */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              {totalAlertas > 0 ? (
                <>
                  <AlertTriangle className="h-4 w-4 text-[#B45309]" />
                  Alertas de Estoque Baixo (
                  {pluralize(totalAlertas, "item", "itens")})
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                  Estoques em Dia
                </>
              )}
            </CardTitle>
            {totalAlertas > 0 && (
              <Badge variant="warning">Reposição Recomendada</Badge>
            )}
          </div>
          <CardDescription>
            {totalAlertas > 0
              ? "Itens abaixo ou no limite do estoque mínimo. Clique em Repor para preencher a compra."
              : "Nenhuma matéria-prima ou produto da loja abaixo do estoque mínimo."}
          </CardDescription>
        </CardHeader>
        {totalAlertas > 0 && (
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 tabular-nums">
              {alertasCozinha.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#E4E4E7] bg-white p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary" className="text-[10px]">
                        Cozinha
                      </Badge>
                      <p className="truncate font-semibold text-[#18181B] text-sm">
                        {item.nome}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-[#B91C1C] font-medium">
                      Atual: {formatUnidade(item.estoqueAtual, item.unidadeMedida)}
                    </p>
                    <p className="text-[11px] text-[#63636B]">
                      Mínimo:{" "}
                      {formatUnidade(item.estoqueMinimo, item.unidadeMedida)}
                      {item.giroSemanal > 0 && (
                        <>
                          {" "}
                          · Giro sem.:{" "}
                          <span className="font-medium text-[#18181B]">
                            {formatUnidade(item.giroSemanal, item.unidadeMedida)}
                          </span>
                        </>
                      )}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[#5B21B6]">
                      Sugestão:{" "}
                      {formatUnidade(item.sugestaoCompra, item.unidadeMedida)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => selecionarParaReposicaoCozinha(item)}
                  >
                    Repor
                  </Button>
                </div>
              ))}
              {alertasLoja.map((prod) => (
                <div
                  key={prod.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#E4E4E7] bg-white p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px]">
                        Loja
                      </Badge>
                      <p className="truncate font-semibold text-[#18181B] text-sm">
                        {prod.nome}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-[#B91C1C] font-medium">
                      Atual: {prod.estoqueAtual} un
                    </p>
                    <p className="text-[11px] text-[#63636B]">
                      Mínimo: {prod.estoqueMinimo} un
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => selecionarParaReposicaoLoja(prod)}
                  >
                    Repor
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        )}
      </Card>

      {/* Formulário Unificado de Saídas (Compra / Despesa / Sangria) */}
      <Card>
        <CardHeader className="space-y-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="h-4 w-4 text-[#63636B]" />
              Registrar Saída (Compra, Despesa ou Sangria)
            </CardTitle>
            <CardDescription>
              Escolha o tipo de movimentação para manter financeiro e estoque
              sincronizados
            </CardDescription>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setTipoSaida("COMPRA")}
              className={`flex items-center gap-2.5 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                tipoSaida === "COMPRA"
                  ? "border-[#5B21B6] bg-[#F7F7F8] text-[#18181B]"
                  : "border-[#E4E4E7] bg-white text-[#63636B] hover:bg-[#F7F7F8]"
              }`}
            >
              <ShoppingBag className="h-4 w-4 shrink-0 text-[#5B21B6]" />
              <div>
                <p className="text-sm font-semibold text-[#18181B]">
                  Compra de Estoque
                </p>
                <p className="text-[11px] text-[#63636B]">
                  − Saída financeiro + Entrada estoque
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTipoSaida("DESPESA")}
              className={`flex items-center gap-2.5 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                tipoSaida === "DESPESA"
                  ? "border-[#5B21B6] bg-[#F7F7F8] text-[#18181B]"
                  : "border-[#E4E4E7] bg-white text-[#63636B] hover:bg-[#F7F7F8]"
              }`}
            >
              <Receipt className="h-4 w-4 shrink-0 text-[#63636B]" />
              <div>
                <p className="text-sm font-semibold text-[#18181B]">
                  Despesa Operacional
                </p>
                <p className="text-[11px] text-[#63636B]">
                  Gás, energia, motoboy (sem estoque)
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTipoSaida("SANGRIA")}
              className={`flex items-center gap-2.5 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                tipoSaida === "SANGRIA"
                  ? "border-[#5B21B6] bg-[#F7F7F8] text-[#18181B]"
                  : "border-[#E4E4E7] bg-white text-[#63636B] hover:bg-[#F7F7F8]"
              }`}
            >
              <ArrowDownCircle className="h-4 w-4 shrink-0 text-[#B45309]" />
              <div>
                <p className="text-sm font-semibold text-[#18181B]">
                  Sangria / Retirada
                </p>
                <p className="text-[11px] text-[#63636B]">
                  Tira da gaveta (não conta em Saídas)
                </p>
              </div>
            </button>
          </div>
        </CardHeader>

        <CardContent>
          {/* ABA 1: COMPRA DE INSUMO OU PRODUTO */}
          {tipoSaida === "COMPRA" && (
            <form onSubmit={handleSubmitCompra} className="space-y-4">
              {/* Destino + Status de Pagamento */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Destino do estoque:
                  </span>
                  <button
                    type="button"
                    onClick={() => setDestinoEstoque("COZINHA")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      destinoEstoque === "COZINHA"
                        ? "bg-purple-900 text-white"
                        : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Cozinha (Matéria-Prima)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestinoEstoque("LOJA")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      destinoEstoque === "LOJA"
                        ? "bg-purple-900 text-white"
                        : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Loja (Produto Pronto)
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Pagamento:
                  </span>
                  <button
                    type="button"
                    onClick={() => setStatusPagamentoCompra("PAGO")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      statusPagamentoCompra === "PAGO"
                        ? "bg-emerald-700 text-white"
                        : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Pago agora
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusPagamentoCompra("PENDENTE")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      statusPagamentoCompra === "PENDENTE"
                        ? "bg-amber-600 text-white"
                        : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    A pagar / Prazo
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-12 items-end">
                <div className="sm:col-span-3 space-y-1.5">
                  <Label>Fornecedor</Label>
                  <Input
                    value={fornecedor}
                    onChange={(e) => setFornecedor(e.target.value)}
                    placeholder="Ex: Amazônia Polpas"
                    required
                  />
                </div>

                {destinoEstoque === "COZINHA" ? (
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
                ) : (
                  <div className="sm:col-span-4 space-y-1.5">
                    <Label>Produto Pronto (Estoque Loja)</Label>
                    <Select
                      value={produtoId}
                      onChange={(e) => setProdutoId(e.target.value)}
                      required
                    >
                      {produtos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome} (atual: {p.estoqueAtual} un)
                        </option>
                      ))}
                    </Select>
                  </div>
                )}

                <div className="sm:col-span-2 space-y-1.5">
                  <Label>
                    Qtd (
                    {destinoEstoque === "COZINHA"
                      ? (insumoSelecionado?.unidadeMedida ?? "UN")
                      : "UN"}
                    )
                  </Label>
                  <Input
                    type="number"
                    step={destinoEstoque === "LOJA" ? "1" : "any"}
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                    placeholder={
                      destinoEstoque === "LOJA"
                        ? "10"
                        : insumoSelecionado?.unidadeMedida === "ML"
                          ? "10000"
                          : "1000"
                    }
                    required
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Valor Total (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={valorPago}
                    onChange={(e) => setValorPago(e.target.value)}
                    placeholder="155.00"
                    required
                  />
                </div>

                <div className="sm:col-span-12 pt-1">
                  <Button
                    type="submit"
                    className="w-full sm:w-auto min-h-[48px] px-6 text-base font-semibold"
                    disabled={isPending}
                  >
                    <Plus className="h-4 w-4" />
                    {isPending ? "Registrando..." : "Registrar compra"}
                  </Button>
                </div>

                {statusPagamentoCompra === "PENDENTE" && (
                  <div className="sm:col-span-12 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                    <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>
                      <strong>A prazo:</strong> entra no estoque hoje, mas só
                      abate das <strong>Saídas do Dashboard</strong> quando você
                      der baixa.
                    </span>
                    <div className="ml-auto flex items-center gap-2">
                      <Label className="text-xs font-semibold text-amber-950">
                        Vencimento:
                      </Label>
                      <Input
                        type="date"
                        value={vencimentoCompra}
                        onChange={(e) => setVencimentoCompra(e.target.value)}
                        className="h-8 w-36 bg-white text-xs"
                      />
                    </div>
                  </div>
                )}

                {destinoEstoque === "COZINHA" &&
                  insumoSelecionado?.unidadeMedida === "ML" && (
                    <div className="sm:col-span-12 flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs text-slate-500">
                        Atalhos rápidos:
                      </span>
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
              </div>
            </form>
          )}

          {/* ABA 2: DESPESA OPERACIONAL */}
          {tipoSaida === "DESPESA" && (
            <form onSubmit={handleSubmitDespesa} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-xs text-slate-600">
                  Despesa operacional gera <strong>apenas saída financeira</strong>,
                  sem alterar o estoque da Cozinha ou da Loja.
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Pagamento:
                  </span>
                  <button
                    type="button"
                    onClick={() => setDespStatus("PAGO")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      despStatus === "PAGO"
                        ? "bg-emerald-700 text-white"
                        : "bg-white text-slate-600 border border-slate-200"
                    }`}
                  >
                    Pago agora
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDespStatus("PENDENTE");
                      setDespSaiuCaixa(false);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      despStatus === "PENDENTE"
                        ? "bg-amber-600 text-white"
                        : "bg-white text-slate-600 border border-slate-200"
                    }`}
                  >
                    A pagar / Prazo
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-12 items-end">
                <div className="sm:col-span-4 space-y-1.5">
                  <Label>Descrição da Despesa</Label>
                  <Input
                    value={despDescricao}
                    onChange={(e) => setDespDescricao(e.target.value)}
                    placeholder="Ex: Botijão de gás, Motoboy extra, Energia"
                    required
                  />
                </div>
                <div className="sm:col-span-3 space-y-1.5">
                  <Label>Categoria</Label>
                  <Select
                    value={despCategoria}
                    onChange={(e) =>
                      setDespCategoria(e.target.value as typeof despCategoria)
                    }
                  >
                    {CATEGORIAS_DESPESA.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Valor (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={despValor}
                    onChange={(e) => setDespValor(e.target.value)}
                    placeholder="85.00"
                    required
                  />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Forma</Label>
                  <Select
                    value={despSaiuCaixa ? "DINHEIRO" : despForma}
                    onChange={(e) =>
                      setDespForma(e.target.value as typeof despForma)
                    }
                    disabled={despSaiuCaixa}
                  >
                    <option value="PIX">Pix</option>
                    <option value="DINHEIRO">Dinheiro</option>
                    <option value="DEBITO">Débito</option>
                    <option value="CREDITO">Crédito</option>
                    <option value="BOLETO">Boleto</option>
                  </Select>
                </div>
                <div className="sm:col-span-1">
                  <Button type="submit" className="w-full" disabled={isPending}>
                    <Plus className="h-4 w-4" />
                    {isPending ? "..." : "Salvar"}
                  </Button>
                </div>
              </div>

              {despStatus === "PAGO" ? (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={despSaiuCaixa}
                    onChange={(e) => setDespSaiuCaixa(e.target.checked)}
                    disabled={!caixaAbertoHoje}
                    className="h-4 w-4 rounded border-slate-300 accent-purple-800"
                  />
                  <span>
                    Paguei com dinheiro direto da gaveta do caixa de hoje
                    {!caixaAbertoHoje && (
                      <span className="text-slate-400">
                        {" "}
                        (abra o caixa na aba Caixa para habilitar)
                      </span>
                    )}
                  </span>
                </label>
              ) : (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                  <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    Esta despesa ficará como <strong>A pagar</strong> e só
                    entrará nas Saídas do Dashboard após a baixa.
                  </span>
                  <div className="ml-auto flex items-center gap-2">
                    <Label className="text-xs font-semibold text-amber-950">
                      Vencimento:
                    </Label>
                    <Input
                      type="date"
                      value={despVencimento}
                      onChange={(e) => setDespVencimento(e.target.value)}
                      className="h-8 w-36 bg-white text-xs"
                    />
                  </div>
                </div>
              )}
            </form>
          )}

          {/* ABA 3: SANGRIA / RETIRADA */}
          {tipoSaida === "SANGRIA" && (
            <form onSubmit={handleSubmitSangria} className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
                <strong>Atenção:</strong> A sangria abate o dinheiro da gaveta
                do caixa de hoje, mas <strong>não</strong> entra no card{" "}
                <strong>Saídas</strong> do Dashboard (pois não é despesa, apenas
                retirada/depósito).
              </div>

              {!caixaAbertoHoje ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                  <span>
                    O caixa de hoje ainda não está aberto. Abra o caixa primeiro
                    para registrar uma sangria.
                  </span>
                  <Link
                    href="/caixa"
                    className="inline-flex h-9 items-center rounded-lg bg-purple-900 px-4 text-xs font-bold text-white hover:bg-purple-950"
                  >
                    Ir para Caixa
                  </Link>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-3 space-y-1.5">
                    <Label>Valor da Sangria (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={sangriaValor}
                      onChange={(e) => setSangriaValor(e.target.value)}
                      placeholder="100.00"
                      required
                    />
                  </div>
                  <div className="sm:col-span-7 space-y-1.5">
                    <Label>Motivo da Retirada</Label>
                    <Input
                      value={sangriaMotivo}
                      onChange={(e) => setSangriaMotivo(e.target.value)}
                      placeholder="Ex: Depósito bancário, retirada sócio, cofre"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button
                      type="submit"
                      className="w-full bg-amber-600 hover:bg-amber-700"
                      disabled={isPending}
                    >
                      Registrar Sangria
                    </Button>
                  </div>
                </div>
              )}
            </form>
          )}
        </CardContent>
      </Card>

      {/* Histórico de Compras da Semana + Contas a Pagar */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Compras da Semana ({weekLabel}) e Pendências
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Item / Destino</TableHead>
                <TableHead>Fornecedor</TableHead>
                <TableHead>Quantidade</TableHead>
                <TableHead>Pagamento</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {compras.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-slate-400"
                  >
                    Nenhuma compra lançada nesta semana.
                  </TableCell>
                </TableRow>
              ) : (
                compras.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-xs text-slate-500">
                      {formatDateTimeBR(c.dataCompra)}
                    </TableCell>
                    <TableCell>
                      <p className="font-semibold text-slate-900">
                        {c.itemNome}
                      </p>
                      <span className="text-[11px] text-slate-400">
                        {c.destinoEstoque === "LOJA" ? "Loja" : "Cozinha"}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs">
                      {c.fornecedor} {c.notaFiscal ? `· ${c.notaFiscal}` : ""}
                    </TableCell>
                    <TableCell className="font-medium">
                      {formatUnidade(c.quantidadeComprada, c.unidadeMedida)}
                    </TableCell>
                    <TableCell>
                      {c.statusPagamento === "PENDENTE" ? (
                        <Badge variant="warning" className="text-[11px]">
                          A pagar
                          {c.dataVencimento
                            ? ` · venc. ${formatDateBR(c.dataVencimento)}`
                            : ""}
                        </Badge>
                      ) : (
                        <Badge variant="success" className="text-[11px]">
                          Pago
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-bold text-purple-900">
                      {formatBRL(c.valorTotal)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        {c.statusPagamento === "PENDENTE" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 text-xs"
                            onClick={() => handleDarBaixaCompra(c)}
                            disabled={isPending}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Pagar
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-rose-600 hover:text-rose-700"
                          onClick={() => handleEstornarCompra(c)}
                          disabled={isPending}
                          title="Estornar compra"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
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

      {/* Despesas Operacionais da Semana e Pendências */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Despesas Operacionais ({weekLabel}) e Pendências
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {despesas.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-8 text-center text-slate-400"
                  >
                    Nenhuma despesa operacional lançada nesta semana.
                  </TableCell>
                </TableRow>
              ) : (
                despesas.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="text-xs text-slate-500">
                      {formatDateTimeBR(d.dataDespesa)}
                    </TableCell>
                    <TableCell className="font-semibold text-slate-900">
                      {d.descricao}
                      {d.saiuDoCaixa && (
                        <span className="ml-2 text-[11px] font-normal text-amber-700">
                          (Gaveta)
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {CATEGORIA_LABEL[d.categoria] ?? d.categoria}
                    </TableCell>
                    <TableCell>
                      {d.statusPagamento === "PENDENTE" ? (
                        <Badge variant="warning" className="text-[11px]">
                          A pagar
                          {d.dataVencimento
                            ? ` · venc. ${formatDateBR(d.dataVencimento)}`
                            : ""}
                        </Badge>
                      ) : (
                        <Badge variant="success" className="text-[11px]">
                          Pago ({d.formaPagamento})
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-bold text-rose-700">
                      {formatBRL(d.valor)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        {d.statusPagamento === "PENDENTE" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 text-xs"
                            onClick={() => handleDarBaixaDespesa(d)}
                            disabled={isPending}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Pagar
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-rose-600 hover:text-rose-700"
                          onClick={() => handleExcluirDespesa(d)}
                          disabled={isPending || d.caixaFechado}
                          title={
                            d.caixaFechado
                              ? "Caixa já fechado"
                              : "Excluir despesa"
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
    </div>
  );
}
