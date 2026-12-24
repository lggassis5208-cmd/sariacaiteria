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
import { formatBRL, formatNumber } from "@/lib/formatters";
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
  "#6b21a8", // Copos - Roxo Açaí
  "#9333ea", // Potes - Roxo vibrante
  "#f43f5e", // Barcas - Rosa/Açaí fruto
  "#f59e0b", // Tigelas - Âmbar
  "#10b981", // Taças - Esmeralda
  "#64748b", // Adicionais - Slate
];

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
    <div className="grid gap-6 lg:grid-cols-2">
      {/* 1. Gráfico de Barras Empilhadas: Vendas por Canal (Balcão, iFood, Loja 99 1, Loja 99 2) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Vendas por Canal (Balcão · iFood · Loja 99 1 · Loja 99 2)
          </CardTitle>
          <CardDescription>
            Faturamento empilhado por canal de venda · {periodLabel}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={channelData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#e2e8f0"
                  vertical={false}
                />
                <XAxis
                  dataKey="bucket"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `R$${v}`}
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
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    fontSize: "12px",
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
                  fill="#6b21a8"
                  maxBarSize={42}
                />
                <Bar
                  dataKey="IFOOD"
                  stackId="canais"
                  fill="#dc2626"
                  maxBarSize={42}
                />
                <Bar
                  dataKey="LOJA_99_1"
                  stackId="canais"
                  fill="#eab308"
                  maxBarSize={42}
                />
                <Bar
                  dataKey="LOJA_99_2"
                  stackId="canais"
                  fill="#f97316"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* 2. Gráfico de Barras Comparativas: Compras (Custo) vs. Vendas (Faturamento) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Compras (Custo) vs. Vendas (Faturamento)
          </CardTitle>
          <CardDescription>
            Comparativo de entradas de caixa vs. desembolso de matéria-prima
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comprasVsVendasData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#e2e8f0"
                  vertical={false}
                />
                <XAxis
                  dataKey="bucket"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `R$${v}`}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatBRL(Number(value ?? 0)),
                    name === "vendas" ? "Vendas (Faturamento)" : "Compras (Custo)",
                  ]}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: "12px" }}
                  formatter={(v) =>
                    v === "vendas" ? "Vendas (Faturamento)" : "Compras (Custo)"
                  }
                />
                <Bar
                  dataKey="vendas"
                  fill="#6b21a8"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="compras"
                  fill="#ef4444"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* 3. Gráfico de Rosca: Mix de Produtos mais vendidos */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Mix de Produtos Mais Vendidos
          </CardTitle>
          <CardDescription>
            Distribuição por linha (Copos, Potes, Barcas, Tigelas, Taças)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {productMixData.length === 0 ? (
            <div className="flex h-[270px] items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
              Nenhuma venda registrada neste período para compor o mix.
            </div>
          ) : (
            <div className="grid items-center gap-4 sm:grid-cols-2">
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={productMixData}
                      dataKey="quantidade"
                      nameKey="categoria"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={88}
                      paddingAngle={3}
                    >
                      {productMixData.map((entry, idx) => (
                        <Cell
                          key={entry.categoria}
                          fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown, _name: unknown, item: { payload?: ProductMixPoint }) => [
                        `${value} un (${formatBRL(item?.payload?.receita ?? 0)})`,
                        item?.payload?.categoria ?? "",
                      ]}
                      contentStyle={{
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {productMixData.map((item, idx) => (
                  <div
                    key={item.categoria}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            DONUT_COLORS[idx % DONUT_COLORS.length],
                        }}
                      />
                      {item.categoria}
                    </span>
                    <span className="text-right">
                      <strong className="text-slate-900">
                        {item.quantidade} un
                      </strong>{" "}
                      <span className="text-slate-400">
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

      {/* 4. Card/Gráfico de Eficiência de Produção: Teórico vs. Real (Alerta se quebra > 5%) */}
      <Card
        className={
          alertaQuebraCritica
            ? "border-rose-300 bg-rose-50/30"
            : "border-emerald-200/80"
        }
      >
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                Eficiência de Produção (Teórico vs. Real)
              </CardTitle>
              <CardDescription>
                Monitoramento de quebra operacional (limite crítico: &gt; 5%)
              </CardDescription>
            </div>
            {alertaQuebraCritica ? (
              <Badge variant="destructive" className="gap-1 px-2.5 py-1">
                <AlertTriangle className="h-3.5 w-3.5" />
                Quebra &gt; 5% Detectada
              </Badge>
            ) : (
              <Badge variant="success" className="gap-1 px-2.5 py-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Dentro da Meta
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {alertaQuebraCritica && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-100/70 p-3 text-xs text-rose-900">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  Alerta de Quebra Acima de 5% no Período!
                </p>
                <p className="mt-0.5 text-rose-800">
                  Desvio médio atual:{" "}
                  <strong>{formatNumber(desvioMedioPercent, 2)}%</strong> ·{" "}
                  <strong>{opsComQuebraCritica}</strong> ordem(ns) com perda
                  superior a 5%. Revise porcionamento e calibração de balança na
                  Cozinha.
                </p>
              </div>
            </div>
          )}

          {productionData.length === 0 ? (
            <div className="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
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
                    stroke="#e2e8f0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="codigo"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      `${formatNumber(Number(value ?? 0), 1)} un`,
                      name === "teorico" ? "Rendimento Teórico" : "Produzido Real",
                    ]}
                    contentStyle={{
                      borderRadius: "10px",
                      border: "1px solid #e2e8f0",
                      fontSize: "12px",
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
                    fill="#94a3b8"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="real"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  >
                    {productionData.map((entry) => (
                      <Cell
                        key={entry.codigo}
                        fill={
                          entry.desvioPercent < -5
                            ? "#e11d48"
                            : entry.desvioPercent < 0
                              ? "#f59e0b"
                              : "#10b981"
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
