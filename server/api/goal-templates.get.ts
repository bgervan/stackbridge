export default defineEventHandler(() =>
  goalTemplates.map(t => ({
    id: t.id,
    type: t.type,
    title: t.title,
    summary: t.summary,
    skills: t.requirements.map(r => ({ ...describeSkill(r.skillId), level: r.level })),
  })),
)
