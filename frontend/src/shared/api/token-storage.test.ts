import { describe, expect, it, vi } from 'vitest'
import {
  clearToken,
  getToken,
  setToken,
  TOKEN_STORAGE_KEY,
} from './token-storage'

describe('token-storage', () => {
  it('lê, grava e remove o token no localStorage', () => {
    expect(getToken()).toBeNull()

    setToken('mock-token-1')
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('mock-token-1')
    expect(getToken()).toBe('mock-token-1')

    clearToken()
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
    expect(getToken()).toBeNull()
  })

  it('ignora valor vazio salvo no localStorage e retorna null', () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, '   ')
    expect(getToken()).toBeNull()
  })

  it('não quebra quando o localStorage lança erro', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage bloqueado')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage bloqueado')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('storage bloqueado')
    })

    expect(getToken()).toBeNull()
    expect(() => setToken('mock-token-1')).not.toThrow()
    expect(() => clearToken()).not.toThrow()
  })
})
