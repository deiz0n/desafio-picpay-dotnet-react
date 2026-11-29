import type { CSSProperties } from 'react'

/**
 * Entrada de conteúdo (ADR 0021): aparece e sobe um pouco. Toda classe tem
 * `motion-safe:`, então quem pede menos movimento vê o conteúdo parado.
 * `fill-mode-both` mantém o item invisível durante o atraso da cascata.
 */
export const ENTER_ANIMATION = [
  'motion-safe:animate-in',
  'motion-safe:fade-in',
  'motion-safe:slide-in-from-bottom-2',
  'motion-safe:duration-300',
  'motion-safe:ease-out',
  'motion-safe:fill-mode-both',
].join(' ')

const MAX_DELAY_MS = 360

/**
 * Atraso da cascata: cada item entra `step` ms depois do anterior, até um teto
 * (numa lista longa o último item não pode demorar para aparecer).
 */
export function staggerStyle(index: number, step = 60): CSSProperties {
  return { animationDelay: `${Math.min(index * step, MAX_DELAY_MS)}ms` }
}
