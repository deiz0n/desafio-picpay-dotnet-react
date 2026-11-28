import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/features/auth/auth-context'
import { formatShortDateTime } from '@/lib/date'
import { formatBRL, reaisToCents } from '@/lib/money'
import { isApiError } from '@/shared/api/api-error'
import {
  useRecipientSearch,
  useTransferMutation,
  type Recipient,
  type TransferResponse,
} from './api'
import { getTransferErrorMessage, mapTransferField } from './errors'
import {
  recipientSearchSchema,
  transferFormSchema,
  type TransferFormInput,
  type TransferFormValues,
} from './schemas'

type TransferStep =
  | { kind: 'form' }
  | { kind: 'review'; recipient: Recipient; amountCents: number }
  | { kind: 'success'; recipient: Recipient; transfer: TransferResponse }

function TransferSummary({
  recipient,
  amountCents,
}: {
  recipient: Recipient
  amountCents: number
}) {
  return (
    <dl className="space-y-4">
      <div>
        <dt className="text-sm text-muted-foreground">Destinatário</dt>
        <dd className="mt-1 flex flex-wrap items-center gap-2 font-medium">
          {recipient.name}
          <Badge variant="secondary">
            {recipient.type === 'merchant' ? 'Lojista' : 'Comum'}
          </Badge>
        </dd>
      </div>
      <div>
        <dt className="text-sm text-muted-foreground">Valor enviado</dt>
        <dd className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
          − {formatBRL(amountCents)}
        </dd>
      </div>
    </dl>
  )
}

export function TransferPage() {
  const { user } = useAuth()
  const [step, setStep] = useState<TransferStep>({ kind: 'form' })
  const [search, setSearch] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const sendingRef = useRef(false)
  const recipientQuery = useRecipientSearch(search)
  const transferMutation = useTransferMutation()
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    clearErrors,
    reset,
    formState: { errors },
  } = useForm<TransferFormInput, unknown, TransferFormValues>({
    resolver: zodResolver(transferFormSchema),
    defaultValues: { recipientSearch: '', amount: '' },
  })

  useEffect(() => {
    titleRef.current?.focus()
  }, [step.kind])

  // Uma mudança no input desativa a query anterior e remove seu resultado da UI.
  const recipient =
    search !== null && recipientQuery.isSuccess && !recipientQuery.isFetching
      ? recipientQuery.data.find((candidate) => candidate.id !== user?.id)
      : undefined

  const searchRecipient = () => {
    setServerError(null)
    const parsed = recipientSearchSchema.safeParse(getValues('recipientSearch'))
    if (!parsed.success) {
      setSearch(null)
      setError(
        'recipientSearch',
        { message: parsed.error.issues[0]?.message },
        { shouldFocus: true },
      )
      return
    }
    clearErrors('recipientSearch')
    if (search === parsed.data) {
      void recipientQuery.refetch()
    } else {
      setSearch(parsed.data)
    }
  }

  const review = (values: TransferFormValues) => {
    setServerError(null)
    if (!recipient || search !== values.recipientSearch) {
      setError(
        'recipientSearch',
        { message: 'Busque um destinatário antes de continuar.' },
        { shouldFocus: true },
      )
      return
    }
    if (!user || user.type !== 'common') {
      setServerError('Sua sessão não permite enviar transferências.')
      return
    }
    setStep({ kind: 'review', recipient, amountCents: values.amount })
  }

  const confirm = async () => {
    if (step.kind !== 'review' || sendingRef.current || !user) return
    sendingRef.current = true
    setServerError(null)
    try {
      const transfer = await transferMutation.mutateAsync({
        amountCents: step.amountCents,
        payer: user.id,
        payee: step.recipient.id,
      })
      setStep({ kind: 'success', recipient: step.recipient, transfer })
    } catch (error) {
      setServerError(getTransferErrorMessage(error))
      setStep({ kind: 'form' })
      if (isApiError(error)) {
        for (const fieldError of error.errors) {
          const field = mapTransferField(fieldError.field)
          if (field)
            setError(field, { type: 'server', message: fieldError.message })
        }
        if (
          error.code === 'invalid_value' ||
          error.code === 'insufficient_balance'
        ) {
          if (!error.errors.some((item) => item.field === 'value')) {
            setError('amount', {
              type: 'server',
              message: getTransferErrorMessage(error),
            })
          }
        }
        if (
          error.code === 'same_user' ||
          error.code === 'user_not_found' ||
          error.errors.some((item) => item.field === 'payee')
        ) {
          setSearch(null)
          if (!error.errors.some((item) => item.field === 'payee')) {
            setError('recipientSearch', {
              type: 'server',
              message: getTransferErrorMessage(error),
            })
          }
        }
      }
    } finally {
      sendingRef.current = false
    }
  }

  const startNewTransfer = () => {
    reset()
    setSearch(null)
    setServerError(null)
    transferMutation.reset()
    setStep({ kind: 'form' })
  }

  const title =
    step.kind === 'form'
      ? 'Transferir'
      : step.kind === 'review'
        ? 'Revisar transferência'
        : 'Transferência realizada!'

  return (
    <section aria-labelledby="transfer-title" className="mx-auto max-w-md">
      <Card>
        <CardHeader>
          <h2
            id="transfer-title"
            ref={titleRef}
            tabIndex={-1}
            className="text-xl font-semibold outline-none"
          >
            {title}
          </h2>
        </CardHeader>
        <CardContent>
          {step.kind === 'form' && (
            <form
              noValidate
              onSubmit={handleSubmit(review)}
              className="space-y-4"
            >
              {serverError && (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {serverError}
                </p>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="transfer-recipient">
                  E-mail, CPF ou CNPJ do destinatário
                </Label>
                <Input
                  id="transfer-recipient"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.recipientSearch)}
                  aria-describedby={`transfer-recipient-hint${errors.recipientSearch ? ' transfer-recipient-error' : ''}`}
                  {...register('recipientSearch', {
                    onChange: () => {
                      setSearch(null)
                      setServerError(null)
                      clearErrors('recipientSearch')
                    },
                  })}
                />
                <p
                  id="transfer-recipient-hint"
                  className="text-xs text-muted-foreground"
                >
                  Informe o e-mail completo, CPF ou CNPJ.
                </p>
                {errors.recipientSearch && (
                  <p
                    id="transfer-recipient-error"
                    className="text-xs text-destructive"
                  >
                    {errors.recipientSearch.message}
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  disabled={recipientQuery.isFetching}
                  onClick={searchRecipient}
                >
                  Buscar destinatário
                </Button>
              </div>
              {search !== null && recipientQuery.isFetching && (
                <p role="status">Buscando destinatário…</p>
              )}
              {search !== null &&
                recipientQuery.isError &&
                !recipientQuery.isFetching && (
                  <p role="alert" className="text-sm text-destructive">
                    Não foi possível buscar o destinatário. Tente novamente.
                  </p>
                )}
              {search !== null &&
                recipientQuery.isSuccess &&
                !recipientQuery.isFetching &&
                (recipient ? (
                  <div
                    role="status"
                    className="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3"
                  >
                    <span>{recipient.name}</span>
                    <Badge variant="secondary">
                      {recipient.type === 'merchant' ? 'Lojista' : 'Comum'}
                    </Badge>
                  </div>
                ) : (
                  <p role="status">
                    Nenhum destinatário encontrado para essa busca.
                  </p>
                ))}
              <div className="space-y-1.5">
                <Label htmlFor="transfer-amount">Valor (R$)</Label>
                <Input
                  id="transfer-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0,00"
                  aria-invalid={Boolean(errors.amount)}
                  aria-describedby={`transfer-amount-hint${errors.amount ? ' transfer-amount-error' : ''}`}
                  {...register('amount', {
                    onChange: () => {
                      setServerError(null)
                      clearErrors('amount')
                    },
                  })}
                />
                <p
                  id="transfer-amount-hint"
                  className="text-xs text-muted-foreground"
                >
                  Use vírgula ou ponto, sem separador de milhares.
                </p>
                {errors.amount && (
                  <p
                    id="transfer-amount-error"
                    className="text-xs text-destructive"
                  >
                    {errors.amount.message}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={recipientQuery.isFetching}>
                  Revisar transferência
                </Button>
                <Button asChild variant="outline">
                  <Link to="/">Cancelar</Link>
                </Button>
              </div>
            </form>
          )}
          {step.kind === 'review' && (
            <div className="space-y-6" aria-busy={transferMutation.isPending}>
              <p className="text-sm text-muted-foreground">
                Confira o destinatário e o valor antes de confirmar.
              </p>
              <TransferSummary
                recipient={step.recipient}
                amountCents={step.amountCents}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={transferMutation.isPending}
                  onClick={() => {
                    void confirm()
                  }}
                >
                  {transferMutation.isPending
                    ? 'Enviando…'
                    : 'Confirmar transferência'}
                </Button>
                <Button
                  variant="outline"
                  disabled={transferMutation.isPending}
                  onClick={() => setStep({ kind: 'form' })}
                >
                  Voltar e editar
                </Button>
              </div>
            </div>
          )}
          {step.kind === 'success' && (
            <div className="space-y-6">
              <p role="status" className="text-success">
                Transferência concluída com sucesso.
              </p>
              <TransferSummary
                recipient={step.recipient}
                amountCents={reaisToCents(step.transfer.value)}
              />
              <p className="text-sm text-muted-foreground">
                Transferência #{step.transfer.id} ·{' '}
                {formatShortDateTime(step.transfer.createdAt)}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <Link to="/">Ver dashboard</Link>
                </Button>
                <Button variant="outline" onClick={startNewTransfer}>
                  Nova transferência
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
