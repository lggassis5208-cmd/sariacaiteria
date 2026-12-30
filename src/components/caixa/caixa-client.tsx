"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  CheckCircle2,
  Lock,
  Plus,
  Receipt,
  Trash2,
  Unlock,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  abrirCaixaAction,
  excluirDespesaAction,
  fecharCaixaAction,
  registrarDespesaAction,
  registrarMovimentoCaixaAction,
} from "@/actions/caixa.actions";
import { CATEGORIAS_DESPESA } from "@/lib/caixa.service";
import { subMoney } from "@/lib/money";
import { formatBRL, formatDateTimeBR } from "@/lib/formatters";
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

export interface CaixaSessaoView {
  id: string;
  dataReferencia: string;
  operadorAbertura: string;
  operadorFechamento: string | null;
  status: string;
  valorAbertura: number;
  valorEsperadoDinheiro: number | null;
  valorContadoDinheiro: number | null;
  diferencaDinheiro: number | null;
  abertoEm: string;
  fechadoEm: string | null;
  movimentos: Array<{
    id: string;
    tipo: string;
    valor: number;
    motivo: string;
    criadoEm: string;
  }>;
}

export interface DespesaView {
  id: string;
  descricao: string;
  categoria: string;
  valor: number;
  formaPagamento: string;
  saiuDoCaixa: boolean;
  caixaFechado: boolean;
  dataDespesa: string;
}

export interface ConferenciaMeios {
  dinheiroBalcao: number;
  pixBalcao: number;
  debitoBalcao: number;
  creditoBalcao: number;
  ifoodBruto: number;
  ifoodLiquido: number;
  loja991Bruto: number;
  loja991Liquido: number;
  loja992Bruto: number;
  loja992Liquido: number;
}

export function CaixaClient({
  diaIso,
  weekLabel,
  caixaDia,
  esperadoGavetaDia,
  suprimentosDia,
  sangriasDia,
  despesasGavetaDia,
  conferenciaDia,
  conferenciaSemana,
  caixasSemana,
  despesasSemana,
  totalDespesasSemana,
}: {
  diaIso: string;
  weekLabel: string;
  caixaDia: CaixaSessaoView | null;
  esperadoGavetaDia: number;
  suprimentosDia: number;
  sangriasDia: number;
  despesasGavetaDia: number;
  conferenciaDia: ConferenciaMeios;
  conferenciaSemana: ConferenciaMeios;
  caixasSemana: CaixaSessaoView[];
  despesasSemana: DespesaView[];
  totalDespesasSemana: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [aba, setAba] = useState<"dia" | "semana">("dia");

  // Abrir caixa
  const [operadorAbertura, setOperadorAbertura] = useState("");
  const [valorAbertura, setValorAbertura] = useState("100.00");

  // Movimento (Sangria / Suprimento)
  const [movTipo, setMovTipo] = useState<"SANGRIA" | "SUPRIMENTO">("SANGRIA");
  const [movValor, setMovValor] = useState("");
  const [movMotivo, setMovMotivo] = useState("");

  // Nova Despesa
  const [despDesc, setDespDesc] = useState("");
  const [despCat, setDespCat] = useState("OUTROS");
  const [despValor, setDespValor] = useState("");
  const [despForma, setDespForma] = useState("PIX");
  const [despGaveta, setDespGaveta] = useState(false);

  // Modal de confirmação explicativa para estornar despesa
  const [despEstornoAlvo, setDespEstornoAlvo] = useState<DespesaView | null>(
    null
  );

  // Fechar caixa
  const [operadorFechamento, setOperadorFechamento] = useState("");
  const [valorContado, setValorContado] = useState("");
  const [obsFechamento, setObsFechamento] = useState("");

  const diferencaPreview =
    valorContado !== ""
      ? subMoney(Number(valorContado || 0), esperadoGavetaDia)
      : null;

  function handleChangeDia(novoDia: string) {
    if (!novoDia) return;
    router.push(`/caixa?dia=${novoDia}`);
  }

  function handleAbrirCaixa(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await abrirCaixaAction({
        dataReferencia: diaIso,
        operadorAbertura,
        valorAbertura: Number(valorAbertura || 0),
      });
      if (res.ok) {
        toast.success("Caixa aberto! Bom expediente.");
        setOperadorAbertura("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleMovimento(e: React.FormEvent) {
    e.preventDefault();
    if (!caixaDia) return;
    startTransition(async () => {
      const res = await registrarMovimentoCaixaAction({
        caixaSessaoId: caixaDia.id,
        tipo: movTipo,
        valor: Number(movValor),
        motivo: movMotivo,
      });
      if (res.ok) {
        const val = Number(movValor || 0);
        toast.success(
          movTipo === "SANGRIA"
            ? `Retirada de ${formatBRL(val)} registrada. Saiu da gaveta (não conta como despesa).`
            : `Troco de ${formatBRL(val)} adicionado na gaveta.`
        );
        setMovValor("");
        setMovMotivo("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleDespesa(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await registrarDespesaAction({
        descricao: despDesc,
        categoria: despCat as
          | "ALUGUEL"
          | "ENERGIA_AGUA"
          | "EQUIPE"
          | "MOTOBOY"
          | "MANUTENCAO"
          | "OUTROS",
        valor: Number(despValor),
        formaPagamento: (despGaveta ? "DINHEIRO" : despForma) as
          | "DINHEIRO"
          | "PIX"
          | "CREDITO"
          | "DEBITO"
          | "BOLETO",
        saiuDoCaixa: despGaveta,
        dataDespesaIso: diaIso,
      });
      if (res.ok) {
        const val = Number(despValor || 0);
        toast.success(
          despGaveta
            ? `Despesa "${despDesc}" (${formatBRL(val)}) lançada e descontada da gaveta.`
            : `Despesa "${despDesc}" (${formatBRL(val)}) registrada nas Saídas.`
        );
        setDespDesc("");
        setDespValor("");
        setDespGaveta(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleFecharCaixa(e: React.FormEvent) {
    e.preventDefault();
    if (!caixaDia) return;
    startTransition(async () => {
      const res = await fecharCaixaAction({
        caixaSessaoId: caixaDia.id,
        operadorFechamento,
        valorContadoDinheiro: Number(valorContado || 0),
        observacoes: obsFechamento,
      });
      if (res.ok) {
        toast.success(
          `Caixa fechado! Contado: ${formatBRL(Number(valorContado || 0))} | Esperado: ${formatBRL(esperadoGavetaDia)}.`
        );
        setValorContado("");
        setObsFechamento("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function confirmarEstornoDespesa() {
    if (!despEstornoAlvo) return;
    const alvo = despEstornoAlvo;
    startTransition(async () => {
      const res = await excluirDespesaAction(alvo.id);
      if (res.ok) {
        toast.success(
          `Despesa "${alvo.descricao}" estornada. O valor saiu das Saídas${alvo.saiuDoCaixa ? " e voltou para a gaveta" : ""}.`
        );
        setDespEstornoAlvo(null);
      } else {
        toast.error(res.error);
      }
    });
  }

  const renderConferenciaCard = (titulo: string, c: ConferenciaMeios) => (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold">{titulo}</CardTitle>
        <CardDescription>
          Apenas vendas concluídas (estornos não entram). Pix, cartão e apps conferidos fora da gaveta.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
            <p className="text-xs font-medium text-[#63636B]">
              Dinheiro (Gaveta)
            </p>
            <p className="mt-1 text-xl font-semibold text-[#15803D]">
              {formatBRL(c.dinheiroBalcao)}
            </p>
          </div>
          <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
            <p className="text-xs font-medium text-[#63636B]">
              Pix + Cartões (Balcão)
            </p>
            <p className="mt-1 text-xl font-semibold text-[#18181B]">
              {formatBRL(c.pixBalcao + c.debitoBalcao + c.creditoBalcao)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#63636B]">
              Pix {formatBRL(c.pixBalcao)} · Déb {formatBRL(c.debitoBalcao)} · Créd{" "}
              {formatBRL(c.creditoBalcao)}
            </p>
          </div>
          <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#63636B]">
              <span className="h-2 w-2 rounded-full bg-[#9F1239]" />
              iFood (Líquido)
            </p>
            <p className="mt-1 text-xl font-semibold text-[#18181B]">
              {formatBRL(c.ifoodLiquido)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#63636B]">
              Bruto: {formatBRL(c.ifoodBruto)}
            </p>
          </div>
          <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#63636B]">
              <span className="h-2 w-2 rounded-full bg-[#A16207]" />
              99Food · 2 Contas (Líq.)
            </p>
            <p className="mt-1 text-xl font-semibold text-[#18181B]">
              {formatBRL(c.loja991Liquido + c.loja992Liquido)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#63636B]">
              Conta 1: {formatBRL(c.loja991Liquido)} · Conta 2:{" "}
              {formatBRL(c.loja992Liquido)}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      {/* Abas: Caixa do Dia vs. Semana (Qui–Qua) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button
            type="button"
            size="lg"
            variant={aba === "dia" ? "default" : "outline"}
            onClick={() => setAba("dia")}
          >
            <Wallet className="h-4 w-4" />
            Caixa do Dia
          </Button>
          <Button
            type="button"
            size="lg"
            variant={aba === "semana" ? "default" : "outline"}
            onClick={() => setAba("semana")}
          >
            <Calendar className="h-4 w-4" />
            Resumo da Semana ({weekLabel})
          </Button>
        </div>

        {aba === "dia" && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
            <Label className="text-xs text-slate-500">Dia:</Label>
            <Input
              type="date"
              value={diaIso}
              onChange={(e) => handleChangeDia(e.target.value)}
              className="h-8 w-36 border-0 p-0 text-xs font-bold shadow-none focus-visible:ring-0"
            />
          </div>
        )}
      </div>

      {aba === "dia" ? (
        <div className="space-y-6">
          {/* Status / Abertura do Caixa do Dia */}
          {!caixaDia ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <Unlock className="h-4 w-4 text-[#5B21B6]" />
                  Abrir Caixa do Dia ({diaIso})
                </CardTitle>
                <CardDescription>
                  Informe o fundo de troco em dinheiro na gaveta (1 caixa por dia, sem troca de turno).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleAbrirCaixa}
                  className="grid gap-4 sm:grid-cols-3 items-end"
                >
                  <div className="space-y-1.5">
                    <Label>Quem está abrindo</Label>
                    <Input
                      value={operadorAbertura}
                      onChange={(e) => setOperadorAbertura(e.target.value)}
                      placeholder="Ex: Lucas"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Troco Inicial na Gaveta (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={valorAbertura}
                      onChange={(e) => setValorAbertura(e.target.value)}
                      required
                    />
                  </div>
                  <Button
                    type="submit"
                    size="lg"
                    className="min-h-[48px] text-base font-semibold"
                    disabled={isPending}
                  >
                    <Unlock className="h-4 w-4" />
                    {isPending ? "Abrindo..." : "Abrir caixa"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Painel da Gaveta em Dinheiro (sóbrio) */}
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base font-semibold">
                      {caixaDia.status === "ABERTO" ? (
                        <Unlock className="h-4 w-4 text-[#15803D]" />
                      ) : (
                        <Lock className="h-4 w-4 text-[#63636B]" />
                      )}
                      Gaveta em dinheiro — {caixaDia.dataReferencia}
                    </CardTitle>
                    <CardDescription className="text-sm">
                      Aberto por {caixaDia.operadorAbertura} às{" "}
                      {formatDateTimeBR(caixaDia.abertoEm)}
                    </CardDescription>
                  </div>
                  <Badge
                    variant={
                      caixaDia.status === "ABERTO" ? "success" : "secondary"
                    }
                    className="px-3 py-1 text-xs"
                  >
                    {caixaDia.status === "ABERTO" ? "Caixa aberto" : "Caixa fechado"}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 tabular-nums">
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                      <p className="text-xs text-[#63636B]">Troco inicial</p>
                      <p className="mt-1 text-base font-semibold text-[#18181B]">
                        {formatBRL(caixaDia.valorAbertura)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                      <p className="text-xs text-[#63636B]">
                        + Vendas em dinheiro
                      </p>
                      <p className="mt-1 text-base font-semibold text-[#15803D]">
                        {formatBRL(conferenciaDia.dinheiroBalcao)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                      <p className="text-xs text-[#63636B]">
                        + Troco colocado
                      </p>
                      <p className="mt-1 text-base font-semibold text-[#15803D]">
                        {formatBRL(suprimentosDia)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                      <p className="text-xs text-[#63636B]">
                        − Retiradas (Sangria)
                      </p>
                      <p className="mt-1 text-base font-semibold text-[#B45309]">
                        {formatBRL(sangriasDia)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                      <p className="text-xs text-[#63636B]">
                        − Despesas da gaveta
                      </p>
                      <p className="mt-1 text-base font-semibold text-[#B91C1C]">
                        {formatBRL(despesasGavetaDia)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#5B21B6] bg-[#F7F7F8] p-3.5">
                      <p className="text-xs font-medium text-[#63636B]">
                        Esperado na gaveta
                      </p>
                      <p className="mt-1 text-lg font-semibold text-[#18181B]">
                        {formatBRL(esperadoGavetaDia)}
                      </p>
                    </div>
                  </div>

                  {caixaDia.status === "FECHADO" && (
                    <div className="grid gap-3 sm:grid-cols-3 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-4 tabular-nums">
                      <div>
                        <p className="text-xs text-[#63636B]">Esperado</p>
                        <p className="text-xl font-semibold text-[#18181B]">
                          {formatBRL(caixaDia.valorEsperadoDinheiro ?? 0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#63636B]">Contado</p>
                        <p className="text-xl font-semibold text-[#18181B]">
                          {formatBRL(caixaDia.valorContadoDinheiro ?? 0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#63636B]">Diferença</p>
                        <p
                          className={`text-xl font-semibold ${
                            (caixaDia.diferencaDinheiro ?? 0) < 0
                              ? "text-[#B91C1C]"
                              : (caixaDia.diferencaDinheiro ?? 0) > 0
                                ? "text-[#B45309]"
                                : "text-[#15803D]"
                          }`}
                        >
                          {(caixaDia.diferencaDinheiro ?? 0) > 0 ? "+" : ""}
                          {formatBRL(caixaDia.diferencaDinheiro ?? 0)}
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Ações do Caixa Aberto: Retirar/Colocar dinheiro (secundário) + Fechar caixa (AÇÃO PRINCIPAL ROXA) */}
              {caixaDia.status === "ABERTO" && (
                <div className="grid gap-5 lg:grid-cols-2">
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base font-semibold">
                        Retirar dinheiro ou colocar troco
                      </CardTitle>
                      <CardDescription className="text-sm">
                        Retirada (sangria) tira dinheiro para o cofre/banco sem contar como despesa. Colocar troco (suprimento) reforça a gaveta.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <form onSubmit={handleMovimento} className="space-y-3.5">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setMovTipo("SANGRIA")}
                            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border text-sm font-medium cursor-pointer ${
                              movTipo === "SANGRIA"
                                ? "border-[#5B21B6] bg-[#F7F7F8] text-[#18181B] font-semibold ring-1 ring-[#5B21B6]"
                                : "border-[#E4E4E7] bg-white text-[#63636B]"
                            }`}
                          >
                            <ArrowDownCircle className="h-4 w-4 text-[#B45309]" />
                            Retirar (Sangria)
                          </button>
                          <button
                            type="button"
                            onClick={() => setMovTipo("SUPRIMENTO")}
                            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border text-sm font-medium cursor-pointer ${
                              movTipo === "SUPRIMENTO"
                                ? "border-[#5B21B6] bg-[#F7F7F8] text-[#18181B] font-semibold ring-1 ring-[#5B21B6]"
                                : "border-[#E4E4E7] bg-white text-[#63636B]"
                            }`}
                          >
                            <ArrowUpCircle className="h-4 w-4 text-[#15803D]" />
                            Colocar troco
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label className="text-sm">Valor (R$)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={movValor}
                              onChange={(e) => setMovValor(e.target.value)}
                              placeholder="50.00"
                              className="h-11 text-sm"
                              required
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-sm">Motivo</Label>
                            <Input
                              value={movMotivo}
                              onChange={(e) => setMovMotivo(e.target.value)}
                              placeholder="Ex: Guardar no cofre / Troco"
                              className="h-11 text-sm"
                              required
                            />
                          </div>
                        </div>

                        <Button
                          type="submit"
                          variant="outline"
                          className="w-full min-h-[44px] text-sm font-semibold"
                          disabled={isPending}
                        >
                          {movTipo === "SANGRIA"
                            ? "Registrar retirada da gaveta"
                            : "Registrar troco na gaveta"}
                        </Button>
                      </form>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="flex items-center gap-2 text-base font-semibold">
                        <Lock className="h-4 w-4 text-[#5B21B6]" />
                        Fechar caixa do dia
                      </CardTitle>
                      <CardDescription className="text-sm">
                        Conte o dinheiro físico da gaveta e compare com o esperado ({formatBRL(esperadoGavetaDia)}).
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <form onSubmit={handleFecharCaixa} className="space-y-3.5">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label className="text-sm">Quem está fechando</Label>
                            <Input
                              value={operadorFechamento}
                              onChange={(e) =>
                                setOperadorFechamento(e.target.value)
                              }
                              placeholder="Ex: Lucas"
                              required
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label>Dinheiro Contado na Gaveta (R$)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              value={valorContado}
                              onChange={(e) => setValorContado(e.target.value)}
                              placeholder="0.00"
                              required
                            />
                          </div>
                        </div>

                        {diferencaPreview !== null && (
                          <div
                            className={`rounded-xl p-3 text-xs font-bold ${
                              diferencaPreview < 0
                                ? "bg-rose-50 text-rose-800 border border-rose-200"
                                : diferencaPreview > 0
                                  ? "bg-amber-50 text-amber-900 border border-amber-200"
                                  : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            }`}
                          >
                            {diferencaPreview === 0
                              ? "Caixa bateu exatamente com o esperado!"
                              : diferencaPreview > 0
                                ? `Sobra de ${formatBRL(diferencaPreview)} na gaveta`
                                : `Falta de ${formatBRL(Math.abs(diferencaPreview))} na gaveta`}
                          </div>
                        )}

                        <Input
                          value={obsFechamento}
                          onChange={(e) => setObsFechamento(e.target.value)}
                          placeholder="Observação (opcional)"
                        />

                        <Button
                          type="submit"
                          className="w-full h-10 font-bold"
                          disabled={isPending}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {isPending ? "Fechando..." : "Confirmar Fechamento"}
                        </Button>
                      </form>
                    </CardContent>
                  </Card>
                </div>
              )}
            </>
          )}

          {/* Nova Despesa (pode ser paga da gaveta ou por fora) */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Receipt className="h-4 w-4 text-purple-700" />
                Lançar Despesa da Loja
              </CardTitle>
              <CardDescription>
                Aluguel, luz, motoboy, equipe, gelo, limpeza. Entra nas Saídas do Dashboard; se marcar &quot;Paguei com dinheiro da gaveta&quot;, também abate do caixa aberto.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleDespesa}
                className="grid gap-3 sm:grid-cols-12 items-end"
              >
                <div className="sm:col-span-4 space-y-1.5">
                  <Label>Descrição</Label>
                  <Input
                    value={despDesc}
                    onChange={(e) => setDespDesc(e.target.value)}
                    placeholder="Ex: Motoboy, Gelo, Energia"
                    required
                  />
                </div>
                <div className="sm:col-span-3 space-y-1.5">
                  <Label>Categoria</Label>
                  <Select
                    value={despCat}
                    onChange={(e) => setDespCat(e.target.value)}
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
                    min="0.01"
                    value={despValor}
                    onChange={(e) => setDespValor(e.target.value)}
                    placeholder="45.00"
                    required
                  />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Pagamento</Label>
                  <Select
                    value={despGaveta ? "DINHEIRO" : despForma}
                    onChange={(e) => setDespForma(e.target.value)}
                    disabled={despGaveta}
                  >
                    <option value="PIX">PIX</option>
                    <option value="DINHEIRO">Dinheiro</option>
                    <option value="DEBITO">Débito</option>
                    <option value="CREDITO">Crédito</option>
                    <option value="BOLETO">Boleto</option>
                  </Select>
                </div>
                <div className="sm:col-span-1">
                  <Button type="submit" className="w-full" disabled={isPending}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>

                <div className="sm:col-span-12">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-purple-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={despGaveta}
                      onChange={(e) => setDespGaveta(e.target.checked)}
                      disabled={!caixaDia || caixaDia.status !== "ABERTO"}
                      className="h-4 w-4 accent-purple-800 rounded"
                    />
                    Paguei com dinheiro da gaveta (abate do caixa aberto de{" "}
                    {diaIso})
                  </label>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Conferência separada do Dia */}
          {renderConferenciaCard(
            `Conferência do Dia (${diaIso}) — Dinheiro × Pix × Cartão × Apps`,
            conferenciaDia
          )}
        </div>
      ) : (
        /* Visão Semanal (Quinta a Quarta) */
        <div className="space-y-6">
          {renderConferenciaCard(
            `Conferência da Semana (${weekLabel})`,
            conferenciaSemana
          )}

          {/* Fechamentos diários da semana */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Caixas Diários da Semana ({weekLabel})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dia</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Troco Inicial</TableHead>
                    <TableHead className="text-right">Esperado</TableHead>
                    <TableHead className="text-right">Contado</TableHead>
                    <TableHead className="text-right">Diferença</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {caixasSemana.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-8 text-center text-slate-400"
                      >
                        Nenhum caixa aberto nesta semana.
                      </TableCell>
                    </TableRow>
                  ) : (
                    caixasSemana.map((cx) => (
                      <TableRow key={cx.id}>
                        <TableCell className="font-semibold text-slate-900">
                          {cx.dataReferencia}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              cx.status === "ABERTO" ? "success" : "secondary"
                            }
                          >
                            {cx.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {formatBRL(cx.valorAbertura)}
                        </TableCell>
                        <TableCell className="text-right">
                          {cx.valorEsperadoDinheiro !== null
                            ? formatBRL(cx.valorEsperadoDinheiro)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {cx.valorContadoDinheiro !== null
                            ? formatBRL(cx.valorContadoDinheiro)
                            : "—"}
                        </TableCell>
                        <TableCell
                          className={`text-right font-bold ${
                            (cx.diferencaDinheiro ?? 0) < 0
                              ? "text-rose-600"
                              : (cx.diferencaDinheiro ?? 0) > 0
                                ? "text-amber-600"
                                : "text-emerald-700"
                          }`}
                        >
                          {cx.diferencaDinheiro !== null
                            ? `${cx.diferencaDinheiro > 0 ? "+" : ""}${formatBRL(cx.diferencaDinheiro)}`
                            : "—"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Despesas da Semana */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Despesas da Semana ({weekLabel})
                </CardTitle>
                <CardDescription>
                  Total de despesas lançadas (sangrias não entram aqui)
                </CardDescription>
              </div>
              <Badge variant="destructive" className="text-xs px-3 py-1">
                Total: {formatBRL(totalDespesasSemana)}
              </Badge>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Descrição / Categoria</TableHead>
                    <TableHead>Origem</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {despesasSemana.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="py-8 text-center text-slate-400"
                      >
                        Nenhuma despesa registrada nesta semana.
                      </TableCell>
                    </TableRow>
                  ) : (
                    despesasSemana.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="text-xs text-slate-500">
                          {formatDateTimeBR(d.dataDespesa)}
                        </TableCell>
                        <TableCell>
                          <p className="font-semibold text-slate-900">
                            {d.descricao}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {d.categoria} · {d.formaPagamento}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={d.saiuDoCaixa ? "warning" : "secondary"}
                          >
                            {d.saiuDoCaixa ? "Gaveta" : "Fora da Gaveta"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-bold text-rose-700">
                          {formatBRL(d.valor)}
                        </TableCell>
                        <TableCell className="text-right">
                          {!d.caixaFechado && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="min-h-[40px] text-[#B91C1C]"
                              onClick={() => setDespEstornoAlvo(d)}
                              disabled={isPending}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Estornar
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal explicativo de estorno de despesa */}
      {despEstornoAlvo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setDespEstornoAlvo(null)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-[#E4E4E7] bg-white p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-semibold text-[#18181B]">
                Estornar despesa &quot;{despEstornoAlvo.descricao}&quot;?
              </h3>
              <p className="mt-1 text-sm text-[#63636B]">
                Valor de {formatBRL(despEstornoAlvo.valor)}. Ao confirmar:
              </p>
            </div>
            <ul className="space-y-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-3.5 text-sm text-[#18181B] list-disc list-inside">
              <li>O valor sai das Saídas do Dashboard e do Caixa.</li>
              {despEstornoAlvo.saiuDoCaixa && (
                <li>O dinheiro volta para o valor esperado na gaveta.</li>
              )}
              <li>O registro fica guardado como estornado no histórico.</li>
            </ul>
            <div className="flex gap-2.5">
              <Button
                type="button"
                variant="outline"
                className="flex-1 min-h-[44px]"
                onClick={() => setDespEstornoAlvo(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="flex-1 min-h-[44px]"
                disabled={isPending}
                onClick={confirmarEstornoDespesa}
              >
                {isPending ? "Estornando..." : "Sim, estornar despesa"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
