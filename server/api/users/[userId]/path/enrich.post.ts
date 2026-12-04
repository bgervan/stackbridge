/** Adds AI coaching notes to steps that have none. Always returns the path, with `path.ai` saying how it went. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  return enrichLearningPath(userId, useAi(event))
})
