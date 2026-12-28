import Link from "next/link";
import { AlertTriangle, Plus, ShoppingBag } from "lucide-react";
import { formatBRL } from "@/lib/formatters";

export function ResumoCaixa({
  entradas,
  saidas,
  periodo,
  faltaCozinha,
  faltaLoja,
}: {
  entradas: number;
  saidas: number;
  periodo: string;
  faltaCozinha: string[];
  faltaLoja: string[];
}) {
  const saldo = Math.round((entradas - saidas) * 100) / 100;
  const positivo = saldo >= 0;
  const alertas = [
    { local: "Cozinha", itens: faltaCozinha, href: "/compras" },
    { local: "Loja", itens: faltaLoja, href: "/estoque?aba=loja" },
  ].filter((a) => a.itens.length > 0);

  return (
    <section aria-label={`Resumo do caixa, ${periodo}`} className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <Link
          href="/vendas"
          className="inline-flex h-12 items-center gap-2 rounded-xl bg-purple-900 px-5 text-sm font-bold text-white hover:bg-purple-950"
        >
          <Plus className="h-5 w-5" />
          Nova venda
        </Link>
        <Link
          href="/compras"
          className="inline-flex h-12 items-center gap-2 rounded-xl border-2 border-purple-900 bg-white px-5 text-sm font-bold text-purple-900 hover:bg-purple-50"
        >
          <ShoppingBag className="h-5 w-5" />
          Registrar compra
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-semibold text-slate-700">Entradas</p>
          <p className="mt-1 text-3xl font-extrabold text-emerald-700">
            {formatBRL(entradas)}
          </p>
          <p className="text-xs text-slate-600">Vendas, já sem as taxas dos apps</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-semibold text-slate-700">Saídas</p>
          <p className="mt-1 text-3xl font-extrabold text-rose-700">
            {formatBRL(saidas)}
          </p>
          <p className="text-xs text-slate-600">Compras + despesas (sem sangrias)</p>
        </div>
        <div
          className={`rounded-xl border-2 p-5 ${
            positivo ? "border-emerald-600 bg-emerald-50" : "border-rose-600 bg-rose-50"
          }`}
        >
          <p className="text-sm font-semibold text-slate-800">Saldo do período</p>
          <p
            className={`mt-1 text-3xl font-extrabold ${
              positivo ? "text-emerald-800" : "text-rose-800"
            }`}
          >
            {positivo ? "+" : "−"} {formatBRL(Math.abs(saldo))}
          </p>
          <p className="text-xs text-slate-700">
            {positivo ? "Entrou mais do que saiu" : "Saiu mais do que entrou"}
          </p>
        </div>
      </div>

      {alertas.map((a) => (
        <Link
          key={a.local}
          href={a.href}
          className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 hover:bg-amber-100"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Repor na {a.local}:</strong> {a.itens.join(", ")}
          </span>
        </Link>
      ))}
    </section>
  );
}
