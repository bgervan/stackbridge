/** Sets the active goal (role, stack or free-text project) and re-plans the path. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const input = await readValidatedBody(event, GoalInput.parse)
  const goal = await setGoal(userId, input, useAi(event))
  const path = await replanLearningPath(userId, `Goal changed to ${goal.title}`)
  return { goal, path }
})
