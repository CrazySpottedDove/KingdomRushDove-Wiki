<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { t } from '../i18n'
import FixedPagination from './FixedPagination.vue'
import SidebarPanel from './SidebarPanel.vue'

defineProps<{
  page: number
  totalPages: number
  paginationLabel: string
  listLabel: string
  filterSummary: string
  busy: boolean
}>()
const emit = defineEmits<{ 'update:page': [number]; 'update:page-size': [number] }>()
const list = ref<HTMLElement>()
const grid = ref<HTMLElement>()
let observer: ResizeObserver | undefined
let timer: ReturnType<typeof setTimeout> | undefined

function measurePageSize() {
  if (!list.value?.clientWidth || !grid.value) return
  const style = getComputedStyle(grid.value)
  const tracks = style.gridTemplateColumns.trim().split(/\s+/)
  const columns = tracks.length
  const cardWidth = Number.parseFloat(tracks[0] ?? '')
  if (!Number.isFinite(cardWidth) || cardWidth <= 0) return

  // Keep the estimate stable when pages contain different text and badges.
  const rowHeight = cardWidth * 9 / 16 + 224 + Number.parseFloat(style.rowGap)
  const rows = Math.max(columns === 1 ? 5 : 3, Math.ceil(list.value.clientHeight / rowHeight) + 1)
  emit('update:page-size', Math.min(50, columns * rows))
}

onMounted(() => {
  measurePageSize()
  observer = new ResizeObserver(() => {
    clearTimeout(timer)
    timer = setTimeout(measurePageSize, 150)
  })
  if (list.value) observer.observe(list.value)
})

onUnmounted(() => {
  observer?.disconnect()
  clearTimeout(timer)
})

function resetScroll() {
  list.value?.scrollTo(0, 0)
}

defineExpose({ resetScroll })
</script>

<template>
  <section class="plugin-catalog">
    <div class="catalog-tools"><slot name="tools" /></div>
    <SidebarPanel class="catalog-sidebar" :label="t('store.filters')" :summary="filterSummary">
      <slot name="filters" />
    </SidebarPanel>
    <div v-if="$slots.manage" class="catalog-manage"><slot name="manage" /></div>
    <section ref="list" class="catalog-list" :aria-label="listLabel" :aria-busy="busy" tabindex="0">
      <slot name="status" />
      <div ref="grid" class="catalog-grid"><slot /></div>
    </section>
    <FixedPagination class="catalog-pages" :page="page" :total-pages="totalPages" :label="paginationLabel"
      @update:page="emit('update:page', $event)" />
  </section>
</template>

<style scoped>
.plugin-catalog {
  min-height: 0;
  min-width: 0;
  flex: 1;
  display: grid;
  grid-template: "filters tools" auto "filters manage" auto "filters list" minmax(0, 1fr) "pages pages" auto / var(--sidebar-width) minmax(0, 1fr);
  gap: 0 16px;
}
.catalog-tools {
  grid-area: tools;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  padding: 4px 2px 8px;
}
.catalog-tools :deep(input[type="search"]) { flex: 1 1 130px; min-width: 0; }
.catalog-tools :deep(.catalog-sort) {
  padding: 8px 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: .85rem;
}
.catalog-sidebar { grid-area: filters; background: var(--bg); }
.catalog-manage { grid-area: manage; max-height: 25dvh; overflow: auto; padding-inline-end: var(--scrollbar-overlay-inset); }
.catalog-list {
  grid-area: list;
  background-image:
    radial-gradient(ellipse at 17% 35%, color-mix(in srgb, var(--accent) 38%, transparent), transparent 63%),
    radial-gradient(ellipse at 87% 66%, color-mix(in srgb, var(--accent2) 24%, transparent), transparent 60%);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  padding: 3px 3px 12px;
  padding-inline-end: max(3px, var(--scrollbar-overlay-inset));
}
.catalog-list:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.catalog-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr)); gap: 12px; }
.catalog-pages { grid-area: pages; background: var(--bg); }
.catalog-list :slotted(.catalog-status) { padding: 20px 8px; text-align: center; color: var(--text-dim); }
@media (max-width: 760px) {
  .plugin-catalog { grid-template: "tools" auto "filters" auto "manage" auto "list" minmax(0, 1fr) "pages" auto / minmax(0, 1fr); }
}
</style>
