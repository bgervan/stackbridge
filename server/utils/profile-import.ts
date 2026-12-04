import { z } from 'zod'
import { SkillId, SkillLevel } from '../../shared/schemas'
import type { AiRunner } from '../agent/runner'
import { readCv } from '../agent/cvImport'
import { compareWithProfile, readCvWithoutAi } from '../domain/profileImport'
import { basePrerequisites, describeSkill, skillGraph } from './catalog'
import { replanLearningPath } from './learning-path'
import { getOwnedSkills, getProfile, requireUser, updateUser, upsertSkill } from './profiles'

export const CvInput = z.object({ text: z.string().trim().min(40, 'Paste a bit more of the CV').max(20_000) })

export const ImportInput = z.object({
  skills: z.array(z.object({
    skillId: SkillId.refine(id => skillGraph.has(id), 'Unknown skill id'),
    level: SkillLevel,
    years: z.number().int().min(0).max(50).default(0),
  })).max(100),
  headline: z.string().trim().max(160).optional(),
  yearsExperience: z.number().int().min(0).max(50).optional(),
})
export type ImportInput = z.infer<typeof ImportInput>

/** Reads a CV into suggested profile changes. Nothing is saved until the user applies them. */
export async function previewCvImport(userId: number, text: string, ai: AiRunner) {
  await requireUser(userId)
  const owned = await getOwnedSkills(userId)
  const reading = await ai.run('read-cv', ctx => readCv(ctx, { graph: skillGraph, text }))
  const fallback = reading.ok ? null : readCvWithoutAi(skillGraph, text, basePrerequisites.umbrellas)
  const skills = reading.ok ? reading.value.skills : fallback!.skills

  return {
    headline: reading.ok ? reading.value.headline : null,
    yearsExperience: reading.ok ? reading.value.yearsExperience : fallback!.yearsExperience,
    suggestions: compareWithProfile(skills, owned).map(s => ({ ...describeSkill(s.skillId), ...s })),
    ai: reading.status,
  }
}

/** Saves the skills the user kept, then re-plans once for the whole import. */
export async function applyImport(userId: number, input: ImportInput) {
  await requireUser(userId)
  for (const skill of input.skills) await upsertSkill(userId, skill, 'import')
  const details = { headline: input.headline, yearsExperience: input.yearsExperience }
  if (details.headline !== undefined || details.yearsExperience !== undefined) await updateUser(userId, details)
  await replanLearningPath(userId, `Imported ${input.skills.length} skill(s) from a CV`)
  return getProfile(userId)
}
