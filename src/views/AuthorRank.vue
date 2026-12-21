<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '../i18n'
import { useAuthStore } from '../stores/auth'
import { CATEGORIES, getCategory, type Plugin } from '../utils/plugins'
import PluginCover from '../components/PluginCover.vue'
import FixedPagination from '../components/FixedPagination.vue'

interface Author {
  username: string
  display_name?: string
  avatar_filename?: string
  banner_filename?: string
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
const page = computed(() => Math.max(1, Number(route.query.page) | 0))
const result = ref<{ items: Author[]; page: number; total_pages: number }>()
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
watch([category, search, page, sort, retry], async (_, __, cleanup) => {
  const request = new AbortController()
  cleanup(() => request.abort())
  failed.value = false
  result.value = undefined
  const params = new URLSearchParams({ page: String(page.value), category: category.value, q: search.value })
  if (sort.value !== 'recent') params.set('sort', sort.value)
  try {
    const response = await fetch('/plugins/author_rank?' + params, { signal: request.signal })
    if (!response.ok) throw new Error(String(response.status))
    const data = await response.json()
    if (!request.signal.aborted) result.value = data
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
  const bio = author.bio?.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]*>|[*#`>]/g, '').trim()
  if (bio) return bio
  return [...new Set(author.works.map(work => getCategory(work.category).name))].join(' / ')
}
</script>

<template>
  <main class="authors">
    <header>
      <h1>{{ t('authors.title') }}</h1>
      <RouterLink class="btn" :to="{ name: 'pluginRank', query: { category: category || undefined } }">{{ t('rank.store_link') }}</RouterLink>
      <form role="search" @submit.prevent="update()">
        <input type="search" v-model="draft" :placeholder="t('dev.search_followed_users')"
          :aria-label="t('dev.search_followed_users')" @input="scheduleSearch" />
      </form>
    </header>
    <div class="sorting">
      <button class="btn" :aria-pressed="sort === 'recent'" @click="update({ sort: undefined })">{{ t('authors.recent') }}</button>
      <button class="btn" :aria-pressed="byScore" @click="update({ sort: 'score' })">{{ t('authors.score') }}</button>
      <button class="btn" :aria-pressed="sort === 'rising'" @click="update({ sort: 'rising' })">{{ t('authors.rising') }}</button>
      <span>{{ t(`authors.${sort}_hint` as const) }}<template v-if="category"> · {{ t('authors.scope') }}</template></span>
    </div>
    <div class="categories" role="group" :aria-label="t('dev.field.category')">
      <button v-for="option in CATEGORIES" :key="option.slug" class="btn" :aria-pressed="category === option.slug"
        @click="update({ category: option.slug || undefined })">{{ option.name }}</button>
    </div>
    <p v-if="failed" role="alert">{{ t('rank.error') }} <button class="btn" @click="retry++">{{ t('common.retry') }}</button></p>
    <p v-else-if="!result" role="status">{{ t('common.loading') }}</p>
    <p v-else-if="!result.items.length" role="status">{{ t('authors.empty') }}</p>
    <template v-else>
      <div class="creators">
        <article v-for="a in result.items" :key="a.username">
          <div class="banner">
            <img v-if="a.banner_filename" loading="lazy" alt=""
              :src="'/api/users/' + encodeURIComponent(a.username) + '/banner?v=' + encodeURIComponent(a.banner_filename)" />
          </div>
          <div class="identity">
            <RouterLink class="profile" :to="{ name: 'developer', params: { username: a.username } }">
              <span class="avatar">
                <img v-if="a.avatar_filename" loading="lazy" alt=""
                  :src="'/api/users/' + encodeURIComponent(a.username) + '/avatar?v=' + encodeURIComponent(a.avatar_filename)" />
                <template v-else>{{ ['🌱','⭐','🔥','💎','👑'][a.level - 1] }}</template>
              </span>
              <span class="name"><strong :title="a.username">{{ a.display_name || a.username }}</strong>
                <small>Lv.{{ a.level }} · {{ summary(a) }}</small>
              </span>
            </RouterLink>
            <button v-if="auth.userAuth?.username !== a.username" class="btn" :disabled="busy.has(a.username) || auth.loadingReactions"
              :aria-pressed="auth.myFollowedDevs.has(a.username)" @click="follow(a.username)">
              {{ t(auth.myFollowedDevs.has(a.username) ? 'dev.following' : 'authors.follow') }}
            </button>
          </div>
          <div class="stats">
            <span>{{ t('dev.stat.plugins') }} {{ a.count }}</span>
            <span>{{ t('dev.stat.downloads') }} {{ a.downloads.toLocaleString() }}</span>
            <span>{{ t('dev.stat.likes') }} {{ a.likes.toLocaleString() }}</span>
          </div>
          <div class="works">
            <RouterLink v-for="work in a.works" :key="work.entry" :title="work.name"
              :to="{ name: 'pluginDetail', params: { entry: work.entry } }">
              <PluginCover :plugin="work" />
              <span>{{ work.name }}</span>
            </RouterLink>
          </div>
          <footer>
            <span>{{ t(byScore ? 'dev.stat.score' : 'authors.delta') }} <b>{{ (byScore ? a.score : a.delta).toLocaleString() }}</b></span>
            <RouterLink :to="{ name: 'developer', params: { username: a.username }, query: { section: 'plugins' } }">{{ t('authors.works') }} ›</RouterLink>
          </footer>
        </article>
      </div>
      <FixedPagination v-if="result.total_pages > 1" :page="result.page" :total-pages="result.total_pages"
        :label="t('authors.pages')" @update:page="p => update({ page: String(p) })" />
    </template>
  </main>
</template>

<style scoped>
.authors { max-width: 1260px; padding: 20px clamp(12px, 3vw, 32px); margin: auto; }
header, .sorting, .categories, .identity, footer, .stats {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
}
header { padding: 4px 0 14px; }
header, .sorting { margin-bottom: 14px; }
h1 { color: var(--text-strong); margin: 0 10px 0 0; font-size: 1.6rem; }
form { margin-left: auto; }
input { width: 100%; }
.authors .btn { width: auto; white-space: nowrap; }
.btn[aria-pressed=true] { color: var(--accent); background: var(--accent-tint); border-color: var(--accent); }
.sorting span, .stats, small, footer { color: var(--text-dim); font-size: .84rem; }
.categories { gap: 4px; }
.categories .btn { padding: 5px 10px; }
.categories .btn[aria-pressed=false] { border-color: transparent; background: transparent; }
.categories .btn:hover { color: var(--accent); }
.creators { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 16px; margin-block: 16px; }
article {
  position: relative; isolation: isolate; display: flex; flex-direction: column; gap: 12px;
  border: 1px solid var(--border); border-radius: 12px; padding: 0 15px 12px;
  background: var(--surface); overflow: hidden;
}
article:hover, article:focus-within { border-color: var(--accent); }
.banner:empty { height: 26px; }
.banner { height: 64px; margin: 0 -15px; background: linear-gradient(115deg,var(--accent-tint),var(--surface-striped)); }
img, .works :deep(img) { display: block; width: 100%; height: 100%; object-fit: cover; }
.identity { flex-wrap: nowrap; }
.profile { flex: 1; display: flex; gap: 10px; align-items: center; min-width: 0; }
.profile::after { content: ''; position: absolute; inset: 0; }
.avatar { flex: 0 0 64px; height: 64px; margin-top: -26px; background: var(--surface-solid); border: 3px solid var(--surface-solid); border-radius: 50%; overflow: hidden; display: grid; place-items: center; font-size: 2rem; }
.name, .works a { min-width: 0; }
small { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
strong, .works span { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
strong { color: var(--text-strong); font-size: 1.1rem; }
.profile:hover strong, .works a:hover, b { color: var(--accent); }
.identity button, .works a, footer a { position: relative; }
.identity button { padding: 5px 8px; font-size: .82rem; }
.stats { gap: 4px 14px; }
.works { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 8px; }
.works a { color: var(--text); font-size: .84rem; }
.works :deep(.card-cover) { display: grid; place-items: center; aspect-ratio: 16/9; border-radius: 6px; overflow: hidden; background: var(--surface-inset); font-size: 1.6rem; margin-bottom: 4px; }
.works :deep(img) { min-height: 0; }
footer { margin-top: auto; border-top: 1px solid var(--border); padding-top: 10px; justify-content: space-between; }
b { font-size: 1rem; }
@media(max-width: 1090px) { .creators { grid-template-columns: repeat(2,minmax(0,1fr)); } }
@media(max-width: 720px) {
  .creators { grid-template-columns: minmax(0,1fr); }
  form, .sorting span { width: 100%; }
  .categories { display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); gap: 4px 0; }
  .categories .btn { padding-inline: 0; font-size: .82rem; }
}
@media(max-width: 340px) {
  .categories { grid-template-columns: repeat(4,minmax(0,1fr)); }
}
</style>
