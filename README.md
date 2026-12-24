# Sari Açaiteria — Mini-ERP Operacional

Sistema de gestão para açaiteria construído com **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, **Lucide Icons**, **Recharts** e **Prisma ORM**.

## Regras de Negócio Implementadas

1. **Estoque em Dois Estágios**
   - **Estágio 1 — Cozinha (`/cozinha`):** Matéria-prima bruta em `ml`, `g` ou `un`, com registro de compras e recálculo automático de custo médio ponderado.
   - **Estágio 2 — Loja / Açaí (`/estoque-loja`):** Produtos manufaturados prontos para venda (Copos, Potes, Barcas, Tigelas, Taças).
2. **Ficha Técnica & Engenharia de Produto (`/estoque-loja`)**
   - Receita por produto vinculada aos insumos da Cozinha com taxa de quebra/perda (%).
   - Cálculo automático do **Rendimento Teórico** (ex.: 1 caixa de 10L → até 31 copos de 300ml com 5% de perda) e CMV teórico.
3. **Ordem de Produção (`/producao`)**
   - Transformação transacional **Cozinha → Loja**, com apuração automática do **Desvio de Rendimento** (teórico vs. real, em unidades e %).
4. **Semana Operacional com Fechamento na Quarta-feira**
   - Implementada em `src/lib/operational-week.ts`: **Quinta-feira (00:00)** até **Quarta-feira (23:59:59.999)** aplicada em todos os filtros semanais.
   - **Exportação CSV do Fechamento (`/relatorios` → `/api/relatorios/fechamento-csv`):** gera planilha UTF-8 compatível com Excel Brasil contendo resumo financeiro, OPs, vendas, compras e posição de estoques da semana selecionada.
5. **Governança & Ajustes de Inventário (Sprint 2)**
   - Edição de insumos e produtos, ajuste manual de inventário (Cozinha e Loja) com registro de motivo no Kardex (`MovimentacaoEstoque`), e estorno transacional de compras, ordens de produção e vendas.

## Como Rodar Localmente

```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```

Acesse `http://localhost:3000`.

### Testes de Domínio
```bash
npm run test:domain
```

## Migração para PostgreSQL / Supabase

1. Em `prisma/schema.prisma`, altere `provider = "sqlite"` para `provider = "postgresql"`.
2. Em `.env`, atualize `DATABASE_URL` com a connection string do seu PostgreSQL ou Supabase.
3. Execute `npm run db:push` (ou `npx prisma migrate dev`).
