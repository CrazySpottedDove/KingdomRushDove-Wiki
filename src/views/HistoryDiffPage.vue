<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '../i18n'
import CommitDiffPreview from './CommitDiffPreview.vue'

const props = defineProps<{ message?: string; returnVersion?: string }>()

const route = useRoute()
const router = useRouter()
const hash = computed(() => String(route.params.hash))
const branch = computed(() => route.query.branch === 'dev' ? 'dev' : 'master')
const diffUrl = computed(() => `/commits_history/${encodeURIComponent(hash.value)}/diff?branch=${branch.value}`)
const historyLink = computed(() => ({
  name: 'history',
  query: props.returnVersion ? { ...route.query, version: props.returnVersion } : route.query,
}))
const heading = ref<HTMLHeadingElement | null>(null)
const diff = ref<{ diff: string; truncated: boolean } | null>(null)
const failed = ref(false)
let pending: AbortController | undefined

async function load() {
  pending?.abort()
  const request = new AbortController()
  pending = request
  diff.value = null
  failed.value = false

  try {
    const response = await fetch(diffUrl.value, { signal: request.signal })
    if (!response.ok) throw new Error(String(response.status))
    const result = await response.json()
    if (!request.signal.aborted) diff.value = result
  } catch {
    if (!request.signal.aborted) failed.value = true
  }
}

function returnToHistory(event: MouseEvent, navigate: (event: MouseEvent) => unknown) {
  if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
    && router.options.history.state.back === router.resolve(historyLink.value).fullPath) {
    event.preventDefault()
    router.back()
  } else {
    navigate(event)
  }
}

watch(diffUrl, load, { immediate: true })
onMounted(() => heading.value?.focus({ preventScroll: true }))
onUnmounted(() => pending?.abort())
</script>

<template>
  <main class="history-diff-page">
    <header class="diff-heading">
      <div class="diff-toolbar">
        <RouterLink :to="historyLink" custom v-slot="{ href, navigate }">
          <a :href="href" @click="returnToHistory($event, navigate)">‹ {{ t('nav.history') }}</a>
        </RouterLink>
        <a v-if="diff" :href="diffUrl" target="_blank" rel="noopener">{{ t('history.diff_json') }} ↗</a>
      </div>
      <div class="diff-summary">
        <h1 ref="heading" tabindex="-1">{{ t('history.diff') }}</h1>
        <div class="diff-commit">
          <code>{{ branch }}</code>
          <code :title="hash">{{ hash.slice(0, 8) }}</code>
          <span v-if="message" :title="message">{{ message }}</span>
        </div>
      </div>
      <p v-if="diff?.truncated" class="diff-limit">{{ t('history.diff_limit') }}</p>
    </header>

    <div v-if="failed" class="load-error" role="alert">
      {{ t('common.load_failed') }}
      <button class="btn" type="button" @click="load">{{ t('common.retry') }}</button>
    </div>
    <p v-else-if="!diff" class="status" role="status">{{ t('common.loading') }}</p>
    <CommitDiffPreview v-else-if="diff.diff" :patch="diff.diff" />
    <p v-else class="status">{{ t('history.diff_empty') }}</p>
  </main>
</template>

<style scoped>
.history-diff-page {
  width: 100%;
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  gap: 12px;
  padding-bottom: max(8px, env(safe-area-inset-bottom));
}
.diff-heading { margin: 0; padding: 8px 4px 0; border: 0; }
.diff-toolbar { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; font-size: .85rem; }
.diff-summary { display: flex; align-items: baseline; gap: 12px; margin: 6px 0 0; }
.diff-heading h1 { margin: 0; font-size: clamp(1.15rem, 2.4vw, 1.6rem); line-height: 1.3; white-space: nowrap; }
.diff-commit { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.diff-commit code { color: var(--accent); white-space: nowrap; }
.diff-commit span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.diff-limit { color: var(--warn); margin: 4px 0 0; }
.status { color: var(--text-dim); padding: 12px 4px; }
.load-error { color: var(--danger); padding-inline: 4px; }
.load-error .btn { margin-inline-start: 6px; }
</style>
