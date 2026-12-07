/** Sets the active goal (role, stack or free-text project) and re-plans the path. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const input = await readValidatedBody(event, GoalInput.parse)
  return changeGoal(userId, input, useAi(event))
})
