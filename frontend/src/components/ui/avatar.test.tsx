import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'

describe('Avatar', () => {
  it('mostra o fallback (iniciais) quando não há imagem', () => {
    render(
      <Avatar data-testid="avatar">
        <AvatarFallback>MS</AvatarFallback>
      </Avatar>,
    )

    expect(screen.getByText('MS')).toBeInTheDocument()
    expect(screen.getByTestId('avatar')).toHaveAttribute('data-slot', 'avatar')
  })
})

describe('Skeleton', () => {
  it('é decorativo (escondido do leitor de tela) e pulsa só com motion-safe', () => {
    render(<Skeleton data-testid="skeleton" className="h-4 w-20" />)

    const skeleton = screen.getByTestId('skeleton')
    expect(skeleton).toHaveAttribute('aria-hidden', 'true')
    expect(skeleton).toHaveClass('motion-safe:animate-pulse', 'h-4', 'w-20')
  })
})
