/** How close the user is to every role and stack goal, closest first. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  return getGoalComparison(userId)
})
