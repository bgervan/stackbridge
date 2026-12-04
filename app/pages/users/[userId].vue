<script setup lang="ts">
const route = useRoute('users-userId')
const userId = computed(() => Number(route.params.userId))

const profile = await useFetch(() => `/api/users/${userId.value}`)
const gap = await useFetch(() => `/api/users/${userId.value}/gap`)
const path = await useFetch(() => `/api/users/${userId.value}/path`)

if (profile.error.value) {
  throw createError({ statusCode: 404, statusMessage: 'Profile not found', fatal: true })
}

/** Any change can alter the gap and the path, so reload all three. */
async function refreshAll() {
  await Promise.all([profile.refresh(), gap.refresh(), path.refresh()])
}

const tabs = computed(() => [
  { label: 'Profile', value: 'profile', icon: 'i-lucide-user-round', slot: 'profile' as const },
  { label: 'Goal & gap', value: 'gap', icon: 'i-lucide-target', slot: 'gap' as const, badge: gap.data.value?.missing.length || undefined },
  { label: 'Learning path', value: 'path', icon: 'i-lucide-route', slot: 'path' as const },
  { label: 'AI coach', value: 'coach', icon: 'i-lucide-sparkles', slot: 'coach' as const },
])
// The active tab lives in the URL (?tab=gap), so every view can be linked to and reloaded.
const TAB_VALUES = ['profile', 'gap', 'path', 'coach'] as const
type Tab = typeof TAB_VALUES[number]
const router = useRouter()
const tab = computed<Tab>({
  get: () => {
    const requested = route.query.tab as Tab
    if (TAB_VALUES.includes(requested)) return requested
    return profile.data.value?.goal ? 'path' : 'profile'
  },
  set: value => router.replace({ query: { ...route.query, tab: value } }),
})

useHead({ title: () => `${profile.data.value?.user.name ?? 'Profile'} · StackBridge` })
</script>

<template>
  <UContainer
    v-if="profile.data.value"
    class="py-8 space-y-6"
  >
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold">
          {{ profile.data.value.user.name }}
        </h1>
        <p class="text-muted">
          {{ profile.data.value.user.headline }}
        </p>
      </div>
      <div
        v-if="profile.data.value.goal"
        class="text-right"
      >
        <p class="text-xs uppercase text-muted">
          Goal
        </p>
        <p class="font-medium">
          {{ profile.data.value.goal.title }}
        </p>
      </div>
    </div>

    <UTabs
      v-model="tab"
      :items="tabs"
      variant="link"
      :unmount-on-hide="false"
    >
      <template #profile>
        <ProfilePanel
          :user-id="userId"
          :profile="profile.data.value"
          @changed="refreshAll"
        />
      </template>
      <template #gap>
        <GoalPanel
          :user-id="userId"
          :goal="profile.data.value.goal"
          :skills-key="profile.data.value.skills.map(s => `${s.skillId}:${s.level}`).join(',')"
          @changed="refreshAll(); tab = 'path'"
        />
        <GapPanel
          v-if="gap.data.value"
          class="mt-6"
          :user-id="userId"
          :gap="gap.data.value"
          @changed="refreshAll"
        />
      </template>
      <template #path>
        <PathPanel
          v-if="path.data.value"
          :user-id="userId"
          :path="path.data.value"
          @changed="refreshAll"
        />
        <UEmpty
          v-else
          icon="i-lucide-target"
          title="No goal yet"
          description="Pick a role, a stack or describe a project to get a learning path."
          :actions="[{ label: 'Choose a goal', onClick: () => { tab = 'gap' } }]"
        />
      </template>
      <template #coach>
        <CoachPanel
          :user-id="userId"
          @changed="refreshAll"
        />
      </template>
    </UTabs>
  </UContainer>
</template>
