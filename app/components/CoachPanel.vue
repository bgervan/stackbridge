<script setup lang="ts">
import type { AiStatus } from '#shared/ai'
import { parseInlineMarkdown } from '#shared/inlineMarkdown'

const props = defineProps<{ userId: number }>()
const emit = defineEmits<{ changed: [] }>()
const onError = useApiError()

type Turn = { role: 'user' | 'assistant', content: string, actions?: { tool: string, ok: boolean, summary: string }[], ai?: AiStatus }

const turns = ref<Turn[]>([])
const draft = ref('')
const thinking = ref(false)

const suggestions = [
  'What should I focus on this week?',
  'I don\'t need microservices for my job, please drop them.',
  'I finished the Linux basics, mark that step done.',
  'I only have 4 hours a week now. What changes?',
]

async function send(text = draft.value) {
  const content = text.trim()
  if (!content || thinking.value) return
  turns.value.push({ role: 'user', content })
  draft.value = ''
  thinking.value = true
  try {
    const result = await $fetch(`/api/users/${props.userId}/coach`, {
      method: 'POST',
      body: { messages: turns.value.map(t => ({ role: t.role, content: t.content })) },
    })
    turns.value.push({ role: 'assistant', content: result.reply, actions: result.actions, ai: result.ai })
    if (result.actions.some(a => a.ok && a.tool !== 'get_status' && a.tool !== 'search_skills' && a.tool !== 'list_goal_templates')) {
      emit('changed')
    }
  }
  catch (error) {
    turns.value.pop()
    draft.value = content
    onError(error, 'The coach could not answer')
  }
  finally {
    thinking.value = false
  }
}
</script>

<template>
  <UCard :ui="{ body: 'space-y-4' }">
    <template #header>
      <div class="flex items-center justify-between">
        <div>
          <h2 class="font-semibold">
            AI coach
          </h2>
          <p class="text-sm text-muted">
            Ask about your path, or tell it what changed. It updates your profile, gap and path with the same rules as the app.
          </p>
        </div>
        <UButton
          v-if="turns.length"
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-rotate-ccw"
          @click="turns = []"
        >
          New chat
        </UButton>
      </div>
    </template>

    <div
      v-if="!turns.length"
      class="flex flex-wrap gap-2"
    >
      <UButton
        v-for="s in suggestions"
        :key="s"
        color="neutral"
        variant="outline"
        size="sm"
        @click="send(s)"
      >
        {{ s }}
      </UButton>
    </div>

    <div
      v-for="(turn, i) in turns"
      :key="i"
      class="flex"
      :class="turn.role === 'user' ? 'justify-end' : 'justify-start'"
    >
      <div
        class="max-w-[80%] space-y-2 rounded-lg px-4 py-3"
        :class="turn.role === 'user' ? 'bg-primary text-inverted' : 'bg-elevated'"
      >
        <p class="whitespace-pre-line text-sm">
          <template
            v-for="(segment, k) in parseInlineMarkdown(turn.content)"
            :key="k"
          >
            <strong v-if="segment.style === 'bold'">{{ segment.text }}</strong>
            <code
              v-else-if="segment.style === 'code'"
              class="rounded bg-accented px-1 text-xs"
            >{{ segment.text }}</code>
            <span v-else>{{ segment.text }}</span>
          </template>
        </p>
        <div
          v-if="turn.actions?.length"
          class="flex flex-wrap gap-1"
        >
          <UBadge
            v-for="(action, j) in turn.actions"
            :key="j"
            size="sm"
            variant="subtle"
            :color="action.ok ? 'success' : 'error'"
            :icon="action.ok ? 'i-lucide-wrench' : 'i-lucide-circle-x'"
          >
            {{ action.summary }}
          </UBadge>
        </div>
        <AiStatusBadge
          v-if="turn.ai"
          :status="turn.ai"
          label="AI coach"
        />
      </div>
    </div>
    <div
      v-if="thinking"
      class="flex items-center gap-2 text-sm text-muted"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin"
      /> The coach is thinking and may be using tools…
    </div>

    <template #footer>
      <form
        class="flex gap-2"
        @submit.prevent="send()"
      >
        <UTextarea
          v-model="draft"
          :rows="1"
          autoresize
          class="flex-1"
          placeholder="e.g. I'd rather learn NestJS than Express"
          @keydown.enter.exact.prevent="send()"
        />
        <UButton
          type="submit"
          icon="i-lucide-send"
          :loading="thinking"
          :disabled="!draft.trim()"
        >
          Send
        </UButton>
      </form>
    </template>
  </UCard>
</template>
