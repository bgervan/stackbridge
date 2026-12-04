<script setup lang="ts">
import { LEVEL_LABELS, type SkillLevel } from '#shared/schemas'

const props = defineProps<{ level: number, target?: number }>()
const label = computed(() => (props.level === 0 ? 'None' : LEVEL_LABELS[props.level as SkillLevel]))
</script>

<template>
  <span
    class="inline-flex items-center gap-1"
    :title="`Level ${level} of 5`"
  >
    <span
      v-for="n in 5"
      :key="n"
      class="size-2 rounded-full"
      :class="n <= level ? 'bg-primary' : (target && n <= target ? 'bg-primary/30' : 'bg-accented')"
    />
    <span class="text-xs text-muted ml-1">{{ label }}</span>
  </span>
</template>
