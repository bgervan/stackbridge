import { z } from 'zod'

const Query = z.object({ q: z.string().trim().optional() })

/** The skill graph with breadcrumbs, optionally filtered by a search term. */
export default defineEventHandler(async (event) => {
  const { q } = await getValidatedQuery(event, Query.parse)
  const skills = q ? skillGraph.search(q, 20) : skillGraph.all()
  return skills.map(s => ({ ...describeSkill(s.id), parentId: s.parentId }))
})
