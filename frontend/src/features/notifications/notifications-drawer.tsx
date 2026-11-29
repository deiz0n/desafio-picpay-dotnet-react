import { ArrowDownLeft, Bell, Check, CheckCheck, X } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatShortDateTime } from '@/lib/date'
import { formatBRL, reaisToCents } from '@/lib/money'
import { cn } from '@/lib/utils'
import { isApiError } from '@/shared/api/api-error'
import { useNotificationsDrawer } from './drawer-context'
import { useNotifications } from './hooks'

function buildBellLabel(unreadCount: number): string {
  if (unreadCount <= 0) {
    return 'Notificações'
  }
  if (unreadCount === 1) {
    return 'Notificações (1 não lida)'
  }
  return `Notificações (${unreadCount} não lidas)`
}

function resolveReadErrorMessage(error: unknown): string {
  if (isApiError(error) && error.status === 404) {
    return 'Esta notificação não está mais disponível. A lista foi atualizada.'
  }
  if (isApiError(error)) {
    return error.detail
  }
  return 'Não foi possível atualizar a notificação. Tente novamente.'
}

export function NotificationsDrawer() {
  const [localOpen, setLocalOpen] = useState(false)
  const shared = useNotificationsDrawer()
  const open = shared?.open ?? localOpen
  const setOpen = shared?.setOpen ?? setLocalOpen
  const {
    items,
    unreadCount,
    isInitialLoading,
    isInitialError,
    isRefreshError,
    refetch,
    isMarking,
    readError,
    clearReadError,
    markRead,
    markAllRead,
  } = useNotifications()

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (!nextOpen) {
      clearReadError()
    }
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={buildBellLabel(unreadCount)}
          className="relative"
        >
          <Bell className="size-4" aria-hidden="true" />
          {unreadCount > 0 ? (
            <span
              // key = contador: um número novo remonta o selo e ele "salta" de novo.
              key={unreadCount}
              aria-hidden="true"
              className="motion-safe:animate-in motion-safe:zoom-in-50 motion-safe:duration-300 absolute -top-1 -right-1 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-4 font-semibold text-primary-foreground tabular-nums"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </Button>
      </DialogPrimitive.Trigger>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs" />
        <DialogPrimitive.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-card text-card-foreground shadow-xl outline-none">
          <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-4">
            <div className="space-y-1">
              <DialogPrimitive.Title className="text-base font-semibold">
                Notificações
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-xs text-muted-foreground">
                Transferências recebidas na sua conta.
              </DialogPrimitive.Description>
            </div>

            <DialogPrimitive.Close asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Fechar notificações"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </DialogPrimitive.Close>
          </div>

          {unreadCount > 0 ? (
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2.5">
              <span className="text-xs text-muted-foreground">
                {unreadCount === 1 ? '1 não lida' : `${unreadCount} não lidas`}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isMarking}
                onClick={() => {
                  clearReadError()
                  void markAllRead().catch(() => {})
                }}
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                <span>Marcar todas como lidas</span>
              </Button>
            </div>
          ) : null}

          {readError ? (
            <div
              role="alert"
              className="mx-4 mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {resolveReadErrorMessage(readError)}
            </div>
          ) : null}

          {isRefreshError ? (
            <div
              role="alert"
              className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <span>Não foi possível atualizar as notificações.</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void refetch()
                }}
              >
                Tentar novamente
              </Button>
            </div>
          ) : null}

          <div className="flex-1 overflow-y-auto px-4 py-3">
            {isInitialLoading ? (
              <p
                role="status"
                className="py-8 text-center text-sm text-muted-foreground"
              >
                Carregando notificações…
              </p>
            ) : isInitialError ? (
              <div
                role="alert"
                className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-center"
              >
                <p className="text-sm text-destructive">
                  Não foi possível carregar suas notificações.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void refetch()
                  }}
                >
                  Tentar novamente
                </Button>
              </div>
            ) : items.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Você ainda não recebeu nenhuma notificação.
              </p>
            ) : (
              <ul
                aria-label="Lista de notificações"
                className="divide-y divide-border"
              >
                {items.map((item) => {
                  const titleId = `notif-title-${item.id}`
                  const formattedValue = formatBRL(reaisToCents(item.value))
                  const accessibleValue = formattedValue.replace(/\u00a0/g, ' ')
                  return (
                    <li
                      key={item.id}
                      aria-labelledby={titleId}
                      className={cn(
                        'space-y-2 py-3.5 transition-colors',
                        !item.read && 'rounded-lg bg-primary/5 px-2.5',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <ArrowDownLeft
                            aria-hidden="true"
                            className="mt-0.5 size-4 shrink-0 text-success"
                          />
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                id={titleId}
                                className="text-sm font-medium text-foreground"
                              >
                                {item.from.name}
                              </span>
                              <Badge
                                variant={item.read ? 'secondary' : 'success'}
                              >
                                {item.read ? 'Lida' : 'Não lida'}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {formatShortDateTime(item.createdAt)}
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 text-sm font-semibold text-success tabular-nums">
                          + {formattedValue}
                        </span>
                      </div>

                      {!item.read ? (
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Marcar notificação de ${item.from.name} (${accessibleValue}) como lida`}
                            disabled={isMarking}
                            onClick={() => {
                              clearReadError()
                              void markRead(item.id).catch(() => {})
                            }}
                          >
                            <Check className="size-3.5" aria-hidden="true" />
                            <span>Marcar como lida</span>
                          </Button>
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
