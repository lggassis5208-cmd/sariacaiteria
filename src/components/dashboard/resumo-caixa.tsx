import {
  ArrowDownRight,
  DollarSign,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatBRL, formatNumber, pluralize } from "@/lib/formatters";
import { subMoney } from "@/lib/money";
import { AlertasReposicaoBar } from "@/components/dashboard/alertas-reposicao-bar";

export function ResumoCaixa({
  entradas,
  bruto,
  taxas,
  saidas,
  aPagar = 0,
  cmv = 0,
  totalPedidos = 0,
  ticketMedio = 0,
  periodo,
  faltaCozinha,
  faltaLoja,
}: {
  entradas: number;
  bruto: number;
  taxas: number;
  saidas: number;
  aPagar?: number;
  cmv?: number;
  totalPedidos?: number;
  ticketMedio?: number;
  periodo: string;
  faltaCozinha: string[];
  faltaLoja: string[];
}) {
  const saldo = subMoney(entradas, saidas);
  const positivo = saldo >= 0;

  const margemBruta = subMoney(entradas, cmv);
  const margemPercent = entradas > 0 ? (margemBruta / entradas) * 100 : 0;

  return (
    <section aria-label={`Resumo do caixa, ${periodo}`} className="space-y-3">
      {/* 4 Cards KPI: todos brancos e iguais, sem círculos atrás dos ícones */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. Quanto entrou (Líquido) */}
        <div className="rounded-lg border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-center justify-between text-sm font-medium text-[#63636B]">
            <span>Quanto entrou</span>
            <DollarSign className="h-4 w-4 text-[#63636B]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-[#18181B] tabular-nums">
            {formatBRL(entradas)}
          </p>
          <p className="mt-2 text-xs text-[#63636B] tabular-nums">
            Total vendido: <span className="font-medium text-[#18181B]">{formatBRL(bruto)}</span>{" "}
            • Taxas:{" "}
            <span className={taxas > 0 ? "font-medium text-[#B91C1C]" : "font-medium text-[#18181B]"}>
              {taxas > 0 ? `-${formatBRL(taxas)}` : formatBRL(0)}
            </span>
          </p>
        </div>

        {/* 2. Margem Bruta (percentual calculado junto da Margem Bruta; "Custo do que vendeu" e "Média por venda") */}
        <div className="rounded-lg border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-center justify-between text-sm font-medium text-[#63636B]">
            <span>Margem Bruta</span>
            <TrendingUp className="h-4 w-4 text-[#63636B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 tabular-nums">
            <p className="text-2xl font-semibold tracking-tight text-[#18181B]">
              {formatBRL(margemBruta)}
            </p>
            <span className="text-xs font-medium text-[#15803D]">
              {formatNumber(margemPercent, 1)}% de margem
            </span>
          </div>
          <p className="mt-2 text-xs text-[#63636B] tabular-nums">
            Custo do que vendeu:{" "}
            <span className="font-medium text-[#18181B]">{formatBRL(cmv)}</span>{" "}
            · {pluralize(totalPedidos, "venda", "vendas")} (Média por venda{" "}
            {formatBRL(ticketMedio)})
          </p>
        </div>

        {/* 3. Quanto saiu */}
        <div className="rounded-lg border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-center justify-between text-sm font-medium text-[#63636B]">
            <span>Quanto saiu</span>
            <ArrowDownRight className="h-4 w-4 text-[#63636B]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-[#18181B] tabular-nums">
            {formatBRL(saidas)}
          </p>
          <p className="mt-2 text-xs text-[#63636B] tabular-nums">
            Compras e despesas pagas
            {aPagar > 0 && (
              <span className="font-medium text-[#B45309]">
                {" "}
                • A pagar: {formatBRL(aPagar)}
              </span>
            )}
          </p>
        </div>

        {/* 4. Saldo do período — fundo branco igual; só o número fica vermelho quando negativo */}
        <div className="rounded-lg border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-center justify-between text-sm font-medium text-[#63636B]">
            <span>Saldo do período</span>
            <Wallet className="h-4 w-4 text-[#63636B]" />
          </div>
          <p
            className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${
              positivo ? "text-[#15803D]" : "text-[#B91C1C]"
            }`}
          >
            {positivo ? "+" : "−"} {formatBRL(Math.abs(saldo))}
          </p>
          <p className="mt-2 text-xs text-[#63636B]">
            Fluxo de caixa (inclui compras estocadas)
          </p>
        </div>
      </div>

      {/* Alerta de reposição: faixa fina branca, borda cinza, só ícone colorido */}
      <AlertasReposicaoBar
        faltaCozinha={faltaCozinha}
        faltaLoja={faltaLoja}
      />
    </section>
  );
}
