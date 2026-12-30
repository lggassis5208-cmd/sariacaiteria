"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Bell, ShoppingCart } from "lucide-react";
import { OperationalWeekPicker } from "./operational-week-picker";

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/": {
    title: "Dashboard",
    subtitle: "Resumo financeiro, canais de venda, estoque e produção",
  },
  "/vendas": {
    title: "Vendas & PDV",
    subtitle: "Frente de caixa e fechamento das contas iFood e 99",
  },
  "/caixa": {
    title: "Caixa Diário",
    subtitle: "Abertura com troco, sangria, suprimento, despesas e fechamento",
  },
  "/compras": {
    title: "Compras & Saídas",
    subtitle: "Reposição de estoque, compras, despesas e sangrias",
  },
  "/estoque": {
    title: "Estoque",
    subtitle: "Matéria-Prima (Cozinha), Produtos Prontos (Loja) e Complementos",
  },
  "/producao": {
    title: "Produção",
    subtitle: "Transformação Cozinha → Loja com controle de rendimento",
  },
  "/relatorios": {
    title: "Relatórios",
    subtitle: "Exportação de fechamentos por período",
  },
};

export function AppTopbar({ totalAlertas = 0 }: { totalAlertas?: number }) {
  const pathname = usePathname();
  const meta = PAGE_TITLES[pathname] ?? PAGE_TITLES["/"];
  const isDashboard = pathname === "/";

  return (
    <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] bg-white px-4 py-2.5 pl-16 lg:px-8">
      <div>
        <h1 className="text-base font-semibold tracking-tight text-[#18181B]">
          {meta.title}
        </h1>
        <p className="hidden text-xs text-[#63636B] sm:block">{meta.subtitle}</p>
      </div>

      <div className="flex items-center gap-2">
        {!isDashboard && (
          <Suspense
            fallback={
              <div className="h-9 w-56 animate-pulse rounded-lg bg-[#F7F7F8]" />
            }
          >
            <OperationalWeekPicker />
          </Suspense>
        )}

        <Link
          href="/compras"
          title={
            totalAlertas > 0
              ? `${totalAlertas} alerta(s) de reposição de estoque`
              : "Estoques em dia"
          }
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#63636B] transition-colors hover:bg-[#F7F7F8] hover:text-[#18181B]"
        >
          <Bell className="h-4 w-4" />
          {totalAlertas > 0 && (
            <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B45309] px-1 text-[10px] font-semibold text-white tabular-nums">
              {totalAlertas}
            </span>
          )}
        </Link>

        {!isDashboard && (
          <Link
            href="/vendas"
            title="Ir para Vendas / PDV"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#63636B] transition-colors hover:bg-[#F7F7F8] hover:text-[#18181B]"
          >
            <ShoppingCart className="h-4 w-4" />
          </Link>
        )}
      </div>
    </header>
  );
}
