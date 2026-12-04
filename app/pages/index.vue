<script setup lang="ts">
const { data: users } = await useFetch('/api/users', { default: () => [] })
const onError = useApiError()

const form = reactive({ name: '', headline: '', yearsExperience: 3, hoursPerWeek: 6 })
const creating = ref(false)

async function createUser() {
  creating.value = true
  try {
    const user = await $fetch('/api/users', { method: 'POST', body: form })
    await navigateTo(`/users/${user.id}`)
  }
  catch (error) {
    onError(error, 'Could not create profile')
  }
  finally {
    creating.value = false
  }
}
</script>

<template>
  <UContainer class="py-10 space-y-10">
    <div class="max-w-2xl">
      <h1 class="text-3xl font-bold">
        Build a path into a new stack
      </h1>
      <p class="text-muted mt-2">
        Record what you know, pick a goal (a role, a stack or your own project), see the gap and follow a learning path
        that adapts when you change your mind. An AI coach helps along the way, and everything still works without it.
      </p>
    </div>

    <section>
      <h2 class="text-lg font-semibold mb-3">
        Demo profiles
      </h2>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <UPageCard
          v-for="user in users"
          :key="user.id"
          :title="user.name"
          :description="user.headline"
          :to="`/users/${user.id}`"
          icon="i-lucide-user-round"
          variant="subtle"
        />
      </div>
    </section>

    <UCard class="max-w-xl">
      <template #header>
        <h2 class="font-semibold">
          New profile
        </h2>
      </template>
      <form
        class="grid gap-4 sm:grid-cols-2"
        @submit.prevent="createUser"
      >
        <UFormField
          label="Name"
          required
        >
          <UInput
            v-model="form.name"
            placeholder="Your name or a nickname"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Headline">
          <UInput
            v-model="form.headline"
            placeholder="e.g. PHP dev going full-stack"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Years of experience">
          <UInputNumber
            v-model="form.yearsExperience"
            :min="0"
            :max="50"
          />
        </UFormField>
        <UFormField label="Hours per week for learning">
          <UInputNumber
            v-model="form.hoursPerWeek"
            :min="1"
            :max="60"
          />
        </UFormField>
        <div class="sm:col-span-2">
          <UButton
            type="submit"
            :loading="creating"
            :disabled="!form.name"
            icon="i-lucide-plus"
          >
            Create profile
          </UButton>
        </div>
      </form>
    </UCard>
  </UContainer>
</template>
