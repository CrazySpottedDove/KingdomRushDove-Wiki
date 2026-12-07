<script setup lang="ts">
import { ref, computed, nextTick, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '../i18n'

interface Commit {
  hash: string
  author: string
  date: string
  message: string
}

interface Version {
  id: string
  commits: Commit[]
}

const route = useRoute()
const router = useRouter()
const branches = ['master', 'dev'] as const
type Branch = typeof branches[number]
const branch = computed<Branch>(() => route.query.branch === 'dev' ? 'dev' : 'master')
const legacyPage = computed(() => {
  const value = Number(route.query.page)
  return Number.isSafeInteger(value) && value > 1 ? value : undefined
})
const showDiff = computed(() => route.name === 'historyDiff')
const versions = ref<Version[]>([])
const pageVersion = ref<string | null>(null)
const loading = ref(true)
const failed = ref(false)
const listRegion = ref<HTMLElement | null>(null)
const versionRegion = ref<HTMLElement | null>(null)
const diffVersion = computed(() => versions.value.find((version) =>
  version.commits.some((commit) => commit.hash === route.params.hash),
))
const selected = computed(() =>
  versions.value.find((version) => version.id === route.query.version)
  ?? diffVersion.value
  ?? versions.value.find((version) => version.id === pageVersion.value)
  ?? versions.value[0],
)
const nextVersion = computed(() => {
  const index = versions.value.findIndex((version) => version === selected.value)
  return index > 0 ? versions.value[index - 1] : undefined
})
const commitMessage = computed(() => diffVersion.value?.commits.find((commit) => commit.hash === route.params.hash)?.message)
const returnVersion = computed(() =>
  diffVersion.value && !route.query.version && diffVersion.value.id !== pageVersion.value
    ? diffVersion.value.id
    : undefined,
)
const entries = computed(() => selected.value?.commits.map((commit) => {
  const [, prefix, kind, message] = commit.message.match(/^(([a-z][\w-]*)(?:\([^)]*\))?!?):\s+(.+)$/i) ?? []
  return { ...commit, prefix, kind: kind?.toLowerCase(), message: message ?? commit.message }
}) ?? [])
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
  versionRegion.value?.scrollTo(0, 0)
  try {
    const query = new URLSearchParams({ branch: branch.value, group: 'version' })
    if (legacyPage.value) query.set('page', String(legacyPage.value))
    const response = await fetch(`/commits_history?${query}`, { signal: request.signal })
    if (!response.ok) throw new Error(String(response.status))
    const result: { versions: Version[]; page_version: string | null } = await response.json()
    if (request.signal.aborted) return
    versions.value = result.versions
    pageVersion.value = result.page_version
  } catch {
    if (!request.signal.aborted) failed.value = true
  } finally {
    if (pendingLoad === request) {
      loading.value = false
      pendingLoad = undefined
    }
  }
}

function selectVersion(id: string) {
  if (id === selected.value?.id) return
  listRegion.value?.scrollTo(0, 0)
  listScrollTop = 0
  router.replace({ name: 'history', query: {
    ...route.query,
    page: undefined,
    version: id === versions.value[0]?.id ? undefined : id,
  } })
}

function switchBranch(next: Branch) {
  if (next === branch.value) return
  versions.value = []
  pageVersion.value = null
  router.replace({ name: 'history', query: {
    ...route.query,
    branch: next === 'dev' ? next : undefined,
    version: undefined,
    page: undefined,
  } })
}

watch([branch, legacyPage], load, { immediate: true })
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

    <div v-if="loading" class="status" role="status">{{ t('common.loading') }}</div>
    <div v-else-if="failed" class="status load-error" role="alert">
      {{ t('common.load_failed') }}
      <button class="btn" type="button" @click="load">{{ t('common.retry') }}</button>
    </div>
    <div v-else-if="!selected" class="status">{{ t('history.empty') }}</div>
    <div v-else class="history-layout">
      <nav ref="versionRegion" class="version-list" :aria-label="t('history.version')">
        <button v-for="(version, index) in versions" :key="version.id" class="version-card"
          type="button" :aria-current="selected === version ? 'true' : undefined" @click="selectVersion(version.id)">
          <strong>{{ version.id === 'unversioned' ? t('history.unversioned') : `v${version.id}` }}</strong>
          <span v-if="index === 0 && version.id !== 'unversioned'" class="version-latest">{{ t('history.latest') }}</span>
          <span class="version-meta">
            <time :datetime="version.commits[0].date">{{ version.commits[0].date }}</time>
            <span>{{ t('history.count', { count: version.commits.length }) }}</span>
          </span>
        </button>
      </nav>
      <label class="version-picker">
        {{ t('history.version') }}
        <select :value="selected.id" @change="selectVersion(($event.target as HTMLSelectElement).value)">
          <option v-for="version in versions" :key="version.id" :value="version.id">
            {{ version.id === 'unversioned' ? t('history.unversioned') : `v${version.id}` }}
          </option>
        </select>
      </label>

      <section class="version-detail" aria-labelledby="history-version-title">
        <header class="version-heading">
          <h2 id="history-version-title">
            {{ selected.id === 'unversioned' ? t('history.unversioned') : `v${selected.id}` }}
            <template v-if="nextVersion && selected.id !== 'unversioned'"> → v{{ nextVersion.id }}</template>
          </h2>
          <div class="version-meta">
            <time :datetime="selected.commits[0].date">{{ selected.commits[0].date }}</time>
            <span>{{ t('history.count', { count: selected.commits.length }) }}</span>
          </div>
        </header>
        <div ref="listRegion" class="history-list" role="region" :aria-label="t('history.changes')" tabindex="0">
          <ul class="commit-list">
            <li v-for="commit in entries" :key="commit.hash">
              <RouterLink class="commit" :data-commit="commit.hash"
                :to="{ name: 'historyDiff', params: { hash: commit.hash }, query: route.query }">
                <span class="commit-summary">
                  <span v-if="commit.prefix" class="commit-kind" :class="`kind-${commit.kind}`">{{ commit.prefix }}</span>
                  <span>{{ commit.message || t('history.no_message') }}</span>
                </span>
                <span class="commit-meta">
                  <time :datetime="commit.date">{{ commit.date }}</time>
                  <span>{{ commit.author }}</span>
                  <code class="commit-hash" :title="commit.hash">{{ commit.hash.slice(0, 8) }}</code>
                </span>
                <span class="diff-label">diff ›</span>
              </RouterLink>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </main>
  <RouterView :message="commitMessage" :return-version="returnVersion" />
</template>

<style scoped>
:global(body:has(#app > .history-page)) { padding-bottom: 0; overflow: hidden; }
:global(#app:has(> .history-page)) {
  height: 100dvh;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
}

.history-page {
  width: min(100%, 85rem);
  min-width: 0;
  margin-inline: auto;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  padding: 0 clamp(.5rem, 2vw, 1.25rem) max(.75rem, env(safe-area-inset-bottom));
}
.history-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: .75rem;
  margin: 0;
  padding: clamp(.65rem, 2.3vh, 1.5rem) 0;
}
.history-heading h1 { font-size: clamp(1.25rem, 3vw, 1.9rem); margin: 0; }
.branch-picker { display: flex; gap: .25rem; }
.branch-picker .btn[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-tint); color: var(--accent); }

.history-layout {
  --history-gap: clamp(.5rem, 1.5vw, 1rem);
  display: grid;
  grid-template-columns: min(30%, 18rem) minmax(0, 1fr);
  gap: var(--history-gap);
  min-height: 0;
}
.version-list, .history-list { overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable; }
.version-list { padding-inline-end: max(.25rem, var(--scrollbar-overlay-inset)); }
.version-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: .2rem .5rem;
  width: 100%;
  margin-bottom: .4rem;
  padding: .55rem .75rem;
  text-align: start;
  font: inherit;
  color: var(--text-strong);
  background: var(--surface);
  border: 1px solid transparent;
  border-radius: .5rem;
  cursor: pointer;
}
.version-card[aria-current="true"] { background: var(--accent-tint); border-color: var(--accent); }
.version-card[aria-current="true"] strong, .version-latest { color: var(--accent); }
.version-latest { font-size: .8rem; }
.version-card .version-meta { grid-column: 1 / -1; }
.version-meta {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0 .4rem;
  color: var(--text-dim);
  font-size: .8rem;
}
.version-picker { display: none; }

.version-detail {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: .75rem;
  min-height: 0;
  min-width: 0;
  padding: var(--history-gap);
}
.version-heading {
  margin: 0 0 .4rem;
  padding: 0 0 .5rem;
  border-bottom: 1px solid var(--border);
}
.version-heading h2 { margin: 0 0 .2rem; font-size: 1.2rem; color: var(--accent); }
.history-list { padding-inline-end: max(.25rem, var(--scrollbar-overlay-inset)); }
.commit-list { margin: 0; padding: 0; list-style: none; display: grid; gap: .4rem; }
.commit-list li { margin: 0; min-width: 0; }
.commit {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: .3rem .75rem;
  padding: .55rem .7rem;
  color: var(--text-strong);
  background: var(--surface-striped);
  border: 1px solid transparent;
  border-radius: .45rem;
}
.commit:hover { text-decoration: none; }
.commit-summary {
  grid-column: 1 / -1;
  display: flex;
  align-items: start;
  gap: .45rem;
  overflow-wrap: anywhere;
}
.commit-kind {
  flex-shrink: 0;
  max-width: 40%;
  padding: .05rem .35rem;
  border-radius: .3rem;
  background: var(--border);
  color: var(--text);
  font-size: .8rem;
  font-weight: 700;
}
.kind-feat { background: var(--success-tint); color: var(--accent2); }
.kind-fix { background: var(--accent-tint); color: var(--accent); }
.kind-balance { background: var(--warn-tint); color: var(--warn); }
.kind-perf { background: color-mix(in srgb, var(--text-strong) 12%, var(--surface)); color: var(--code-inline); }
.commit-meta { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 0 .6rem; color: var(--text-dim); font-size: .8rem; overflow-wrap: anywhere; }
.commit-hash, .diff-label { color: var(--accent); white-space: nowrap; font-size: .8rem; }
.commit:focus-visible, .version-card:focus-visible, .history-list:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
@media (hover: hover) {
  .commit:hover, .version-card:hover { border-color: var(--accent); }
}

@media (max-width: 42rem) {
  .history-layout { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .version-list { display: none; }
  .version-picker { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
  .version-picker select {
    flex: 1;
    min-width: 0;
    padding: .45rem .55rem;
    font: inherit;
    color: var(--text-strong);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: .4rem;
  }
  .history-list { padding-inline-end: 0; }
  .commit-meta { justify-content: flex-start; }
}

.status { color: var(--text-dim); padding: .75rem 0; }
.load-error { color: var(--danger); }
.load-error .btn { margin-inline-start: .4rem; }
</style>
