"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBRL, formatNumber } from "@/lib/formatters";

interface WeeklyComparisonPoint {
  semana: string;
  faturamento: number;
  compras: number;
  lucroBruto: number;
}

interface DesvioPoint {
  codigo: string;
  produto: string;
  desvioPercent: number;
}

export function RelatoriosCharts({
  weeklyData,
  desvioData,
}: {
  weeklyData: WeeklyComparisonPoint[];
  desvioData: DesvioPoint[];
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="h-[280px] w-full">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Últimas 4 Semanas Operacionais (Qui–Qua)
        </p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={weeklyData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="semana" tick={{ fontSize: 11, fill: "#64748b" }} />
            <YAxis
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickFormatter={(v) => `R$${v}`}
            />
            <Tooltip
              formatter={(value: unknown) => formatBRL(Number(value ?? 0))}
              contentStyle={{ borderRadius: "10px", fontSize: "12px" }}
            />
            <Legend wrapperStyle={{ fontSize: "12px" }} />
            <Bar
              dataKey="faturamento"
              name="Faturamento"
              fill="#6b21a8"
              radius={[4, 4, 0, 0]}
            />
            <Bar
              dataKey="compras"
              name="Compras Cozinha"
              fill="#cbd5e1"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="h-[280px] w-full">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Desvio de Rendimento por Ordem de Produção (%)
        </p>
        {desvioData.length === 0 ? (
          <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
            Sem Ordens de Produção registradas nesta semana.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="90%">
            <LineChart data={desvioData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="codigo" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748b" }}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                formatter={(value: unknown) => [
                  `${formatNumber(Number(value ?? 0), 2)}%`,
                  "Desvio",
                ]}
                contentStyle={{ borderRadius: "10px", fontSize: "12px" }}
              />
              <ReferenceLine y={0} stroke="#10b981" strokeDasharray="4 4" />
              <ReferenceLine y={-5} stroke="#f43f5e" strokeDasharray="4 4" />
              <Line
                type="monotone"
                dataKey="desvioPercent"
                name="Desvio (%)"
                stroke="#7e22ce"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#581c87" }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
