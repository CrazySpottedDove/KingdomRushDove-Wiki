<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { t } from '../i18n'

interface Commit {
  hash: string
  author: string
  date: string
  message: string
}

const page = ref(1)
const PER_PAGE = 30
const VISIBLE_PAGES = 7
const list = ref<Commit[]>([])
const totalPages = ref(0)
const hasMore = ref(false)
const loading = ref(true)
const failed = ref(false)
let pendingLoad: AbortController | undefined

const pageButtons = computed(() => {
  const total = totalPages.value
  if (total <= 1) return [1]
  const buttons: (number | string)[] = []
  let start = Math.max(1, page.value - Math.floor(VISIBLE_PAGES / 2))
  let end = Math.min(total, start + VISIBLE_PAGES - 1)
  if (end - start < VISIBLE_PAGES - 1) start = Math.max(1, end - VISIBLE_PAGES + 1)
  if (start > 1) {
    buttons.push(1)
    if (start > 2) buttons.push('...')
  }
  for (let i = start; i <= end; i++) buttons.push(i)
  if (end < total) {
    if (end < total - 1) buttons.push('...')
    buttons.push(total)
  }
  return buttons
})

async function load() {
  pendingLoad?.abort()
  const request = new AbortController()
  pendingLoad = request
  loading.value = true
  failed.value = false
  try {
    const res = await fetch(`/commits_history?page=${page.value}&per_page=${PER_PAGE}`, { signal: request.signal })
    if (!res.ok) throw new Error(String(res.status))
    const result = await res.json()
    if (request.signal.aborted) return
    totalPages.value = result.total_pages
    hasMore.value = result.has_more
    list.value = result.commits
  } catch {
    if (!request.signal.aborted) failed.value = true
  } finally {
    if (pendingLoad === request) {
      loading.value = false
      pendingLoad = undefined
    }
  }
}

function goTo(n: number) {
  if (n < 1 || n > totalPages.value) return
  page.value = n
  load()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(load)
onUnmounted(() => pendingLoad?.abort())
</script>

<template>
  <div class="page-wrap">
    <header>
      <h1>{{ t('nav.history') }}</h1>
      <p>{{ t('history.subtitle') }}</p>
    </header>

    <div id="list">
      <div v-if="loading" class="loading">{{ t('common.loading') }}</div>
      <div v-else-if="failed" class="load-error" role="alert">
        {{ t('common.load_failed') }}
        <button class="btn" @click="load">{{ t('common.retry') }}</button>
      </div>
      <template v-else>
        <div v-for="c in list" :key="c.hash" class="commit">
          <div class="commit-msg">{{ c.message }}</div>
          <div class="commit-meta">
            <span class="commit-hash">{{ c.hash.slice(0, 8) }}</span>
            <span>{{ c.author }}</span>
            <span>{{ c.date }}</span>
          </div>
        </div>
      </template>
    </div>

    <div v-if="totalPages > 1" class="pagination">
      <button class="btn" :disabled="page <= 1" @click="goTo(page - 1)">‹ {{ t('common.prev') }}</button>
      <div id="page-nums">
        <template v-for="p in pageButtons" :key="p">
          <span v-if="p === '...'" style="color:var(--text-dim);padding:0 4px;line-height:2">…</span>
          <button v-else :class="['btn', { active: p === page }]" @click="goTo(p as number)">{{ p }}</button>
        </template>
      </div>
      <button class="btn" :disabled="!hasMore" @click="goTo(page + 1)">{{ t('common.next') }} ›</button>
      <div class="jump-wrap">
        <label for="jump-input">{{ t('common.jump_to') }}</label>
        <input class="jump-input" id="jump-input" type="number" min="1" :value="page" @input="goTo(parseInt(($event.target as HTMLInputElement).value) || 1)" />
      </div>
      <span class="page-info">{{ hasMore ? t('common.page', { page }) : t('common.page_last', { page }) }}</span>
    </div>
  </div>
</template>

<style scoped>
.page-wrap { max-width: 820px; margin: 0 auto; padding: 0 16px 60px; }
#list { margin-bottom: 28px; }
.commit { border-bottom: 1px solid var(--border); padding: 12px 4px; }
.commit:last-child { border-bottom: none; }
.commit-msg { color: #e0e0e0; font-size: 0.93rem; margin-bottom: 3px; }
.commit-meta { font-size: 0.8rem; color: var(--text-dim); display: flex; gap: 12px; flex-wrap: wrap; }
.commit-hash { font-family: "Fira Code", Consolas, monospace; font-size: 0.8rem; background: #141517; border: 1px solid var(--border); border-radius: 4px; padding: 0 6px; color: var(--accent); }
.pagination { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
.jump-wrap { display: flex; align-items: center; gap: 6px; margin-left: 4px; }
.jump-input { width: 56px; text-align: center; min-width: unset; }
#page-nums { display: flex; gap: 6px; flex-wrap: wrap; }
.page-info { font-size: 0.85rem; color: var(--text-dim); margin-left: 4px; }
.load-error { color: var(--danger); }
.load-error .btn { margin-inline-start: 6px; }
.loading { color: var(--text-dim); padding: 20px 0; font-size: 0.9rem; }
.btn.active { border-color: var(--accent); background: #1c3150; color: var(--accent); }
</style>
