<script setup lang="ts">
type Mode = 'live' | 'off' | 'chaos'

// Per-browser override read by the server (see server/utils/ai.ts). Handy to demo the fallback path.
const mode = useCookie<Mode>('llm_mode', { default: () => 'live', sameSite: 'lax' })

const items = [
  { label: 'AI: live', value: 'live', icon: 'i-lucide-sparkles' },
  { label: 'AI: off', value: 'off', icon: 'i-lucide-circle-off' },
  { label: 'AI: chaos', value: 'chaos', icon: 'i-lucide-zap' },
] satisfies { label: string, value: Mode, icon: string }[]

const icon = computed(() => items.find(i => i.value === mode.value)?.icon)
</script>

<template>
  <USelect
    v-model="mode"
    :items="items"
    :icon="icon"
    size="sm"
    class="w-36"
    aria-label="AI mode"
  />
</template>
