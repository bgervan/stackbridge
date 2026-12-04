<script setup lang="ts">
import type { LearningPath } from '~/types/api'

const props = defineProps<{ userId: number, path: LearningPath }>()
const emit = defineEmits<{ changed: [] }>()
const onError = useApiError()
const toast = useToast()

const completing = ref<number | null>(null)
const checking = ref<{ skillId: number, name: string } | null>(null)
const checkOpen = computed({
  get: () => checking.value !== null,
  set: (value) => { if (!value) checking.value = null },
})
const enriching = ref(false)
const showHistory = ref(false)
const view = ref<'list' | 'map'>('list')

const needsNotes = computed(() => props.path.steps.some(s => s.status === 'todo' && !s.enrichment))

async function complete(skillId: number) {
  completing.value = skillId
  try {
    const result = await $fetch(`/api/users/${props.userId}/path/steps/${skillId}/complete`, { method: 'POST' })
    toast.add({
      title: `${result.completed.name} done`,
      description: result.summary.next ? `Next up: ${result.summary.next.name}` : 'That was the last step. Goal reached!',
      color: 'success',
      icon: 'i-lucide-party-popper',
    })
    emit('changed')
  }
  catch (error) {
    onError(error, 'Cannot complete this step yet')
  }
  finally {
    completing.value = null
  }
}

async function enrich() {
  enriching.value = true
  try {
    await $fetch(`/api/users/${props.userId}/path/enrich`, { method: 'POST' })
    emit('changed')
  }
  catch (error) {
    onError(error, 'Could not load AI notes')
  }
  finally {
    enriching.value = false
  }
}

// Notes are fetched after the path renders, so a slow or failing AI never blocks the plan.
onMounted(() => {
  if (needsNotes.value && !props.path.path.ai) enrich()
})

// Dates follow the path version and the weekly hours, so reload when either changes.
const { data: schedule } = useFetch(() => `/api/users/${props.userId}/path/schedule`, {
  default: () => [],
  watch: [() => props.path.path.version, () => props.path.summary.hoursPerWeek, () => props.path.summary.done],
})
const dateOf = computed(() => new Map(schedule.value.map(s => [s.skillId, s])))
const shortDate = (value: string | Date) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const finishDate = computed(() => {
  const last = schedule.value.at(-1)
  return last ? new Date(last.end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null
})

const { data: history, execute: loadHistory } = useFetch(() => `/api/users/${props.userId}/path/history`, { immediate: false, default: () => [] })
watch(showHistory, open => open && loadHistory())
watch(() => props.path.path.version, () => showHistory.value && loadHistory())
</script>

<template>
  <div class="space-y-6">
    <UAlert
      v-if="path.path.diff"
      color="info"
      variant="subtle"
      icon="i-lucide-git-compare"
      :title="`Path updated (v${path.path.version}): ${path.path.reason}`"
    >
      <template #description>
        <ul class="space-y-0.5 text-sm">
          <li v-if="path.path.diff.added.length">
            <strong>Added:</strong> {{ path.path.diff.added.join(', ') }}
          </li>
          <li v-if="path.path.diff.removed.length">
            <strong>Removed:</strong> {{ path.path.diff.removed.join(', ') }}
          </li>
          <li v-if="path.path.diff.reordered.length">
            <strong>Moved:</strong> {{ path.path.diff.reordered.join(', ') }}
          </li>
          <li v-if="path.path.diff.keptDone.length">
            <strong>Kept as done:</strong> {{ path.path.diff.keptDone.join(', ') }}
          </li>
          <li>
            <strong>Remaining effort:</strong> {{ path.path.diff.remainingHoursBefore }} h → {{ path.path.diff.remainingHoursAfter }} h
          </li>
        </ul>
      </template>
    </UAlert>

    <div class="grid gap-4 sm:grid-cols-3">
      <UCard>
        <p class="text-xs uppercase text-muted">
          Progress
        </p>
        <p class="text-2xl font-semibold">
          {{ path.summary.percent }}%
        </p>
        <UProgress
          :model-value="path.summary.percent"
          size="sm"
          class="mt-2"
        />
        <p class="text-xs text-muted mt-1">
          {{ path.summary.done }} of {{ path.summary.total }} steps done
        </p>
      </UCard>
      <UCard>
        <p class="text-xs uppercase text-muted">
          Next step
        </p>
        <p class="text-2xl font-semibold">
          {{ path.summary.next?.name ?? 'All done' }}
        </p>
        <p
          v-if="path.summary.blocked.length"
          class="text-xs text-muted mt-1"
        >
          {{ path.summary.blocked.length }} step(s) waiting on prerequisites
        </p>
      </UCard>
      <UCard>
        <p class="text-xs uppercase text-muted">
          Estimated time left
        </p>
        <p class="text-2xl font-semibold">
          {{ path.summary.etaWeeks }} weeks
        </p>
        <p class="text-xs text-muted mt-1">
          {{ path.summary.remainingHours }} h at {{ path.summary.hoursPerWeek }} h/week<template v-if="finishDate">
            · done by {{ finishDate }}
          </template>
        </p>
      </UCard>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2">
        <h2 class="font-semibold">
          Steps
        </h2>
        <AiStatusBadge
          :status="path.path.ai"
          label="AI notes"
        />
      </div>
      <div class="flex flex-wrap gap-2">
        <UTabs
          v-model="view"
          :items="[{ label: 'List', value: 'list', icon: 'i-lucide-list' }, { label: 'Map', value: 'map', icon: 'i-lucide-git-fork' }]"
          :content="false"
          size="xs"
        />
        <UButton
          v-if="needsNotes"
          icon="i-lucide-sparkles"
          variant="soft"
          size="sm"
          :loading="enriching"
          @click="enrich"
        >
          {{ path.path.ai?.status === 'fallback' ? 'Retry AI notes' : 'Get AI notes' }}
        </UButton>
        <UButton
          :to="`/api/users/${userId}/path/export/calendar.ics`"
          external
          download
          icon="i-lucide-calendar-plus"
          color="neutral"
          variant="ghost"
          size="sm"
        >
          Calendar
        </UButton>
        <UButton
          :to="`/api/users/${userId}/path/export/path.md`"
          external
          download
          icon="i-lucide-file-down"
          color="neutral"
          variant="ghost"
          size="sm"
        >
          Markdown
        </UButton>
        <UButton
          icon="i-lucide-history"
          color="neutral"
          variant="ghost"
          size="sm"
          @click="showHistory = !showHistory"
        >
          History
        </UButton>
      </div>
    </div>

    <UCard
      v-if="showHistory"
      variant="subtle"
    >
      <ol class="space-y-1 text-sm">
        <li
          v-for="h in history"
          :key="h.version"
        >
          <span class="font-mono text-muted">v{{ h.version }}</span> · {{ h.reason }}
          <span
            v-if="h.diff"
            class="text-muted"
          >
            (+{{ h.diff.added.length }} / −{{ h.diff.removed.length }})
          </span>
        </li>
      </ol>
    </UCard>

    <PathMap
      v-if="view === 'map'"
      :user-id="userId"
      :version="path.path.version"
      :done="path.summary.done"
    />

    <ol
      v-else
      class="space-y-3"
    >
      <li
        v-for="(step, index) in path.steps"
        :key="`${step.skillId}-${step.toLevel}`"
      >
        <UCard :class="{ 'opacity-60': step.status === 'done', 'ring-2 ring-primary': path.summary.next?.skillId === step.skillId && step.status === 'todo' }">
          <div class="flex flex-wrap items-start gap-4">
            <div
              class="flex size-8 shrink-0 items-center justify-center rounded-full"
              :class="step.status === 'done' ? 'bg-success text-inverted' : 'bg-elevated'"
            >
              <UIcon
                v-if="step.status === 'done'"
                name="i-lucide-check"
              />
              <UIcon
                v-else-if="step.blockedBy.length"
                name="i-lucide-lock"
                class="text-muted"
              />
              <span
                v-else
                class="text-sm font-medium"
              >{{ index + 1 }}</span>
            </div>

            <div class="min-w-0 flex-1 space-y-2">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 class="font-semibold">
                  {{ step.name }}
                </h3>
                <LevelMeter
                  :level="step.status === 'done' ? step.toLevel : step.fromLevel"
                  :target="step.toLevel"
                />
                <span class="text-xs text-muted">~{{ step.estimatedHours }} h</span>
                <span
                  v-if="step.status === 'todo' && dateOf.get(step.skillId)"
                  class="text-xs text-muted"
                >
                  <UIcon
                    name="i-lucide-calendar"
                    class="align-middle"
                  />
                  {{ shortDate(dateOf.get(step.skillId)!.start) }} – {{ shortDate(dateOf.get(step.skillId)!.end) }}
                </span>
              </div>
              <p class="text-sm text-muted">
                {{ step.reason }}<template v-if="step.dependsOnNames.length">
                  · after {{ step.dependsOnNames.join(', ') }}
                </template>
              </p>

              <div
                v-if="step.enrichment && step.status === 'todo'"
                class="space-y-2 text-sm"
              >
                <p>{{ step.enrichment.summary }}</p>
                <p class="text-muted">
                  <UIcon
                    name="i-lucide-compass"
                    class="align-middle"
                  /> {{ step.enrichment.whyNow }}
                </p>
                <p>
                  <UIcon
                    name="i-lucide-flag"
                    class="align-middle"
                  /> <strong>Milestone:</strong> {{ step.enrichment.milestone }}
                </p>
                <ul class="flex flex-wrap gap-2">
                  <li
                    v-for="r in step.enrichment.resources"
                    :key="r.title"
                  >
                    <UButton
                      :to="r.url"
                      target="_blank"
                      size="xs"
                      color="neutral"
                      variant="outline"
                      :icon="r.kind === 'docs' ? 'i-lucide-book-open' : r.kind === 'video' ? 'i-lucide-play' : 'i-lucide-graduation-cap'"
                      :disabled="!r.url"
                    >
                      {{ r.title }}
                    </UButton>
                  </li>
                </ul>
              </div>
              <USkeleton
                v-else-if="enriching && step.status === 'todo'"
                class="h-12 w-full"
              />
            </div>

            <div class="flex shrink-0 flex-col items-end gap-2">
              <UButton
                v-if="step.status === 'todo' && !step.blockedBy.length"
                size="sm"
                variant="soft"
                icon="i-lucide-graduation-cap"
                @click="checking = { skillId: step.skillId, name: step.name }"
              >
                Check me
              </UButton>
              <UButton
                v-if="step.status === 'todo'"
                size="sm"
                :variant="step.blockedBy.length ? 'outline' : 'solid'"
                :color="step.blockedBy.length ? 'neutral' : 'primary'"
                icon="i-lucide-check"
                :loading="completing === step.skillId"
                :title="step.blockedBy.length ? `Finish ${step.blockedBy.join(', ')} first` : undefined"
                @click="complete(step.skillId)"
              >
                Mark done
              </UButton>
              <UBadge
                v-else
                color="success"
                variant="soft"
                icon="i-lucide-check"
              >
                Done
              </UBadge>
            </div>
          </div>
        </UCard>
      </li>
    </ol>

    <SkillCheckModal
      v-if="checking"
      v-model:open="checkOpen"
      :user-id="userId"
      :skill-id="checking.skillId"
      :skill-name="checking.name"
      @completed="emit('changed')"
    />
  </div>
</template>
