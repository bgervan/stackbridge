/**
 * Smoke test of the production build: starts .output/server on a fresh SQLite file with the AI off,
 * calls the HTTP API and the MCP endpoint like a client would, and exits 1 on the first surprise.
 *
 *   pnpm build && node scripts/smoke-test.ts
 *
 * The services behind these routes are unit-tested (tests/services); this proves the wiring that only
 * exists in the built app: Nitro routing and auto-imports, runtime config, migrations and seed on start.
 */
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = Number(process.env.SMOKE_PORT ?? 3197)
const BASE = `http://127.0.0.1:${PORT}`

const server = spawn(process.execPath, ['.output/server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', NUXT_DB_URL: `file:${join(mkdtempSync(join(tmpdir(), 'stackbridge-smoke-')), 'smoke.db')}`, NUXT_LLM_MODE: 'off' },
  stdio: ['ignore', 'inherit', 'inherit'],
})

type Check = { method?: string, path: string, body?: unknown, status: number, expect?: (body: unknown, res: Response) => boolean, headers?: Record<string, string> }

async function call({ method = 'GET', path, body, headers }: Check) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let parsed: unknown = text
  try {
    parsed = JSON.parse(text)
  }
  catch { /* text or Markdown bodies stay strings */ }
  return { res, body: parsed }
}

async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(`${BASE}/api/users`)).ok) return
    }
    catch { /* not listening yet */ }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error('Server did not start within 20 s')
}

type User = { id: number, name: string }
type Path = { steps: Array<{ skillId: number, name: string, blockedBy: string[] }> }
const mcp = { accept: 'application/json, text/event-stream' }

const checks: Check[] = [
  { path: '/api/users', status: 200, expect: b => (b as User[]).map(u => u.name).join() === 'Alex,Sam,Robin' },
  { path: '/api/skills?q=node', status: 200, expect: b => (b as Array<{ name: string }>).some(s => s.name === 'Node.js') },
  { path: '/api/goal-templates', status: 200, expect: b => (b as unknown[]).length > 5 },
  { path: '/api/users/abc', status: 400 },
  { path: '/api/users/999', status: 404 },
  { path: '/api/users/1/path', status: 404 },
  { method: 'PUT', path: '/api/users/1/goal', body: { kind: 'template', templateId: 'node-backend' }, status: 200 },
  { method: 'PUT', path: '/api/users/1/goal', body: { kind: 'project', description: 'Something nice for customers' }, status: 422 },
  { path: '/api/users/1/gap', status: 200, expect: b => (b as { missing: unknown[] }).missing.length > 0 },
  { path: '/api/users/1/path', status: 200, expect: b => (b as Path).steps.length > 0 },
  { method: 'PUT', path: '/api/users/1/skills', body: { skillId: 987654, level: 3 }, status: 400 },
  { method: 'DELETE', path: '/api/users/1/skills/987654', status: 404 },
  { path: '/api/users/1/path/export/path.md', status: 200, expect: (b, res) => res.headers.get('content-type')!.startsWith('text/markdown') && String(b).startsWith('# Learning path') },
  { path: '/api/users/1/path/export/calendar.ics', status: 200, expect: b => String(b).startsWith('BEGIN:VCALENDAR') },
  { method: 'POST', path: '/api/users/1/coach', body: { messages: [{ role: 'user', content: 'What next?' }] }, status: 200, expect: b => (b as { ai: { status: string } }).ai.status === 'fallback' },
  { method: 'POST', path: '/mcp/1', headers: mcp, status: 200, body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '1' } } }, expect: b => JSON.stringify(b).includes('"name":"stackbridge"') },
  { method: 'POST', path: '/mcp/1', headers: mcp, status: 200, body: { jsonrpc: '2.0', id: 2, method: 'tools/list' }, expect: b => JSON.stringify(b).includes('"get_status"') },
  { method: 'GET', path: '/mcp/1', status: 405 },
]

let failed = false
try {
  await waitForServer()
  for (const check of checks) {
    const { res, body } = await call(check)
    const ok = res.status === check.status && (check.expect?.(body, res) ?? true)
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${check.method ?? 'GET'} ${check.path} → ${res.status}`)
    if (!ok) {
      failed = true
      console.log(`     expected ${check.status}; body: ${JSON.stringify(body).slice(0, 300)}`)
    }
  }
  // Completing the first open step goes through the whole chain: path, profile and a new summary.
  const { body: path } = await call({ path: '/api/users/1/path', status: 200 })
  const first = (path as Path).steps.find(s => s.blockedBy.length === 0)!
  const { res } = await call({ method: 'POST', path: `/api/users/1/path/steps/${first.skillId}/complete`, status: 200 })
  console.log(`${res.ok ? 'ok  ' : 'FAIL'} POST complete ${first.name} → ${res.status}`)
  failed ||= !res.ok
}
catch (error) {
  failed = true
  console.error(error)
}
finally {
  server.kill()
}
process.exit(failed ? 1 : 0)
