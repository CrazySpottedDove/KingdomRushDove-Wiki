<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { getCategory, PLUGIN_SIZE_SORTS, pluginSortPlatform } from '../utils/plugins'
import { formatBytes } from '../utils/format'
import { t } from '../i18n'
import FixedPagination from './FixedPagination.vue'
import PluginCover from './PluginCover.vue'
import SiteDialog from './SiteDialog.vue'

const props = defineProps<{ kind: 'following' | 'favorites'; username: string }>()
const emit = defineEmits<{ close: [] }>()
const auth = useAuthStore()
const route = useRoute()
const following = computed(() => props.kind === 'following')
const title = computed(() => t(following.value ? 'dev.followed_users' : 'dev.favorite_plugins'))
const search = ref('')
const query = ref({ q: '', page: 1, sort: '' })
const loading = ref(true)
const failed = ref(false)

interface ActivityItem {
  id: string
  name: string
  description: string | null
  avatar_filename: string | null
  author: string | null
  category: string | null
  branch: 'master' | 'dev' | null
  has_cover: boolean
  archive_size?: number
}

const result = ref<{ items: ActivityItem[]; page: number; total_pages: number }>()

function searchNow() {
  const q = search.value.trim()
  if (q !== query.value.q) query.value = { ...query.value, q, page: 1 }
}

watch(search, (_, __, onCleanup) => {
  const timer = setTimeout(searchNow, 240)
  onCleanup(() => clearTimeout(timer))
})

const sortPlatform = computed(() => pluginSortPlatform(route.query.platform))
watch([query, sortPlatform], async ([value, platform], _, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  loading.value = true
  failed.value = false
  try {
    const params = new URLSearchParams({ q: value.q, page: String(value.page) })
    if (value.sort) {
      params.set('sort', value.sort)
      params.set('platform', platform)
    }
    const response = await fetch(`/api/profile/activity/${props.kind}?${params}`, {
      headers: auth.bearerHeaders(), signal: controller.signal, cache: 'no-store',
    })
    if (!response.ok) throw new Error(String(response.status))
    const data = await response.json()
    if (!controller.signal.aborted) result.value = data
  } catch {
    if (!controller.signal.aborted) failed.value = true
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <SiteDialog :open="true" :title="title" size="wide" @close="emit('close')">
    <form class="activity-tools" role="search" @submit.prevent="searchNow">
      <input v-model="search" type="search" maxlength="100" autocomplete="off"
        :aria-label="t(following ? 'dev.search_followed_users' : 'dev.search_favorite_plugins')"
        :placeholder="t(following ? 'dev.search_followed_users' : 'dev.search_favorite_plugins')" />
      <select v-if="!following" :value="query.sort" :aria-label="t('store.sort.label')"
        @change="query = { q: search.trim(), page: 1, sort: ($event.target as HTMLSelectElement).value }">
        <option value="">{{ t('store.sort.name') }}</option>
        <option v-for="sort in PLUGIN_SIZE_SORTS" :key="sort" :value="sort">{{ t(`store.sort.${sort}`) }}</option>
      </select>
    </form>
    <div class="activity-results" :aria-busy="loading">
      <p v-if="loading" role="status">{{ t('common.loading') }}</p>
      <p v-else-if="failed" role="alert">
        {{ t('common.load_failed') }} <button class="btn" type="button" @click="query = { ...query }">{{ t('common.retry') }}</button>
      </p>
      <p v-else-if="!result?.items.length">
        {{ t(query.q ? 'dev.activity_no_results' : following ? 'dev.followed_users_empty' : 'dev.favorite_plugins_empty') }}
      </p>
      <ul v-else class="activity-list">
        <li v-for="item in result.items" :key="item.id">
          <RouterLink class="activity-row" :to="following
            ? { name: 'developer', params: { username: item.id } }
            : { name: 'pluginDetail', params: { entry: item.id }, query: { from: username, branch: item.branch === 'dev' ? 'dev' : undefined } }">
            <span v-if="following" class="activity-avatar" aria-hidden="true">
              <span>{{ Array.from(item.name)[0]?.toUpperCase() }}</span>
              <img v-if="item.avatar_filename" loading="lazy" alt=""
                :src="`/api/users/${encodeURIComponent(item.id)}/avatar?v=${encodeURIComponent(item.avatar_filename)}`"
                @error="($event.target as HTMLImageElement).hidden = true" />
            </span>
            <div v-else class="activity-thumb">
              <PluginCover :plugin="{ entry: item.id, has_cover: item.has_cover, category: item.category ?? 'other' }" />
            </div>
            <span class="activity-text">
              <strong>{{ item.name }}</strong>
              <span v-if="following" class="activity-meta">@{{ item.id }}</span>
              <template v-else>
                <span v-if="item.description" class="activity-description">{{ item.description }}</span>
                <span class="activity-meta">
                  <span>{{ getCategory(item.category ?? 'other').name }}</span>
                  <span v-if="item.author">@{{ item.author }}</span>
                  <span v-if="item.branch === 'dev'">{{ t('store.branch.dev') }}</span>
                  <span v-if="item.archive_size != null">{{ formatBytes(item.archive_size) }}</span>
                </span>
              </template>
            </span>
            <span class="activity-arrow" aria-hidden="true">›</span>
          </RouterLink>
        </li>
      </ul>
    </div>
    <FixedPagination v-if="result && result.total_pages > 1" :page="result.page" :total-pages="result.total_pages"
      :label="title" @update:page="query = { ...query, page: $event }" />
  </SiteDialog>
</template>

<style scoped>
.activity-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.activity-tools input { flex: 1 1 150px; }
.activity-tools select {
  padding: 8px 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: .85rem;
}
.activity-results { min-height: 100px; max-height: min(48dvh, 480px); overflow: auto; margin-block: 12px 0; }
.activity-results > p { padding: 12px; color: var(--text-dim); }
.activity-list { list-style: none; padding: 0; margin: 0; }
.activity-list li + li { border-top: 1px solid var(--border); }
.activity-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 10px 8px;
  color: var(--text);
  text-decoration: none;
}
.activity-row:hover, .activity-row:focus-visible { background: var(--surface-hover); text-decoration: none; }
.activity-row:focus-visible { outline-offset: -2px; }
.activity-row:is(:hover, :focus-visible) strong { color: var(--accent); }
.activity-avatar {
  display: grid;
  position: relative;
  place-items: center;
  width: 40px;
  aspect-ratio: 1;
  border-radius: 50%;
  overflow: hidden;
  background: var(--accent-tint);
  color: var(--accent);
  font-weight: 700;
}
.activity-avatar img { position: absolute; width: 100%; height: 100%; object-fit: cover; }
.activity-thumb { width: clamp(56px, 16vw, 96px); }
.activity-thumb :deep(.card-cover) {
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 9;
  border-radius: 5px;
  overflow: hidden;
  background: var(--surface-inset);
}
.activity-thumb :deep(img) { width: 100%; height: 100%; object-fit: cover; }
.activity-text { display: grid; gap: 3px; min-width: 0; overflow-wrap: anywhere; }
.activity-description { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font-size: .85rem; }
.activity-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: .8rem; color: var(--text-dim); }
.activity-arrow { color: var(--accent); font-size: 1.25rem; }
</style>
