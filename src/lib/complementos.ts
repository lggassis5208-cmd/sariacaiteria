import { roundMoney } from "./money";

/**
 * Valor cobrado por cada complemento de UMA unidade, na ordem recebida.
 * Os grátis cobrem primeiro os mais caros não premium.
 */
export function cobrarComplementos(
  itens: Array<{ precoExtra: number; premium: boolean }>,
  gratis: number
): number[] {
  const livres = new Set(
    itens
      .map((c, i) => ({ ...c, i }))
      .filter((c) => !c.premium)
      .sort((a, b) => b.precoExtra - a.precoExtra)
      .slice(0, Math.max(0, gratis))
      .map((c) => c.i)
  );
  return itens.map((c, i) => (livres.has(i) ? 0 : roundMoney(c.precoExtra)));
}
