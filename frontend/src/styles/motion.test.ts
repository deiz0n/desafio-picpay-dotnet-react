import { describe, expect, it } from 'vitest'
import css from '@/index.css?raw'

// O React não desliga animações sozinho para quem pede menos movimento
// (ADR 0021). Essa regra mora no CSS global e o jsdom não aplica media
// queries, então vigiamos o texto do arquivo.
function blocoReducedMotion(): string {
  const inicio = css.indexOf('@media (prefers-reduced-motion: reduce)')
  if (inicio === -1) return ''
  // O bloco termina no primeiro "}" sozinho numa linha (fechamento do @media).
  const fim = css.indexOf('\n}', inicio)
  return css.slice(inicio, fim)
}

describe('movimento (prefers-reduced-motion)', () => {
  it('existe uma regra global para prefers-reduced-motion: reduce', () => {
    expect(blocoReducedMotion()).not.toBe('')
  })

  it('desliga as animações das transições de rota (View Transitions)', () => {
    const bloco = blocoReducedMotion()
    expect(bloco).toContain('::view-transition-old(*)')
    expect(bloco).toContain('::view-transition-new(*)')
    expect(bloco).toMatch(/animation:\s*none/)
  })

  it('zera a duração das animações e transições CSS dos componentes', () => {
    const bloco = blocoReducedMotion()
    expect(bloco).toMatch(/animation-duration:\s*0\.01ms\s*!important/)
    expect(bloco).toMatch(/transition-duration:\s*0\.01ms\s*!important/)
  })
})
