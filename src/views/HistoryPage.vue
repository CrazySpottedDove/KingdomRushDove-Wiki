<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { t } from '../i18n'
import SiteDialog from '../components/SiteDialog.vue'

interface Commit {
  hash: string
  author: string
  date: string
  message: string
}

const page = ref(1)
const branches = ['master', 'dev'] as const
type Branch = typeof branches[number]
const branch = ref<Branch>('master')
const PER_PAGE = 30
const VISIBLE_PAGES = 7
const list = ref<Commit[]>([])
const totalPages = ref(1)
const loading = ref(true)
const failed = ref(false)
const listRegion = ref<HTMLElement | null>(null)
const selected = ref<Commit | null>(null)
const diff = ref<{ diff: string; truncated: boolean } | null>(null)
const diffFailed = ref(false)
let pendingLoad: AbortController | undefined
let pendingDiff: AbortController | undefined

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
  listRegion.value?.scrollTo(0, 0)
  try {
    const res = await fetch(`/commits_history?branch=${branch.value}&page=${page.value}&per_page=${PER_PAGE}`, { signal: request.signal })
    if (!res.ok) throw new Error(String(res.status))
    const result = await res.json()
    if (request.signal.aborted) return
    totalPages.value = result.total_pages
    if (page.value > totalPages.value) {
      goTo(totalPages.value)
      return
    }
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
  if (!Number.isInteger(n) || n < 1 || n > totalPages.value || n === page.value) return
  page.value = n
  load()
}

function switchBranch(next: Branch) {
  if (next === branch.value) return
  branch.value = next
  page.value = 1
  totalPages.value = 1
  load()
}

function jumpTo(event: Event) {
  const input = event.target as HTMLInputElement
  goTo(input.valueAsNumber)
  input.value = String(page.value)
}

async function openDiff(commit: Commit) {
  pendingDiff?.abort()
  const request = new AbortController()
  pendingDiff = request
  selected.value = commit
  diff.value = null
  diffFailed.value = false
  try {
    const res = await fetch(`/commits_history/${encodeURIComponent(commit.hash)}/diff?branch=${branch.value}`, { signal: request.signal })
    if (!res.ok) throw new Error(String(res.status))
    const result = await res.json()
    if (!request.signal.aborted) diff.value = result
  } catch {
    if (!request.signal.aborted) diffFailed.value = true
  }
}

function closeDiff() {
  pendingDiff?.abort()
  selected.value = null
}

onMounted(load)
onUnmounted(() => {
  pendingLoad?.abort()
  pendingDiff?.abort()
})
</script>

<template>
  <main class="history-page">
    <header class="history-heading">
      <h1>{{ t('nav.history') }}</h1>
      <div class="branch-picker" role="group" :aria-label="t('history.branch')">
        <button v-for="option in branches" :key="option" type="button" class="btn"
          :aria-pressed="branch === option" @click="switchBranch(option)">{{ option }}</button>
      </div>
    </header>

    <section ref="listRegion" class="history-list" :aria-label="t('nav.history')" :aria-busy="loading" tabindex="0">
      <div v-if="loading" class="status" role="status">{{ t('common.loading') }}</div>
      <div v-else-if="failed" class="load-error" role="alert">
        {{ t('common.load_failed') }}
        <button class="btn" @click="load">{{ t('common.retry') }}</button>
      </div>
      <div v-else-if="!list.length" class="status">{{ t('history.empty') }}</div>
      <ul v-else class="commit-list">
        <li v-for="commit in list" :key="commit.hash">
          <button type="button" class="commit" aria-haspopup="dialog" @click="openDiff(commit)">
            <span class="commit-msg">{{ commit.message || t('history.no_message') }}</span>
            <span class="commit-meta">
              <span>{{ commit.author }}</span>
              <span>{{ commit.date }}</span>
              <code class="commit-hash">{{ commit.hash.slice(0, 8) }}</code>
            </span>
            <span class="diff-label" aria-hidden="true">diff <span>↗</span></span>
          </button>
        </li>
      </ul>
    </section>

    <nav class="pagination" :aria-label="t('history.pagination')">
      <button class="btn" :disabled="page <= 1" @click="goTo(page - 1)">‹ {{ t('common.prev') }}</button>
      <div class="page-nums">
        <template v-for="(p, index) in pageButtons" :key="index">
          <span v-if="typeof p === 'string'" class="page-gap" aria-hidden="true">…</span>
          <button v-else class="btn" :class="{ distant: Math.abs(p - page) > 1 }"
            :aria-current="p === page ? 'page' : undefined" :aria-label="t('common.page', { page: p })"
            @click="goTo(p)">{{ p }}</button>
        </template>
      </div>
      <button class="btn" :disabled="page >= totalPages" @click="goTo(page + 1)">{{ t('common.next') }} ›</button>
      <div class="jump-wrap">
        <span class="page-info" aria-live="polite">{{ page }} / {{ totalPages }}</span>
        <label for="jump-input">{{ t('common.jump_to') }}</label>
        <input id="jump-input" type="number" min="1" :max="totalPages" :value="page"
          @change="jumpTo" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()" />
      </div>
    </nav>

    <SiteDialog class="diff-dialog" :open="!!selected" :title="t('history.diff')" @close="closeDiff">
      <template v-if="selected">
        <p class="diff-commit"><code class="commit-hash">{{ selected.hash.slice(0, 8) }}</code>{{ selected.message }}</p>
        <div v-if="diffFailed" class="load-error" role="alert">
          {{ t('common.load_failed') }}
          <button class="btn" @click="openDiff(selected)">{{ t('common.retry') }}</button>
        </div>
        <div v-else-if="!diff" class="status" role="status">{{ t('common.loading') }}</div>
        <template v-else>
          <p v-if="diff.truncated" class="diff-limit">{{ t('history.diff_limit') }}</p>
          <pre v-if="diff.diff" class="diff-code" tabindex="0" :aria-label="t('history.diff')"><code>{{ diff.diff }}</code></pre>
          <p v-else class="status">{{ t('history.diff_empty') }}</p>
        </template>
      </template>
    </SiteDialog>
  </main>
</template>

<style scoped>
:global(body:has(#app > .history-page)) { padding-bottom: 0; overflow: hidden; }
:global(#app:has(> .history-page)) {
  height: 100dvh;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
}

.history-page {
  width: min(100%, 1680px);
  min-width: 0;
  margin-inline: auto;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
}
.history-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0;
  padding: clamp(10px, 2.3vh, 24px) 8px;
}
.history-heading h1 { font-size: clamp(1.25rem, 3vw, 1.9rem); margin: 0; }
.branch-picker { display: flex; gap: 4px; }
.branch-picker .btn[aria-pressed="true"],
.page-nums .btn[aria-current="page"] { border-color: var(--accent); background: #1c3150; color: var(--accent); }

.history-list { overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable; padding: 8px; }
.commit-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }
.commit-list li { margin: 0; min-width: 0; }
.commit {
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px 16px;
  text-align: start;
  font: inherit;
  color: var(--text);
  cursor: pointer;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 14px;
  transition: background .18s ease, border-color .18s ease, transform .18s ease;
}
.commit-msg { color: #f1f3f5; font-weight: 600; overflow-wrap: anywhere; }
.commit-meta { grid-column: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; font-size: .8rem; color: var(--text-dim); overflow-wrap: anywhere; }
.commit-hash {
  font-family: "Fira Code", Consolas, monospace;
  font-size: .8rem;
  background: var(--code-bg);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 0 6px;
  color: var(--accent);
}
.diff-label { grid-column: 2; grid-row: 1 / span 2; color: var(--accent); font-size: .8rem; white-space: nowrap; }
.diff-label span { display: inline-block; transition: transform .18s ease; }
.commit:focus-visible,
.history-list:focus-visible,
.diff-code:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
@media (hover: hover) {
  .commit:hover { background: #292f38; border-color: var(--accent); transform: translateY(-2px); }
  .commit:hover .diff-label span { transform: translate(2px, -2px); }
}
@media (min-width: 1000px) {
  .commit { grid-template-columns: minmax(0, 1fr) minmax(0, min(45%, 350px)) auto; }
  .commit-meta { grid-column: 2; justify-content: end; }
  .diff-label { grid-column: 3; grid-row: 1; min-width: 52px; text-align: end; }
}

.pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  padding: 8px 4px max(8px, env(safe-area-inset-bottom));
  border-top: 1px solid var(--border);
}
.page-nums, .jump-wrap { display: flex; align-items: center; gap: 6px; }
.page-nums .btn { min-width: 36px; padding-inline: 6px; }
.page-gap, .page-info { color: var(--text-dim); }
.jump-wrap { font-size: .85rem; }
#jump-input { width: 64px; text-align: center; padding-inline: 4px; }
@media (max-width: 760px) {
  .page-nums .distant, .page-gap { display: none; }
  .pagination .btn { padding-inline: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .commit, .commit:hover, .diff-label span, .commit:hover .diff-label span { transition: none; transform: none; }
}

.status { color: var(--text-dim); padding: 12px 0; }
.load-error { color: var(--danger); }
.load-error .btn { margin-inline-start: 6px; }
.diff-dialog { width: min(100% - 24px, 1480px); }
.diff-commit { display: flex; flex-wrap: wrap; gap: 6px 10px; overflow-wrap: anywhere; }
.diff-limit { color: var(--warn); }
.diff-code {
  max-height: 70dvh;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--code-bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px;
  font: .85rem/1.5 "Fira Code", Consolas, monospace;
  tab-size: 4;
}
</style>
