<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '../i18n'
import { CATEGORIES } from '../utils/plugins'
import BarChart from '../components/BarChart.vue'
import FixedPagination from '../components/FixedPagination.vue'
import SiteDialog from '../components/SiteDialog.vue'

interface RankItem {
  entry: string
  name: string
  by: string
  delta: number
  downloads: number
}

interface TrendDay {
  date: string
  delta: number
}

interface Trend {
  entry: string
  name: string
  days: number
  total_delta: number
  downloads: number
  rank: number | null
  daily: TrendDay[]
}

const PAGE_SIZE = 50
const DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 7]

const route = useRoute()
const router = useRouter()
const category = computed(() => CATEGORIES.find(option => option.slug === route.query.category)?.slug ?? '')
const filterQuery = computed(() => typeof route.query.q === 'string' ? route.query.q.trim() : '')
const filterDraft = ref(filterQuery.value)
let searchTimer: ReturnType<typeof setTimeout> | undefined

const days = ref(7)
const page = ref(1)
const total = ref(0)
const items = ref<RankItem[]>([])
const loading = ref(false)
const failed = ref(false)
const tableWrap = ref<HTMLElement>()
const compactViewport = window.matchMedia('(max-width: 860px), (max-height: 880px)')
const compact = ref(compactViewport.matches)
const insightsOpen = ref(false)
let rankRequest: AbortController | undefined

// Top 10 与列表走**同一个接口**（只换分页参数），保证图与表口径完全一致
const topItems = ref<RankItem[]>([])

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const topBarItems = computed(() =>
  topItems.value.map((i) => ({ label: i.name, value: i.delta })),
)
const dailyBarItems = computed(() =>
  (trend.value?.daily ?? []).map((d) => ({ label: d.date.slice(5), value: d.delta })),
)

async function fetchRank(query: string, signal: AbortSignal): Promise<{ total: number; items: RankItem[] }> {
  const resp = await fetch(`/plugins/download_rank?${query}`, { signal })
  if (!resp.ok) throw new Error(String(resp.status))
  const data = await resp.json()
  return { total: data.total ?? 0, items: data.items ?? [] }
}

async function loadRank() {
  rankRequest?.abort()
  const pending = new AbortController()
  rankRequest = pending
  loading.value = true
  failed.value = false
  tableWrap.value?.scrollTo(0, 0)
  const params: Record<string, string> = { days: String(days.value) }
  if (category.value) params.category = category.value
  if (filterQuery.value) params.q = filterQuery.value
  try {
    const [listed, top] = await Promise.all([
      fetchRank(new URLSearchParams({ ...params, page: String(page.value), limit: String(PAGE_SIZE) }).toString(), pending.signal),
      fetchRank(new URLSearchParams({ ...params, page: '1', limit: '10' }).toString(), pending.signal),
    ])
    if (pending.signal.aborted) return
    items.value = listed.items
    total.value = listed.total
    topItems.value = top.items
    if (page.value > totalPages.value) setPage(totalPages.value)
  } catch {
    if (pending.signal.aborted) return
    failed.value = true
    items.value = []
    topItems.value = []
    total.value = 0
    page.value = 1
  } finally {
    if (rankRequest === pending) loading.value = false
  }
}

function setDays(next: number) {
  if (next === days.value) return
  days.value = next
  page.value = 1
  // 窗口变了，单插件查询的每日明细也要按新窗口重取
  if (trend.value || trendLoading.value) search()
  loadRank()
}

function setPage(next: number) {
  page.value = next
  loadRank()
}

function applyFilters(nextCategory = category.value) {
  clearTimeout(searchTimer)
  return router.replace({
    query: { ...route.query, q: filterDraft.value.trim() || undefined, category: nextCategory || undefined },
  })
}

function scheduleSearch() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void applyFilters(), 300)
}

watch(filterQuery, value => { filterDraft.value = value })
watch([category, filterQuery], () => {
  page.value = 1
  topItems.value = []
  void loadRank()
})

// ── 单插件查询 ────────────────────────────────────────────────────────────────
const keyword = ref('')
const queryInput = ref<HTMLInputElement>()
let trendRequest: AbortController | undefined
const trend = ref<Trend | null>(null)
const trendLoading = ref(false)
const trendNotFound = ref(false)
const trendFailed = ref(false)

async function search() {
  const key = keyword.value.trim()
  if (!key) return
  trendRequest?.abort()
  const pending = new AbortController()
  trendRequest = pending
  trendLoading.value = true
  trendNotFound.value = false
  trendFailed.value = false
  trend.value = null
  try {
    const resp = await fetch(
      `/plugins/download_trend?key=${encodeURIComponent(key)}&days=${days.value}`,
      { signal: pending.signal },
    )
    if (pending.signal.aborted) return
    if (resp.status === 404) {
      trendNotFound.value = true
      return
    }
    if (!resp.ok) throw new Error(String(resp.status))
    const data = await resp.json()
    if (!pending.signal.aborted) trend.value = data
  } catch {
    if (!pending.signal.aborted) trendFailed.value = true
  } finally {
    if (trendRequest === pending) trendLoading.value = false
  }
}

function syncViewport(event: MediaQueryListEvent) {
  compact.value = event.matches
  insightsOpen.value = false
}

onMounted(() => {
  compactViewport.addEventListener('change', syncViewport)
  void loadRank()
})
onUnmounted(() => {
  compactViewport.removeEventListener('change', syncViewport)
  clearTimeout(searchTimer)
  rankRequest?.abort()
  trendRequest?.abort()
})

/** 榜上点插件名 = 就地查它的增量与每日明细（商店页不支持按 entry 深链，不做假承诺） */
async function lookup(entry: string) {
  keyword.value = entry
  if (compact.value) {
    insightsOpen.value = true
    await nextTick()
  }
  queryInput.value?.focus({ preventScroll: true })
  void search()
}
</script>

<template>
  <main class="rank-page">
    <header class="rank-header">
      <h1>📈 {{ t('rank.title') }}</h1>
      <RouterLink class="btn" :to="{ name: 'authorRank', query: { category: category || undefined } }">{{ t('authors.title') }}</RouterLink>
      <div class="window-picker">
        <span class="window-label">{{ t('rank.window') }}</span>
        <button
          v-for="d in DAY_OPTIONS"
          :key="d"
          type="button" class="btn sidebar-option"
          :aria-pressed="d === days"
          @click="setDays(d)"
        >
          {{ t('rank.days', { n: d }) }}
        </button>
      </div>
      <button v-if="compact" type="button" class="btn" aria-haspopup="dialog" @click="insightsOpen = true">
        {{ t('rank.insights') }}
      </button>
    </header>

    <div class="rank-body" :class="{ 'rank-body-compact': compact }">
      <form class="rank-filters" role="search" :aria-label="t('rank.title')" @submit.prevent="applyFilters()">
        <input v-model="filterDraft" type="search" autocomplete="off"
          :placeholder="t('store.catalog.search')" :aria-label="t('store.search_placeholder')"
          @input="scheduleSearch" />
        <select class="btn" :value="category" :aria-label="t('dev.field.category')"
          @change="applyFilters(($event.target as HTMLSelectElement).value)">
          <option v-for="option in CATEGORIES" :key="option.slug" :value="option.slug">
            {{ option.slug ? option.name : t('rank.all_categories') }}
          </option>
        </select>
      </form>
      <component :is="compact ? SiteDialog : 'aside'" class="rank-insights-panel"
        v-bind="compact ? { open: insightsOpen, title: t('rank.insights'), size: 'wide' } : {}"
        @close="insightsOpen = false">
        <div class="rank-insights">
          <BarChart v-if="topBarItems.length"
            :items="topBarItems" :title="t('rank.chart.title')" />
          <section class="rank-query">
            <h2>{{ t('rank.query.title') }}</h2>
            <div class="query-row">
              <input
                ref="queryInput"
                type="search"
                v-model="keyword"
                :placeholder="t('rank.query.placeholder')"
                :aria-label="t('rank.query.placeholder')"
                autocomplete="off"
                @keyup.enter="search()"
              />
              <button type="button" class="btn btn-primary" @click="search()">{{ t('rank.query.button') }}</button>
            </div>

            <p v-if="trendLoading" class="rank-hint">{{ t('common.loading') }}</p>
            <p v-else-if="trendNotFound" class="rank-hint error">{{ t('rank.query.notfound') }}</p>
            <p v-else-if="trendFailed" class="rank-hint error">{{ t('rank.error') }}</p>

            <template v-else-if="trend">
              <p class="trend-name" :title="trend.name">{{ trend.name }}</p>
              <dl class="trend-stats">
                <div>
                  <dt>{{ t('rank.query.total') }}</dt>
                  <dd class="delta">+{{ trend.total_delta }}</dd>
                </div>
                <div>
                  <dt>{{ t('rank.query.rank') }}</dt>
                  <dd>{{ trend.rank ?? t('rank.query.rank_none') }}</dd>
                </div>
                <div>
                  <dt>{{ t('rank.query.downloads') }}</dt>
                  <dd>{{ trend.downloads }}</dd>
                </div>
              </dl>
              <BarChart :items="dailyBarItems" :title="t('rank.query.daily')" />
            </template>
          </section>
        </div>
      </component>
      <section ref="tableWrap" class="rank-table-wrap" tabindex="0" :aria-label="t('rank.title')" :aria-busy="loading">
        <p v-if="loading" class="rank-hint" role="status">{{ t('common.loading') }}</p>
        <p v-else-if="failed" class="rank-hint error" role="alert">{{ t('rank.error') }}</p>
        <p v-else-if="items.length === 0" class="rank-hint">
          {{ t(category || filterQuery ? 'rank.no_matches' : 'rank.empty') }}
        </p>
        <table v-else class="rank-table">
          <thead>
            <tr>
              <th class="col-rank">{{ t('rank.table.rank') }}</th>
              <th>{{ t('rank.table.plugin') }}</th>
              <th>{{ t('rank.table.author') }}</th>
              <th class="col-num">{{ t('rank.table.delta') }}</th>
              <th class="col-num">{{ t('rank.table.downloads') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, i) in items" :key="item.entry">
              <td class="col-rank">{{ (page - 1) * PAGE_SIZE + i + 1 }}</td>
              <td>
                <button type="button" class="link-btn" @click="lookup(item.entry)">{{ item.name }}</button>
                <span class="entry">{{ item.entry }}</span>
              </td>
              <td>{{ item.by }}</td>
              <td class="col-num delta">+{{ item.delta }}</td>
              <td class="col-num">{{ item.downloads }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
    <FixedPagination :page="page" :total-pages="totalPages" :label="t('rank.pagination')" @update:page="setPage" />
  </main>
</template>

<style scoped>
:global(body:has(#app > .rank-page)) { padding-bottom: 0; overflow: hidden; }
:global(#app:has(> .rank-page)) {
  height: 100dvh;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
}
.rank-page {
  width: min(100%, 1680px);
  min-width: 0;
  margin-inline: auto;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
}
.rank-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 0;
  padding: clamp(10px, 2.3vh, 24px) 8px;
}
.rank-header h1 { font-size: clamp(1.25rem, 3vw, 1.9rem); margin: 0; }
.window-picker {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.window-label {
  color: var(--text-dim);
  font-size: 0.85rem;
  margin-right: 4px;
}
.window-picker .btn { width: auto; white-space: nowrap; }
.rank-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(300px, 32%);
  grid-template-rows: auto minmax(0, 1fr);
  grid-template-areas: "filters insights" "table insights";
  gap: 8px 16px;
  min-height: 0;
  padding: 8px;
}
.rank-body-compact {
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas: "filters" "table";
  padding-inline: 0;
}
.rank-filters { grid-area: filters; display: flex; min-width: 0; gap: 8px; }
.rank-filters input { flex: 1; min-width: 0; }
.rank-filters select { max-width: 50%; padding-inline: 8px; }
.rank-insights-panel { grid-area: insights; min-width: 0; }
.rank-insights { display: grid; gap: 10px; }
aside.rank-insights-panel .rank-insights > :deep(.bar-chart),
aside.rank-insights-panel .rank-query { padding: 10px; }
aside.rank-insights-panel :deep(.bar-row) { margin-bottom: 2px; line-height: 1.2; }
.rank-body-compact .rank-query { order: -1; }
.rank-table-wrap {
  grid-area: table;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  padding-block-end: var(--scrollbar-overlay-inset);
}
.rank-table-wrap:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.rank-table {
  display: table;
  width: 100%;
  border-collapse: collapse;
  margin: 0;
  font-size: 0.9rem;
  white-space: normal;
}
.rank-table th,
.rank-table td {
  padding: 7px 8px;
  border-bottom: 1px solid var(--border);
  text-align: left;
}
.rank-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  box-shadow: inset 0 -1px var(--border);
  color: var(--text-dim);
  font-weight: 500;
  white-space: nowrap;
}
.col-rank {
  width: 3.5rem;
  color: var(--text-dim);
}
.rank-table .col-num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.delta {
  color: var(--accent2);
}
.entry {
  display: block;
  overflow-wrap: anywhere;
  color: var(--text-dim);
  font-size: 0.78rem;
}
/* 榜上的插件名：看起来像链接、点了就地查询，不带任何假跳转 */
.link-btn {
  padding: 0;
  border: none;
  background: none;
  color: var(--accent);
  cursor: pointer;
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
}
.link-btn:hover {
  text-decoration: underline;
}
.rank-query {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
}
.rank-query h2 {
  margin: 0 0 10px;
  font-size: 1rem;
}
.query-row {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
}
.query-row input {
  flex: 1;
  min-width: 0;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--code-bg);
  color: var(--text);
}
.trend-name {
  margin: 0 0 8px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.trend-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 0 0 10px;
  overflow-wrap: anywhere;
}
.trend-stats dt {
  color: var(--text-dim);
  font-size: 0.78rem;
  line-height: 1.3;
}
.trend-stats dd {
  margin: 2px 0 0;
  font-size: 1.05rem;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}
.rank-hint {
  color: var(--text-dim);
  font-size: 0.9rem;
}
.rank-hint.error {
  color: var(--danger);
}
.rank-query :deep(.bar-chart) {
  border: none;
  padding: 0;
  background: transparent;
}
</style>
