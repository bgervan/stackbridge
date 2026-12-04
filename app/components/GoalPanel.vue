<script setup lang="ts">
import type { Profile } from '~/types/api'

/** `skillsKey` changes whenever the profile's skills change, so the goal comparison reloads. */
const props = defineProps<{ userId: number, goal: Profile['goal'], skillsKey: string }>()
const emit = defineEmits<{ changed: [] }>()
const onError = useApiError()
const toast = useToast()

const { data: templates } = await useFetch('/api/goal-templates', { default: () => [] })
const roles = computed(() => templates.value.filter(t => t.type === 'role'))
const stacks = computed(() => templates.value.filter(t => t.type === 'stack'))

const { data: comparison } = await useFetch(() => `/api/users/${props.userId}/goal-comparison`, {
  default: () => [],
  watch: [() => props.skillsKey],
})
const fitOf = (templateId: string) => comparison.value.find(f => f.templateId === templateId)
// Closest = highest coverage among goals not reached yet.
const closestOf = (type: 'role' | 'stack') => comparison.value.find(f => f.type === type && f.missingSkills > 0)?.templateId
const closestRole = computed(() => closestOf('role'))
const closestStack = computed(() => closestOf('stack'))

const kind = ref<'role' | 'stack' | 'project'>(props.goal?.type ?? 'role')
const kinds = [
  { label: 'A role', value: 'role', icon: 'i-lucide-briefcase' },
  { label: 'A new stack', value: 'stack', icon: 'i-lucide-layers' },
  { label: 'My own project', value: 'project', icon: 'i-lucide-lightbulb' },
]

const customSkill = ref<number>()
const description = ref(props.goal?.description ?? '')
const saving = ref<string | null>(null)

type GoalBody
  = | { kind: 'template', templateId: string }
    | { kind: 'skill', skillId: number }
    | { kind: 'project', description: string }

async function setGoal(body: GoalBody, key: string) {
  saving.value = key
  try {
    const result = await $fetch(`/api/users/${props.userId}/goal`, { method: 'PUT', body })
    const ai = result.goal.ai
    if (ai?.status === 'fallback') {
      toast.add({
        title: 'Goal set without AI',
        description: `${ai.detail}. Skills were matched by name instead.`,
        color: 'warning',
        icon: 'i-lucide-shield-alert',
      })
    }
    emit('changed')
  }
  catch (error) {
    onError(error, 'Could not set goal')
  }
  finally {
    saving.value = null
  }
}
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="font-semibold">
            What do you want to reach?
          </h2>
          <p
            v-if="goal"
            class="text-sm text-muted"
          >
            Current goal: <span class="font-medium text-default">{{ goal.title }}</span>
            <AiStatusBadge
              :status="goal.ai"
              label="Interpreted by AI"
              class="ml-2"
            />
          </p>
        </div>
        <UTabs
          v-model="kind"
          :items="kinds"
          :content="false"
          size="sm"
        />
      </div>
    </template>

    <div
      v-if="kind === 'role'"
      class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <UPageCard
        v-for="t in roles"
        :key="t.id"
        :title="t.title"
        :description="t.summary"
        variant="subtle"
        :highlight="goal?.templateId === t.id"
        class="cursor-pointer"
        @click="setGoal({ kind: 'template', templateId: t.id }, t.id)"
      >
        <template #footer>
          <p class="text-xs text-muted">
            {{ t.skills.map(s => s.name).join(', ') }}
          </p>
          <GoalFit
            :fit="fitOf(t.id)"
            :closest="closestRole === t.id"
          />
          <UProgress
            v-if="saving === t.id"
            animation="carousel"
            size="xs"
            class="mt-2"
          />
        </template>
      </UPageCard>
    </div>

    <div
      v-else-if="kind === 'stack'"
      class="space-y-4"
    >
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <UPageCard
          v-for="t in stacks"
          :key="t.id"
          :title="t.title"
          :description="t.skills.map(s => s.name).join(' · ')"
          variant="subtle"
          :highlight="goal?.templateId === t.id"
          class="cursor-pointer"
          @click="setGoal({ kind: 'template', templateId: t.id }, t.id)"
        >
          <template #footer>
            <GoalFit
              :fit="fitOf(t.id)"
              :closest="closestStack === t.id"
            />
          </template>
        </UPageCard>
      </div>
      <form
        class="flex flex-wrap items-end gap-3"
        @submit.prevent="customSkill && setGoal({ kind: 'skill', skillId: customSkill }, 'skill')"
      >
        <UFormField label="Or target any skill in the graph">
          <SkillPicker v-model="customSkill" />
        </UFormField>
        <UButton
          type="submit"
          :disabled="!customSkill"
          :loading="saving === 'skill'"
        >
          Set as goal
        </UButton>
      </form>
    </div>

    <form
      v-else
      class="space-y-3"
      @submit.prevent="setGoal({ kind: 'project', description }, 'project')"
    >
      <UFormField
        label="Describe the project you want to be able to build"
        help="The AI maps it onto the skill graph. Without AI, skills are matched by name."
      >
        <UTextarea
          v-model="description"
          :rows="4"
          autoresize
          class="w-full"
          placeholder="e.g. A multi-tenant SaaS with a Next.js frontend, a NestJS API on PostgreSQL, background jobs with Redis, deployed with Docker on AWS."
        />
      </UFormField>
      <UButton
        type="submit"
        icon="i-lucide-sparkles"
        :loading="saving === 'project'"
        :disabled="description.trim().length < 10"
      >
        {{ saving === 'project' ? 'Analysing your project…' : 'Analyse project' }}
      </UButton>
    </form>
  </UCard>
</template>
