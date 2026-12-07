/** Adds a skill to the profile or changes its level, then re-plans if a goal is set. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const input = await readValidatedBody(event, SkillInput.parse)
  await changeProfileSkill(userId, input)
  return getProfile(userId)
})
