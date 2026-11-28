declare module 'json-server/lib/app.js' {
  import type { IncomingMessage, ServerResponse } from 'node:http'
  import type { Low } from 'lowdb'

  export interface TinyHttpLikeApp {
    handler: (req: IncomingMessage, res: ServerResponse) => void
  }

  export function createApp<T extends object>(
    db: Low<T>,
    options?: { logger?: boolean; static?: string[] },
  ): TinyHttpLikeApp
}
