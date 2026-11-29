import { vi } from 'vitest'

// O jsdom não implementa `window.matchMedia`. Este helper simula a preferência
// de tema do sistema (e, opcionalmente, a de menos movimento) e permite "mudar"
// a preferência de tema no meio do teste.
export function mockMatchMedia(
  prefereEscuro: boolean,
  { reduzMovimento = false }: { reduzMovimento?: boolean } = {},
) {
  let atual = prefereEscuro
  const ouvintes = new Set<(evento: MediaQueryListEvent) => void>()

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((consulta: string) => ({
      get matches() {
        if (consulta.includes('prefers-reduced-motion: reduce'))
          return reduzMovimento
        return consulta.includes('prefers-color-scheme: dark') ? atual : false
      },
      media: consulta,
      addEventListener: (
        _tipo: string,
        ouvinte: (evento: MediaQueryListEvent) => void,
      ) => ouvintes.add(ouvinte),
      removeEventListener: (
        _tipo: string,
        ouvinte: (evento: MediaQueryListEvent) => void,
      ) => ouvintes.delete(ouvinte),
    })),
  })

  return {
    mudarSistemaPara(escuro: boolean) {
      atual = escuro
      ouvintes.forEach((ouvinte) =>
        ouvinte({ matches: escuro } as MediaQueryListEvent),
      )
    },
  }
}
