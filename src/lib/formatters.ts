export function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function formatNumber(value: number, maxFractionDigits = 2): string {
  return new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

export function formatUnidade(quantidade: number, unidade: string): string {
  if (unidade === "ML" && Math.abs(quantidade) >= 1000) {
    return `${formatNumber(quantidade / 1000, 2)} L (${formatNumber(quantidade, 0)} ml)`;
  }
  if (unidade === "G" && Math.abs(quantidade) >= 1000) {
    return `${formatNumber(quantidade / 1000, 2)} kg (${formatNumber(quantidade, 0)} g)`;
  }
  const unitLabel = unidade.toLowerCase();
  return `${formatNumber(quantidade, unidade === "UN" ? 0 : 1)} ${unitLabel}`;
}

export function formatDateBR(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatDateTimeBR(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}
