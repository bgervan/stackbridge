<script setup lang="ts">
import type { AiStatus } from '#shared/ai'

const props = defineProps<{ status: AiStatus | null | undefined, label?: string }>()

const view = computed(() => {
  const s = props.status
  if (!s) return null
  if (s.status === 'ok') {
    return { color: 'primary' as const, icon: 'i-lucide-sparkles', text: props.label ?? 'AI', tip: [`Model: ${s.model}`, ...s.notes].join(' · ') }
  }
  return { color: 'warning' as const, icon: 'i-lucide-shield-alert', text: 'AI fallback', tip: s.detail }
})
</script>

<template>
  <UTooltip
    v-if="view"
    :text="view.tip"
  >
    <UBadge
      :color="view.color"
      variant="subtle"
      :icon="view.icon"
      size="sm"
    >
      {{ view.text }}
    </UBadge>
  </UTooltip>
</template>
