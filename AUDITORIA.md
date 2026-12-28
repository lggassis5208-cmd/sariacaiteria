# Auditoria Técnica e Operacional — Mini-ERP Sari Açaiteria

**Data da auditoria:** 24/12/2026  
**Escopo:** Leitura completa de `README.md`, `package.json`, `prisma/schema.prisma` e toda a pasta `src/` (sem alteração de código, banco de dados, dependências ou leitura de `.env`).  
**Foco:** Operação de **uma única açaiteria pequena**, priorizando clareza de caixa, integridade de estoque e facilidade de uso no balcão.

---

## 1. Resumo para o Gestor (10 linhas)

1. O sistema já resolve bem o esqueleto da gestão: separa Cozinha (matéria-prima) e Loja (prontos), calcula taxas por canal (Balcão, iFood, Loja 99 1 e 2) e respeita sua semana de quinta a quarta.
2. **Atenção urgente no caixa:** há um bug no estorno de vendas que pode travar novas vendas por código duplicado, e o estorno de compras não corrige o preço errado do insumo.
3. **Atenção urgente para publicar online:** o sistema hoje usa banco local (SQLite), que **não funciona na Vercel**, e não possui **tela de login** — se subir online assim, qualquer pessoa com o link vê seu faturamento e pode apagar dados.
4. **Fuso horário:** ao publicar na nuvem (servidores em UTC), vendas feitas na **quarta-feira entre 21h e 23h59** podem cair na semana seguinte, distorcendo o fechamento semanal.
5. **Fluxo real de açaiteria:** hoje o PDV obriga a ter estoque pronto até para itens montados na hora (como Copo em Camadas, Barca e Adicional Nutella), o que trava o caixa no horário de pico.
6. **Fechamento de delivery (iFood/99):** lançar fechamento consolidado ou importar CSV entra no faturamento, mas não baixa estoque nem calcula custo (CMV), inflando o lucro nos relatórios.
7. **Atualização de telas:** várias ações de edição, ajuste de estoque e estorno ainda mandam atualizar rotas antigas (`/cozinha` e `/estoque-loja`), podendo mostrar números desatualizados na tela.
8. **Usabilidade:** existem dois seletores de data diferentes na mesma tela (topo e corpo do Dashboard) que conflitam entre si, e o formulário de Compras aparece duplicado dentro de Estoque.
9. Comparado aos líderes de mercado (Saipos, Consumer, Anota AI, Yooga e Square), nosso sistema ganha na simplicidade, no custo zero de mensalidade e na semana Qui–Qua nativa, mas perde em integração automática com apps, login e baixa de itens montados na hora.
10. **Conclusão:** antes de colocar a loja para operar 100% online, vale executar o plano em 3 etapas abaixo — começando em 1 semana pelo que protege seu dinheiro e seu estoque.

---

## 2. Problemas Encontrados (por Gravidade)

> **Convenção:** em cada item, separamos explicitamente o **Fato (evidência no código)** da **Sugestão**.

### 🔴 Gravidade CRÍTICA (Afeta dinheiro, travamento do caixa ou segurança em produção)

#### C1. Colisão de código único após estorno de venda trava o PDV
- **Fato observado no código:**
  - `src/actions/vendas.actions.ts:103-105`, `:174-176` e `:232-235` geram o código da venda usando `tx.venda.count() + 1` (`VND-2026-0004`, `FEC-...`, `IMP-...`).
  - `src/actions/vendas.actions.ts:313` (`estornarVendaAction`) executa `tx.venda.delete({ where: { id: vendaId } })`, diminuindo o total de linhas na tabela.
  - `prisma/schema.prisma:129` exige `codigo String @unique`.
  - **Consequência prática:** se você tiver 4 vendas (`0001` a `0004`) e estornar a `0002`, `count()` vira `3`. A próxima venda tenta gravar `VND-2026-0004`, colide com a venda já existente e **dá erro no caixa**. O mesmo risco existe em `src/actions/producao.actions.ts:102-104` se dois operadores clicarem ao mesmo tempo.
- **Sugestão:** nunca deletar venda estornada (usar `status = "CANCELADA"`, igual já foi feito em `OrdemProducao`) e gerar código via sequência/auto-incremento ou timestamp + sufixo curto único.

#### C2. Zero autenticação e permissões — dados financeiros expostos se publicar online
- **Fato observado no código:**
  - Não existe middleware de autenticação, login ou verificação de sessão em nenhuma página (`src/app/(erp)/layout.tsx:1-41`), Server Action (`src/actions/*.ts`) ou API (`src/app/api/relatorios/fechamento-csv/route.ts:1-221`).
  - Qualquer pessoa que acessar `/api/relatorios/fechamento-csv` baixa o faturamento completo, compras, produção e estoque em CSV.
- **Sugestão:** adicionar autenticação simples antes de usar online (ex.: Supabase Auth ou NextAuth com 2 perfis: **Gestor** — acesso total — e **Operador/Caixa** — apenas Vendas, Produção e consulta de Estoque, sem ver lucro nem estornar sem senha).

#### C3. Incompatibilidade com hospedagem online (SQLite na Vercel) e ausência de backup
- **Fato observado no código:**
  - `prisma/schema.prisma:5-8` está fixado em `provider = "sqlite"`.
  - `package.json:7` tem `"build": "next build"` sem `prisma generate` (`postinstall`).
  - Não existe rotina de backup do arquivo SQLite local.
- **Sugestão:** migrar para **PostgreSQL gerenciado gratuito** (Neon via Vercel Storage ou Supabase), que oferece backups automáticos diários, e adicionar `"postinstall": "prisma generate"` no `package.json`.

#### C4. Fuso horário (UTC na nuvem vs. Brasília UTC-3) quebra o fechamento da quarta-feira
- **Fato observado no código:**
  - `src/lib/operational-week.ts:31-37` e `:44-67` usam `new Date()` e `new Date(y, m, d, 0, 0, 0)` no fuso do servidor.
  - `src/lib/report-periods.ts:75-139` e `src/actions/vendas.actions.ts:178` e `:243` fazem o mesmo.
  - **Consequência prática:** localmente no Windows (UTC-3) funciona, mas na Vercel/nuvem (UTC), qualquer venda feita na **quarta-feira entre 21h00 e 23h59 de Brasília** será salva como **quinta-feira 00h00–02h59 UTC** e cairá na semana operacional seguinte.
- **Sugestão:** fixar explicitamente o fuso `America/Sao_Paulo` (`-03:00`) em todas as funções de data/intervalo e ao converter datas de formulários/CSV.

---

### 🟠 Gravidade ALTA (Distorce estoque, custo ou atualização de tela)

#### A1. Cache desatualizado (`revalidatePath` apontando para rotas antigas)
- **Fato observado no código:**
  - `src/actions/cozinha.actions.ts`: `editarInsumoAction` (`:149-150`), `ajustarEstoqueInsumoAction` (`:193`), `desativarInsumoAction` (`:213-214`) e `estornarCompraAction` (`:256`) chamam `revalidatePath("/cozinha")` e `revalidatePath("/estoque-loja")`, mas as rotas reais atuais são `/compras` e `/estoque`.
  - `src/actions/produtos.actions.ts`: `salvarItemFichaTecnicaAction` (`:91`), `removerItemFichaTecnicaAction` (`:105`), `editarProdutoAction` (`:143`), `ajustarEstoqueProdutoAction` (`:192`) e `desativarProdutoAction` (`:211`) chamam `revalidatePath("/estoque-loja")` em vez de `/estoque`.
  - **Consequência prática:** ao editar um item, ajustar inventário ou estornar compra, a tela atual pode continuar mostrando o número antigo até dar F5.
- **Sugestão:** atualizar todas as chamadas para `revalidatePath("/compras")` e `revalidatePath("/estoque")`.

#### A2. Estorno de compra não reverte o `valorPago` e o custo do insumo
- **Fato observado no código:**
  - `src/actions/cozinha.actions.ts:237-253` (`estornarCompraAction`) debita `estoqueAtual` e deleta o registro de `Compra`, mas **não restaura** `valorPago`, `qtdValorPago` nem `custoMedioUnitario` do `Insumo`.
  - **Consequência prática:** se o operador digitar R$ 1.550 em vez de R$ 155 numa caixa de açaí e estornar, o custo errado permanece gravado e contamina a margem de venda e o CMV de todos os produtos.
- **Sugestão:** no estorno da compra, buscar a compra mais recente remanescente daquele insumo e restaurar `valorPago`, `qtdValorPago` e `custoMedioUnitario` dela (ou zerar se não houver compra anterior).

#### A3. Travamento operacional para produtos montados na hora do pedido
- **Fato observado no código:**
  - `src/actions/vendas.actions.ts:68-72` exige `produto.estoqueAtual >= item.quantidade` para **qualquer** produto vendido no PDV.
  - Em uma açaiteria, itens como *Copo Sari 300ml/500ml*, *Barcas*, *Milkshake* e *Adicionais Avulsos* (ex.: *Adicional Nutella*) são montados na hora — não ficam pré-prontos em estoque na Loja.
  - Além disso, o *Copo em Camadas* ("até 5 acompanhamentos") usa ficha técnica fixa sem permitir selecionar os toppings escolhidos pelo cliente no PDV.
- **Sugestão:** criar no `Produto` um campo `modoControle`: **`PRE_PRODUZIDO`** (ex.: Garrafinhas, Potes/Caixas prontas — exige Ordem de Produção e baixa Estoque Loja) vs. **`MONTADO_NA_HORA`** (ex.: Copos, Barcas, Taças, Milkshakes, Adicionais — na venda, baixa direto os insumos da Cozinha pela Ficha Técnica sem travar o caixa).

#### A4. Fechamento consolidado e CSV de delivery não baixam estoque nem apuram CMV
- **Fato observado no código:**
  - `src/actions/vendas.actions.ts:181-196` (`registrarFechamentoDeliveryAction`) e `:246-261` (`importarCsvDeliveryAction`) gravam `Venda` sem `ItemVenda`.
  - Consequentemente, em `src/app/(erp)/relatorios/page.tsx:55-63` e `src/app/api/relatorios/fechamento-csv/route.ts:67-75`, o CMV dessas vendas fica **R$ 0,00**, inflando o lucro bruto exibido; o Estoque Loja também não sofre baixa; e essas vendas somem do gráfico de Rosca (*Mix de Produtos*).
- **Sugestão:** separar nos relatórios o "Lucro sobre vendas detalhadas (com CMV)" do "Faturamento consolidado de apps", e evoluir o importador CSV para aceitar itens/produtos vendidos (ou relatório de itens do iFood/99) quando disponível.

#### A5. Risco de estoque negativo em requisições com itens duplicados ou simultâneas
- **Fato observado no código:**
  - `src/actions/vendas.actions.ts:57-72` e `src/actions/producao.actions.ts:68-78` checam `estoqueAtual < quantidade` item a item sem consolidar `produtoId`/`insumoId` repetidos no array de entrada e sem trava condicional no `update` (`where: { id, estoqueAtual: { gte: qtd } }`).
- **Sugestão:** agrupar quantidades por ID antes de validar e aplicar atualização condicional atômica no Prisma para garantir matematicamente que nenhum estoque fique negativo.

---

### 🟡 Gravidade MÉDIA (Confusão de uso, duplicidade e pequenos desvios financeiros)

#### M1. Dois seletores de período conflitantes na mesma tela
- **Fato observado no código:**
  - `src/components/layout/app-topbar.tsx:49-51` exibe `OperationalWeekPicker` (`?semana=...`) em **todas** as páginas.
  - `src/app/(erp)/page.tsx:167-175` (Dashboard) e `src/app/(erp)/relatorios/page.tsx:73-79` exibem também `PeriodFilterBar` (`?periodo=...&ref=...`).
  - Em `src/lib/report-periods.ts:190-198`, `ref` tem prioridade sobre `semana`. Se o gestor escolher `Mensal` e depois clicar nas setas do topo (`OperationalWeekPicker`), a URL muda `semana`, mas a tela **não muda nada**.
- **Sugestão:** ocultar `OperationalWeekPicker` da Topbar nas páginas que já possuem `PeriodFilterBar` (`/` e `/relatorios`), ou unificar em um único seletor.

#### M2. Formulário de Compras duplicado dentro da aba Estoque
- **Fato observado no código:**
  - `src/components/estoque/estoque-unificado-client.tsx:143-147` renderiza `CozinhaClient` dentro da Aba 1 de `/estoque`, que inclui um formulário completo de **Nova Compra** e tabela de compras — duplicando a aba **Compras** (`/compras`).
- **Sugestão:** deixar `/compras` exclusivamente para **Alertas de Reposição + Nova Compra + Histórico de Compras**, e deixar `/estoque` (Aba 1) focado apenas em **Saldo, Cadastro, Edição e Ajuste de Inventário**.

#### M3. Importação CSV vulnerável a duplicidade e quebra de delimitador
- **Fato observado no código:**
  - `src/components/vendas/vendas-client.tsx:246` faz `lines[i].split(/[;,]/)`: se o arquivo usar vírgula como separador e valor brasileiro (`480,00`), a linha quebra em colunas erradas.
  - `src/actions/vendas.actions.ts:226-267` não verifica se o mesmo fechamento (mesmo canal + data + descrição + valor) já foi importado, permitindo duplicar o faturamento ao importar o mesmo arquivo duas vezes.
  - Na exportação, `src/app/api/relatorios/fechamento-csv/route.ts:8-14` (`csvCell`) não neutraliza valores começando com `=`, `+`, `-`, `@` (risco de Formula Injection ao abrir no Excel).
- **Sugestão:** detectar delimitador por arquivo (`;` prioritário), bloquear/alertar linhas duplicadas na importação e prefixar células perigosas com apóstrofo na exportação CSV.

#### M4. Uso de `Float` (ponto flutuante) para dinheiro e divergência de caixa
- **Fato observado no código:**
  - `prisma/schema.prisma` usa `Float` para todos os valores financeiros (`valorTotal`, `valorLiquido`, `valorPago`).
  - `src/components/dashboard/resumo-caixa.tsx:55` mostra "Saídas: Somente compras registradas" — o que é honesto, mas **não contempla despesas operacionais** (aluguel, energia, motoboy, funcionários, taxas fixas), podendo dar falsa sensação de lucro sobrando no caixa.
  - `src/app/(erp)/page.tsx:94` usa `v.valorLiquido || v.valorTotal - v.taxaAppValor` (operador `||` em vez de `??`, que trata `0` como falso).
- **Sugestão:** ao migrar para PostgreSQL, usar `Decimal(10, 2)` (ou centavos inteiros `Int`) para valores monetários, trocar `||` por `??` e adicionar um cadastro simples de **Despesas Fixas/Avulsas** para o saldo de caixa refletir a realidade da loja.

---

### 🟢 Gravidade BAIXA (Higiene de código e acabamento de UX)

- **B1. Código morto:** `src/components/relatorios/relatorios-charts.tsx` não é importado em nenhum arquivo.
- **B2. Documentação desatualizada:** `README.md:8-10` ainda cita `/cozinha`, `/estoque-loja` e "custo médio ponderado".
- **B3. Confirmações nativas do navegador:** `window.confirm(...)` em `cozinha-client.tsx:190,:204`, `estoque-loja-client.tsx:205`, `producao-client.tsx` e `vendas-client.tsx:313` prejudica a experiência em celulares/tablets.
- **B4. Auditoria de Kardex invisível:** a tabela `MovimentacaoEstoque` (`prisma/schema.prisma:163-177`) já grava todas as entradas, saídas e ajustes, mas não existe nenhuma tela para o gestor consultar esse histórico quando der diferença de inventário.

---

## 3. Comparação com o Mercado (5 Sistemas)

Pesquisa baseada exclusivamente em **fontes oficiais** (4 brasileiros + 1 internacional). Onde o fabricante não confirma claramente um recurso no material público, isso está indicado explicitamente.

### Sistemas pesquisados e fontes oficiais
1. **Saipos (BR)** — [saipos.com](https://saipos.com)
2. **Consumer (BR)** — [consumer.com.br](https://consumer.com.br)
3. **Anota AI (BR)** — [anota.ai](https://anota.ai)
4. **Yooga (BR)** — [yooga.com.br](https://yooga.com.br)
5. **Square for Restaurants (Internacional — EUA)** — [squareup.com/us/en/point-of-sale/restaurants](https://squareup.com/us/en/point-of-sale/restaurants)

### Tabela Comparativa (Foco: Açaiteria pequena de 1 unidade)

| Recurso | **Sari Mini-ERP (Nosso)** | **Saipos (BR)** | **Consumer (BR)** | **Anota AI (BR)** | **Yooga (BR)** | **Square for Restaurants (Intl.)** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Estoque em 2 estágios (Cozinha → Loja)** | ✅ Nativo | ⚠️ Foco em baixa direta na venda | ⚠️ Foco em baixa direta na venda | ❌ Não confirmado (foco em pedidos) | ⚠️ Foco em baixa direta na venda | ⚠️ Estoque avançado só via add-on pago (MarketMan) |
| **Ficha Técnica + Taxa de quebra / Desvio** | ✅ Nativo (alerta > 5%) | ✅ Ficha técnica + CMV | ✅ Ficha técnica + CMV | ❌ Não confirmado em profundidade | ✅ Ficha técnica + adicionais | ⚠️ Receitas/variação só no add-on MarketMan (~US$ 139+/mês) |
| **Montagem na hora (baixa por adicional)** | ❌ Ainda não | ✅ Sim | ✅ Sim (tamanhos + adicionais) | ⚠️ Cardápio sim; baixa de insumos não confirmada | ✅ Sim | ✅ Sim (com add-on) |
| **Semana operacional Qui–Qua nativa** | ✅ Nativo | ❌ Não confirmado (filtros livres) | ❌ Não confirmado (filtros livres) | ❌ Não confirmado | ❌ Não confirmado | ❌ Não confirmado |
| **Integração automática iFood** | ❌ Manual / CSV | ✅ Oficial (Super Integradora) | ✅ Oficial | ✅ Oficial | ✅ Oficial | ❌ Não atua no Brasil (DoorDash/UberEats) |
| **Integração 99Food (2 contas mesmo CNPJ)** | ✅ Manual / CSV (4 canais) | ⚠️ Cita 99Food; 2 contas no mesmo CNPJ não confirmado | ❌ Não confirmado | ❌ Não confirmado | ❌ Não confirmado | ❌ Não atua no Brasil |
| **PDV Balcão simples** | ✅ Sim | ✅ Sim | ✅ Sim (com balança) | ✅ Sim + Robô WhatsApp | ✅ Sim | ✅ Sim (plano Free disponível) |
| **Emissão fiscal (NFC-e / SAT)** | ❌ Não | ✅ Sim | ✅ Sim | ⚠️ Via parceiros/módulos | ✅ Sim | ⚠️ Fiscal EUA (não Brasil) |
| **Login, perfis e nuvem** | ❌ Ainda não | ✅ 100% nuvem | ✅ Desktop/nuvem | ✅ 100% nuvem | ✅ 100% nuvem | ✅ 100% nuvem |
| **Custo mensal estimado** | **R$ 0** (infra gratuita Vercel + Neon/Supabase) | Pago (mensalidade sob consulta) | Plano grátis limitado + planos pagos | Pago (mensalidade) | Pago (mensalidade) | US$ 0 (Free) a US$ 60+/mês + add-on estoque |

### O que falta para integrar iFood e 99Food oficialmente no nosso sistema
- **Fato técnico (mercado):**
  - **iFood:** exige cadastro no *iFood Developer Portal*, homologação de aplicativo parceiro (OAuth2, polling de eventos a cada 30s, confirmação/despacho de pedidos e webhooks). Para uma **única loja pequena**, homologar integração direta como software próprio é burocrático e demorado; o caminho prático imediato é **importar o relatório Excel/CSV de pedidos do Portal do Parceiro iFood** com parser dedicado.
  - **99Food (2 lojas no mesmo CNPJ):** não há API pública aberta para lojas individuais integrarem diretamente; manter os dois canais separados (`LOJA_99_1` e `LOJA_99_2`) com **importação do relatório CSV de cada conta** + cálculo automático de taxas é a solução mais realista e sem custo mensal.

---

## 4. Recomendações: Acrescentar, Alterar, Otimizar e Remover

| Ação | Item | Benefício para 1 açaiteria pequena | Esforço | Prioridade |
| :--- | :--- | :--- | :---: | :---: |
| **ALTERAR** | Não deletar vendas no estorno (usar `status = "CANCELADA"`) + gerador de código sem colisão | Elimina risco de travar o caixa após um estorno | Baixo | **P0** |
| **ALTERAR** | Corrigir `revalidatePath` nas 9 actions para `/compras` e `/estoque` | Telas atualizam na hora após editar, ajustar ou estornar | Baixo | **P0** |
| **ALTERAR** | Estorno de compra restaurar último `valorPago` válido do insumo | Evita custo/margem distorcido por erro de digitação | Baixo | **P0** |
| **ALTERAR** | Fixar fuso horário `America/Sao_Paulo` em todas as datas e filtros | Impede vendas de quarta à noite de vazarem para a semana seguinte | Baixo | **P0** |
| **ALTERAR** | Migrar Prisma de SQLite para **PostgreSQL (Neon/Supabase)** + `postinstall` | Sistema funciona online na Vercel com backup automático | Baixo | **P0** |
| **ACRESCENTAR** | **Login simples com 2 perfis** (Gestor vs. Operador/Caixa) | Protege faturamento e evita estornos/edições indevidas | Médio | **P0** |
| **ALTERAR** | Modo híbrido no Produto: **Pré-produzido** vs. **Montado na hora** | Permite vender Copos, Barcas e Adicionais sem travar o caixa, baixando direto da Cozinha | Médio | **P1** |
| **ACRESCENTAR** | **Despesas Operacionais simples** (aluguel, luz, motoboy, equipe) | Saldo de caixa real ("quanto sobrou de verdade na quarta") | Médio | **P1** |
| **OTIMIZAR** | Remover `OperationalWeekPicker` duplicado no Dashboard e tirar "Nova Compra" da aba Estoque | Interface mais limpa e sem botões que não respondem | Baixo | **P1** |
| **OTIMIZAR** | Proteger importação CSV contra duplicidade + neutralizar CSV Injection | Evita faturamento duplicado e planilhas inseguras | Baixo | **P1** |
| **ACRESCENTAR** | **Tela de Histórico (Kardex)** lendo `MovimentacaoEstoque` | Permite rastrear rapidamente de onde veio qualquer furo de estoque | Baixo | **P2** |
| **ACRESCENTAR** | **Modificadores/Acompanhamentos no PDV** (escolher os 5 toppings do Copo Sari) | Baixa exata de cada complemento caro (ex.: Nutella, Ninho, Ovomaltine) | Alto | **P2** |
| **OTIMIZAR** | Trocar `Float` por `Decimal` (no PostgreSQL) + trava atômica de estoque | Precisão contábil de centavos e impossibilidade de estoque negativo | Médio | **P2** |
| **REMOVER** | `src/components/relatorios/relatorios-charts.tsx` (código morto) e atualizar `README.md` | Projeto mais limpo e documentação fiel ao sistema real | Baixo | **P2** |

---

## 5. Plano de Ação em 3 Etapas

### Etapa 1 — Blindagem de Dinheiro, Estoque e Publicação Online (Prioridade Máxima)
*Objetivo: garantir que nenhum número do caixa ou estoque falhe e que o sistema suba com segurança na Vercel.*
1. Corrigir estorno de venda (`status = "CANCELADA"`) e gerador de código único sem colisão.
2. Corrigir estorno de compra (restaurando `valorPago` e custo anterior do insumo) e agrupar/travar estoque contra saldo negativo.
3. Corrigir todos os `revalidatePath` antigos para `/compras` e `/estoque`.
4. Fixar fuso horário `America/Sao_Paulo` em `operational-week.ts`, `report-periods.ts` e `vendas.actions.ts`.
5. Migrar `schema.prisma` para **PostgreSQL** (com `Decimal` para dinheiro), adicionar `postinstall: "prisma generate"` e ativar **Login simples (Gestor / Operador)** antes de publicar na Vercel.

### Etapa 2 — Fluidez Operacional do Dia a Dia na Loja
*Objetivo: adaptar o sistema ao ritmo real de uma açaiteria pequena sem travar o balcão.*
1. Implementar **Modo Híbrido de Produto** (`PRE_PRODUZIDO` vs. `MONTADO_NA_HORA` com baixa automática da Cozinha na hora da venda).
2. Limpar duplicidades de UI (um único seletor de período por tela; Compras só em `/compras`; Estoque só em `/estoque`; substituir `window.confirm` por modal limpo).
3. Adicionar **Despesas Operacionais** simples para que o *Resumo de Caixa* mostre o lucro líquido real da semana (Qui–Qua).
4. Criar tela simples de **Histórico / Kardex** para investigar diferenças de inventário.

### Etapa 3 — Inteligência de Delivery (iFood + 2 Contas 99Food) e Precisão de Toppings
*Objetivo: reduzir digitação manual e aumentar precisão de margem.*
1. Evoluir o importador de **CSV/Excel** com proteção contra duplicidade e parser adaptado aos relatórios exportados do Portal do Parceiro (iFood, Loja 99 1 e Loja 99 2), incluindo mapeamento opcional de produto → baixa de estoque e CMV real.
2. Adicionar **seletor de acompanhamentos no PDV** para Copos em Camadas e Barcas (para baixar exatamente o que o cliente escolheu).
3. *(Opcional futuro)* Avaliar emissão fiscal (NFC-e via API como Focus NFe / PlugNotas) e homologação de API iFood apenas quando o volume justificar o custo.

---

**Aguardando sua aprovação** para definirmos quais itens da **Etapa 1** você quer executar primeiro.
