import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const FRONTEND_DIR = path.resolve(import.meta.dirname, '..')
const REPO_ROOT = path.resolve(FRONTEND_DIR, '..')

describe('configuração do container do front-end', () => {
  it('define Dockerfile multi-stage com Node 24 para build, ARG VITE_API_URL e Nginx não-root na porta 8080', () => {
    const dockerfilePath = path.join(FRONTEND_DIR, 'Dockerfile')
    expect(fs.existsSync(dockerfilePath)).toBe(true)

    const content = fs.readFileSync(dockerfilePath, 'utf-8')
    expect(content).toMatch(/^FROM\s+node:24-alpine\s+AS\s+builder/m)
    expect(content).toMatch(/^ARG\s+VITE_API_URL=http:\/\/localhost:3000/m)
    expect(content).toMatch(/^ENV\s+VITE_API_URL=\$VITE_API_URL/m)
    expect(content).toMatch(/RUN\s+npm\s+ci/m)
    expect(content).toMatch(/RUN\s+npm\s+run\s+build/m)
    expect(content).toMatch(
      /^FROM\s+nginxinc\/nginx-unprivileged:1\.27-alpine/m,
    )
    expect(content).toMatch(
      /COPY\s+nginx\.conf\s+\/etc\/nginx\/conf\.d\/default\.conf/m,
    )
    expect(content).toMatch(
      /COPY\s+--from=builder\s+\/app\/dist\s+\/usr\/share\/nginx\/html/m,
    )
    expect(content).toMatch(/^EXPOSE\s+8080/m)
  })

  it('define .dockerignore excluindo node_modules, dist, mock/db.json e arquivos .env', () => {
    const ignorePath = path.join(FRONTEND_DIR, '.dockerignore')
    expect(fs.existsSync(ignorePath)).toBe(true)

    const lines = fs
      .readFileSync(ignorePath, 'utf-8')
      .split(/\r?\n/)
      .map((line) => line.trim())

    expect(lines).toContain('node_modules')
    expect(lines).toContain('dist')
    expect(lines).toContain('mock/db.json')
    expect(lines).toContain('.env')
    expect(lines).toContain('.env.*')
  })

  it('configura nginx.conf com porta 8080, fallback SPA, cache imutável em /assets/, no-cache em index.html e /healthz', () => {
    const nginxPath = path.join(FRONTEND_DIR, 'nginx.conf')
    expect(fs.existsSync(nginxPath)).toBe(true)

    const content = fs.readFileSync(nginxPath, 'utf-8')
    expect(content).toMatch(/listen\s+8080;/)
    expect(content).toMatch(
      /location\s*=\s*\/healthz\s*\{[\s\S]*return\s+200\s+"ok";/,
    )
    expect(content).toMatch(
      /location\s+\/assets\/\s*\{[\s\S]*Cache-Control\s+"public, max-age=31536000, immutable"[\s\S]*try_files\s+\$uri\s+=404;/,
    )
    expect(content).toMatch(
      /location\s*=\s*\/index\.html\s*\{[\s\S]*Cache-Control\s+"no-cache"/,
    )
    expect(content).toMatch(/X-Content-Type-Options\s+"nosniff"\s+always;/)
    expect(content).toMatch(/X-Frame-Options\s+"DENY"\s+always;/)
    expect(content).toMatch(
      /Referrer-Policy\s+"strict-origin-when-cross-origin"\s+always;/,
    )
    expect(content).toMatch(/try_files\s+\$uri\s+\$uri\/\s+\/index\.html;/)
  })

  it('integra o serviço frontend no compose.yaml independente do postgres, com healthcheck e variáveis no .env.example', () => {
    const composeContent = fs.readFileSync(
      path.join(REPO_ROOT, 'compose.yaml'),
      'utf-8',
    )
    const frontendSectionMatch = composeContent.match(
      /^ {2}frontend:\r?\n([\s\S]*?)(?=^ {2}\w+:|^volumes:|(?![\s\S]))/m,
    )
    expect(frontendSectionMatch).not.toBeNull()

    const frontendBlock = frontendSectionMatch![1]!
    expect(frontendBlock).toMatch(/context:\s+\.\/frontend/)
    expect(frontendBlock).toMatch(
      /VITE_API_URL:\s+\$\{VITE_API_URL:-http:\/\/localhost:3000\}/,
    )
    expect(frontendBlock).toMatch(/\$\{FRONTEND_PORT:-8080\}:8080/)
    expect(frontendBlock).toMatch(/http:\/\/127\.0\.0\.1:8080\/healthz/)
    expect(frontendBlock).not.toMatch(/depends_on:/)

    const envExample = fs.readFileSync(
      path.join(REPO_ROOT, '.env.example'),
      'utf-8',
    )
    expect(envExample).toMatch(/FRONTEND_PORT=8080/)
    expect(envExample).toMatch(/VITE_API_URL=http:\/\/localhost:3000/)
  })
})
