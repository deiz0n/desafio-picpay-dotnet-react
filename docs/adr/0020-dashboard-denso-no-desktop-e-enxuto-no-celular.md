# 0020 — Dashboard denso no desktop e enxuto no celular

- **Status:** accepted
- **Data:** 2026-11-28
- **Spec de origem:** [11 — Redesign do shell e do dashboard com animações](../specs/11-redesign-e-animacoes.md)
- **Substitui:** [0009](0009-ui-com-tailwind-shadcn-e-identidade-dudupay.md) — **somente** a regra "tom arejado: saldo grande e poucos elementos por tela". Paleta, tokens e regras semânticas de cor do 0009 continuam em vigor.

## Contexto

Com F1–F9 entregues, o dashboard era uma coluna estreita (`max-w-3xl`) com três cards de texto. No desktop sobrava espaço vazio; o saldo tinha o mesmo peso visual de qualquer card; o resumo do mês era só texto; não havia ações rápidas, avatar, skeleton nem navegação adequada ao celular. O usuário pediu "mais componentes na tela", no padrão de fintechs.

Referências pesquisadas (Revolut, Wise, Nubank, Mercury/Stripe/Ramp): saldo como herói, ações rápidas logo abaixo, ordem conta → ações → resumo → transações, transações agrupadas por dia, grid de cards no desktop e navegação inferior no celular. Ao mesmo tempo, fintechs vendem **confiança e clareza**: densidade não pode virar poluição.

O ADR 0009 dizia "poucos elementos por tela", o que conflita com o pedido.

## Decisão

Vamos usar **densidade responsiva**:

- **Desktop (≥ `md`/`lg`):** `max-w-5xl`, grid de duas colunas — linha 1: card de saldo herói + ações rápidas; linha 2: resumo do mês (com barra entrada × saída e saldo do mês) + movimentações agrupadas por dia com avatar.
- **Celular:** os mesmos blocos empilhados na ordem de leitura, navegação principal numa **barra inferior fixa**; o cabeçalho fica só com marca, sino, tema e avatar.
- **Só ações reais:** nenhuma ação rápida ou botão "em breve" sem funcionalidade por trás.
- **Card de saldo herói** com gradiente próprio (`--hero-from` → `--hero-to`) e texto `--hero-foreground` medido em AA nas duas pontas do gradiente (teste `tokens.test.ts`).

## Alternativas consideradas

| Alternativa | Prós | Contras |
| --- | --- | --- |
| Densidade responsiva (escolhida) | Aproveita o desktop sem sobrecarregar o celular; segue o padrão das fintechs pesquisadas | Mais componentes para manter e testar; testes precisam lidar com duas navegações no DOM (o jsdom não aplica media queries) |
| Manter "poucos elementos por tela" (0009) | Simples; menos código | Desktop vazio; não atende o pedido |
| Dashboard denso também no celular | Uma única composição | Tela pequena poluída; alvo de toque pequeno |
| Placeholders visuais ("Cobrar", "QR Code") desabilitados | Visual mais "cheio" | Passa desconfiança num app de dinheiro; promete o que não existe |

## Consequências

### Positivas

- Saldo, ações e resumo visíveis de uma vez no desktop; navegação ao alcance do polegar no celular.
- A regra de cor do 0009 (recebido teal com `+`, enviado neutro com `−`, vermelho só para erro) continua valendo em todos os componentes novos.

### Negativas / trade-offs

- Os links de navegação existem duas vezes no DOM (cabeçalho e barra inferior); testes precisam mirar a navegação certa (`within(nav)`).
- Mais componentes copiados do shadcn (`Avatar`, `Skeleton`, `DropdownMenu`) para manter.
- A comparação visual de layout (alturas, alinhamento) não é coberta por testes automatizados (sem E2E — ADR 0013).

### O que fazer se a decisão mudar

Novo ADR. A densidade está concentrada em `dashboard-page.tsx` (grid) e `app/` (shell e navegações); voltar a uma coluna é trocar as classes da grid.
