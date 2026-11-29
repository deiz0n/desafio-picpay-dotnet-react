import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockMatchMedia } from '@/test/match-media'
import { PageTransition } from './page-transition'

function Shell() {
  return (
    <>
      <nav>
        <Link to="/">Ir para A</Link>
        <Link to="/b">Ir para B</Link>
      </nav>
      <PageTransition>
        <Outlet />
      </PageTransition>
    </>
  )
}

function renderRoutes() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="/" element={<h2>Página A</h2>} />
          <Route path="/b" element={<h2>Página B</h2>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

const wrapperDe = (texto: string) =>
  screen.getByRole('heading', { name: texto }).closest('[data-page-transition]')

describe('PageTransition', () => {
  afterEach(() => {
    // `startViewTransition` só existe nos testes que o simulam.
    Reflect.deleteProperty(document, 'startViewTransition')
  })

  it('sem View Transitions no navegador: usa o fallback CSS e remonta a página a cada rota', async () => {
    const user = userEvent.setup()
    mockMatchMedia(false)
    renderRoutes()

    const antes = wrapperDe('Página A')
    expect(antes).toHaveAttribute('data-page-transition', 'fallback')
    expect(antes).toHaveClass('animate-in', 'fade-in')

    await user.click(screen.getByRole('link', { name: 'Ir para B' }))

    expect(
      screen.queryByRole('heading', { name: 'Página A' }),
    ).not.toBeInTheDocument()
    const depois = wrapperDe('Página B')
    expect(depois).toHaveClass('animate-in', 'fade-in')
    // Elemento novo (key = rota): é isso que faz a animação de entrada rodar de novo.
    expect(depois).not.toBe(antes)
  })

  it('com prefers-reduced-motion: o fallback não aplica classe de animação', () => {
    mockMatchMedia(false, { reduzMovimento: true })
    renderRoutes()

    const wrapper = wrapperDe('Página A')
    expect(wrapper).toHaveAttribute('data-page-transition', 'fallback')
    expect(wrapper).not.toHaveClass('animate-in')
  })

  it('com View Transitions no navegador: não usa o wrapper de fallback e navega normalmente', async () => {
    const user = userEvent.setup()
    mockMatchMedia(false)
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: vi.fn(),
    })
    renderRoutes()

    expect(wrapperDe('Página A')).toBeNull()

    await user.click(screen.getByRole('link', { name: 'Ir para B' }))

    expect(
      await screen.findByRole('heading', { name: 'Página B' }),
    ).toBeInTheDocument()
    expect(wrapperDe('Página B')).toBeNull()
  })
})
