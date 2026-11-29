import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { useId } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { formatMonthYear } from '@/lib/date'
import { formatBRL } from '@/lib/money'
import { cn } from '@/lib/utils'
import type { TransactionsSummaryResponse } from './api'
import { getMonthSummary } from './summary'

function signed(cents: number): string {
  if (cents > 0) return `+ ${formatBRL(cents)}`
  if (cents < 0) return `− ${formatBRL(-cents)}`
  return formatBRL(0)
}

/**
 * Resumo do mês: entradas x saídas numa barra proporcional (CSS puro, sem lib
 * de gráfico — entrevista do goal 11) e o saldo do mês. A barra é uma imagem
 * para o leitor de tela, com as porcentagens no nome acessível.
 */
export function SummaryCard({
  summary,
}: {
  summary: TransactionsSummaryResponse
}) {
  const titleId = useId()
  const { receivedCents, sentCents, netCents, receivedPercent, sentPercent } =
    getMonthSummary(summary)
  const hasMovement = receivedCents + sentCents > 0

  return (
    <Card role="region" aria-labelledby={titleId}>
      <CardHeader>
        <h2 id={titleId} className="font-medium">
          Resumo de {formatMonthYear(summary.month)}
        </h2>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid grid-cols-2 gap-3 tabular-nums">
          <div className="rounded-xl bg-muted p-3">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ArrowDownLeft
                className="size-3.5 text-success"
                aria-hidden="true"
              />
              Recebido
            </dt>
            <dd className="mt-1 font-semibold text-success">
              + {formatBRL(receivedCents)}
            </dd>
          </div>
          <div className="rounded-xl bg-muted p-3">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
              Enviado
            </dt>
            <dd className="mt-1 font-semibold">− {formatBRL(sentCents)}</dd>
          </div>
        </dl>

        {hasMovement ? (
          <div
            role="img"
            aria-label={`Recebido ${receivedPercent}% e enviado ${sentPercent}% da movimentação do mês`}
            className="flex h-2.5 gap-1 overflow-hidden rounded-full"
          >
            <span
              className="h-full rounded-full bg-success transition-[width] duration-700 ease-out"
              style={{ width: `${receivedPercent}%` }}
            />
            <span
              className="h-full rounded-full bg-foreground/25 transition-[width] duration-700 ease-out"
              style={{ width: `${sentPercent}%` }}
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Sem movimentação neste mês.
          </p>
        )}

        <div className="flex items-baseline justify-between gap-3 border-t border-border pt-4">
          <p className="text-sm text-muted-foreground">Saldo do mês</p>
          <p
            className={cn(
              'text-lg font-semibold tabular-nums',
              netCents > 0 && 'text-success',
            )}
          >
            {signed(netCents)}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
