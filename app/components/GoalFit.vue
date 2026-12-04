<script setup lang="ts">
import type { GoalFitView } from '~/types/api'

defineProps<{ fit: GoalFitView | undefined, closest: boolean }>()
</script>

<template>
  <div
    v-if="fit"
    class="mt-3 space-y-1"
  >
    <div class="flex items-center justify-between gap-2 text-xs">
      <span class="font-medium">You have {{ fit.coverage }}%</span>
      <UBadge
        v-if="fit.missingSkills === 0"
        size="sm"
        color="neutral"
        variant="soft"
        icon="i-lucide-check"
      >
        Reached
      </UBadge>
      <UBadge
        v-else-if="closest"
        size="sm"
        color="success"
        variant="soft"
        icon="i-lucide-trending-up"
      >
        Closest
      </UBadge>
      <span
        v-else
        class="text-muted"
      >~{{ fit.remainingHours }} h</span>
    </div>
    <UProgress
      :model-value="fit.coverage"
      size="xs"
      :color="closest ? 'success' : 'primary'"
    />
    <p
      v-if="closest"
      class="text-xs text-muted"
    >
      ~{{ fit.remainingHours }} h, {{ fit.missingSkills }} skill(s) to learn
    </p>
  </div>
</template>
