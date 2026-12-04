<script setup lang="ts">
import { LEVEL_LABELS } from '#shared/schemas'
import type { GapReport } from '~/types/api'

const props = defineProps<{ userId: number, gap: GapReport }>()
const emit = defineEmits<{ changed: [] }>()
const onError = useApiError()

const SOURCE: Record<string, { label: string, color: 'primary' | 'neutral' | 'info' | 'success' }> = {
  template: { label: 'goal', color: 'neutral' },
  graph: { label: 'prerequisite', color: 'info' },
  ai: { label: 'AI', color: 'primary' },
  manual: { label: 'added by you', color: 'success' },
}

const levelItems = Object.entries(LEVEL_LABELS).map(([value, label]) => ({ label: `${value} · ${label}`, value: Number(value) }))
const toAdd = reactive<{ skillId?: number, level: number }>({ level: 3 })

async function override(body: { action: 'add', skillId: number, level: number } | { action: 'remove', skillId: number }) {
  try {
    await $fetch(`/api/users/${props.userId}/gap/overrides`, { method: 'POST', body })
    toAdd.skillId = undefined
    emit('changed')
  }
  catch (error) {
    onError(error, 'Could not update the gap')
  }
}

async function restore(skillId: number) {
  try {
    await $fetch(`/api/users/${props.userId}/gap/overrides/${skillId}`, { method: 'DELETE' })
    emit('changed')
  }
  catch (error) {
    onError(error, 'Could not restore skill')
  }
}
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="font-semibold">
          Gap analysis for {{ gap.goal.title }}
        </h2>
        <div class="flex items-center gap-3 w-64">
          <UProgress
            :model-value="Math.round(gap.coverage * 100)"
            size="sm"
          />
          <span class="text-sm text-muted whitespace-nowrap">{{ Math.round(gap.coverage * 100) }}% covered</span>
        </div>
      </div>
    </template>

    <h3 class="text-sm font-medium text-muted mb-2">
      Missing ({{ gap.missing.length }})
    </h3>
    <ul class="divide-y divide-default">
      <li
        v-for="item in gap.missing"
        :key="item.skillId"
        class="flex flex-wrap items-center gap-3 py-2"
      >
        <div class="min-w-56 flex-1">
          <p class="font-medium">
            {{ item.name }}
            <UBadge
              size="sm"
              variant="subtle"
              :color="SOURCE[item.source]?.color"
              class="ml-1"
            >
              {{ SOURCE[item.source]?.label }}
            </UBadge>
          </p>
          <p class="text-xs text-muted">
            {{ item.reason }} · {{ item.breadcrumb }}
          </p>
        </div>
        <LevelMeter
          :level="item.currentLevel"
          :target="item.requiredLevel"
        />
        <UButton
          icon="i-lucide-x"
          size="sm"
          color="neutral"
          variant="ghost"
          :aria-label="`Remove ${item.name} from the gap`"
          @click="override({ action: 'remove', skillId: item.skillId })"
        >
          Not needed
        </UButton>
      </li>
    </ul>
    <p
      v-if="gap.missing.length === 0"
      class="text-sm text-muted py-2"
    >
      Nothing missing. You already meet this goal.
    </p>

    <form
      class="flex flex-wrap items-end gap-3 mt-4"
      @submit.prevent="toAdd.skillId && override({ action: 'add', skillId: toAdd.skillId, level: toAdd.level })"
    >
      <UFormField label="Add a skill you also want">
        <SkillPicker
          v-model="toAdd.skillId"
          :exclude="gap.missing.map(i => i.skillId)"
        />
      </UFormField>
      <UFormField label="Target level">
        <USelect
          v-model="toAdd.level"
          :items="levelItems"
          class="w-36"
        />
      </UFormField>
      <UButton
        type="submit"
        icon="i-lucide-plus"
        :disabled="!toAdd.skillId"
      >
        Add to gap
      </UButton>
    </form>

    <template #footer>
      <div class="space-y-3 text-sm">
        <div v-if="gap.met.length">
          <span class="text-muted mr-2">Already there:</span>
          <UBadge
            v-for="m in gap.met"
            :key="m.skillId"
            color="success"
            variant="soft"
            size="sm"
            class="mr-1 mb-1"
            icon="i-lucide-check"
          >
            {{ m.name }}
          </UBadge>
        </div>
        <div v-if="gap.removed.length">
          <span class="text-muted mr-2">Removed by you:</span>
          <UButton
            v-for="r in gap.removed"
            :key="r.skillId"
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-lucide-undo-2"
            class="mr-1 mb-1"
            @click="restore(r.skillId)"
          >
            {{ r.name }}
          </UButton>
        </div>
      </div>
    </template>
  </UCard>
</template>
