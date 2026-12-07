export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const skillId = await getNumericParam(event, 'skillId')
  await removeProfileSkill(userId, skillId)
  return getProfile(userId)
})
