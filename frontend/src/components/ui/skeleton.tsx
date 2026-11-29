import * as React from 'react'
import { cn } from 'cn'

/**
 * Bloco cinza no formato do conteúdo que ainda vai chegar. É decorativo:
 * quem anuncia "carregando" ao leitor de tela é o contêiner (role="status").
 */
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn('rounded-md bg-muted motion-safe:animate-pulse', className)}
      {...props}
    />
  )
}

export { Skeleton }
