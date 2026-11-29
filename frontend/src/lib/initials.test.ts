import { describe, expect, it } from 'vitest'
import { getInitials } from '@/lib/initials'

describe('getInitials', () => {
  it('usa a primeira letra do primeiro e do último nome', () => {
    expect(getInitials('Maria da Silva')).toBe('MS')
  })

  it('usa só uma letra quando há um único nome', () => {
    expect(getInitials('Loja')).toBe('L')
  })

  it('ignora espaços extras e devolve maiúsculas', () => {
    expect(getInitials('  joão   pedro  ')).toBe('JP')
  })

  it('preserva letras acentuadas', () => {
    expect(getInitials('Érica Ândrade')).toBe('ÉÂ')
  })

  it('devolve string vazia para nome vazio', () => {
    expect(getInitials('   ')).toBe('')
  })
})
