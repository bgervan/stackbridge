<script setup lang="ts">
import { LEVEL_LABELS } from '#shared/schemas'
import type { Profile } from '~/types/api'

const props = defineProps<{ userId: number, profile: Profile }>()
const emit = defineEmits<{ changed: [] }>()
const onError = useApiError()

const levelItems = Object.entries(LEVEL_LABELS).map(([value, label]) => ({ label: `${value} · ${label}`, value: Number(value) }))

const hoursPerWeek = ref(props.profile.user.hoursPerWeek)
const newSkill = reactive<{ skillId?: number, level: number, years: number }>({ level: 2, years: 1 })
const busy = ref(false)
const importOpen = ref(false)

async function run(action: () => Promise<unknown>, errorTitle: string) {
  busy.value = true
  try {
    await action()
    emit('changed')
  }
  catch (error) {
    onError(error, errorTitle)
  }
  finally {
    busy.value = false
  }
}

const saveHours = () => run(() => $fetch(`/api/users/${props.userId}`, { method: 'PATCH', body: { hoursPerWeek: hoursPerWeek.value } }), 'Could not save hours')
const setLevel = (skillId: number, level: number, years: number) =>
  run(() => $fetch(`/api/users/${props.userId}/skills`, { method: 'PUT', body: { skillId, level, years } }), 'Could not update skill')
const removeSkill = (skillId: number) => run(() => $fetch(`/api/users/${props.userId}/skills/${skillId}`, { method: 'DELETE' }), 'Could not remove skill')

async function addSkill() {
  if (!newSkill.skillId) return
  await setLevel(newSkill.skillId, newSkill.level, newSkill.years)
  newSkill.skillId = undefined
}
</script>

<template>
  <div class="grid gap-6 lg:grid-cols-3">
    <UCard class="lg:col-span-2">
      <template #header>
        <div class="flex items-center justify-between">
          <h2 class="font-semibold">
            Skills ({{ profile.skills.length }})
          </h2>
          <UButton
            size="sm"
            variant="soft"
            icon="i-lucide-file-up"
            @click="importOpen = true"
          >
            Import from CV
          </UButton>
        </div>
      </template>

      <ul class="divide-y divide-default">
        <li
          v-for="skill in profile.skills"
          :key="skill.skillId"
          class="flex flex-wrap items-center gap-3 py-2"
        >
          <div class="min-w-48 flex-1">
            <p class="font-medium">
              {{ skill.name }}
              <UBadge
                v-if="skill.source !== 'manual'"
                size="sm"
                variant="soft"
                color="neutral"
                class="ml-1"
              >
                {{ skill.source === 'progress' ? 'from path' : 'imported' }}
              </UBadge>
            </p>
            <p class="text-xs text-muted">
              {{ skill.breadcrumb }} · {{ skill.years }} yr
            </p>
          </div>
          <LevelMeter :level="skill.level" />
          <USelect
            :model-value="skill.level"
            :items="levelItems"
            size="sm"
            class="w-36"
            :disabled="busy"
            @update:model-value="(level: number) => setLevel(skill.skillId, level, skill.years)"
          />
          <UButton
            icon="i-lucide-trash-2"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="`Remove ${skill.name}`"
            @click="removeSkill(skill.skillId)"
          />
        </li>
      </ul>
      <UEmpty
        v-if="profile.skills.length === 0"
        icon="i-lucide-list-plus"
        title="No skills yet"
        description="Add what you already know below."
      />

      <template #footer>
        <form
          class="flex flex-wrap items-end gap-3"
          @submit.prevent="addSkill"
        >
          <UFormField label="Skill">
            <SkillPicker
              v-model="newSkill.skillId"
              :exclude="profile.skills.map(s => s.skillId)"
            />
          </UFormField>
          <UFormField label="Level">
            <USelect
              v-model="newSkill.level"
              :items="levelItems"
              class="w-36"
            />
          </UFormField>
          <UFormField label="Years">
            <UInputNumber
              v-model="newSkill.years"
              :min="0"
              :max="50"
              class="w-24"
            />
          </UFormField>
          <UButton
            type="submit"
            icon="i-lucide-plus"
            :disabled="!newSkill.skillId"
            :loading="busy"
          >
            Add skill
          </UButton>
        </form>
      </template>
    </UCard>

    <div class="space-y-6">
      <UCard>
        <template #header>
          <h2 class="font-semibold">
            Experience
          </h2>
        </template>
        <dl class="space-y-3 text-sm">
          <div class="flex justify-between">
            <dt class="text-muted">
              Years in the industry
            </dt>
            <dd>{{ profile.user.yearsExperience }}</dd>
          </div>
          <div class="flex items-center justify-between gap-2">
            <dt class="text-muted">
              Learning hours / week
            </dt>
            <dd class="flex items-center gap-2">
              <UInputNumber
                v-model="hoursPerWeek"
                :min="1"
                :max="60"
                size="sm"
                class="w-24"
              />
              <UButton
                size="sm"
                variant="soft"
                :disabled="hoursPerWeek === profile.user.hoursPerWeek"
                @click="saveHours"
              >
                Save
              </UButton>
            </dd>
          </div>
        </dl>
      </UCard>
      <slot name="aside" />
    </div>
    <CvImportModal
      v-model:open="importOpen"
      :user-id="userId"
      @imported="emit('changed')"
    />
  </div>
</template>
