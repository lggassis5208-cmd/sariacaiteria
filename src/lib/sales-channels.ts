export type CanalVenda = "BALCAO" | "IFOOD" | "LOJA_99_1" | "LOJA_99_2";

export interface CanalConfig {
  value: CanalVenda;
  label: string;
  shortLabel: string;
  defaultTax: number;
  hexColor: string;
  badgeClass: string;
  cardClass: string;
  activeBtnClass: string;
}

export const CANAIS_VENDA: CanalConfig[] = [
  {
    value: "BALCAO",
    label: "Balcão",
    shortLabel: "Balcão",
    defaultTax: 0,
    hexColor: "#6b21a8", // Roxo Açaí
    badgeClass: "bg-purple-100 text-purple-900 border-purple-200",
    cardClass: "border-purple-200/90 bg-purple-50/40",
    activeBtnClass: "border-purple-900 bg-purple-900 text-white",
  },
  {
    value: "IFOOD",
    label: "iFood",
    shortLabel: "iFood",
    defaultTax: 12,
    hexColor: "#dc2626", // Vermelho
    badgeClass: "bg-red-100 text-red-800 border-red-200",
    cardClass: "border-red-200/90 bg-red-50/40",
    activeBtnClass: "border-red-600 bg-red-600 text-white",
  },
  {
    value: "LOJA_99_1",
    label: "Loja 99 1",
    shortLabel: "99 · Conta 1",
    defaultTax: 10,
    hexColor: "#eab308", // Amarelo Ouro
    badgeClass: "bg-yellow-100 text-yellow-900 border-yellow-300",
    cardClass: "border-yellow-300/90 bg-yellow-50/50",
    activeBtnClass: "border-yellow-500 bg-yellow-500 text-slate-950",
  },
  {
    value: "LOJA_99_2",
    label: "Loja 99 2",
    shortLabel: "99 · Conta 2",
    defaultTax: 10,
    hexColor: "#f97316", // Laranja
    badgeClass: "bg-orange-100 text-orange-900 border-orange-200",
    cardClass: "border-orange-200/90 bg-orange-50/50",
    activeBtnClass: "border-orange-500 bg-orange-500 text-white",
  },
];

export function getCanalConfig(canal: string): CanalConfig {
  return (
    CANAIS_VENDA.find((c) => c.value === canal) ?? CANAIS_VENDA[0]
  );
}
