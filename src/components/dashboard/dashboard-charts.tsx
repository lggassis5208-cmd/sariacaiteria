"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatBRL, formatNumber, pluralize } from "@/lib/formatters";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export interface ChannelSalesPoint {
  bucket: string;
  BALCAO: number;
  IFOOD: number;
  LOJA_99_1: number;
  LOJA_99_2: number;
}

export interface ComprasVsVendasPoint {
  bucket: string;
  vendas: number;
  compras: number;
}

export interface ProductMixPoint {
  categoria: string;
  quantidade: number;
  receita: number;
}

export interface ProductionEfficiencyPoint {
  codigo: string;
  produto: string;
  teorico: number;
  real: number;
  desvioPercent: number;
}

const DONUT_COLORS = [
  "#5B21B6",
  "#9F1239",
  "#A16207",
  "#0F766E",
  "#15803D",
  "#71717A",
];

function formatBRLAxis(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(value);
}

export function DashboardAnalyticsGrid({
  periodLabel,
  channelData,
  comprasVsVendasData,
  productMixData,
  productionData,
  desvioMedioPercent,
  opsComQuebraCritica,
}: {
  periodLabel: string;
  channelData: ChannelSalesPoint[];
  comprasVsVendasData: ComprasVsVendasPoint[];
  productMixData: ProductMixPoint[];
  productionData: ProductionEfficiencyPoint[];
  desvioMedioPercent: number;
  opsComQuebraCritica: number;
}) {
  const alertaQuebraCritica =
    desvioMedioPercent < -5 || opsComQuebraCritica > 0;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* 1. Vendas por Canal */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold">
            Vendas por Canal
          </CardTitle>
          <CardDescription>
            Faturamento empilhado por canal · {periodLabel}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={channelData}
                margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#E4E4E7"
                  vertical={false}
                />
                <XAxis
                  dataKey="bucket"
                  tick={{ fontSize: 11, fill: "#63636B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#63636B" }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickFormatter={(v) => formatBRLAxis(Number(v))}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatBRL(Number(value ?? 0)),
                    name === "BALCAO"
                      ? "Balcão"
                      : name === "IFOOD"
                        ? "iFood"
                        : name === "LOJA_99_1"
                          ? "Loja 99 1"
                          : "Loja 99 2",
                  ]}
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #E4E4E7",
                    fontSize: "12px",
                    boxShadow: "none",
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: "12px" }}
                  formatter={(v) =>
                    v === "BALCAO"
                      ? "Balcão"
                      : v === "IFOOD"
                        ? "iFood"
                        : v === "LOJA_99_1"
                          ? "Loja 99 1"
                          : "Loja 99 2"
                  }
                />
                <Bar
                  dataKey="BALCAO"
                  stackId="canais"
                  fill="#5B21B6"
                  maxBarSize={36}
                />
                <Bar
                  dataKey="IFOOD"
                  stackId="canais"
                  fill="#9F1239"
                  maxBarSize={36}
                />
                <Bar
                  dataKey="LOJA_99_1"
                  stackId="canais"
                  fill="#A16207"
                  maxBarSize={36}
                />
                <Bar
                  dataKey="LOJA_99_2"
                  stackId="canais"
                  fill="#0F766E"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* 2. Compras vs. Vendas (Compras #A1A1AA, Vendas #5B21B6) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold">
            Compras vs. Vendas (Líquido)
          </CardTitle>
          <CardDescription>
            Vendas líquidas comparadas às compras pagas no período
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comprasVsVendasData}
                margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#E4E4E7"
                  vertical={false}
                />
                <XAxis
                  dataKey="bucket"
                  tick={{ fontSize: 11, fill: "#63636B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#63636B" }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickFormatter={(v) => formatBRLAxis(Number(v))}
                />
                <Tooltip
                  formatter={(
                    value: unknown,
                    name: unknown,
                    item: { payload?: ComprasVsVendasPoint }
                  ) => {
                    const num = Number(value ?? 0);
                    if (name === "vendas") {
                      return [formatBRL(num), "Vendas (Líquido)"];
                    }
                    const vendasDia = item?.payload?.vendas ?? 0;
                    const pctLabel =
                      vendasDia > 0
                        ? ` (${formatNumber((num / vendasDia) * 100, 1)}% das vendas)`
                        : num > 0
                          ? " (sem vendas no dia)"
                          : "";
                    return [`${formatBRL(num)}${pctLabel}`, "Compras"];
                  }}
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #E4E4E7",
                    fontSize: "12px",
                    boxShadow: "none",
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: "12px" }}
                  formatter={(v) =>
                    v === "vendas" ? "Vendas (Líquido)" : "Compras"
                  }
                />
                <Bar
                  dataKey="vendas"
                  fill="#5B21B6"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={26}
                />
                <Bar
                  dataKey="compras"
                  fill="#A1A1AA"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={26}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* 3. Mix de Produtos */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold">
            Mix de Produtos Mais Vendidos
          </CardTitle>
          <CardDescription>
            Distribuição por linha (Copos, Potes, Barcas, Tigelas, Taças)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {productMixData.length === 0 ? (
            <div className="flex h-[250px] items-center justify-center rounded-lg border border-dashed border-[#E4E4E7] text-xs text-[#63636B]">
              Nenhuma venda registrada neste período para compor o mix.
            </div>
          ) : (
            <div className="grid items-center gap-4 sm:grid-cols-2">
              <div className="h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={productMixData}
                      dataKey="quantidade"
                      nameKey="categoria"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={84}
                      paddingAngle={2}
                    >
                      {productMixData.map((entry, idx) => (
                        <Cell
                          key={entry.categoria}
                          fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(
                        value: unknown,
                        _name: unknown,
                        item: { payload?: ProductMixPoint }
                      ) => [
                        `${value} un (${formatBRL(item?.payload?.receita ?? 0)})`,
                        item?.payload?.categoria ?? "",
                      ]}
                      contentStyle={{
                        borderRadius: "8px",
                        border: "1px solid #E4E4E7",
                        fontSize: "12px",
                        boxShadow: "none",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 tabular-nums">
                {productMixData.map((item, idx) => (
                  <div
                    key={item.categoria}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 font-medium text-[#18181B]">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            DONUT_COLORS[idx % DONUT_COLORS.length],
                        }}
                      />
                      {item.categoria}
                    </span>
                    <span className="text-right">
                      <span className="font-semibold text-[#18181B]">
                        {item.quantidade} un
                      </span>{" "}
                      <span className="text-[#63636B]">
                        ({formatBRL(item.receita)})
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. Eficiência de Produção */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-semibold">
                Eficiência de Produção (Teórico vs. Real)
              </CardTitle>
              <CardDescription>
                Monitoramento de quebra operacional (limite crítico: &gt; 5%)
              </CardDescription>
            </div>
            {alertaQuebraCritica ? (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="h-3.5 w-3.5" />
                Quebra &gt; 5%
              </Badge>
            ) : (
              <Badge variant="success" className="gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Dentro da Meta
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {alertaQuebraCritica && (
            <div className="flex items-start gap-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] p-3 text-xs text-[#63636B]">
              <AlertTriangle className="h-4 w-4 text-[#B91C1C] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#18181B]">
                  Quebra acima de 5% no período
                </p>
                <p className="mt-0.5 tabular-nums">
                  Desvio médio:{" "}
                  <span className="font-semibold text-[#B91C1C]">
                    {formatNumber(desvioMedioPercent, 2)}%
                  </span>{" "}
                  · {pluralize(opsComQuebraCritica, "ordem", "ordens")} com
                  perda superior a 5%.
                </p>
              </div>
            </div>
          )}

          {productionData.length === 0 ? (
            <div className="flex h-[200px] items-center justify-center rounded-lg border border-dashed border-[#E4E4E7] text-xs text-[#63636B]">
              Nenhuma Ordem de Produção concluída neste período.
            </div>
          ) : (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={productionData}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E4E4E7"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="codigo"
                    tick={{ fontSize: 11, fill: "#63636B" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#63636B" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      `${formatNumber(Number(value ?? 0), 1)} un`,
                      name === "teorico"
                        ? "Rendimento Teórico"
                        : "Produzido Real",
                    ]}
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #E4E4E7",
                      fontSize: "12px",
                      boxShadow: "none",
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: "12px" }}
                    formatter={(v) =>
                      v === "teorico" ? "Rendimento Teórico" : "Produzido Real"
                    }
                  />
                  <Bar
                    dataKey="teorico"
                    fill="#A1A1AA"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={26}
                  />
                  <Bar dataKey="real" radius={[4, 4, 0, 0]} maxBarSize={26}>
                    {productionData.map((entry) => (
                      <Cell
                        key={entry.codigo}
                        fill={
                          entry.desvioPercent < -5
                            ? "#B91C1C"
                            : entry.desvioPercent < 0
                              ? "#B45309"
                              : "#15803D"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
