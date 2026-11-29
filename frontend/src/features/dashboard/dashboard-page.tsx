import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useAuth } from '@/features/auth/auth-context'
import { useRecentTransactions, useTransactionsSummary, useWallet } from './api'
import { BalanceCard } from './balance-card'
import { DashboardSkeleton } from './dashboard-skeleton'
import { QuickActions } from './quick-actions'
import { SummaryCard } from './summary-card'
import { TransactionList } from './transaction-list'

export function DashboardPage() {
  const { user } = useAuth()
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
    return <DashboardSkeleton />
  }

  // Densidade do ADR 0020: duas colunas no desktop, uma pilha no celular.
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-center">
        <BalanceCard balance={wallet.data.balance} />
        {user ? (
          <Card className="justify-center md:h-full">
            <CardContent>
              <QuickActions userType={user.type} />
            </CardContent>
          </Card>
        ) : null}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <SummaryCard summary={summary.data} />
        <TransactionList transactions={transactions.data} />
      </div>
    </div>
  )
}
