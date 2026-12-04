<script setup lang="ts">
import type { AiStatus } from '#shared/ai'
import type { SkillCheck, SkillCheckOutcome } from '~/types/api'

const props = defineProps<{ userId: number, skillId: number, skillName: string }>()
const emit = defineEmits<{ completed: [] }>()
const open = defineModel<boolean>('open', { required: true })
const onError = useApiError()
const toast = useToast()

const check = ref<SkillCheck | null>(null)
const answers = ref<string[]>([])
const confirmed = ref<boolean[]>([])
const outcome = ref<SkillCheckOutcome | null>(null)
const gradingFailure = ref<AiStatus | null>(null)
const loading = ref(false)
const submitting = ref(false)

async function start() {
  check.value = null
  outcome.value = null
  gradingFailure.value = null
  loading.value = true
  try {
    const started = await $fetch(`/api/users/${props.userId}/path/steps/${props.skillId}/check`, { method: 'POST' })
    answers.value = started.questions.map(() => '')
    confirmed.value = started.questions.map(() => false)
    check.value = started
  }
  catch (error) {
    onError(error, 'Cannot check this step')
    open.value = false
  }
  finally {
    loading.value = false
  }
}

watch(open, isOpen => isOpen && start(), { immediate: true })

const canSubmit = computed(() => check.value?.kind === 'quiz'
  ? answers.value.every(a => a.trim().length > 0)
  : confirmed.value.length > 0)

async function submit() {
  if (!check.value) return
  submitting.value = true
  try {
    const body = check.value.kind === 'quiz'
      ? { kind: 'quiz' as const, answers: answers.value }
      : { kind: 'self' as const, confirmed: confirmed.value }
    const response = await $fetch(`/api/users/${props.userId}/checks/${check.value.checkId}/answers`, { method: 'POST', body })
    if (!response.graded) {
      gradingFailure.value = response.ai
      return
    }
    gradingFailure.value = null
    outcome.value = response
    if (response.result.passed) {
      toast.add({
        title: `${props.skillName} verified`,
        description: response.completed?.summary.next ? `Next up: ${response.completed.summary.next.name}` : 'That was the last step. Goal reached!',
        color: 'success',
        icon: 'i-lucide-badge-check',
      })
      emit('completed')
    }
  }
  catch (error) {
    onError(error, 'Could not submit the check')
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`Check: ${skillName}`"
    :description="check?.kind === 'self' ? 'AI quiz unavailable, so confirm what you can do.' : `Three questions at level ${check?.toLevel ?? ''}. Answer in a few sentences.`"
    scrollable
  >
    <template #body>
      <div
        v-if="loading"
        class="space-y-3"
      >
        <p class="text-sm text-muted">
          Writing questions…
        </p>
        <USkeleton
          v-for="i in 3"
          :key="i"
          class="h-16 w-full"
        />
      </div>

      <div
        v-else-if="check"
        class="space-y-4"
      >
        <AiStatusBadge
          :status="check.ai"
          label="AI quiz"
        />

        <template v-if="check.kind === 'quiz'">
          <UFormField
            v-for="(question, i) in check.questions"
            :key="i"
            :label="`${i + 1}. ${question}`"
            :ui="{ label: 'font-normal' }"
          >
            <UTextarea
              v-model="answers[i]"
              :rows="3"
              autoresize
              class="w-full"
              :disabled="!!outcome"
            />
            <p
              v-if="outcome?.result.feedback[i]"
              class="mt-1 text-sm"
              :class="outcome.result.feedback[i]!.correct ? 'text-success' : 'text-error'"
            >
              <UIcon :name="outcome.result.feedback[i]!.correct ? 'i-lucide-check' : 'i-lucide-x'" />
              {{ outcome.result.feedback[i]!.feedback }}
            </p>
          </UFormField>
        </template>

        <div
          v-else
          class="space-y-3"
        >
          <UCheckbox
            v-for="(statement, i) in check.questions"
            :key="i"
            v-model="confirmed[i]"
            :label="statement"
            :disabled="!!outcome"
          />
        </div>

        <UAlert
          v-if="gradingFailure && gradingFailure.status === 'fallback'"
          color="warning"
          variant="subtle"
          icon="i-lucide-shield-alert"
          title="The AI could not grade your answers"
          :description="`${gradingFailure.detail}. Your answers are kept, so you can try again.`"
        />

        <UAlert
          v-if="outcome"
          :color="outcome.result.passed ? 'success' : 'warning'"
          variant="subtle"
          :icon="outcome.result.passed ? 'i-lucide-badge-check' : 'i-lucide-rotate-ccw'"
          :title="outcome.result.passed ? 'Passed, step marked done' : `Not yet: ${outcome.result.correct} of ${outcome.result.total}`"
          :description="outcome.result.summary"
        />
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          v-if="outcome && !outcome.result.passed"
          color="neutral"
          variant="outline"
          icon="i-lucide-refresh-cw"
          @click="start"
        >
          New check
        </UButton>
        <UButton
          v-if="!outcome"
          icon="i-lucide-send"
          :loading="submitting"
          :disabled="!canSubmit || loading"
          @click="submit"
        >
          {{ gradingFailure ? 'Retry grading' : 'Submit' }}
        </UButton>
        <UButton
          v-else
          color="neutral"
          @click="open = false"
        >
          Close
        </UButton>
      </div>
    </template>
  </UModal>
</template>
