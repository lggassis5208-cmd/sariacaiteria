"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Factory,
  FileBarChart2,
  LayoutDashboard,
  Menu,
  Package,
  ShoppingBag,
  ShoppingCart,
  Wallet,
  X,
  Cherry,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/vendas", label: "Vendas / PDV", icon: ShoppingCart },
  { href: "/caixa", label: "Caixa", icon: Wallet },
  { href: "/compras", label: "Compras", icon: ShoppingBag },
  { href: "/estoque", label: "Estoque", icon: Package },
  { href: "/producao", label: "Produção", icon: Factory },
  { href: "/relatorios", label: "Relatórios", icon: FileBarChart2 },
];

interface AppSidebarProps {
  alertasCozinha: number;
  alertasLoja: number;
}

export function AppSidebar({ alertasCozinha, alertasLoja }: AppSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const totalEstoqueAlertas = alertasCozinha + alertasLoja;

  const navContent = (
    <div className="flex h-full flex-col bg-[#24123D] text-white">
      {/* Brand */}
      <div className="flex h-16 items-center gap-3 px-5 border-b border-white/10">
        <Cherry className="h-5 w-5 text-white/90 shrink-0" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-white">
            Sari Açaí
          </p>
          <p className="truncate text-[11px] font-normal text-white/60">
            Gestão & PDV
          </p>
        </div>
      </div>

      {/* Navegação: item ativo com fundo levemente mais claro e barra lateral 3px */}
      <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          // Mantém contador apenas em Estoque (removido de Compras)
          const badgeCount = item.href === "/estoque" ? totalEstoqueAlertas : 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "relative flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-white/10 text-white font-semibold border-l-[3px] border-l-[#A78BFA] rounded-l-none pl-[9px]"
                  : "text-white/75 hover:bg-white/[0.06] hover:text-white"
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    isActive ? "text-white" : "text-white/60"
                  )}
                />
                {item.label}
              </span>
              {badgeCount > 0 && (
                <span
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-white/15 px-1.5 text-[11px] font-medium text-white tabular-nums"
                  title="Itens abaixo do mínimo"
                >
                  {badgeCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Rodapé limpo sem corte de texto */}
      <div className="border-t border-white/10 px-4 py-3.5 shrink-0">
        <p className="text-xs font-medium text-white/90 leading-snug">
          Sari Açaí
        </p>
        <p className="mt-0.5 text-[11px] text-white/60 leading-snug">
          Ciclo operacional Qui–Qua
        </p>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="fixed left-4 top-3.5 z-40 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#18181B] lg:hidden"
        aria-label="Abrir menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-60 max-w-[80vw]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1 text-white/70 hover:bg-white/10"
              aria-label="Fechar menu"
            >
              <X className="h-4 w-4" />
            </button>
            {navContent}
          </div>
        </div>
      )}

      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-60">
        {navContent}
      </aside>
    </>
  );
}
