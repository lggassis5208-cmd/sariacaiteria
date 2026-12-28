"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { OperationalWeekPicker } from "./operational-week-picker";

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/": {
    title: "Dashboard",
    subtitle: "Visão geral de vendas, canais, compras e rendimento da produção",
  },
  "/vendas": {
    title: "Vendas",
    subtitle: "PDV rápido de balcão e fechamento das contas de delivery (iFood e 99)",
  },
  "/caixa": {
    title: "Caixa",
    subtitle: "Abertura com troco, sangria, suprimento, despesas e fechamento diário e semanal",
  },
  "/compras": {
    title: "Compras",
    subtitle: "Alertas de reposição e entrada de matéria-prima na Cozinha",
  },
  "/estoque": {
    title: "Estoque",
    subtitle: "Matéria-Prima (Cozinha) e Produtos Prontos (Loja)",
  },
  "/producao": {
    title: "Produção",
    subtitle: "Registro do que foi preparado com cálculo de rendimento",
  },
  "/relatorios": {
    title: "Relatórios",
    subtitle: "Exportação de fechamentos por período",
  },
};

export function AppTopbar() {
  const pathname = usePathname();
  const meta = PAGE_TITLES[pathname] ?? PAGE_TITLES["/"];

  return (
    <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 py-2.5 pl-16 backdrop-blur-md lg:px-8">
      <div>
        <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
          {meta.title}
        </h1>
        <p className="hidden text-xs text-slate-500 sm:block">{meta.subtitle}</p>
      </div>

      <Suspense
        fallback={
          <div className="h-10 w-56 animate-pulse rounded-xl bg-purple-100/60" />
        }
      >
        <OperationalWeekPicker />
      </Suspense>
    </header>
  );
}
