"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Factory,
  LayoutDashboard,
  Menu,
  Package,
  ShoppingBag,
  ShoppingCart,
  Wallet,
  X,
  AlertTriangle,
  Cherry,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/vendas", label: "Vendas", icon: ShoppingCart },
  { href: "/caixa", label: "Caixa", icon: Wallet },
  { href: "/compras", label: "Compras", icon: ShoppingBag },
  { href: "/estoque", label: "Estoque", icon: Package },
  { href: "/producao", label: "Produção", icon: Factory },
];

interface AppSidebarProps {
  alertasCozinha: number;
  alertasLoja: number;
}

export function AppSidebar({ alertasCozinha, alertasLoja }: AppSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200/90">
      {/* Brand */}
      <div className="flex h-16 items-center gap-3 px-5 border-b border-slate-100">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-900 text-white shadow-xs">
          <Cherry className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-base font-bold tracking-tight text-slate-900">
            Sari Açaí
          </p>
          <p className="truncate text-[11px] font-medium text-purple-700">
            Gestão da Loja
          </p>
        </div>
      </div>

      {/* Navigation — Exatamente 5 Abas Principais */}
      <nav className="flex-1 space-y-1.5 p-3 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          const badgeCount =
            item.href === "/compras"
              ? alertasCozinha
              : item.href === "/estoque"
                ? alertasCozinha + alertasLoja
                : 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-semibold transition-all",
                isActive
                  ? "bg-purple-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-purple-50 hover:text-purple-900"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0",
                    isActive ? "text-purple-200" : "text-slate-400"
                  )}
                />
                {item.label}
              </span>
              {badgeCount > 0 && (
                <span
                  className={cn(
                    "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold",
                    isActive
                      ? "bg-amber-400 text-purple-950"
                      : "bg-amber-100 text-amber-800"
                  )}
                  title="Itens abaixo do mínimo"
                >
                  {badgeCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer status */}
      <div className="p-3 border-t border-slate-100">
        {alertasCozinha + alertasLoja > 0 ? (
          <Link
            href="/compras"
            className="block rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 transition-colors hover:bg-amber-100/70"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Atenção no Estoque
            </div>
            <p className="mt-1 text-[11px] text-amber-800/90">
              {alertasCozinha} item(ns) na Cozinha e {alertasLoja} na Loja
              precisando de reposição.
            </p>
          </Link>
        ) : (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
            <p className="font-semibold">Estoques em dia</p>
            <p className="mt-0.5 text-[11px] text-emerald-700/90">
              Cozinha e Loja acima do mínimo.
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="fixed left-4 top-3.5 z-40 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-xs lg:hidden"
        aria-label="Abrir menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-slate-500 hover:bg-slate-100"
              aria-label="Fechar menu"
            >
              <X className="h-4 w-4" />
            </button>
            {navContent}
          </div>
        </div>
      )}

      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {navContent}
      </aside>
    </>
  );
}
