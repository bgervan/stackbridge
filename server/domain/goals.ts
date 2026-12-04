import { z } from 'zod'
import { RequirementSource, SkillId, SkillLevel } from '../../shared/schemas'
import type { SkillGraph } from './skillGraph'

export const Requirement = z.object({
  skillId: SkillId,
  level: SkillLevel,
  source: RequirementSource,
  reason: z.string(),
})
export type Requirement = z.infer<typeof Requirement>

export const GoalTemplate = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  type: z.enum(['role', 'stack']),
  title: z.string(),
  summary: z.string(),
  requirements: z.array(z.object({ skillId: SkillId, level: SkillLevel })).min(1),
})
export type GoalTemplate = z.infer<typeof GoalTemplate>

/** Validates data/goal-templates.json and checks every skill id exists in the graph. */
export function parseGoalTemplates(graph: SkillGraph, data: unknown): GoalTemplate[] {
  const templates = z.array(GoalTemplate).parse(data)
  for (const template of templates) {
    for (const { skillId } of template.requirements) {
      if (!graph.has(skillId)) throw new Error(`Template ${template.id} references unknown skill ${skillId}`)
    }
  }
  return templates
}

export function templateRequirements(template: GoalTemplate): Requirement[] {
  return template.requirements.map(r => ({
    ...r,
    source: 'template',
    reason: `Required for ${template.title}`,
  }))
}

/** Target a single skill from the graph as the new stack, e.g. "Golang" or "Next.js". */
export function skillTargetRequirements(graph: SkillGraph, skillId: SkillId, level: SkillLevel = 3): Requirement[] {
  return [{ skillId, level, source: 'template', reason: `Target stack: ${graph.breadcrumb(skillId)}` }]
}

/**
 * Deterministic fallback for free-text project goals: find skill names mentioned in the text.
 * Used when the LLM is off or fails. Longer names win so "React Native" is not also "React.js".
 */
export function keywordRequirements(graph: SkillGraph, description: string, ignore?: ReadonlySet<SkillId>, level: SkillLevel = 3): Requirement[] {
  return findMentionedSkills(graph, description, ignore).map(({ skillId, alias }) =>
    ({ skillId, level, source: 'template', reason: `Mentioned in project: "${alias}"` }))
}

/**
 * Whole-word, case-insensitive match of skill names and a few aliases in free text.
 * Longer names match first and consume their text, so "Next.js" is not also read as "Node".
 * `ignore` skips vague names (umbrella categories such as "Mobile" or "API").
 */
export function findMentionedSkills(graph: SkillGraph, text: string, ignore: ReadonlySet<SkillId> = new Set()): { skillId: SkillId, alias: string }[] {
  const found: { skillId: SkillId, alias: string }[] = []
  const candidates = graph.all().filter(s => !ignore.has(s.id)).sort((a, b) => b.name.length - a.name.length)
  let remaining = ` ${text.toLowerCase()} `
  for (const skill of candidates) {
    for (const alias of aliasesOf(skill.name)) {
      const pattern = new RegExp(`(^|[^a-z0-9+#])${escapeRegExp(alias)}(?=$|[^a-z0-9+#])`, 'g')
      if (pattern.test(remaining)) {
        found.push({ skillId: skill.id, alias })
        remaining = remaining.replace(pattern, '$1 ')
        break
      }
    }
  }
  return found
}

const EXTRA_ALIASES: Record<string, string[]> = {
  'Node.js': ['node', 'nodejs'],
  'React.js': ['react', 'reactjs'],
  'Vue.js': ['vue', 'vuejs'],
  'Next.js': ['nextjs'],
  'Nest.js': ['nestjs'],
  'Express.js': ['express', 'expressjs'],
  'PostgreSQL': ['postgres'],
  'Kubernetes': ['k8s'],
  'Google Cloud': ['gcp'],
  'Tailwind': ['tailwindcss'],
  'AWS Lambda': ['lambda'],
}

function aliasesOf(name: string): string[] {
  return [name.toLowerCase(), ...(EXTRA_ALIASES[name] ?? [])]
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
