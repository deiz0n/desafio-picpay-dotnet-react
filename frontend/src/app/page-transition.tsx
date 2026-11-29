import { ViewTransition, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { usePrefersReducedMotion } from '@/lib/use-prefers-reduced-motion'
import { cn } from '@/lib/utils'

function supportsViewTransitions(): boolean {
  return typeof document.startViewTransition === 'function'
}

/**
 * Anima a troca de página (ADR 0021).
 *
 * - Com View Transitions: o `<ViewTransition>` do React marca a página que sai
 *   (`page-exit`) e a que entra (`page-enter`); o navegador tira um "print" das
 *   duas e as classes em `index.css` animam o cruzamento. O React Router já
 *   envolve a navegação em `startTransition`, que é o gatilho.
 * - Sem View Transitions (Firefox, por exemplo): a página nova entra com uma
 *   animação CSS do `tw-animate-css`; a que sai some sem animação.
 *
 * Em ambos os casos a `key` é a rota: mudar de rota desmonta a página antiga e
 * monta a nova, e é a montagem que dispara a animação de entrada.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const reduceMotion = usePrefersReducedMotion()

  if (supportsViewTransitions()) {
    return (
      <ViewTransition
        key={pathname}
        enter="page-enter"
        exit="page-exit"
        default="none"
      >
        <div>{children}</div>
      </ViewTransition>
    )
  }

  return (
    <div
      key={pathname}
      data-page-transition="fallback"
      className={cn(
        !reduceMotion &&
          'animate-in duration-200 ease-out fade-in slide-in-from-bottom-2',
      )}
    >
      {children}
    </div>
  )
}
