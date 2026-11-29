import { Eye, EyeOff } from 'lucide-react'
import { useId, useState } from 'react'
import { formatBRL, reaisToCents } from '@/lib/money'

/**
 * Card de saldo "herói" (ADR 0020): o número mais importante da tela, sobre o
 * gradiente da marca. Texto com contraste AA medido em tokens.test.ts.
 */
export function BalanceCard({ balance }: { balance: number }) {
  const [visible, setVisible] = useState(true)
  const titleId = useId()

  return (
    <section
      aria-labelledby={titleId}
      className="relative h-full overflow-hidden rounded-2xl bg-linear-to-br from-hero-from to-hero-to p-6 text-hero-foreground shadow-lg shadow-primary/20"
    >
      {/* Círculos decorativos: só textura, por isso aria-hidden. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-white/10"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -bottom-24 size-56 rounded-full bg-white/5"
      />

      <div className="relative flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-sm font-medium">
          Saldo disponível
        </h2>
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? 'Ocultar saldo' : 'Mostrar saldo'}
          className="grid size-9 place-items-center rounded-full bg-white/15 transition-colors outline-none hover:bg-white/25 focus-visible:ring-3 focus-visible:ring-white/60"
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <p className="relative mt-4 text-4xl font-semibold tracking-tight tabular-nums">
        {visible ? (
          formatBRL(reaisToCents(balance))
        ) : (
          <>
            <span aria-hidden="true">••••••</span>
            <span className="sr-only">Saldo oculto</span>
          </>
        )}
      </p>
    </section>
  )
}
