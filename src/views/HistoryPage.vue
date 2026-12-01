<script setup lang="ts">
import { ref, computed, nextTick, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '../i18n'
import FixedPagination from '../components/FixedPagination.vue'

interface Commit {
  hash: string
  author: string
  date: string
  message: string
}

const route = useRoute()
const router = useRouter()
const branches = ['master', 'dev'] as const
type Branch = typeof branches[number]
const branch = computed<Branch>(() => route.query.branch === 'dev' ? 'dev' : 'master')
const page = computed(() => {
  const value = Number(route.query.page)
  return Number.isSafeInteger(value) && value > 0 ? value : 1
})
const historyQuery = computed(() => ({
  branch: branch.value === 'dev' ? 'dev' : undefined,
  page: page.value > 1 ? String(page.value) : undefined,
}))
const showDiff = computed(() => route.name === 'historyDiff')
const PER_PAGE = 30
const list = ref<Commit[]>([])
const totalPages = ref(1)
const loading = ref(true)
const failed = ref(false)
const listRegion = ref<HTMLElement | null>(null)
const commitMessage = computed(() => list.value.find((commit) => commit.hash === route.params.hash)?.message)
let pendingLoad: AbortController | undefined
let listScrollTop = 0

async function load() {
  pendingLoad?.abort()
  const request = new AbortController()
  pendingLoad = request
  loading.value = true
  failed.value = false
  listScrollTop = 0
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
  router.replace({
    name: showDiff.value ? 'historyDiff' : 'history',
    params: route.params,
    query: { ...historyQuery.value, page: n > 1 ? String(n) : undefined },
  })
}

function switchBranch(next: Branch) {
  if (next === branch.value) return
  router.replace({ name: 'history', query: { branch: next === 'dev' ? next : undefined } })
}

watch([branch, page], ([next], [previous]) => {
  if (next !== previous) totalPages.value = 1
  load()
}, { immediate: true })

watch(() => route.params.hash, (hash, previousHash) => {
  const region = listRegion.value
  if (!region) return
  if (hash && !previousHash) listScrollTop = region.scrollTop
  if (!hash && typeof previousHash === 'string') {
    nextTick(() => {
      region.scrollTop = listScrollTop
      region.querySelector<HTMLElement>(`[data-commit="${CSS.escape(previousHash)}"]`)?.focus({ preventScroll: true })
    })
  }
})
onUnmounted(() => pendingLoad?.abort())
</script>

<template>
  <main v-show="!showDiff" class="history-page">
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
          <RouterLink class="commit" :data-commit="commit.hash"
            :to="{ name: 'historyDiff', params: { hash: commit.hash }, query: historyQuery }">
            <span class="commit-msg">{{ commit.message || t('history.no_message') }}</span>
            <span class="commit-meta">
              <span>{{ commit.author }}</span>
              <span>{{ commit.date }}</span>
              <code class="commit-hash">{{ commit.hash.slice(0, 8) }}</code>
            </span>
            <span class="diff-label" aria-hidden="true">diff <span>›</span></span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <FixedPagination :page="page" :total-pages="totalPages" :label="t('history.pagination')" @update:page="goTo" />

  </main>
  <RouterView :message="commitMessage" />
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
.branch-picker .btn[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-tint); color: var(--accent); }

.history-list { overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable; padding: 8px; padding-inline-end: max(8px, var(--scrollbar-overlay-inset)); }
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
.commit-msg { color: var(--text-strong); font-weight: 600; overflow-wrap: anywhere; }
.commit:hover { text-decoration: none; }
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
.history-list:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
@media (hover: hover) {
  .commit:hover { background: var(--surface-hover); border-color: var(--accent); transform: translateY(-2px); }
  .commit:hover .diff-label span { transform: translateX(2px); }
}
@media (min-width: 920px) {
  .commit-list { grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 10px; }
  .commit { min-height: 84px; height: 100%; align-content: center; padding: 12px 16px; }
}

@media (prefers-reduced-motion: reduce) {
  .commit, .commit:hover, .diff-label span, .commit:hover .diff-label span { transition: none; transform: none; }
}

.status { color: var(--text-dim); padding: 12px 0; }
.load-error { color: var(--danger); }
.load-error .btn { margin-inline-start: 6px; }
</style>
