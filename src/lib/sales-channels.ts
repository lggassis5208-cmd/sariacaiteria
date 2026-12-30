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
    hexColor: "#5B21B6",
    badgeClass: "border-[#E4E4E7] bg-white text-[#18181B]",
    cardClass: "border-[#E4E4E7] bg-white",
    activeBtnClass: "border-[#5B21B6] bg-[#5B21B6] text-white",
  },
  {
    value: "IFOOD",
    label: "iFood",
    shortLabel: "iFood",
    defaultTax: 12,
    hexColor: "#9F1239",
    badgeClass: "border-[#E4E4E7] bg-white text-[#18181B]",
    cardClass: "border-[#E4E4E7] bg-white",
    activeBtnClass: "border-[#5B21B6] bg-[#5B21B6] text-white",
  },
  {
    value: "LOJA_99_1",
    label: "Loja 99 1",
    shortLabel: "99 · Conta 1",
    defaultTax: 10,
    hexColor: "#A16207",
    badgeClass: "border-[#E4E4E7] bg-white text-[#18181B]",
    cardClass: "border-[#E4E4E7] bg-white",
    activeBtnClass: "border-[#5B21B6] bg-[#5B21B6] text-white",
  },
  {
    value: "LOJA_99_2",
    label: "Loja 99 2",
    shortLabel: "99 · Conta 2",
    defaultTax: 10,
    hexColor: "#0F766E",
    badgeClass: "border-[#E4E4E7] bg-white text-[#18181B]",
    cardClass: "border-[#E4E4E7] bg-white",
    activeBtnClass: "border-[#5B21B6] bg-[#5B21B6] text-white",
  },
];

export function getCanalConfig(canal: string): CanalConfig {
  return CANAIS_VENDA.find((c) => c.value === canal) ?? CANAIS_VENDA[0];
}
