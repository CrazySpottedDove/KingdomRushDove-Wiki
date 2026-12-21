<script setup lang="ts">
import StoreShell from '../components/StoreShell.vue'
import CategoryFilter from '../components/CategoryFilter.vue'

import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '../i18n'
import { useAuthStore } from '../stores/auth'
import { CATEGORIES, getCategory, type Plugin } from '../utils/plugins'
import PluginCover from '../components/PluginCover.vue'
import CatalogLayout from '../components/CatalogLayout.vue'

interface Author {
  username: string
  display_name?: string
  avatar_filename?: string
  banner_filename?: string
  signature?: string
  bio?: string
  level: number
  count: number
  downloads: number
  likes: number
  score: number
  delta: number
  works: Pick<Plugin, 'entry' | 'name' | 'category' | 'has_cover'>[]
}

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const category = computed(() => CATEGORIES.find(c => c.slug === route.query.category)?.slug || '')
const sort = computed(() => route.query.sort === 'score' || route.query.sort === 'rising' ? route.query.sort : 'recent')
const byScore = computed(() => sort.value === 'score')
const search = computed(() => typeof route.query.q === 'string' ? route.query.q.trim() : '')
const draft = ref(search.value)
const page = computed(() => {
  const n = Number(route.query.page)
  return Number.isSafeInteger(n) && n > 0 && n <= 1_000_000 ? n : 1
})
const result = ref<{ items: Author[]; page: number; total_pages: number }>()
const layout = ref<InstanceType<typeof CatalogLayout>>()
const pageSize = ref(0)
function resize(limit: number) {
  if (pageSize.value === limit) return
  if (pageSize.value && page.value > 1) {
    const first = (page.value - 1) * pageSize.value
    update({ page: String(Math.floor(first / limit) + 1) })
  }
  pageSize.value = limit
}
const failed = ref(false)
const retry = ref(0)
const busy = ref(new Set<string>())
let timer: ReturnType<typeof setTimeout>

function update(changes: Record<string, string | undefined> = {}) {
  clearTimeout(timer)
  router.replace({ query: { ...route.query, page: undefined, q: draft.value.trim() || undefined, ...changes } })
}

function scheduleSearch() {
  clearTimeout(timer)
  timer = setTimeout(update, 300)
}
onUnmounted(() => clearTimeout(timer))
watch(search, value => { draft.value = value })
watch([category, search, page, pageSize, sort, retry], async (_, __, cleanup) => {
  if (!pageSize.value) return
  layout.value?.resetScroll()
  const request = new AbortController()
  cleanup(() => request.abort())
  failed.value = false
  result.value = undefined
  const params = new URLSearchParams({ page: String(page.value), limit: String(pageSize.value), category: category.value, q: search.value })
  if (sort.value !== 'recent') params.set('sort', sort.value)
  try {
    const response = await fetch('/plugins/author_rank?' + params, { signal: request.signal })
    if (!response.ok) throw new Error(String(response.status))
    const data = await response.json()
    if (request.signal.aborted) return
    if (data.page !== page.value) {
      await update({ page: data.page > 1 ? String(data.page) : undefined })
      return
    }
    for (const author of data.items) author.bio = author.signature?.trim() || summary(author)
    result.value = data
  } catch {
    if (!request.signal.aborted) failed.value = true
  }
}, { immediate: true })

async function follow(username: string) {
  const user = auth.userAuth
  if (!user) { auth.loginOpen = true; return }
  if (busy.value.has(username)) return
  const following = auth.myFollowedDevs.has(username)
  busy.value.add(username)
  try {
    const response = await fetch('/developers/' + encodeURIComponent(username) + '/follow', {
      method: following ? 'DELETE' : 'POST', headers: auth.bearerHeaders(),
    })
    if (auth.userAuth !== user) return
    if (response.status === 401) { auth.clearUserAuth(); auth.loginOpen = true; return }
    if (!response.ok) throw new Error(String(response.status))
    if (following) auth.myFollowedDevs.delete(username)
    else auth.myFollowedDevs.add(username)
  } catch {
    alert(t('store.network_error_retry'))
  } finally {
    busy.value.delete(username)
  }
}

function summary(author: Author) {
  return author.bio?.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]*>|[*#`>]/g, '').trim()
}
</script>

<template>
  <StoreShell>
    <CatalogLayout ref="layout" :page="result?.page ?? page" :total-pages="result?.total_pages ?? page"
      :busy="!result && !failed" :list-label="t('authors.title')" :pagination-label="t('authors.pages')"
      :filter-summary="getCategory(category).name" :card-height="226"
      @update:page="p => update({ page: String(p) })" @update:page-size="resize">
      <template #tools>
        <input type="search" v-model="draft" :placeholder="t('authors.search')" :aria-label="t('authors.search')"
          @input="scheduleSearch" @keydown.enter.prevent="update()" />
        <select class="catalog-sort" :aria-label="t('store.sort.label')" :value="sort"
          @change="update({ sort: ($event.target as HTMLSelectElement).value || undefined })">
          <option value="recent">{{ t('authors.recent') }}</option>
          <option value="score">{{ t('authors.score') }}</option>
          <option value="rising">{{ t('authors.rising') }}</option>
        </select>
      </template>
      <template #filters>
        <CategoryFilter :category="category" @change="update({ category: $event || undefined })" />
        <p class="hint">{{ t(`authors.${sort}_hint` as const) }}</p>
        <p v-if="category" class="hint">{{ t('authors.scope') }}</p>
      </template>
      <template #status>
        <p v-if="failed" class="catalog-status" role="alert">{{ t('rank.error') }} <button class="btn" @click="retry++">{{ t('common.retry') }}</button></p>
        <p v-else-if="!result" class="catalog-status" role="status">{{ t('common.loading') }}</p>
        <p v-else-if="!result.items.length" class="catalog-status" role="status">{{ t('authors.empty') }}</p>
      </template>
      <article v-for="a in result?.items" :key="a.username">
        <img v-if="a.banner_filename" :key="a.banner_filename" class="banner" loading="lazy" alt="" @error="($event.target as HTMLImageElement).hidden = true"
          :src="'/api/users/' + encodeURIComponent(a.username) + '/banner?size=thumb&v=' + encodeURIComponent(a.banner_filename)" />
        <div class="identity">
          <RouterLink class="profile" :to="{ name: 'developer', params: { username: a.username }, query: { section: 'plugins' } }">
            <span class="avatar">
              <img v-if="a.avatar_filename" loading="lazy" alt=""
                :src="'/api/users/' + encodeURIComponent(a.username) + '/avatar?v=' + encodeURIComponent(a.avatar_filename)" />
              <template v-else>{{ ['🌱','⭐','🔥','💎','👑'][a.level - 1] }}</template>
            </span>
            <span class="name"><strong :title="a.username">{{ a.display_name || a.username }}</strong>
              <small v-if="a.bio">{{ a.bio }}</small>
            </span>
          </RouterLink>
          <button v-if="auth.userAuth?.username !== a.username" class="btn" :disabled="busy.has(a.username) || auth.loadingReactions"
            :aria-pressed="auth.myFollowedDevs.has(a.username)" @click="follow(a.username)">
            {{ t(auth.myFollowedDevs.has(a.username) ? 'dev.following' : 'authors.follow') }}
          </button>
        </div>
        <div class="works">
          <RouterLink v-for="work in a.works" :key="work.entry" :title="work.name"
            :to="{ name: 'pluginDetail', params: { entry: work.entry } }">
            <PluginCover :plugin="work" />
            <span>{{ work.name }}</span>
          </RouterLink>
        </div>
        <dl class="stats">
          <div><dt>{{ t('dev.stat.plugins') }}</dt><dd>{{ a.count }}</dd></div>
          <div><dt>{{ t('dev.stat.downloads') }}</dt><dd>{{ a.downloads.toLocaleString() }}</dd></div>
          <div><dt>{{ t('dev.stat.likes') }}</dt><dd>{{ a.likes.toLocaleString() }}</dd></div>
          <div><dt>{{ t(byScore ? 'dev.stat.score' : 'authors.delta') }}</dt><dd>{{ (byScore ? a.score : a.delta).toLocaleString() }}</dd></div>
        </dl>
      </article>
    </CatalogLayout>
  </StoreShell>
</template>

<style scoped>
.hint { margin: 12px 4px 0; font-size: .82rem; color: var(--text-dim); }
article {
  position: relative; isolation: isolate; display: grid; grid-template: 1fr auto auto / minmax(0, 1fr);
  border: 1px solid var(--border); border-radius: 10px;
  background: var(--surface); overflow: hidden;
}
article:hover, article:focus-within { border-color: var(--accent); }
.banner { grid-row: 1 / 3; position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .21; z-index: -1; }
.avatar img { width: 100%; height: 100%; object-fit: cover; }
.identity { margin: 12px 12px 9px; align-self: start; display: flex; align-items: center; gap: 8px; min-height: 60px; }
.profile { flex: 1; display: flex; gap: 8px; align-items: center; min-width: 0; }
.profile::after { content: ''; position: absolute; inset: 0; }
.avatar { flex: 0 0 52px; height: 52px; background: var(--surface-solid); border: 3px solid var(--surface-solid); border-radius: 50%; overflow: hidden; display: grid; place-items: center; font-size: 1.6rem; }
.name, .works a { min-width: 0; }
small { font-size: .82rem; color: var(--text); line-height: 1.35; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
strong, .works span { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
strong { color: var(--text-strong); font-size: 1rem; line-height: 1.4; }
.profile:hover strong, .works a:hover { color: var(--accent); }
.identity button, .works a { position: relative; }
.identity button { padding: 5px 8px; font-size: .82rem; }
.stats { display: flex; justify-content: space-between; align-items: end; margin: 0 12px 12px; padding-top: 5px; border-top: 1px solid var(--border); }
.stats dt { font-size: .76rem; line-height: 1.4; }
.stats dd { margin: 0; font-size: .9rem; font-variant-numeric: tabular-nums; color: var(--text-strong); }
.stats div:last-child { text-align: end; }
.stats div:last-child dd { color: var(--accent); font-weight: 700; }
.works { margin: 0 12px 9px; display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 8px; }
.works a { color: var(--text); font-size: .84rem; }
.works :deep(.card-cover) { border-radius: 6px; background: var(--surface-inset); margin-bottom: 3px; }
.works :deep(.cover-icon) { font-size: 1.5rem; }
</style>
