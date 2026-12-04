import type { InternalApi } from 'nitropack/types'

/** Response types inferred from the server routes, so UI and API cannot drift apart. */
export type Profile = InternalApi['/api/users/:userId']['get']
export type GapReport = InternalApi['/api/users/:userId/gap']['get']
export type LearningPath = InternalApi['/api/users/:userId/path']['get']
export type PathStepView = LearningPath['steps'][number]
export type GoalTemplateView = InternalApi['/api/goal-templates']['get'][number]
export type SkillCheck = InternalApi['/api/users/:userId/path/steps/:skillId/check']['post']
export type SkillCheckOutcome = Extract<InternalApi['/api/users/:userId/checks/:checkId/answers']['post'], { graded: true }>
export type CvPreview = InternalApi['/api/users/:userId/import/cv']['post']
export type GoalFitView = InternalApi['/api/users/:userId/goal-comparison']['get'][number]
export type PathMapView = InternalApi['/api/users/:userId/path/map']['get']
