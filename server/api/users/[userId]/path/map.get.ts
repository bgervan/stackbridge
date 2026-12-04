/** Steps and met requirements as a layered prerequisite graph, for the map view. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  return getPathMap(userId)
})
