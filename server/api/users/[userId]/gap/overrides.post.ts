/** Manually adds a skill to the gap or removes one, then re-plans. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const input = await readValidatedBody(event, OverrideInput.parse)
  if (input.action === 'add') await addGapSkill(userId, input.skillId, input.level)
  else await removeGapSkill(userId, input.skillId)
  return getGapReport(userId)
})
