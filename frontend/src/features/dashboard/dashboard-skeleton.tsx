import { Skeleton } from '@/components/ui/skeleton'

/**
 * Esqueleto no mesmo formato do dashboard: quando os dados chegam, nada
 * "pula" de lugar. O texto oculto é o que o leitor de tela anuncia.
 */
export function DashboardSkeleton() {
  return (
    <div role="status" className="grid gap-4">
      <span className="sr-only">Carregando dados da conta…</span>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-xl" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Skeleton className="h-56 rounded-xl" />
        <div className="space-y-3 rounded-xl p-4 ring-1 ring-foreground/10">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-1/2" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
