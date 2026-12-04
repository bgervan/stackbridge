import { z } from 'zod'

/** 1 = beginner, 2 = basic, 3 = working knowledge, 4 = advanced, 5 = expert */
export const SkillLevel = z.number().int().min(1).max(5)
export type SkillLevel = z.infer<typeof SkillLevel>

export const LEVEL_LABELS: Record<SkillLevel, string> = {
  1: 'Beginner',
  2: 'Basic',
  3: 'Working',
  4: 'Advanced',
  5: 'Expert',
}

export const SkillId = z.number().int().positive()
export type SkillId = z.infer<typeof SkillId>

/** Shape of an entry in data/skills.json (the challenge skill graph). */
export const RawSkill = z.object({
  id: SkillId,
  name: z.string().min(1),
  parent_id: SkillId.nullable(),
})
export type RawSkill = z.infer<typeof RawSkill>

/** Where a requirement in a gap analysis came from. */
export const RequirementSource = z.enum(['template', 'graph', 'ai', 'manual'])
export type RequirementSource = z.infer<typeof RequirementSource>

export const GoalType = z.enum(['role', 'stack', 'project'])
export type GoalType = z.infer<typeof GoalType>

export const OwnedSkill = z.object({
  skillId: SkillId,
  level: SkillLevel,
  years: z.number().min(0).max(50).default(0),
})
export type OwnedSkill = z.infer<typeof OwnedSkill>

export const StepStatus = z.enum(['todo', 'done'])
export type StepStatus = z.infer<typeof StepStatus>
