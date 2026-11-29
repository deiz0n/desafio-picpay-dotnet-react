import { ArrowDownLeft, ArrowUpRight, Gift } from 'lucide-react'
import { useId } from 'react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { formatTime } from '@/lib/date'
import { getInitials } from '@/lib/initials'
import { formatBRL, reaisToCents } from '@/lib/money'
import { ENTER_ANIMATION, staggerStyle } from '@/lib/motion'
import { cn } from '@/lib/utils'
import type { TransactionItem } from './api'
import { groupTransactionsByDay } from './group-by-day'

function TransactionRow({
  transaction,
  index,
}: {
  transaction: TransactionItem
  /** Posição na lista inteira (não no dia): a cascata atravessa os grupos. */
  index: number
}) {
  const isWelcome = transaction.kind === 'welcome_credit'
  const incoming = transaction.kind !== 'sent'
  const DirectionIcon = incoming ? ArrowDownLeft : ArrowUpRight
  const name = isWelcome
    ? 'Crédito de boas-vindas'
    : (transaction.counterparty?.name ?? 'Usuário')
  const label = isWelcome ? 'Boas-vindas' : incoming ? 'Recebido' : 'Enviado'
  const value = formatBRL(reaisToCents(transaction.value))

  return (
    <li
      aria-label={name}
      className={cn('flex items-center gap-3 py-3', ENTER_ANIMATION)}
      style={staggerStyle(index)}
    >
      <span className="relative shrink-0">
        <Avatar className="size-10">
          <AvatarFallback
            className={cn(isWelcome && 'bg-primary/10 text-brand')}
          >
            {isWelcome ? (
              <Gift className="size-4" aria-hidden="true" />
            ) : (
              getInitials(name)
            )}
          </AvatarFallback>
        </Avatar>
        {/* Seta de direção: pista que não depende só da cor (ADR 0009). */}
        {!isWelcome ? (
          <span
            className={cn(
              'absolute -right-0.5 -bottom-0.5 grid size-4.5 place-items-center rounded-full bg-card ring-2 ring-card',
              incoming ? 'text-success' : 'text-muted-foreground',
            )}
          >
            <DirectionIcon className="size-3" aria-hidden="true" />
          </span>
        ) : null}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{name}</p>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant={incoming ? 'success' : 'secondary'}>{label}</Badge>
          <time dateTime={transaction.createdAt}>
            {formatTime(transaction.createdAt)}
          </time>
        </p>
      </div>

      <span
        className={cn(
          'shrink-0 font-semibold tabular-nums',
          incoming && 'text-success',
        )}
      >
        {incoming ? '+' : '−'} {value}
      </span>
    </li>
  )
}

export function TransactionList({
  transactions,
}: {
  transactions: TransactionItem[]
}) {
  const titleId = useId()
  const groups = groupTransactionsByDay(transactions)

  return (
    <Card role="region" aria-labelledby={titleId}>
      <CardHeader>
        <h2 id={titleId} className="font-medium">
          Últimas movimentações
        </h2>
      </CardHeader>
      <CardContent>
        {groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma movimentação registrada até o momento.
          </p>
        ) : (
          <div className="space-y-4">
            {groups.map((group) => (
              <section
                key={group.key}
                aria-labelledby={`${titleId}-${group.key}`}
              >
                <h3
                  id={`${titleId}-${group.key}`}
                  className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                >
                  {group.label}
                </h3>
                <ul className="divide-y divide-border">
                  {group.items.map((transaction, position) => (
                    <TransactionRow
                      key={transaction.id}
                      transaction={transaction}
                      index={group.startIndex + position}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
