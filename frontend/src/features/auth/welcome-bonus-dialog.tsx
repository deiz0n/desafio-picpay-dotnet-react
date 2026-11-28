import { Sparkles } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { formatBRL } from '@/lib/money'

const WELCOME_BONUS_CENTS = 100_000

interface WelcomeBonusDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function WelcomeBonusDialog({
  open,
  onOpenChange,
}: WelcomeBonusDialogProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs" />
        <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-lg outline-none">
          <div className="flex flex-col items-center space-y-4 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-primary/15 text-brand">
              <Sparkles className="size-6" aria-hidden="true" />
            </div>

            <div className="space-y-1.5">
              <DialogPrimitive.Title className="text-lg font-semibold">
                Bônus de boas-vindas!
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-sm text-muted-foreground">
                Sua conta DuduPay já nasceu com um crédito inicial disponível na
                carteira:
              </DialogPrimitive.Description>
            </div>

            <p className="text-3xl font-semibold text-success tabular-nums">
              + {formatBRL(WELCOME_BONUS_CENTS)}
            </p>

            <DialogPrimitive.Close asChild>
              <Button type="button" className="w-full">
                Começar a usar
              </Button>
            </DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
