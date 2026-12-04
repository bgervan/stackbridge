/** The 100-skill graph, fetched once and shared by every picker. */
export function useSkills() {
  return useFetch('/api/skills', {
    key: 'skills',
    default: () => [],
    transform: skills => skills.map(s => ({ label: s.name, value: s.skillId, description: s.breadcrumb })),
  })
}
