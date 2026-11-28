export const TOKEN_STORAGE_KEY = 'dudupay-token'

export function getToken(): string | null {
  try {
    const value = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!value) {
      return null
    }
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  } catch {
    return null
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token)
  } catch {
    // storage indisponível; sessão fica apenas em memória
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // storage indisponível
  }
}
