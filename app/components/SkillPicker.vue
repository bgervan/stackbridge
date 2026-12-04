<script setup lang="ts">
const model = defineModel<number | undefined>()
withDefaults(defineProps<{ placeholder?: string, exclude?: number[] }>(), { placeholder: 'Search a skill…', exclude: () => [] })
const { data: skills } = await useSkills()
</script>

<template>
  <USelectMenu
    v-model="model"
    :items="skills.filter(s => !exclude.includes(s.value))"
    value-key="value"
    :placeholder="placeholder"
    icon="i-lucide-search"
    class="w-64"
  />
</template>
