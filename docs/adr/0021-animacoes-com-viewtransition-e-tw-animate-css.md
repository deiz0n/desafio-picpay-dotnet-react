# 0021 — Animações com `<ViewTransition>` do React e `tw-animate-css`

- **Status:** accepted
- **Data:** 2026-11-28
- **Spec de origem:** [11 — Redesign do shell e do dashboard com animações](../specs/11-redesign-e-animacoes.md)
- **Substitui:** —

## Contexto

O usuário pediu animações nas transições (troca de página e entrada de conteúdo). Requisitos:

- não piorar a acessibilidade: quem pede `prefers-reduced-motion` não pode ver movimento — e o React **não** desliga animações sozinho;
- não atrasar a navegação (fintech: o usuário quer ver o saldo, não a animação);
- preferir o que a plataforma já oferece a "mágica" de biblioteca (propósito didático do projeto);
- continuar testável no Vitest + jsdom (ADR 0013), que não executa animações nem View Transitions.

O projeto usa React 19.3 (que exporta `<ViewTransition>` estável) e React Router 7 com `BrowserRouter`, que já envolve cada navegação em `startTransition` — o gatilho do `<ViewTransition>`. O `tw-animate-css` já estava instalado (shadcn/ui).

## Decisão

Vamos usar o **`<ViewTransition>` do React** para a troca de página e o **`tw-animate-css`** para animações de componentes, sempre respeitando `prefers-reduced-motion`:

- **Rotas:** `<PageTransition>` envolve o `<Outlet/>` com `<ViewTransition key={pathname} enter="page-enter" exit="page-exit" default="none">`; as classes animam `::view-transition-old/new` em `index.css` (saída 120 ms, entrada 220 ms com 60 ms de atraso).
- **Fallback:** navegador sem `document.startViewTransition` → `div` com `key={pathname}` e animação de entrada do `tw-animate-css` (a página que sai não anima). Com reduced-motion, o fallback não recebe classe de animação.
- **Conteúdo:** entrada em cascata com `ENTER_ANIMATION` (classes todas `motion-safe:`) e `staggerStyle(i)` (atraso por item, com teto de 360 ms). Microinterações: contador do sino, dropdown, barra do resumo.
- **Reduced-motion global:** `@media (prefers-reduced-motion: reduce)` em `index.css` zera as animações de View Transitions (`animation: none`) e reduz animações/transições CSS a `0.01ms` — não `none`, para preservar `animationend`/`transitionend`, dos quais o Radix depende para desmontar diálogos.

## Alternativas consideradas

| Alternativa | Prós | Contras |
| --- | --- | --- |
| `<ViewTransition>` + `tw-animate-css` (escolhida) | Zero dependência nova; API recomendada pelo React e pelo React Router (as props `viewTransition` do router estão sendo depreciadas); anima saída e entrada nos navegadores com suporte | Navegadores sem View Transitions só animam a entrada; Voltar/Avançar do navegador pode não animar (React pula transições de `popstate`); efeito não verificável no jsdom |
| Biblioteca `motion` (ex-Framer Motion) | Anima entrada e saída em qualquer navegador; API declarativa | ~35 kB a mais; "mágica" de biblioteca; mais uma API para aprender e manter |
| Só CSS com remontagem por `key` | Simples e testável | Não anima a saída da página anterior em nenhum navegador |

## Consequências

### Positivas

- Nenhuma dependência nova; o custo no bundle é só CSS.
- Acessibilidade garantida por regra global + `motion-safe:` em toda classe de entrada; testada (`styles/motion.test.ts`, `page-transition.test.tsx`, `lib/motion.test.ts`).

### Negativas / trade-offs

- Os testes provam **classes, escolha de caminho e atrasos**, não o efeito visual; a verificação visual é manual (`npm run mock` + `npm run dev`).
- Firefox (sem View Transitions na data desta decisão) não anima a saída da página.
- `<ViewTransition>` é API recente; mudanças de comportamento do React podem exigir ajuste em `page-transition.tsx`.

### O que fazer se a decisão mudar

Novo ADR. A troca de página está isolada em `app/page-transition.tsx`; as animações de conteúdo em `lib/motion.ts`. Migrar para `motion` seria trocar esses dois pontos.
