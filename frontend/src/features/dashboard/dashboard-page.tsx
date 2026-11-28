import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { useAuth } from '@/features/auth/auth-context'
import { formatMonthYear, formatShortDateTime } from '@/lib/date'
import { formatBRL, reaisToCents } from '@/lib/money'
import { useRecentTransactions, useTransactionsSummary, useWallet } from './api'

const money = (value: number) => formatBRL(reaisToCents(value))

export function DashboardPage() {
  const { user } = useAuth()
  const [showBalance, setShowBalance] = useState(true)
  const wallet = useWallet()
  const summary = useTransactionsSummary()
  const transactions = useRecentTransactions()
  const queries = [wallet, summary, transactions]

  if (queries.some((query) => query.isError)) {
    return (
      <div role="alert" className="grid gap-3">
        <p>Não foi possível carregar os dados da conta.</p>
        <div>
          <Button
            onClick={() => {
              void Promise.all(
                queries
                  .filter((query) => query.isError)
                  .map((query) => query.refetch()),
              )
            }}
          >
            Tentar novamente
          </Button>
        </div>
      </div>
    )
  }

  if (!wallet.data || !summary.data || !transactions.data) {
    return <p role="status">Carregando dados da conta…</p>
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <h2 className="font-medium">Saldo disponível</h2>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-4">
          <p className="text-3xl font-semibold tabular-nums">
            {showBalance ? money(wallet.data.balance) : '••••••'}
          </p>
          <Button
            variant="outline"
            onClick={() => setShowBalance(!showBalance)}
          >
            {showBalance ? 'Ocultar saldo' : 'Mostrar saldo'}
          </Button>
          {user?.type === 'common' && (
            <Button asChild>
              <Link to="/transferir">Nova transferência</Link>
            </Button>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <h2 className="font-medium">
            Resumo de {formatMonthYear(summary.data.month)}
          </h2>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-6 tabular-nums">
          <p>
            Recebido:{' '}
            <span className="text-success">
              + {money(summary.data.received)}
            </span>
          </p>
          <p>Enviado: − {money(summary.data.sent)}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <h2 className="font-medium">Últimas movimentações</h2>
        </CardHeader>
        <CardContent>
          {transactions.data.length === 0 ? (
            <p>Nenhuma movimentação registrada até o momento.</p>
          ) : (
            <ul
              aria-label="Últimas movimentações"
              className="divide-y divide-border"
            >
              {transactions.data.map((transaction) => {
                const incoming = transaction.kind !== 'sent'
                const DirectionIcon = incoming ? ArrowDownLeft : ArrowUpRight
                const name =
                  transaction.kind === 'welcome_credit'
                    ? 'Crédito de boas-vindas'
                    : (transaction.counterparty?.name ?? 'Usuário')
                const label =
                  transaction.kind === 'welcome_credit'
                    ? 'Boas-vindas'
                    : incoming
                      ? 'Recebido'
                      : 'Enviado'
                return (
                  <li
                    key={transaction.id}
                    aria-label={name}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p>
                        <DirectionIcon
                          aria-hidden="true"
                          className={
                            incoming
                              ? 'mr-2 inline size-4 text-success'
                              : 'mr-2 inline size-4'
                          }
                        />
                        {name}{' '}
                        <Badge variant={incoming ? 'success' : 'secondary'}>
                          {label}
                        </Badge>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatShortDateTime(transaction.createdAt)}
                      </p>
                    </div>
                    <span
                      className={
                        incoming
                          ? 'font-medium text-success tabular-nums'
                          : 'font-medium tabular-nums'
                      }
                    >
                      {incoming ? '+' : '−'} {money(transaction.value)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
