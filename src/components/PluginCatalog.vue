<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import FixedPagination from './FixedPagination.vue'
import PluginCover from './PluginCover.vue'
import PluginReactions from './PluginReactions.vue'
import { t } from '../i18n'
import { useAuthStore } from '../stores/auth'
import { CATEGORIES, downloadPluginUrl, getCategory, type Plugin, type PluginBranch } from '../utils/plugins'

const props = defineProps<{ author?: string; selectable?: boolean; coverRevisions?: Record<string, number> }>()
const selected = defineModel<Set<string>>('selected', { required: true })
const emit = defineEmits<{ 'need-login': []; delete: [Plugin] }>()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const branches = ['master', 'dev'] as const
const sorts = ['hot', 'downloads', 'newest'] as const
const MAX_PAGE_SIZE = 50
const branch = computed<PluginBranch>(() => route.query.branch === 'dev' ? 'dev' : 'master')
const category = computed(() => CATEGORIES.some(c => c.slug === route.query.category) ? String(route.query.category) : '')
const sort = computed(() => sorts.find(value => value === route.query.sort) || 'hot')
const deprecated = computed(() => route.query.deprecated === '1')
const search = computed(() => typeof route.query.q === 'string' ? route.query.q : '')
const page = computed(() => {
  const value = Number(route.query.page)
  return Number.isInteger(value) && value > 0 && value <= 1_000_000 ? value : 1
})
const draft = ref('')
const items = ref<Plugin[]>([])
const totalPages = ref(1)
const pageSize = ref(0)
const loading = ref(true)
const failed = ref(false)
const filtersOpen = ref(false)
const filtersId = useId()
const filterToggle = ref<HTMLButtonElement>()
const list = ref<HTMLElement>()
const grid = ref<HTMLElement>()
let layoutObserver: ResizeObserver | undefined
let layoutTimer: ReturnType<typeof setTimeout> | undefined
let request: AbortController | undefined
let searchTimer: ReturnType<typeof setTimeout> | undefined

function update(query: LocationQueryRaw) {
  clearTimeout(searchTimer)
  return router.replace({ query: { ...route.query, q: draft.value.trim() || undefined, page: undefined, ...query } })
}

function measurePageSize() {
  if (!list.value?.clientWidth || !grid.value) return
  const style = getComputedStyle(grid.value)
  const tracks = style.gridTemplateColumns.trim().split(/\s+/)
  const columns = tracks.length
  const cardWidth = Number.parseFloat(tracks[0] ?? '')
  if (!Number.isFinite(cardWidth) || cardWidth <= 0) return

  // Keep the estimate stable when cards on different pages have different text and badges.
  const rowHeight = cardWidth * 9 / 16 + 224 + Number.parseFloat(style.rowGap)
  const minRows = columns === 1 ? 5 : 3
  const rows = Math.max(minRows, Math.ceil(list.value.clientHeight / rowHeight) + 1)
  pageSize.value = Math.min(MAX_PAGE_SIZE, columns * rows)
}

async function reload() {
  const limit = pageSize.value
  if (!limit) return
  request?.abort()
  const pending = new AbortController()
  request = pending
  selected.value = new Set()
  items.value = []
  list.value?.scrollTo(0, 0)
  loading.value = true
  failed.value = false
  const params = new URLSearchParams({ branch: branch.value, sort: sort.value, page: String(page.value), limit: String(limit) })
  if (props.author) params.set('author', props.author)
  if (category.value) params.set('category', category.value)
  if (search.value) params.set('q', search.value)
  if (deprecated.value) params.set('only_deprecated', 'true')
  try {
    const resp = await fetch('/plugins/list?' + params, { signal: pending.signal })
    if (!resp.ok) throw new Error(String(resp.status))
    const data = await resp.json()
    if (pending.signal.aborted) return
    totalPages.value = Math.max(1, Math.ceil(data.total / limit))
    if (page.value > totalPages.value) {
      await update({ page: totalPages.value > 1 ? String(totalPages.value) : undefined })
      return
    }
    items.value = data.items
  } catch {
    if (!pending.signal.aborted) failed.value = true
  } finally {
    if (request === pending) loading.value = false
  }
}

function searchChanged() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => update({}), 300)
}

function detailTo(plugin: Plugin, comments = false) {
  return {
    name: 'pluginDetail',
    params: { entry: plugin.entry },
    query: { ...route.query, from: props.author, comments: comments ? '1' : undefined },
  }
}

function closeFilters() {
  if (!filtersOpen.value) return
  filtersOpen.value = false
  filterToggle.value?.focus()
}

watch(search, value => { draft.value = value }, { immediate: true })
watch([pageSize, page, branch, category, sort, deprecated, search, () => props.author],
  ([limit, currentPage], [previousLimit, previousPage]) => {
    if (previousLimit && limit !== previousLimit && currentPage === previousPage) {
      const firstItem = (currentPage - 1) * previousLimit
      const resizedPage = Math.floor(firstItem / limit) + 1
      if (resizedPage !== currentPage) {
        request?.abort()
        void router.replace({ query: { ...route.query, page: resizedPage > 1 ? String(resizedPage) : undefined } })
        return
      }
    }
    void reload()
  },
)
onMounted(() => {
  measurePageSize()
  layoutObserver = new ResizeObserver(() => {
    clearTimeout(layoutTimer)
    layoutTimer = setTimeout(measurePageSize, 150)
  })
  if (list.value) layoutObserver.observe(list.value)
})
onUnmounted(() => {
  layoutObserver?.disconnect()
  clearTimeout(layoutTimer)
  clearTimeout(searchTimer)
  request?.abort()
})

defineExpose({ reload, items, branch })
</script>

<template>
  <section class="plugin-catalog" @keydown.esc="closeFilters">
    <div class="catalog-tools">
      <input type="search" v-model="draft" :placeholder="t('store.catalog.search')"
        :aria-label="t('store.search_placeholder')" @input="searchChanged" @keydown.enter.prevent="update({})" />
      <select class="catalog-sort" :value="sort" :aria-label="t('store.sort.label')"
        @change="update({ sort: ($event.target as HTMLSelectElement).value })">
        <option v-for="option in sorts" :key="option" :value="option">{{ t(`store.sort.${option}` as const) }}</option>
      </select>
      <slot name="tools" />
    </div>

    <aside class="catalog-sidebar">
      <button ref="filterToggle" type="button" class="btn filter-toggle" :aria-controls="filtersId" :aria-expanded="filtersOpen"
        @click="filtersOpen = !filtersOpen">
        {{ t('store.filters') }} <span>{{ t(`store.branch.${branch}` as const) }} · {{ getCategory(category).name }}</span>
        <span aria-hidden="true">{{ filtersOpen ? '▴' : '▾' }}</span>
      </button>
      <div :id="filtersId" class="catalog-filters" :class="{ open: filtersOpen }">
        <div class="branch-options" role="group" :aria-label="t('history.branch')">
          <button v-for="option in branches" :key="option" type="button" class="btn"
            :aria-pressed="branch === option" @click="update({ branch: option === 'dev' ? option : undefined })">
            {{ t(`store.branch.${option}` as const) }}
          </button>
        </div>
        <div class="category-options" role="group" :aria-label="t('dev.field.category')">
          <button v-for="option in CATEGORIES" :key="option.slug" type="button" class="btn"
            :aria-pressed="category === option.slug" @click="update({ category: option.slug || undefined })">
            {{ option.icon }} {{ option.name }}
          </button>
        </div>
        <label class="deprecated-filter">
          <input type="checkbox" :checked="deprecated" @change="update({ deprecated: deprecated ? undefined : '1' })" />
          {{ t('store.filter.deprecated') }}
        </label>
        <slot name="filters" />
      </div>
    </aside>

    <div v-if="$slots.manage" class="catalog-manage"><slot name="manage" /></div>

    <section ref="list" class="catalog-list" :aria-label="t('store.tab.plugins')" :aria-busy="loading" tabindex="0">
      <p v-if="loading" class="catalog-status" role="status">{{ t('common.loading') }}</p>
      <p v-else-if="failed" class="catalog-status" role="alert">
        {{ t('common.load_failed') }} <button class="btn" type="button" @click="reload">{{ t('common.retry') }}</button>
      </p>
      <p v-else-if="!items.length" class="catalog-status">{{ t('store.empty.plugins') }}</p>
      <div ref="grid" class="catalog-grid">
        <article v-for="plugin in items" :key="plugin.entry" class="plugin-card"
          :class="{ 'plugin-card-deprecated': plugin.deprecated, 'plugin-card-selected': selected.has(plugin.entry) }">
          <label v-if="selectable" class="card-select" :title="t('store.admin.select_plugin')">
            <input v-model="selected" type="checkbox" :value="plugin.entry"
              :aria-label="t('store.admin.select_plugin') + ' ' + plugin.name" />
          </label>
          <PluginCover :plugin="plugin" :revision="coverRevisions?.[plugin.entry]" />
          <div class="card-body">
            <div class="card-meta-row">
              <span :class="['card-category', 'cat-' + plugin.category]">
                {{ getCategory(plugin.category).icon }} {{ getCategory(plugin.category).name }}
              </span>
              <PluginReactions :plugin="plugin" @need-login="emit('need-login')" @like-count="plugin.like_count = $event" />
            </div>
            <h3 class="card-title" :title="plugin.name"><RouterLink :to="detailTo(plugin)">{{ plugin.name }}</RouterLink></h3>
            <div v-if="plugin.deprecated" class="card-deprecated-badge">
              ⛔ {{ t('store.deprecated.label') }}
              <RouterLink class="deprecated-reason-link" :to="detailTo(plugin)">{{ t('store.deprecated.view_reason') }}</RouterLink>
            </div>
            <div class="card-author">
              <RouterLink :to="{ name: 'developer', params: { username: plugin.by } }" class="author-avatar-link">
                <img :src="'/api/users/' + encodeURIComponent(plugin.by) + '/avatar'" :alt="plugin.by" loading="lazy"
                  @error="($event.target as HTMLImageElement).hidden = true" />
              </RouterLink>
              <RouterLink :to="{ name: 'developer', params: { username: plugin.by } }">{{ plugin.by }}</RouterLink>
              <span class="card-version">v{{ plugin.version }}</span>
              <span :class="['card-branch', 'card-branch-' + plugin.branch]">{{ plugin.branch }}</span>
              <span v-if="plugin.branch === 'dev' && plugin.release_version" class="card-release-version">
                {{ t('store.field.release_version') }} {{ plugin.release_version }}
              </span>
            </div>
            <p class="card-desc">{{ plugin.desc }}</p>
          </div>
          <div class="card-footer">
            <div class="card-stats">
              <span :title="t('dev.field.downloads')">⬇ {{ plugin.downloads }}</span>
              <span :title="t('common.comments')">💬 {{ plugin.comment_count || 0 }}</span>
              <span :title="t('dev.field.published')">📅 {{ plugin.published_at?.slice(0, 10) || '—' }}</span>
            </div>
            <div class="card-actions">
              <RouterLink class="btn-sm btn-detail-sm" :to="detailTo(plugin)">📄 {{ t('dev.detail') }}</RouterLink>
              <RouterLink class="btn-sm btn-comment-sm" :to="detailTo(plugin, true)">💬 {{ t('common.comments') }}</RouterLink>
              <a v-if="!plugin.deprecated" class="btn-sm btn-download-sm" :href="downloadPluginUrl(plugin)">⬇ {{ t('common.download') }}</a>
              <button v-else type="button" class="btn-sm btn-download-sm" disabled>⛔ {{ t('store.deprecated.label') }}</button>
              <button v-if="!author && (auth.isAdmin || auth.userAuth?.username === plugin.by)" type="button"
                class="btn-sm btn-danger-sm" @click="emit('delete', plugin)">{{ t('common.delete') }}</button>
            </div>
          </div>
        </article>
      </div>
    </section>

    <FixedPagination class="catalog-pages" :page="page" :total-pages="totalPages" :label="t('store.pagination')"
      @update:page="update({ page: $event > 1 ? String($event) : undefined })" />
  </section>
</template>

<style scoped>
.plugin-catalog {
  min-height: 0;
  min-width: 0;
  flex: 1;
  display: grid;
  grid-template: "filters tools" auto "filters manage" auto "filters list" minmax(0, 1fr) "pages pages" auto / clamp(160px, 15vw, 205px) minmax(0, 1fr);
  column-gap: 16px;
}
.catalog-tools {
  grid-area: tools;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  padding: 4px 2px 8px;
}
.catalog-tools input { flex: 1 1 130px; min-width: 0; }
.catalog-sort {
  padding: 8px 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  color-scheme: dark;
  font: inherit;
  font-size: .85rem;
}
.catalog-filters :is(button, summary):focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.catalog-sidebar { grid-area: filters; min-width: 0; min-height: 0; }
.catalog-filters {
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 4px 10px 10px 2px;
  border-inline-end: 1px solid var(--border);
}
.branch-options, .category-options { display: grid; gap: 3px; }
.branch-options { margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid var(--border); }
.catalog-filters .btn { text-align: start; padding: 4px 8px; }
.category-options .btn { background: transparent; border-color: transparent; }
.catalog-filters .btn[aria-pressed="true"] { background: #1c3150; border-color: var(--accent); color: var(--accent); }
.deprecated-filter { display: flex; gap: 6px; align-items: center; margin: 8px 0; color: var(--text-dim); font-size: .82rem; cursor: pointer; }
.filter-toggle { display: none; }
.catalog-manage { grid-area: manage; max-height: 25dvh; overflow: auto; }
.catalog-list { grid-area: list; overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable; padding: 3px 3px 12px; }
.catalog-list:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.catalog-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 255px), 1fr)); gap: 12px; }
.catalog-pages { grid-area: pages; }
.catalog-status { padding: 20px 8px; text-align: center; color: var(--text-dim); }
.card-title, .card-desc { margin: 0; }
.card-title a { color: inherit; }
.card-cover img[hidden], .author-avatar-link img[hidden] { display: none; }
@media (max-width: 760px) {
  .plugin-catalog { grid-template: "tools" auto "filters" auto "manage" auto "list" minmax(0, 1fr) "pages" auto / minmax(0, 1fr); }
  .catalog-sidebar { position: relative; z-index: 10; padding-bottom: 6px; }
  .filter-toggle { display: flex; align-items: center; gap: 8px; width: 100%; padding-block: 5px; }
  .filter-toggle span:first-child { margin-inline-start: auto; color: var(--text-dim); font-size: .8rem; }
  .catalog-filters { display: none; }
  .catalog-filters.open {
    display: block;
    position: absolute;
    inset: calc(100% - 3px) 0 auto;
    height: auto;
    max-height: 43dvh;
    padding: 8px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    box-shadow: 0 10px 24px #0006;
  }
  .branch-options, .category-options { grid-template-columns: 1fr 1fr; }
}
</style>
