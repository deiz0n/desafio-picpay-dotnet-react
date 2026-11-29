import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const FRONTEND_DIR = path.resolve(import.meta.dirname, '..')
const REPO_ROOT = path.resolve(FRONTEND_DIR, '..')
const IMAGE_TAG = `dudupay-frontend-test:${Date.now()}`
const CUSTOM_API_URL = 'http://api.dudupay.test:5000'

interface DockerRunner {
  exec(args: string[], extraEnv?: Record<string, string>): string
  toDockerPath(hostPath: string): string
}

function createDockerRunner(): DockerRunner {
  try {
    execFileSync('docker', ['info', '--format', '{{.ServerVersion}}'], {
      stdio: 'pipe',
    })
    return {
      exec: (args, extraEnv) =>
        execFileSync('docker', args, {
          encoding: 'utf-8',
          stdio: 'pipe',
          env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
        }),
      toDockerPath: (hostPath) => hostPath,
    }
  } catch {
    if (process.platform === 'win32') {
      execFileSync(
        'wsl',
        ['docker', 'info', '--format', '{{.ServerVersion}}'],
        { stdio: 'pipe' },
      )
      return {
        exec: (args, extraEnv) => {
          const wslEnv = extraEnv ? Object.keys(extraEnv).join(':') : undefined
          return execFileSync('wsl', ['docker', ...args], {
            encoding: 'utf-8',
            stdio: 'pipe',
            env: extraEnv
              ? {
                  ...process.env,
                  ...extraEnv,
                  WSLENV: process.env.WSLENV
                    ? `${process.env.WSLENV}:${wslEnv}`
                    : wslEnv,
                }
              : process.env,
          })
        },
        toDockerPath: (hostPath) =>
          execFileSync('wsl', ['wslpath', '-a', hostPath.replace(/\\/g, '/')], {
            encoding: 'utf-8',
            stdio: 'pipe',
          }).trim(),
      }
    }
    throw new Error('Docker não está disponível para executar o teste.')
  }
}

async function waitForHealthz(baseUrl: string, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/healthz`)
      if (response.status === 200) {
        return
      }
    } catch {
      // Aguarda o Nginx iniciar no container.
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`Container não respondeu em ${baseUrl}/healthz`)
}

describe('container Docker do front-end (integração real)', () => {
  let docker: DockerRunner
  let containerId: string | null = null
  let baseUrl = ''

  beforeAll(async () => {
    docker = createDockerRunner()
    const contextPath = docker.toDockerPath(FRONTEND_DIR)

    docker.exec([
      'build',
      '--build-arg',
      `VITE_API_URL=${CUSTOM_API_URL}`,
      '-t',
      IMAGE_TAG,
      contextPath,
    ])

    containerId = docker
      .exec(['run', '-d', '-p', '127.0.0.1:0:8080', IMAGE_TAG])
      .trim()

    const portOutput = docker.exec(['port', containerId, '8080/tcp']).trim()
    const portMatch = portOutput.match(/:(\d+)$/m)
    if (!portMatch) {
      throw new Error(`Porta mapeada não encontrada: ${portOutput}`)
    }
    baseUrl = `http://127.0.0.1:${portMatch[1]}`
    await waitForHealthz(baseUrl)
  })

  afterAll(() => {
    if (!docker) return
    if (containerId) {
      try {
        docker.exec(['rm', '-f', containerId])
      } catch {
        // Container já removido.
      }
    }
    try {
      docker.exec(['rmi', '-f', IMAGE_TAG])
    } catch {
      // Imagem já removida.
    }
  })

  it('responde 200 ok em /healthz', async () => {
    const response = await fetch(`${baseUrl}/healthz`)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('ok')
  })

  it('serve index.html com Cache-Control no-cache na raiz e nas rotas da SPA', async () => {
    for (const route of ['/', '/login', '/transferir', '/perfil']) {
      const response = await fetch(`${baseUrl}${route}`)
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toMatch(/text\/html/i)
      expect(response.headers.get('cache-control')).toContain('no-cache')
      expect(response.headers.get('x-content-type-options')).toBe('nosniff')
      expect(response.headers.get('x-frame-options')).toBe('DENY')
      expect(response.headers.get('referrer-policy')).toBe(
        'strict-origin-when-cross-origin',
      )
      const html = await response.text()
      expect(html).toContain('<title>DuduPay</title>')
    }
  })

  it('serve assets estáticos com cache imutável, embute VITE_API_URL do build e retorna 404 para asset inexistente', async () => {
    const html = await (await fetch(`${baseUrl}/`)).text()
    const scriptMatch = html.match(/src="(\/assets\/[^"]+\.js)"/)
    expect(scriptMatch).not.toBeNull()

    const assetPath = scriptMatch![1]!
    const assetResponse = await fetch(`${baseUrl}${assetPath}`)
    expect(assetResponse.status).toBe(200)
    expect(assetResponse.headers.get('cache-control')).toBe(
      'public, max-age=31536000, immutable',
    )
    expect(assetResponse.headers.get('x-content-type-options')).toBe('nosniff')
    const bundleContent = await assetResponse.text()
    expect(bundleContent).toContain(CUSTOM_API_URL)

    const missingResponse = await fetch(`${baseUrl}/assets/nao-existe.js`)
    expect(missingResponse.status).toBe(404)
  })

  it('valida compose.yaml via docker compose config com o serviço frontend configurado', () => {
    const composePath = docker.toDockerPath(
      path.join(REPO_ROOT, 'compose.yaml'),
    )
    const placeholderValue = ['compose', 'check'].join('-')
    const resolved = docker.exec(['compose', '-f', composePath, 'config'], {
      POSTGRES_USER: placeholderValue,
      POSTGRES_PASSWORD: placeholderValue,
    })

    expect(resolved).toMatch(/^\s*frontend:/m)
    expect(resolved).toMatch(/VITE_API_URL:\s+http:\/\/localhost:3000/)
    expect(resolved).toMatch(/target:\s+8080/)
    expect(resolved).toMatch(/published:\s+"8080"/)
  })
})
