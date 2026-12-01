<script setup lang="ts">
import { computed, useId } from 'vue'
import { t } from '../i18n'

const props = defineProps<{ page: number; totalPages: number; label: string }>()
const emit = defineEmits<{ 'update:page': [number] }>()
const jumpId = useId()
const VISIBLE_PAGES = 7
const COMPACT_PAGES = 3

function pageWindowStart(size: number) {
  return Math.max(1, Math.min(props.page - Math.floor(size / 2), props.totalPages - size + 1))
}

const compactStart = computed(() => pageWindowStart(COMPACT_PAGES))
const pageButtons = computed(() => {
  const start = pageWindowStart(VISIBLE_PAGES)
  return Array.from({ length: Math.min(props.totalPages, VISIBLE_PAGES) }, (_, i) => start + i)
})

function goTo(page: number) {
  if (Number.isInteger(page) && page >= 1 && page <= props.totalPages && page !== props.page) {
    emit('update:page', page)
  }
}

function jumpTo(event: Event) {
  const input = event.target as HTMLInputElement
  goTo(input.valueAsNumber)
  input.value = String(props.page)
}
</script>

<template>
  <nav class="fixed-pagination" :aria-label="label">
    <button type="button" class="btn" :disabled="page <= 1" @click="goTo(page - 1)">‹ {{ t('common.prev') }}</button>
    <div class="page-nums">
      <button type="button" v-for="p in pageButtons" :key="p" class="btn"
        :class="{ 'wide-only': p < compactStart || p >= compactStart + COMPACT_PAGES }"
        :aria-current="p === page ? 'page' : undefined" :aria-label="t('common.page', { page: p })"
        @click="goTo(p)">{{ p }}</button>
    </div>
    <button type="button" class="btn" :disabled="page >= totalPages" @click="goTo(page + 1)">{{ t('common.next') }} ›</button>
    <div class="jump-wrap">
      <span class="page-info" aria-live="polite">{{ page }} / {{ totalPages }}</span>
      <label :for="jumpId">{{ t('common.jump_to') }}</label>
      <input :id="jumpId" type="number" min="1" :max="totalPages" :value="page"
        @change="jumpTo" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()" />
    </div>
  </nav>
</template>

<style scoped>
.fixed-pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  padding: 8px 4px max(8px, env(safe-area-inset-bottom));
  border-top: 1px solid var(--border);
}
.page-nums, .jump-wrap { display: flex; align-items: center; gap: 6px; }
.page-nums .btn { min-width: 4ch; padding-inline: 4px; font-variant-numeric: tabular-nums; }
.page-info { color: var(--text-dim); }
.jump-wrap { font-size: .85rem; }
input { width: 64px; text-align: center; padding-inline: 4px; }
@media (max-width: 760px) {
  .page-nums .wide-only { display: none; }
  .fixed-pagination .btn { padding-inline: 8px; }
}
.page-nums .btn[aria-current="page"] { border-color: var(--accent); background: var(--accent-tint); color: var(--accent); }
</style>
