<script setup lang="ts">
import type { PathMapView } from '~/types/api'

const props = defineProps<{ userId: number, version: number, done: number }>()

const { data: map, status } = useFetch(() => `/api/users/${props.userId}/path/map`, {
  watch: [() => props.version, () => props.done],
})

type MapNode = PathMapView['nodes'][number]
const columns = computed(() => {
  const nodes = map.value?.nodes ?? []
  const count = Math.max(0, ...nodes.map(n => n.layer + 1))
  return Array.from({ length: count }, (_, layer) => nodes.filter(n => n.layer === layer).sort((a, b) => a.name.localeCompare(b.name)))
})

const STYLE: Record<MapNode['status'], { label: string, icon: string, class: string }> = {
  met: { label: 'You have it', icon: 'i-lucide-check-check', class: 'border-success/40 bg-success/10' },
  done: { label: 'Done', icon: 'i-lucide-check', class: 'border-success bg-success/15' },
  next: { label: 'Next', icon: 'i-lucide-play', class: 'border-primary bg-primary/10 ring-2 ring-primary' },
  todo: { label: 'Ready', icon: 'i-lucide-circle', class: 'border-default bg-default' },
  blocked: { label: 'Waiting', icon: 'i-lucide-lock', class: 'border-dashed border-default bg-elevated/50 text-muted' },
}
const ORIGIN_COLOR = { graph: 'var(--ui-border-accented)', curated: 'var(--ui-primary)', ai: 'var(--ui-warning)' } as const

// Arrows are drawn from the rendered card positions, and redrawn on resize.
const board = ref<HTMLElement>()
const cards = new Map<number, HTMLElement>()
const setCard = (skillId: number) => (el: unknown) => {
  if (el instanceof HTMLElement) cards.set(skillId, el)
  else cards.delete(skillId)
}
const arrows = ref<{ key: string, d: string, color: string, dashed: boolean }[]>([])
const size = ref({ width: 0, height: 0 })

function draw() {
  const root = board.value
  if (!root || !map.value) return
  const origin = root.getBoundingClientRect()
  size.value = { width: root.scrollWidth, height: root.scrollHeight }
  arrows.value = map.value.edges.flatMap((edge) => {
    const from = cards.get(edge.from)?.getBoundingClientRect()
    const to = cards.get(edge.to)?.getBoundingClientRect()
    if (!from || !to) return []
    const x1 = from.right - origin.left + root.scrollLeft
    const y1 = from.top + from.height / 2 - origin.top
    const x2 = to.left - origin.left + root.scrollLeft - 4
    const y2 = to.top + to.height / 2 - origin.top
    const bend = Math.max(24, (x2 - x1) / 2)
    return [{
      key: `${edge.from}-${edge.to}`,
      d: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`,
      color: ORIGIN_COLOR[edge.origin],
      dashed: edge.origin === 'ai',
    }]
  })
}

let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(() => draw())
  if (board.value) observer.observe(board.value)
})
onBeforeUnmount(() => observer?.disconnect())
watch(map, () => nextTick(draw), { flush: 'post' })
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <span
        v-for="(style, key) in STYLE"
        :key="key"
        class="inline-flex items-center gap-1"
      >
        <span
          class="size-3 rounded border"
          :class="style.class"
        />{{ style.label }}
      </span>
      <span class="inline-flex items-center gap-1"><span class="h-0.5 w-4 bg-(--ui-border-accented)" />tree</span>
      <span class="inline-flex items-center gap-1"><span class="h-0.5 w-4 bg-primary" />curated</span>
      <span class="inline-flex items-center gap-1"><span class="h-0.5 w-4 border-t-2 border-dashed border-warning" />AI</span>
    </div>

    <USkeleton
      v-if="status === 'pending' && !map"
      class="h-64 w-full"
    />
    <div
      v-else
      ref="board"
      class="relative overflow-x-auto rounded-lg border border-default bg-elevated/30 p-4"
      @scroll="draw"
    >
      <svg
        class="pointer-events-none absolute inset-0"
        :width="size.width"
        :height="size.height"
        aria-hidden="true"
      >
        <defs>
          <marker
            id="arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path
              d="M0,0 L8,4 L0,8 z"
              fill="var(--ui-text-muted)"
            />
          </marker>
        </defs>
        <path
          v-for="a in arrows"
          :key="a.key"
          :d="a.d"
          fill="none"
          :stroke="a.color"
          stroke-width="1.5"
          :stroke-dasharray="a.dashed ? '5 4' : undefined"
          marker-end="url(#arrow)"
        />
      </svg>
      <div class="relative flex min-w-max gap-14">
        <div
          v-for="(column, layer) in columns"
          :key="layer"
          class="flex w-44 flex-col justify-center gap-3"
        >
          <div
            v-for="node in column"
            :key="node.skillId"
            :ref="setCard(node.skillId)"
            class="rounded-lg border px-3 py-2 text-sm"
            :class="STYLE[node.status].class"
            :title="node.breadcrumb"
          >
            <p class="flex items-center gap-1.5 font-medium">
              <UIcon
                :name="STYLE[node.status].icon"
                class="shrink-0"
              />
              <span class="truncate">{{ node.name }}</span>
            </p>
            <p
              v-if="node.toLevel"
              class="text-xs text-muted"
            >
              to level {{ node.toLevel }} · ~{{ node.estimatedHours }} h
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
