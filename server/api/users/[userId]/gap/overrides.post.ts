/** Manually adds a skill to the gap or removes one, then re-plans. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const input = await readValidatedBody(event, OverrideInput.parse)
  await setGapOverride(userId, input)
  const verb = input.action === 'add' ? 'Added' : 'Removed'
  await replanLearningPath(userId, `${verb} ${describeSkill(input.skillId).name} in gap analysis`)
  return getGapReport(userId)
})
