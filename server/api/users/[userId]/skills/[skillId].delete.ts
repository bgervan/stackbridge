export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const skillId = await getNumericParam(event, 'skillId')
  await removeSkill(userId, skillId)
  await replanLearningPath(userId, `Profile updated: removed ${describeSkill(skillId).name}`)
  return getProfile(userId)
})
