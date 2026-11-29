import { describe, expect, it } from 'vitest'
import { ENTER_ANIMATION, staggerStyle } from '@/lib/motion'

describe('motion', () => {
  it('ENTER_ANIMATION só anima com motion-safe e segura o estado inicial até o atraso', () => {
    const classes = ENTER_ANIMATION.split(' ')

    expect(classes.length).toBeGreaterThan(0)
    // Toda classe é condicionada: quem pede menos movimento não vê nada.
    expect(classes.every((name) => name.startsWith('motion-safe:'))).toBe(true)
    expect(classes).toContain('motion-safe:animate-in')
    // Sem fill-mode-both o item apareceria, sumiria e só então entraria.
    expect(classes).toContain('motion-safe:fill-mode-both')
  })

  it('staggerStyle atrasa cada item um passo a mais', () => {
    expect(staggerStyle(0)).toEqual({ animationDelay: '0ms' })
    expect(staggerStyle(1)).toEqual({ animationDelay: '60ms' })
    expect(staggerStyle(2, 40)).toEqual({ animationDelay: '80ms' })
  })

  it('staggerStyle tem teto: listas longas não ficam esperando para aparecer', () => {
    expect(staggerStyle(50)).toEqual({ animationDelay: '360ms' })
  })
})
