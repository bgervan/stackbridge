import { sql } from 'drizzle-orm'
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { GoalType, RequirementSource, StepStatus } from '../../shared/schemas'
import type { Requirement } from '../domain/goals'
import type { PathDiff } from '../domain/progress'
import type { AiStatus, CheckResult, StepEnrichment, SuggestedEdge } from '../../shared/ai'
import type { QuizQuestion } from '../agent/quiz'

const createdAt = () => integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`)

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  headline: text('headline').notNull().default(''),
  yearsExperience: integer('years_experience').notNull().default(0),
  hoursPerWeek: integer('hours_per_week').notNull().default(6),
  createdAt: createdAt(),
})

export const userSkills = sqliteTable('user_skills', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  skillId: integer('skill_id').notNull(),
  level: integer('level').notNull(),
  years: integer('years').notNull().default(0),
  source: text('source').$type<'manual' | 'import' | 'progress'>().notNull().default('manual'),
}, t => [primaryKey({ columns: [t.userId, t.skillId] })])

export const goals = sqliteTable('goals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').$type<GoalType>().notNull(),
  title: text('title').notNull(),
  templateId: text('template_id'),
  skillId: integer('skill_id'),
  description: text('description'),
  /** Requirements resolved when the goal was set (template, AI or keyword fallback). */
  requirements: text('requirements', { mode: 'json' }).$type<Requirement[]>().notNull(),
  /** Extra prerequisite edges the AI suggested and validation accepted. */
  aiEdges: text('ai_edges', { mode: 'json' }).$type<SuggestedEdge[]>().notNull().default([]),
  ai: text('ai', { mode: 'json' }).$type<AiStatus>(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
}, t => [index('goals_user_idx').on(t.userId)])

export const gapOverrides = sqliteTable('gap_overrides', {
  goalId: integer('goal_id').notNull().references(() => goals.id, { onDelete: 'cascade' }),
  skillId: integer('skill_id').notNull(),
  action: text('action').$type<'add' | 'remove'>().notNull(),
  level: integer('level'),
}, t => [primaryKey({ columns: [t.goalId, t.skillId] })])

/** Immutable versions: every re-plan inserts a new row, so history and diffs stay visible. */
export const learningPaths = sqliteTable('learning_paths', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  goalId: integer('goal_id').notNull().references(() => goals.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  reason: text('reason').notNull(),
  diff: text('diff', { mode: 'json' }).$type<PathDiff>(),
  ai: text('ai', { mode: 'json' }).$type<AiStatus>(),
  createdAt: createdAt(),
}, t => [index('paths_user_idx').on(t.userId)])

export const pathSteps = sqliteTable('path_steps', {
  pathId: integer('path_id').notNull().references(() => learningPaths.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  skillId: integer('skill_id').notNull(),
  fromLevel: integer('from_level').notNull(),
  toLevel: integer('to_level').notNull(),
  estimatedHours: integer('estimated_hours').notNull(),
  dependsOn: text('depends_on', { mode: 'json' }).$type<number[]>().notNull(),
  source: text('source').$type<RequirementSource>().notNull(),
  reason: text('reason').notNull(),
  status: text('status').$type<StepStatus>().notNull().default('todo'),
  completedAt: integer('completed_at', { mode: 'timestamp' }),
  enrichment: text('enrichment', { mode: 'json' }).$type<StepEnrichment>(),
}, t => [primaryKey({ columns: [t.pathId, t.position] })])

/** A quiz (AI) or self-check (fallback) for one path step. Questions stay on the server, so answers are graded against what was asked. */
export const skillChecks = sqliteTable('skill_checks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  pathId: integer('path_id').notNull().references(() => learningPaths.id, { onDelete: 'cascade' }),
  skillId: integer('skill_id').notNull(),
  toLevel: integer('to_level').notNull(),
  kind: text('kind').$type<'quiz' | 'self'>().notNull(),
  questions: text('questions', { mode: 'json' }).$type<QuizQuestion[]>().notNull(),
  ai: text('ai', { mode: 'json' }).$type<AiStatus>(),
  result: text('result', { mode: 'json' }).$type<CheckResult>(),
  createdAt: createdAt(),
}, t => [index('checks_user_idx').on(t.userId)])
