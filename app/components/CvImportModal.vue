<script setup lang="ts">
import { LEVEL_LABELS, type SkillLevel } from '#shared/schemas'
import { SAMPLE_CV } from '#shared/sampleCv'
import type { CvPreview } from '~/types/api'

const props = defineProps<{ userId: number }>()
const emit = defineEmits<{ imported: [] }>()
const open = defineModel<boolean>('open', { required: true })
const onError = useApiError()
const toast = useToast()

const text = ref('')
const preview = ref<CvPreview | null>(null)
const selected = ref<Record<number, boolean>>({})
const levels = ref<Record<number, number>>({})
const updateDetails = ref(true)
const reading = ref(false)
const applying = ref(false)

const levelItems = Object.entries(LEVEL_LABELS).map(([value, label]) => ({ label, value: Number(value) }))
const CHANGE_LABEL = { new: 'New', raise: 'Raise', same: 'Same', lower: 'Lower' } as const
const CHANGE_COLOR = { new: 'primary', raise: 'success', same: 'neutral', lower: 'warning' } as const

watch(open, (isOpen) => {
  if (isOpen) preview.value = null
})

async function read() {
  reading.value = true
  try {
    const result = await $fetch(`/api/users/${props.userId}/import/cv`, { method: 'POST', body: { text: text.value } })
    selected.value = Object.fromEntries(result.suggestions.map(s => [s.skillId, s.selected]))
    levels.value = Object.fromEntries(result.suggestions.map(s => [s.skillId, s.level]))
    preview.value = result
  }
  catch (error) {
    onError(error, 'Could not read the CV')
  }
  finally {
    reading.value = false
  }
}

const chosen = computed(() => (preview.value?.suggestions ?? []).filter(s => selected.value[s.skillId]))

async function apply() {
  if (!preview.value) return
  applying.value = true
  try {
    await $fetch(`/api/users/${props.userId}/import/apply`, {
      method: 'POST',
      body: {
        skills: chosen.value.map(s => ({ skillId: s.skillId, level: levels.value[s.skillId] as SkillLevel, years: s.years })),
        ...(updateDetails.value && preview.value.headline ? { headline: preview.value.headline } : {}),
        ...(updateDetails.value && preview.value.yearsExperience !== null ? { yearsExperience: preview.value.yearsExperience } : {}),
      },
    })
    toast.add({ title: `Imported ${chosen.value.length} skill(s)`, description: 'Your gap and path were updated.', color: 'success', icon: 'i-lucide-file-check' })
    open.value = false
    emit('imported')
  }
  catch (error) {
    onError(error, 'Could not import')
  }
  finally {
    applying.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Import skills from a CV"
    description="Paste CV or LinkedIn text. Nothing is saved until you review the skills and apply them."
    :ui="{ content: 'sm:max-w-3xl' }"
    scrollable
  >
    <template #body>
      <div
        v-if="!preview"
        class="space-y-3"
      >
        <UTextarea
          v-model="text"
          :rows="12"
          class="w-full"
          placeholder="Paste the CV text here"
        />
        <UButton
          size="xs"
          variant="link"
          icon="i-lucide-file-text"
          @click="text = SAMPLE_CV"
        >
          Use a sample CV (fictional)
        </UButton>
      </div>

      <div
        v-else
        class="space-y-4"
      >
        <div class="flex flex-wrap items-center gap-3">
          <AiStatusBadge
            :status="preview.ai"
            label="Read by AI"
          />
          <span
            v-if="preview.ai.status === 'fallback'"
            class="text-sm text-muted"
          >Matched skill names only, at a cautious level. Adjust levels before applying.</span>
        </div>

        <UCheckbox
          v-if="preview.headline || preview.yearsExperience !== null"
          v-model="updateDetails"
          :label="`Also set ${[preview.headline && `headline to “${preview.headline}”`, preview.yearsExperience !== null && `experience to ${preview.yearsExperience} years`].filter(Boolean).join(' and ')}`"
        />

        <p
          v-if="preview.suggestions.length === 0"
          class="text-sm text-muted"
        >
          No known skills found in this text.
        </p>
        <ul class="divide-y divide-default">
          <li
            v-for="s in preview.suggestions"
            :key="s.skillId"
            class="flex flex-wrap items-center gap-3 py-2"
          >
            <UCheckbox v-model="selected[s.skillId]" />
            <div class="min-w-48 flex-1">
              <p class="font-medium">
                {{ s.name }}
                <UBadge
                  size="sm"
                  variant="soft"
                  :color="CHANGE_COLOR[s.change]"
                  class="ml-1"
                >
                  {{ CHANGE_LABEL[s.change] }}<template v-if="s.currentLevel">
                    (now {{ s.currentLevel }})
                  </template>
                </UBadge>
              </p>
              <p class="text-xs text-muted">
                {{ s.evidence }}<template v-if="s.years">
                  · {{ s.years }} yr
                </template>
              </p>
            </div>
            <USelect
              v-model="levels[s.skillId]"
              :items="levelItems"
              size="sm"
              class="w-32"
            />
          </li>
        </ul>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-between gap-2">
        <UButton
          v-if="preview"
          color="neutral"
          variant="ghost"
          icon="i-lucide-arrow-left"
          @click="preview = null"
        >
          Edit text
        </UButton>
        <span v-else />
        <UButton
          v-if="!preview"
          icon="i-lucide-scan-text"
          :loading="reading"
          :disabled="text.trim().length < 40"
          @click="read"
        >
          Read CV
        </UButton>
        <UButton
          v-else
          icon="i-lucide-file-check"
          :loading="applying"
          :disabled="chosen.length === 0"
          @click="apply"
        >
          Apply {{ chosen.length }} skill(s)
        </UButton>
      </div>
    </template>
  </UModal>
</template>
