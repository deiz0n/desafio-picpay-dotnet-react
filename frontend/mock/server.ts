import http from 'node:http'
import { createMockServer } from './app.ts'

const port = Number.parseInt(process.env.PORT ?? '3000', 10)
const host = process.env.HOST ?? 'localhost'

const app = await createMockServer()
const server = http.createServer(app.listener)

server.listen(port, host, () => {
  console.log(`DuduPay Mock API rodando em http://${host}:${port}`)
})
