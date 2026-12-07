/**
 * Copies the Claude Code session transcripts of this project into agent-logs/, scrubbed.
 *
 *   node scripts/export-agent-logs.ts            # export and verify
 *   node scripts/export-agent-logs.ts --check    # only verify agent-logs/ (exit 1 on a leak)
 *
 * Keeps only conversation entries (user, assistant, system) and a whitelist of their fields, so
 * account ids, request metadata and telemetry never leave the machine. Then scrubs every string:
 * home and temp paths, emails, the OS user name, the git author's name and email user, key-like
 * secrets, private artifact links, and the terms in .scrub-terms (git-ignored) or SCRUB_TERMS.
 * Images become a placeholder.
 * Writes <session>.jsonl plus a readable <session>.md, and fails if a known pattern survives.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, userInfo } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }
type Rule = { pattern: RegExp, replacement: string }

const repoRoot = resolve(import.meta.dirname, '..')
const outDir = join(repoRoot, 'agent-logs')

const KEEP_TYPES = new Set(['user', 'assistant', 'system', 'summary'])
const KEEP_FIELDS = ['type', 'subtype', 'uuid', 'parentUuid', 'timestamp', 'isSidechain', 'isMeta', 'isCompactSummary', 'message', 'content', 'summary', 'toolUseResult']
const DROP_KEYS = new Set(['signature', 'requestId', 'accountUuid', 'organizationUuid', 'userID'])

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function gitConfig(key: string): string {
  try {
    return execFileSync('git', ['config', key], { cwd: repoRoot, encoding: 'utf8' }).trim()
  }
  catch {
    return ''
  }
}

/**
 * Words that identify the author: git user name (whole and each part), the git email's user part,
 * SCRUB_TERMS, and a git-ignored .scrub-terms file (one per line) for anything else personal.
 */
function personalTerms(): string[] {
  const name = gitConfig('user.name')
  const emailUser = gitConfig('user.email').split('@')[0] ?? ''
  const file = join(repoRoot, '.scrub-terms')
  const listed = existsSync(file) ? readFileSync(file, 'utf8').split('\n') : []
  const extra = (process.env.SCRUB_TERMS ?? '').split(',')
  return [...new Set([name, ...name.split(/\s+/), emailUser, ...listed, ...extra].map(t => t.trim()).filter(t => t.length >= 3))]
    .sort((a, b) => b.length - a.length)
}

function buildRules(): Rule[] {
  const home = homedir()
  const user = userInfo().username
  const terms = personalTerms()
  return [
    { pattern: /sk-ant-[\w-]{10,}/g, replacement: '<redacted-key>' },
    // Account ids can also appear inside tool output that printed raw log lines.
    { pattern: /(accountUuid|organizationUuid|userID)("\s*:\s*")[\w-]{8,}/g, replacement: '$1$2<redacted>' },
    { pattern: /\b(api[_-]?key|token|secret|password)(["':=\s]+)[\w-]{16,}/gi, replacement: '$1$2<redacted>' },
    // The TLD must be letters, so package versions such as h3@1.15.11 are left alone.
    { pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/gi, replacement: '<email>' },
    { pattern: /\/(?:private\/)?(?:tmp|var\/folders)\/[^\s"'`)]*/g, replacement: '<tmp>' },
    { pattern: new RegExp(escapeRegExp(home), 'g'), replacement: '~' },
    { pattern: new RegExp(`-Users-${escapeRegExp(user)}-`, 'g'), replacement: '-Users-<user>-' },
    { pattern: /https:\/\/claude\.ai\/artifact\/[\w-]+/g, replacement: '<private-artifact-link>' },
    // Console ids printed by `ant auth status`: organization, workspace and OAuth client.
    { pattern: /\bwrkspc_[A-Za-z0-9]{8,}/g, replacement: '<workspace-id>' },
    { pattern: /((?:organization(?:_id)?|client_id)\b[^\n"\\]{0,60}?)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, replacement: '$1<redacted-id>' },
    { pattern: new RegExp(`\\b${escapeRegExp(user)}\\b`, 'gi'), replacement: '<user>' },
    ...terms.map(term => ({ pattern: new RegExp(`\\b${escapeRegExp(term)}\\b`, 'gi'), replacement: '<name>' })),
  ]
}

function scrubString(value: string, rules: readonly Rule[]): string {
  return rules.reduce((text, rule) => text.replace(rule.pattern, rule.replacement), value)
}

function scrub(value: Json, rules: readonly Rule[]): Json {
  if (typeof value === 'string') return scrubString(value, rules)
  if (Array.isArray(value)) return value.map(item => scrub(item, rules))
  if (value && typeof value === 'object') {
    if (value.type === 'image') return { type: 'text', text: '[image omitted]' }
    const out: { [key: string]: Json } = {}
    for (const [key, item] of Object.entries(value)) {
      if (!DROP_KEYS.has(key)) out[key] = scrub(item, rules)
    }
    return out
  }
  return value
}

function pick(entry: { [key: string]: Json }): { [key: string]: Json } {
  return Object.fromEntries(KEEP_FIELDS.filter(key => key in entry).map(key => [key, entry[key]!]))
}

/** Claude Code stores sessions under ~/.claude/projects/<cwd with / replaced by ->. */
function sessionDirs(): string[] {
  const base = join(homedir(), '.claude', 'projects')
  const encode = (path: string) => path.replace(/[/.]/g, '-')
  return [repoRoot, dirname(repoRoot)].map(path => join(base, encode(path))).filter(existsSync)
}

function toMarkdown(session: string, entries: readonly { [key: string]: Json }[]): string {
  const lines = [`# Session ${session}`, '', 'Scrubbed export. Tool results are shortened; the .jsonl file next to this one has them in full.', '']
  for (const entry of entries) {
    const message = entry.message as { role?: string, content?: Json } | undefined
    if (!message || entry.isMeta === true) continue // skill text and other injected context
    if (entry.isCompactSummary === true) {
      lines.push('**Context summary** (written when the conversation was compacted)', '')
      continue
    }
    const blocks: Json[] = typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : (message.content as Json[] ?? [])
    for (const block of blocks) {
      const b = block as { type?: string, text?: string, name?: string, input?: Json, content?: Json }
      if (b.type === 'text' && b.text?.trim()) {
        if (message.role === 'user' && b.text.startsWith('<')) continue // injected context, not typed by a person
        lines.push(`**${message.role === 'user' ? 'User' : 'Agent'}:** ${b.text.trim()}`, '')
      }
      else if (b.type === 'tool_use') {
        const input = JSON.stringify(b.input)
        lines.push(`> tool \`${b.name}\` ${input.length > 300 ? `${input.slice(0, 300)}…` : input}`, '')
      }
    }
  }
  return lines.join('\n')
}

/** Fails loudly if anything personal survived, so a bad export is never committed. */
function verify(dir: string, rules: readonly Rule[]): string[] {
  const home = homedir()
  const leaks: string[] = []
  const probes: RegExp[] = [
    new RegExp(escapeRegExp(home)),
    /sk-ant-[\w-]{10,}/,
    /[\w.+-]+@[\w-]+\.[a-z]{2,}/i,
    /(accountUuid|organizationUuid)\W{1,6}[0-9a-f]{8}-/,
    /\bwrkspc_[A-Za-z0-9]{8,}/,
    /(organization(_id)?|client_id)\b[^\n"\\]{0,60}?[0-9a-f]{8}-[0-9a-f]{4}-/i,
    ...rules.filter(r => r.replacement === '<name>' || r.replacement === '<user>').map(r => new RegExp(r.pattern.source, 'i')),
  ]
  for (const file of readdirSync(dir).filter(f => f.endsWith('.jsonl') || f.endsWith('.md'))) {
    const text = readFileSync(join(dir, file), 'utf8')
    for (const probe of probes) {
      const match = text.match(probe)
      if (match) leaks.push(`${file}: matches ${probe.source} near "${text.slice(Math.max(0, match.index! - 30), match.index! + 30).replace(/\s+/g, ' ')}"`)
    }
  }
  return leaks
}

function main() {
  const rules = buildRules()
  mkdirSync(outDir, { recursive: true })

  if (!process.argv.includes('--check')) {
    const dirs = sessionDirs()
    if (dirs.length === 0) throw new Error('No Claude Code sessions found for this project')
    for (const dir of dirs) {
      for (const file of readdirSync(dir).filter(f => f.endsWith('.jsonl'))) {
        const session = basename(file, '.jsonl')
        const entries = readFileSync(join(dir, file), 'utf8')
          .split('\n')
          .filter(Boolean)
          .map(line => JSON.parse(line) as { [key: string]: Json })
          .filter(entry => KEEP_TYPES.has(String(entry.type)))
          .map(entry => scrub(pick(entry), rules) as { [key: string]: Json })
        writeFileSync(join(outDir, `${session}.jsonl`), entries.map(e => JSON.stringify(e)).join('\n') + '\n')
        writeFileSync(join(outDir, `${session}.md`), toMarkdown(session, entries))
        console.log(`exported ${session}: ${entries.length} entries`)
      }
    }
  }

  const leaks = verify(outDir, rules)
  if (leaks.length > 0) {
    console.error(`Possible personal data left in agent-logs/:\n${leaks.join('\n')}`)
    process.exit(1)
  }
  console.log('agent-logs/ verified: no home paths, emails, names, account ids or keys found')
}

main()
