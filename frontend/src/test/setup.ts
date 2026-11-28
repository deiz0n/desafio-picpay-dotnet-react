import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { mswServer } from './msw'

beforeAll(() => {
  mswServer.listen({
    onUnhandledFrame({ frame, defaults }) {
      if (
        frame.protocol === 'http' &&
        typeof frame.data === 'object' &&
        frame.data !== null &&
        'request' in frame.data &&
        frame.data.request instanceof Request &&
        new URL(frame.data.request.url).hostname === '127.0.0.1'
      ) {
        return
      }
      defaults.error()
    },
  })
})

// Sem `globals: true` o Testing Library não limpa o DOM sozinho entre os testes.
// Também zeramos o que o tema deixa no navegador simulado (jsdom), senão um
// teste herdaria a escolha de tema do anterior.
afterEach(() => {
  mswServer.resetHandlers()
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.classList.remove('dark')
  document.documentElement.style.removeProperty('color-scheme')
})

afterAll(() => {
  mswServer.close()
})
