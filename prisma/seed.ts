import { PrismaClient } from "@prisma/client";
import { getOperationalWeekRange } from "../src/lib/operational-week";
import { calcularDesvioOrdemProducao } from "../src/lib/production-math";

const prisma = new PrismaClient();

const TAXA_QUEBRA_PADRAO = 5; // 5% padrão na base (configurável por produto)

interface InsumoSeed {
  key: string;
  nome: string;
  categoria: "ACAI_BASE" | "ACOMPANHAMENTO" | "EMBALAGEM" | "OUTROS";
  unidadeMedida: "ML" | "G" | "UN";
  estoqueAtual: number;
  estoqueMinimo: number;
  valorPago: number;
  qtdValorPago: number;
}

interface FichaSeed {
  insumoKey: string;
  quantidadeConsumida: number;
  taxaPerdaPercent?: number;
  insumoPrincipal?: boolean;
}

interface ProdutoSeed {
  key: string;
  nome: string;
  categoria: string;
  volumeMl?: number;
  precoVenda: number;
  estoqueAtual: number;
  estoqueMinimo: number;
  ficha: FichaSeed[];
}

const INSUMOS_SEED: InsumoSeed[] = [
  // === BASES (ml) ===
  {
    key: "acai_tradicional",
    nome: "Açaí Tradicional (Cx 10L)",
    categoria: "ACAI_BASE",
    unidadeMedida: "ML",
    estoqueAtual: 60000,
    estoqueMinimo: 20000,
    valorPago: 155.0,
    qtdValorPago: 10000,
  },
  {
    key: "acai_premium",
    nome: "Açaí Premium (Cx 10L)",
    categoria: "ACAI_BASE",
    unidadeMedida: "ML",
    estoqueAtual: 30000,
    estoqueMinimo: 10000,
    valorPago: 195.0,
    qtdValorPago: 10000,
  },
  {
    key: "creme_cupuacu",
    nome: "Creme de Cupuaçu",
    categoria: "ACAI_BASE",
    unidadeMedida: "ML",
    estoqueAtual: 15000,
    estoqueMinimo: 5000,
    valorPago: 160.0,
    qtdValorPago: 10000,
  },
  {
    key: "leite_integral",
    nome: "Leite Integral",
    categoria: "ACAI_BASE",
    unidadeMedida: "ML",
    estoqueAtual: 12000,
    estoqueMinimo: 4000,
    valorPago: 5.5,
    qtdValorPago: 1000,
  },
  {
    key: "base_milkshake",
    nome: "Base Sorvete Milkshake",
    categoria: "ACAI_BASE",
    unidadeMedida: "ML",
    estoqueAtual: 10000,
    estoqueMinimo: 3000,
    valorPago: 95.0,
    qtdValorPago: 5000,
  },

  // === ACOMPANHAMENTOS E EXTRAS (g / ml) ===
  { key: "banana", nome: "Banana", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 8000, estoqueMinimo: 2500, valorPago: 8.5, qtdValorPago: 1000 },
  { key: "granola", nome: "Granola", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 5000, estoqueMinimo: 1500, valorPago: 24.0, qtdValorPago: 1000 },
  { key: "pacoca", nome: "Paçoca", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 4000, estoqueMinimo: 1000, valorPago: 22.0, qtdValorPago: 1000 },
  { key: "leite_condensado", nome: "Leite Condensado", categoria: "ACOMPANHAMENTO", unidadeMedida: "ML", estoqueAtual: 6000, estoqueMinimo: 2000, valorPago: 19.0, qtdValorPago: 1000 },
  { key: "leite_em_po", nome: "Leite em Pó", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 6000, estoqueMinimo: 2000, valorPago: 46.0, qtdValorPago: 1000 },
  { key: "amendoim", nome: "Amendoim Granulado", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 3000, estoqueMinimo: 1000, valorPago: 25.0, qtdValorPago: 1000 },
  { key: "whey", nome: "Whey Protein", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 2700, estoqueMinimo: 900, valorPago: 120.0, qtdValorPago: 900 },
  { key: "nutella", nome: "Nutella", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 3000, estoqueMinimo: 1000, valorPago: 115.0, qtdValorPago: 1000 },
  { key: "ovomaltine", nome: "Ovomaltine", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 2500, estoqueMinimo: 750, valorPago: 42.0, qtdValorPago: 750 },
  { key: "confete", nome: "Confete", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 2500, estoqueMinimo: 800, valorPago: 34.0, qtdValorPago: 1000 },
  { key: "chocopower", nome: "ChocoPower", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 2500, estoqueMinimo: 800, valorPago: 38.0, qtdValorPago: 1000 },
  { key: "chantilly", nome: "Chantilly", categoria: "ACOMPANHAMENTO", unidadeMedida: "ML", estoqueAtual: 3000, estoqueMinimo: 1000, valorPago: 24.0, qtdValorPago: 1000 },
  { key: "chocolate_gotas", nome: "Chocolate em Gotas", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 2500, estoqueMinimo: 800, valorPago: 48.0, qtdValorPago: 1000 },
  { key: "bis", nome: "Bis", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 1800, estoqueMinimo: 500, valorPago: 45.0, qtdValorPago: 1000 },
  { key: "palitinho_choc", nome: "Palitinho de Chocolate", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 1500, estoqueMinimo: 500, valorPago: 36.0, qtdValorPago: 1000 },
  { key: "brigadeiro", nome: "Brigadeiro", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 3000, estoqueMinimo: 1000, valorPago: 32.0, qtdValorPago: 1000 },
  { key: "granulado_colorido", nome: "Granulado Colorido", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 2000, estoqueMinimo: 500, valorPago: 22.0, qtdValorPago: 1000 },
  { key: "oreo", nome: "Oreo", categoria: "ACOMPANHAMENTO", unidadeMedida: "G", estoqueAtual: 1800, estoqueMinimo: 600, valorPago: 44.0, qtdValorPago: 1000 },

  // === EMBALAGENS (un) ===
  { key: "emb_pote_240", nome: "Pote 240ml", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 250, estoqueMinimo: 80, valorPago: 38.0, qtdValorPago: 100 },
  { key: "emb_pote_360", nome: "Pote 360ml", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 250, estoqueMinimo: 80, valorPago: 46.0, qtdValorPago: 100 },
  { key: "emb_pote_480", nome: "Pote 480ml", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 200, estoqueMinimo: 80, valorPago: 56.0, qtdValorPago: 100 },
  { key: "emb_copo_300", nome: "Copo 300ml", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 300, estoqueMinimo: 100, valorPago: 45.0, qtdValorPago: 100 },
  { key: "emb_copo_500", nome: "Copo 500ml", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 85, estoqueMinimo: 100, valorPago: 62.0, qtdValorPago: 100 },
  { key: "emb_garrafinha_300", nome: "Garrafinha 300ml", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 120, estoqueMinimo: 40, valorPago: 85.0, qtdValorPago: 100 },
  { key: "emb_garrafinha_500", nome: "Garrafinha 500ml", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 120, estoqueMinimo: 40, valorPago: 105.0, qtdValorPago: 100 },
  { key: "emb_barca_300", nome: "Barca 300ml", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 80, estoqueMinimo: 30, valorPago: 65.0, qtdValorPago: 50 },
  { key: "emb_barca_600", nome: "Barca 600ml", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 70, estoqueMinimo: 25, valorPago: 85.0, qtdValorPago: 50 },
  { key: "emb_barca_1l", nome: "Barca 1L", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 45, estoqueMinimo: 20, valorPago: 52.5, qtdValorPago: 25 },
  { key: "emb_caixa_1_5l", nome: "Caixa 1,5L", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 40, estoqueMinimo: 15, valorPago: 48.0, qtdValorPago: 20 },
  { key: "emb_caixa_2l", nome: "Caixa 2L", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 35, estoqueMinimo: 15, valorPago: 56.0, qtdValorPago: 20 },
  { key: "emb_caixa_5l", nome: "Caixa 5L", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 20, estoqueMinimo: 8, valorPago: 64.0, qtdValorPago: 10 },
  { key: "emb_caixa_10l", nome: "Caixa 10L", categoria: "EMBALAGEM", unidadeMedida: "UN", estoqueAtual: 12, estoqueMinimo: 5, valorPago: 85.0, qtdValorPago: 10 },
];

const PRODUTOS_SEED: ProdutoSeed[] = [
  // === CLÁSSICOS (Açaí Tradicional + banana, granola, paçoca, leite condensado, leite em pó) ===
  {
    key: "sari_pequeno_240",
    nome: "Sari Pequeno 240ml",
    categoria: "POTE",
    volumeMl: 240,
    precoVenda: 12.0,
    estoqueAtual: 28,
    estoqueMinimo: 12,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 240, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "banana", quantidadeConsumida: 30, taxaPerdaPercent: 5 },
      { insumoKey: "granola", quantidadeConsumida: 15, taxaPerdaPercent: 2 },
      { insumoKey: "pacoca", quantidadeConsumida: 15, taxaPerdaPercent: 2 },
      { insumoKey: "leite_condensado", quantidadeConsumida: 20, taxaPerdaPercent: 3 },
      { insumoKey: "leite_em_po", quantidadeConsumida: 15, taxaPerdaPercent: 3 },
      { insumoKey: "emb_pote_240", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },
  {
    key: "sari_medio_360",
    nome: "Sari Médio 360ml",
    categoria: "POTE",
    volumeMl: 360,
    precoVenda: 14.0,
    estoqueAtual: 32,
    estoqueMinimo: 15,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 360, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "banana", quantidadeConsumida: 40, taxaPerdaPercent: 5 },
      { insumoKey: "granola", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
      { insumoKey: "pacoca", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
      { insumoKey: "leite_condensado", quantidadeConsumida: 25, taxaPerdaPercent: 3 },
      { insumoKey: "leite_em_po", quantidadeConsumida: 20, taxaPerdaPercent: 3 },
      { insumoKey: "emb_pote_360", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },
  {
    key: "sari_grande_480",
    nome: "Sari Grande 480ml",
    categoria: "POTE",
    volumeMl: 480,
    precoVenda: 16.0,
    estoqueAtual: 24,
    estoqueMinimo: 12,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 480, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "banana", quantidadeConsumida: 50, taxaPerdaPercent: 5 },
      { insumoKey: "granola", quantidadeConsumida: 25, taxaPerdaPercent: 2 },
      { insumoKey: "pacoca", quantidadeConsumida: 25, taxaPerdaPercent: 2 },
      { insumoKey: "leite_condensado", quantidadeConsumida: 30, taxaPerdaPercent: 3 },
      { insumoKey: "leite_em_po", quantidadeConsumida: 25, taxaPerdaPercent: 3 },
      { insumoKey: "emb_pote_480", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },

  // === COPO EM CAMADAS ===
  {
    key: "copo_sari_300",
    nome: "Copo Sari 300ml",
    categoria: "COPO",
    volumeMl: 300,
    precoVenda: 21.99,
    estoqueAtual: 40,
    estoqueMinimo: 15,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 300, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "leite_em_po", quantidadeConsumida: 25, taxaPerdaPercent: 3 },
      { insumoKey: "leite_condensado", quantidadeConsumida: 25, taxaPerdaPercent: 3 },
      { insumoKey: "granola", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
      { insumoKey: "banana", quantidadeConsumida: 35, taxaPerdaPercent: 5 },
      { insumoKey: "pacoca", quantidadeConsumida: 15, taxaPerdaPercent: 2 },
      { insumoKey: "emb_copo_300", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },
  {
    key: "copo_sari_500",
    nome: "Copo Sari 500ml",
    categoria: "COPO",
    volumeMl: 500,
    precoVenda: 27.99,
    estoqueAtual: 30,
    estoqueMinimo: 15,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 500, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "leite_em_po", quantidadeConsumida: 35, taxaPerdaPercent: 3 },
      { insumoKey: "leite_condensado", quantidadeConsumida: 35, taxaPerdaPercent: 3 },
      { insumoKey: "granola", quantidadeConsumida: 30, taxaPerdaPercent: 2 },
      { insumoKey: "banana", quantidadeConsumida: 50, taxaPerdaPercent: 5 },
      { insumoKey: "pacoca", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
      { insumoKey: "emb_copo_500", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },

  // === BARCAS ===
  {
    key: "barca_300",
    nome: "Barca 300ml",
    categoria: "BARCA",
    volumeMl: 300,
    precoVenda: 27.99,
    estoqueAtual: 12,
    estoqueMinimo: 6,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 300, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "banana", quantidadeConsumida: 40, taxaPerdaPercent: 5 },
      { insumoKey: "leite_em_po", quantidadeConsumida: 30, taxaPerdaPercent: 3 },
      { insumoKey: "leite_condensado", quantidadeConsumida: 30, taxaPerdaPercent: 3 },
      { insumoKey: "granola", quantidadeConsumida: 25, taxaPerdaPercent: 2 },
      { insumoKey: "confete", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
      { insumoKey: "emb_barca_300", quantidadeConsumida: 1, taxaPerdaPercent: 0 },
    ],
  },
  {
    key: "barca_600",
    nome: "Barca 600ml",
    categoria: "BARCA",
    volumeMl: 600,
    precoVenda: 34.99,
    estoqueAtual: 10,
    estoqueMinimo: 5,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 600, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "banana", quantidadeConsumida: 60, taxaPerdaPercent: 5 },
      { insumoKey: "leite_em_po", quantidadeConsumida: 45, taxaPerdaPercent: 3 },
      { insumoKey: "leite_condensado", quantidadeConsumida: 45, taxaPerdaPercent: 3 },
      { insumoKey: "granola", quantidadeConsumida: 35, taxaPerdaPercent: 2 },
      { insumoKey: "confete", quantidadeConsumida: 25, taxaPerdaPercent: 2 },
      { insumoKey: "emb_barca_600", quantidadeConsumida: 1, taxaPerdaPercent: 0 },
    ],
  },
  {
    key: "barca_1l",
    nome: "Barca 1L",
    categoria: "BARCA",
    volumeMl: 1000,
    precoVenda: 50.99,
    estoqueAtual: 4, // Alerta visual de estoque baixo
    estoqueMinimo: 6,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 1000, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "banana", quantidadeConsumida: 90, taxaPerdaPercent: 5 },
      { insumoKey: "leite_em_po", quantidadeConsumida: 70, taxaPerdaPercent: 3 },
      { insumoKey: "leite_condensado", quantidadeConsumida: 70, taxaPerdaPercent: 3 },
      { insumoKey: "granola", quantidadeConsumida: 50, taxaPerdaPercent: 2 },
      { insumoKey: "confete", quantidadeConsumida: 35, taxaPerdaPercent: 2 },
      { insumoKey: "emb_barca_1l", quantidadeConsumida: 1, taxaPerdaPercent: 0 },
    ],
  },

  // === TAÇAS E ENERGIA MÁXIMA ===
  {
    key: "taca_tropical_340",
    nome: "Taça Tropical Premium 340ml",
    categoria: "TACA",
    volumeMl: 340,
    precoVenda: 30.99,
    estoqueAtual: 14,
    estoqueMinimo: 6,
    ficha: [
      { insumoKey: "acai_premium", quantidadeConsumida: 340, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "banana", quantidadeConsumida: 60, taxaPerdaPercent: 5 },
    ],
  },
  {
    key: "taca_tropical_500",
    nome: "Taça Tropical Premium 500ml",
    categoria: "TACA",
    volumeMl: 500,
    precoVenda: 34.99,
    estoqueAtual: 12,
    estoqueMinimo: 6,
    ficha: [
      { insumoKey: "acai_premium", quantidadeConsumida: 500, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "banana", quantidadeConsumida: 80, taxaPerdaPercent: 5 },
    ],
  },
  {
    key: "taca_infantil_340",
    nome: "Taça Infantil 340ml",
    categoria: "TACA",
    volumeMl: 340,
    precoVenda: 30.99,
    estoqueAtual: 10,
    estoqueMinimo: 5,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 340, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "brigadeiro", quantidadeConsumida: 40, taxaPerdaPercent: 3 },
      { insumoKey: "granulado_colorido", quantidadeConsumida: 15, taxaPerdaPercent: 2 },
      { insumoKey: "chantilly", quantidadeConsumida: 30, taxaPerdaPercent: 5 },
      { insumoKey: "leite_condensado", quantidadeConsumida: 25, taxaPerdaPercent: 3 },
      { insumoKey: "confete", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
      { insumoKey: "palitinho_choc", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
    ],
  },
  {
    key: "bomba_500",
    nome: "Bomba 500ml",
    categoria: "TACA",
    volumeMl: 500,
    precoVenda: 27.99,
    estoqueAtual: 16,
    estoqueMinimo: 8,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 500, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "leite_integral", quantidadeConsumida: 100, taxaPerdaPercent: 3 },
      { insumoKey: "banana", quantidadeConsumida: 60, taxaPerdaPercent: 5 },
      { insumoKey: "pacoca", quantidadeConsumida: 30, taxaPerdaPercent: 2 },
      { insumoKey: "amendoim", quantidadeConsumida: 25, taxaPerdaPercent: 2 },
      { insumoKey: "emb_copo_500", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },
  {
    key: "shake_whey_500",
    nome: "Shake Whey Premium 500ml",
    categoria: "TACA",
    volumeMl: 500,
    precoVenda: 34.99,
    estoqueAtual: 12,
    estoqueMinimo: 6,
    ficha: [
      { insumoKey: "acai_premium", quantidadeConsumida: 500, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "whey", quantidadeConsumida: 30, taxaPerdaPercent: 2 },
      { insumoKey: "leite_integral", quantidadeConsumida: 100, taxaPerdaPercent: 3 },
      { insumoKey: "emb_copo_500", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },

  // === BEBIDAS E CREMES ===
  {
    key: "milkshake_500",
    nome: "Milkshake 500ml",
    categoria: "BEBIDA",
    volumeMl: 500,
    precoVenda: 24.99,
    estoqueAtual: 18,
    estoqueMinimo: 8,
    ficha: [
      { insumoKey: "base_milkshake", quantidadeConsumida: 400, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "leite_integral", quantidadeConsumida: 100, taxaPerdaPercent: 3 },
      { insumoKey: "ovomaltine", quantidadeConsumida: 30, taxaPerdaPercent: 2 },
      { insumoKey: "emb_copo_500", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },
  {
    key: "cremes_500",
    nome: "Cremes 500ml (Açaí ou Cupuaçu)",
    categoria: "BEBIDA",
    volumeMl: 500,
    precoVenda: 23.99,
    estoqueAtual: 16,
    estoqueMinimo: 8,
    ficha: [
      { insumoKey: "creme_cupuacu", quantidadeConsumida: 500, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "emb_copo_500", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },
  {
    key: "garrafinha_300",
    nome: "Garrafinha 300ml",
    categoria: "BEBIDA",
    volumeMl: 300,
    precoVenda: 14.0,
    estoqueAtual: 22,
    estoqueMinimo: 10,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 300, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "emb_garrafinha_300", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },
  {
    key: "garrafinha_500",
    nome: "Garrafinha 500ml",
    categoria: "BEBIDA",
    volumeMl: 500,
    precoVenda: 16.0,
    estoqueAtual: 20,
    estoqueMinimo: 10,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 500, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "emb_garrafinha_500", quantidadeConsumida: 1, taxaPerdaPercent: 1 },
    ],
  },

  // === CAIXAS (Açaí Tradicional — Venda Direta) ===
  {
    key: "caixa_1_5l",
    nome: "Caixa 1,5L",
    categoria: "CAIXA",
    volumeMl: 1500,
    precoVenda: 50.0,
    estoqueAtual: 10,
    estoqueMinimo: 4,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 1500, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "emb_caixa_1_5l", quantidadeConsumida: 1, taxaPerdaPercent: 0 },
    ],
  },
  {
    key: "caixa_2l",
    nome: "Caixa 2L",
    categoria: "CAIXA",
    volumeMl: 2000,
    precoVenda: 60.0,
    estoqueAtual: 8,
    estoqueMinimo: 4,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 2000, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "emb_caixa_2l", quantidadeConsumida: 1, taxaPerdaPercent: 0 },
    ],
  },
  {
    key: "caixa_5l",
    nome: "Caixa 5L",
    categoria: "CAIXA",
    volumeMl: 5000,
    precoVenda: 140.0,
    estoqueAtual: 5,
    estoqueMinimo: 2,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 5000, taxaPerdaPercent: TAXA_QUEBRA_PADRAO, insumoPrincipal: true },
      { insumoKey: "emb_caixa_5l", quantidadeConsumida: 1, taxaPerdaPercent: 0 },
    ],
  },
  {
    key: "caixa_10l",
    nome: "Caixa 10L",
    categoria: "CAIXA",
    volumeMl: 10000,
    precoVenda: 220.0,
    estoqueAtual: 3,
    estoqueMinimo: 2,
    ficha: [
      { insumoKey: "acai_tradicional", quantidadeConsumida: 10000, taxaPerdaPercent: 2, insumoPrincipal: true },
      { insumoKey: "emb_caixa_10l", quantidadeConsumida: 1, taxaPerdaPercent: 0 },
    ],
  },

  // === COMBOS ADICIONAIS (Eleve sua Experiência) ===
  {
    key: "combo_ninho_condensado",
    nome: "Combo Leite em Pó e Leite Condensado",
    categoria: "COMBO",
    precoVenda: 6.0,
    estoqueAtual: 50,
    estoqueMinimo: 10,
    ficha: [
      { insumoKey: "leite_em_po", quantidadeConsumida: 25, taxaPerdaPercent: 3, insumoPrincipal: true },
      { insumoKey: "leite_condensado", quantidadeConsumida: 30, taxaPerdaPercent: 3 },
    ],
  },
  {
    key: "combo_granola_condensado",
    nome: "Combo Granola e Leite Condensado",
    categoria: "COMBO",
    precoVenda: 6.0,
    estoqueAtual: 50,
    estoqueMinimo: 10,
    ficha: [
      { insumoKey: "granola", quantidadeConsumida: 30, taxaPerdaPercent: 2, insumoPrincipal: true },
      { insumoKey: "leite_condensado", quantidadeConsumida: 30, taxaPerdaPercent: 3 },
    ],
  },
  {
    key: "combo_choco_gotas_bis",
    nome: "Combo ChocoPower, Chocolate em Gotas e Bis",
    categoria: "COMBO",
    precoVenda: 8.0,
    estoqueAtual: 40,
    estoqueMinimo: 10,
    ficha: [
      { insumoKey: "chocopower", quantidadeConsumida: 20, taxaPerdaPercent: 2, insumoPrincipal: true },
      { insumoKey: "chocolate_gotas", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
      { insumoKey: "bis", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
    ],
  },
  {
    key: "combo_nutella_confete_choco",
    nome: "Combo Nutella, Confete e ChocoPower",
    categoria: "COMBO",
    precoVenda: 12.0,
    estoqueAtual: 35,
    estoqueMinimo: 10,
    ficha: [
      { insumoKey: "nutella", quantidadeConsumida: 30, taxaPerdaPercent: 5, insumoPrincipal: true },
      { insumoKey: "confete", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
      { insumoKey: "chocopower", quantidadeConsumida: 20, taxaPerdaPercent: 2 },
    ],
  },

  // === ADICIONAIS AVULSOS ===
  { key: "add_nutella", nome: "Adicional Nutella", categoria: "ADICIONAL", precoVenda: 7.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "nutella", quantidadeConsumida: 30, taxaPerdaPercent: 5, insumoPrincipal: true }] },
  { key: "add_ovomaltine", nome: "Adicional Ovomaltine", categoria: "ADICIONAL", precoVenda: 4.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "ovomaltine", quantidadeConsumida: 25, taxaPerdaPercent: 2, insumoPrincipal: true }] },
  { key: "add_leite_em_po", nome: "Adicional Leite em Pó", categoria: "ADICIONAL", precoVenda: 4.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "leite_em_po", quantidadeConsumida: 25, taxaPerdaPercent: 3, insumoPrincipal: true }] },
  { key: "add_leite_condensado", nome: "Adicional Leite Condensado", categoria: "ADICIONAL", precoVenda: 4.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "leite_condensado", quantidadeConsumida: 30, taxaPerdaPercent: 3, insumoPrincipal: true }] },
  { key: "add_confete", nome: "Adicional Confete", categoria: "ADICIONAL", precoVenda: 4.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "confete", quantidadeConsumida: 20, taxaPerdaPercent: 2, insumoPrincipal: true }] },
  { key: "add_chocopower", nome: "Adicional ChocoPower", categoria: "ADICIONAL", precoVenda: 4.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "chocopower", quantidadeConsumida: 20, taxaPerdaPercent: 2, insumoPrincipal: true }] },
  { key: "add_chantilly", nome: "Adicional Chantilly", categoria: "ADICIONAL", precoVenda: 4.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "chantilly", quantidadeConsumida: 30, taxaPerdaPercent: 5, insumoPrincipal: true }] },
  { key: "add_amendoim", nome: "Adicional Amendoim", categoria: "ADICIONAL", precoVenda: 4.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "amendoim", quantidadeConsumida: 25, taxaPerdaPercent: 2, insumoPrincipal: true }] },
  { key: "add_granola", nome: "Adicional Granola", categoria: "ADICIONAL", precoVenda: 4.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "granola", quantidadeConsumida: 25, taxaPerdaPercent: 2, insumoPrincipal: true }] },
  { key: "add_chocolate_gotas", nome: "Adicional Chocolate em Gotas", categoria: "ADICIONAL", precoVenda: 4.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "chocolate_gotas", quantidadeConsumida: 20, taxaPerdaPercent: 2, insumoPrincipal: true }] },
  { key: "add_bis", nome: "Adicional Bis", categoria: "ADICIONAL", precoVenda: 4.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "bis", quantidadeConsumida: 20, taxaPerdaPercent: 2, insumoPrincipal: true }] },
  { key: "add_pacoca", nome: "Adicional Paçoca", categoria: "ADICIONAL", precoVenda: 3.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "pacoca", quantidadeConsumida: 20, taxaPerdaPercent: 2, insumoPrincipal: true }] },
  { key: "add_banana", nome: "Adicional Banana", categoria: "ADICIONAL", precoVenda: 3.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "banana", quantidadeConsumida: 40, taxaPerdaPercent: 5, insumoPrincipal: true }] },
  { key: "add_palitinho", nome: "Adicional Palitinho de Chocolate", categoria: "ADICIONAL", precoVenda: 3.0, estoqueAtual: 50, estoqueMinimo: 10, ficha: [{ insumoKey: "palitinho_choc", quantidadeConsumida: 20, taxaPerdaPercent: 2, insumoPrincipal: true }] },
];

async function main() {
  console.log("Iniciando seed oficial do cardápio Sari Açaí...");

  await prisma.movimentacaoEstoque.deleteMany();
  await prisma.itemVenda.deleteMany();
  await prisma.venda.deleteMany();
  await prisma.ordemProducaoInsumo.deleteMany();
  await prisma.ordemProducao.deleteMany();
  await prisma.fichaTecnica.deleteMany();
  await prisma.compra.deleteMany();
  await prisma.produto.deleteMany();
  await prisma.insumo.deleteMany();

  // 1. Criar Insumos (Estoque Cozinha)
  const insumoByKey = new Map<string, { id: string; custoUnitario: number }>();
  for (const item of INSUMOS_SEED) {
    const custoUnitario = Number((item.valorPago / item.qtdValorPago).toFixed(6));
    const created = await prisma.insumo.create({
      data: {
        nome: item.nome,
        categoria: item.categoria,
        unidadeMedida: item.unidadeMedida,
        estoqueAtual: item.estoqueAtual,
        estoqueMinimo: item.estoqueMinimo,
        valorPago: item.valorPago,
        qtdValorPago: item.qtdValorPago,
        custoMedioUnitario: custoUnitario,
      },
    });
    insumoByKey.set(item.key, { id: created.id, custoUnitario });
  }

  // 2. Criar Produtos Finais + Fichas Técnicas
  const produtoByKey = new Map<string, { id: string; precoVenda: number }>();
  for (const prod of PRODUTOS_SEED) {
    const created = await prisma.produto.create({
      data: {
        nome: prod.nome,
        categoria: prod.categoria,
        volumeMl: prod.volumeMl ?? null,
        precoVenda: prod.precoVenda,
        estoqueAtual: prod.estoqueAtual,
        estoqueMinimo: prod.estoqueMinimo,
      },
    });
    produtoByKey.set(prod.key, { id: created.id, precoVenda: prod.precoVenda });

    for (const f of prod.ficha) {
      const ins = insumoByKey.get(f.insumoKey);
      if (!ins) {
        throw new Error(`Insumo não encontrado para chave: ${f.insumoKey}`);
      }
      await prisma.fichaTecnica.create({
        data: {
          produtoId: created.id,
          insumoId: ins.id,
          quantidadeConsumida: f.quantidadeConsumida,
          taxaPerdaPercent: f.taxaPerdaPercent ?? TAXA_QUEBRA_PADRAO,
          insumoPrincipal: f.insumoPrincipal ?? false,
        },
      });
    }
  }

  // Datas dentro da Semana Operacional atual (Qui -> Qua)
  const semanaAtual = getOperationalWeekRange(new Date());
  const d0 = new Date(semanaAtual.start.getTime() + 10 * 3600 * 1000);
  const d1 = new Date(semanaAtual.start.getTime() + 34 * 3600 * 1000);
  const d2 = new Date(semanaAtual.start.getTime() + 58 * 3600 * 1000);
  const now = new Date();
  const safeDate = (d: Date) => (d > now ? now : d);

  // 3. Compras iniciais na Cozinha
  const acaiTrad = insumoByKey.get("acai_tradicional")!;
  const acaiPrem = insumoByKey.get("acai_premium")!;
  const nutella = insumoByKey.get("nutella")!;

  await prisma.compra.createMany({
    data: [
      {
        insumoId: acaiTrad.id,
        fornecedor: "Amazônia Polpas Distribuidora",
        notaFiscal: "NF-90211",
        quantidadeComprada: 40000,
        valorTotal: 620.0,
        custoUnitario: 620.0 / 40000,
        dataCompra: safeDate(d0),
        observacoes: "4 caixas de Açaí Tradicional 10L",
      },
      {
        insumoId: acaiPrem.id,
        fornecedor: "Amazônia Polpas Distribuidora",
        notaFiscal: "NF-90212",
        quantidadeComprada: 20000,
        valorTotal: 390.0,
        custoUnitario: 390.0 / 20000,
        dataCompra: safeDate(d1),
        observacoes: "2 caixas de Açaí Premium 10L",
      },
      {
        insumoId: nutella.id,
        fornecedor: "Atacadão Doces",
        notaFiscal: "NF-33104",
        quantidadeComprada: 3000,
        valorTotal: 345.0,
        custoUnitario: 345.0 / 3000,
        dataCompra: safeDate(d1),
      },
    ],
  });

  // 4. Ordens de Produção de exemplo (1 com quebra > 5% para demonstrar alerta no Dashboard)
  const copo300 = produtoByKey.get("copo_sari_300")!;
  const taca500 = produtoByKey.get("taca_tropical_500")!;

  const calcOp1 = calcularDesvioOrdemProducao(
    [
      {
        insumoId: acaiTrad.id,
        unidadeMedida: "ML",
        quantidadeConsumida: 300,
        taxaPerdaPercent: 5,
        insumoPrincipal: true,
      },
    ],
    [{ insumoId: acaiTrad.id, quantidadeBaixada: 10000 }],
    30 // Teórico: 31.75 -> Real: 30 (-5.51% -> alerta > 5%)
  );

  await prisma.ordemProducao.create({
    data: {
      codigo: "OP-2026-0001",
      produtoId: copo300.id,
      operador: "Mariana Silva",
      status: "CONCLUIDA",
      rendimentoTeorico: calcOp1.rendimentoTeoricoExato,
      quantidadeProduzidaReal: 30,
      desvioRendimentoQtd: calcOp1.desvioQtd,
      desvioRendimentoPercent: calcOp1.desvioPercent,
      custoTotalProducao: 185.0,
      custoUnitarioReal: Number((185.0 / 30).toFixed(4)),
      dataProducao: safeDate(d0),
      observacoes: "1 caixa 10L de Açaí Tradicional",
      insumosConsumidos: {
        create: [
          {
            insumoId: acaiTrad.id,
            quantidadeBaixada: 10000,
            custoUnitarioSnapshot: acaiTrad.custoUnitario,
          },
        ],
      },
    },
  });

  const calcOp2 = calcularDesvioOrdemProducao(
    [
      {
        insumoId: acaiPrem.id,
        unidadeMedida: "ML",
        quantidadeConsumida: 500,
        taxaPerdaPercent: 5,
        insumoPrincipal: true,
      },
    ],
    [{ insumoId: acaiPrem.id, quantidadeBaixada: 10000 }],
    19 // Teórico: 19.05 -> Real: 19 (-0.26% dentro da meta)
  );

  await prisma.ordemProducao.create({
    data: {
      codigo: "OP-2026-0002",
      produtoId: taca500.id,
      operador: "Carlos Eduardo",
      status: "CONCLUIDA",
      rendimentoTeorico: calcOp2.rendimentoTeoricoExato,
      quantidadeProduzidaReal: 19,
      desvioRendimentoQtd: calcOp2.desvioQtd,
      desvioRendimentoPercent: calcOp2.desvioPercent,
      custoTotalProducao: 215.0,
      custoUnitarioReal: Number((215.0 / 19).toFixed(4)),
      dataProducao: safeDate(d1),
      observacoes: "1 caixa 10L de Açaí Premium",
      insumosConsumidos: {
        create: [
          {
            insumoId: acaiPrem.id,
            quantidadeBaixada: 10000,
            custoUnitarioSnapshot: acaiPrem.custoUnitario,
          },
        ],
      },
    },
  });

  // 5. Vendas iniciais nos 4 canais oficiais (BALCAO, IFOOD, LOJA_99_1, LOJA_99_2)
  const sariMedio = produtoByKey.get("sari_medio_360")!;
  const barca600 = produtoByKey.get("barca_600")!;
  const milkshake = produtoByKey.get("milkshake_500")!;
  const addNutella = produtoByKey.get("add_nutella")!;
  const bomba500 = produtoByKey.get("bomba_500")!;

  await prisma.venda.create({
    data: {
      codigo: "VND-2026-0001",
      cliente: "Consumidor Balcão",
      canal: "BALCAO",
      formaPagamento: "PIX",
      subtotal: 71.98,
      desconto: 0,
      valorTotal: 71.98,
      taxaAppPercent: 0,
      taxaAppValor: 0,
      valorLiquido: 71.98,
      dataVenda: safeDate(d0),
      itens: {
        create: [
          { produtoId: sariMedio.id, quantidade: 2, precoUnitario: 14.0, custoUnitarioSnapshot: 6.2, subtotal: 28.0 },
          { produtoId: copo300.id, quantidade: 2, precoUnitario: 21.99, custoUnitarioSnapshot: 8.4, subtotal: 43.98 },
        ],
      },
    },
  });

  await prisma.venda.create({
    data: {
      codigo: "VND-2026-0002",
      cliente: "Pedido iFood #8812",
      canal: "IFOOD",
      formaPagamento: "CREDITO",
      subtotal: 76.98,
      desconto: 0,
      valorTotal: 76.98,
      taxaAppPercent: 12,
      taxaAppValor: 9.24,
      valorLiquido: 67.74,
      dataVenda: safeDate(d1),
      itens: {
        create: [
          { produtoId: barca600.id, quantidade: 1, precoUnitario: 34.99, custoUnitarioSnapshot: 14.8, subtotal: 34.99 },
          { produtoId: taca500.id, quantidade: 1, precoUnitario: 34.99, custoUnitarioSnapshot: 11.2, subtotal: 34.99 },
          { produtoId: addNutella.id, quantidade: 1, precoUnitario: 7.0, custoUnitarioSnapshot: 3.6, subtotal: 7.0 },
        ],
      },
    },
  });

  await prisma.venda.create({
    data: {
      codigo: "VND-2026-0003",
      cliente: "Cliente Loja 99 (Conta 1)",
      canal: "LOJA_99_1",
      formaPagamento: "PIX",
      subtotal: 49.98,
      desconto: 0,
      valorTotal: 49.98,
      taxaAppPercent: 10,
      taxaAppValor: 5.0,
      valorLiquido: 44.98,
      dataVenda: safeDate(d1),
      itens: {
        create: [
          { produtoId: milkshake.id, quantidade: 2, precoUnitario: 24.99, custoUnitarioSnapshot: 9.8, subtotal: 49.98 },
        ],
      },
    },
  });

  await prisma.venda.create({
    data: {
      codigo: "VND-2026-0004",
      cliente: "Cliente Loja 99 (Conta 2)",
      canal: "LOJA_99_2",
      formaPagamento: "CREDITO",
      subtotal: 55.98,
      desconto: 0,
      valorTotal: 55.98,
      taxaAppPercent: 10,
      taxaAppValor: 5.6,
      valorLiquido: 50.38,
      dataVenda: safeDate(d2),
      itens: {
        create: [
          { produtoId: bomba500.id, quantidade: 2, precoUnitario: 27.99, custoUnitarioSnapshot: 9.4, subtotal: 55.98 },
        ],
      },
    },
  });

  console.log(
    `✅ Seed Sari Açaí concluído: ${INSUMOS_SEED.length} insumos e ${PRODUTOS_SEED.length} produtos oficiais com fichas técnicas!`
  );
}

main()
  .catch((e) => {
    console.error("Erro no seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
