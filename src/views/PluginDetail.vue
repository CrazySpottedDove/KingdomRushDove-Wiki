<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PluginCommentsModal from '../components/PluginCommentsModal.vue'
import PluginCover from '../components/PluginCover.vue'
import PluginActions from '../components/PluginActions.vue'
import { t } from '../i18n'
import { useAuthStore } from '../stores/auth'
import { pickImage } from '../utils/filePicker'
import { formatBytes } from '../utils/format'
import { mdToHtml } from '../utils/markdown'
import {
  getCategory, pluginCommentAnchor, pluginCoverRevision, pluginPackages, uploadPluginCover,
  PLUGIN_UPLOAD_MAX_BYTES, PLUGIN_UPLOAD_MAX_LABEL, type Plugin,
} from '../utils/plugins'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const entry = computed(() => String(route.params.entry))
const branch = computed(() => route.query.branch === 'dev' ? 'dev' : 'master')
const commentAnchor = computed(() => pluginCommentAnchor(route.hash))
const openCommentsOnArrival = computed(() => route.query.comments === '1' || !!commentAnchor.value)
const fromMessages = computed(() => route.query.via === 'messages')
const fromAuthor = computed(() => typeof route.query.from === 'string' ? route.query.from : undefined)
const backTo = computed(() => {
  if (fromMessages.value) return fromAuthor.value
    ? { name: 'developer', params: { username: fromAuthor.value }, query: { section: 'messages' } }
    : { name: 'messages' }
  const { from, comments, via, ...query } = route.query
  return fromAuthor.value
    ? { name: 'developer', params: { username: fromAuthor.value }, query }
    : { name: 'plugins', query }
})
const plugin = ref<Plugin>()
const loading = ref(true)
const failed = ref(false)
const readme = ref('')
const readmeLoading = ref(false)
const readmeFailed = ref(false)
const showComments = ref(false)
const introductionSection = ref<HTMLElement>()
const commentsSection = ref<HTMLElement>()
const isAuthor = computed(() => !!auth.userAuth && auth.userAuth.username === plugin.value?.by)
const uploadingCover = ref(false)
const coverStatus = ref<{ text: string; error?: boolean }>()
const deleting = ref(false)
const deleteError = ref('')
const copyStatus = ref('')
const packages = computed(() => pluginPackages(plugin.value?.package_sizes))
const category = computed(() => getCategory(plugin.value?.category || 'other'))

async function fetchPlugin(entry: string, branch: 'master' | 'dev', signal?: AbortSignal): Promise<Plugin | undefined> {
  const resp = await fetch('/plugins/entries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ entries: [entry], branch }),
    signal,
  })
  if (!resp.ok) throw new Error(String(resp.status))
  const data: { items: Plugin[] } = await resp.json()
  return data.items[0]
}

async function load(signal?: AbortSignal) {
  plugin.value = undefined
  loading.value = true
  failed.value = false
  readme.value = ''
  readmeFailed.value = false
  readmeLoading.value = false
  showComments.value = false
  uploadingCover.value = false
  coverStatus.value = undefined
  deleteError.value = ''
  copyStatus.value = ''
  try {
    const requestedEntry = entry.value
    let item = await fetchPlugin(requestedEntry, branch.value, signal)
    if (!item && !signal?.aborted && fromMessages.value && branch.value === 'master') {
      item = await fetchPlugin(requestedEntry, 'dev', signal)
    }
    if (signal?.aborted) return
    plugin.value = item
    if (plugin.value) {
      readmeLoading.value = true
      void loadReadme(plugin.value, signal)
    }
  } catch {
    if (!signal?.aborted) failed.value = true
  } finally {
    if (!signal?.aborted) loading.value = false
  }
}

async function loadReadme(item: Plugin, signal?: AbortSignal) {
  try {
    const resp = await fetch(`/plugins/${encodeURIComponent(item.entry)}/readme?branch=${item.branch}`, { signal })
    if (resp.status === 404) return
    if (!resp.ok) throw new Error(String(resp.status))
    const text = await resp.text()
    if (!signal?.aborted && plugin.value?.entry === item.entry) readme.value = mdToHtml(text)
  } catch {
    if (!signal?.aborted) readmeFailed.value = true
  } finally {
    if (!signal?.aborted) readmeLoading.value = false
  }
}

function reload() {
  request?.abort()
  request = new AbortController()
  void load(request.signal)
}
let request: AbortController | undefined
watch([entry, branch], (_, __, onCleanup) => {
  reload()
  onCleanup(() => request?.abort())
}, { immediate: true })

watch([plugin, openCommentsOnArrival, commentAnchor], ([item, open, anchor], [, wasOpen]) => {
  if (!item) return
  if (open) {
    if (anchor) showComments.value = true
    else void openComments()
  } else if (wasOpen) {
    showComments.value = false
  }
})

async function openComments() {
  showComments.value = true
  await nextTick()
  commentsSection.value?.focus({ preventScroll: true })
  commentsSection.value?.scrollIntoView({ block: 'start' })
}

async function showIntroduction() {
  if (!showComments.value) return
  showComments.value = false
  await nextTick()
  introductionSection.value?.focus({ preventScroll: true })
  introductionSection.value?.scrollIntoView({ block: 'nearest' })
}

async function copyReason() {
  if (!plugin.value?.deprecated_reason) return
  try {
    await navigator.clipboard.writeText(plugin.value.deprecated_reason)
    copyStatus.value = t('store.deprecated.copied')
  } catch {
    copyStatus.value = t('store.deprecated.copy_failed')
  }
}

async function changeCover() {
  const item = plugin.value
  const session = auth.userAuth
  if (!item || !isAuthor.value || uploadingCover.value || deleting.value) return
  const file = await pickImage()
  if (!file || plugin.value !== item || auth.userAuth !== session || uploadingCover.value || deleting.value) return
  if (file.size > PLUGIN_UPLOAD_MAX_BYTES) {
    coverStatus.value = { error: true, text: t('store.cover_too_large', { limit: PLUGIN_UPLOAD_MAX_LABEL }) }
    return
  }
  uploadingCover.value = true
  coverStatus.value = undefined
  try {
    const resp = await uploadPluginCover(item.entry, file, auth.bearerHeaders())
    if (plugin.value !== item || auth.userAuth !== session) return
    if (resp.status === 401) {
      auth.clearUserAuth()
      coverStatus.value = { error: true, text: t('comments.auth_expired') }
    } else if (!resp.ok) {
      throw new Error(await resp.text() || String(resp.status))
    } else {
      coverStatus.value = { text: t('store.cover_updated') }
    }
  } catch (error) {
    if (plugin.value === item && auth.userAuth === session) {
      coverStatus.value = { error: true, text: t('store.cover_upload_failed', { error: error instanceof Error ? error.message : String(error) }) }
    }
  } finally {
    if (plugin.value === item) uploadingCover.value = false
  }
}

async function deletePlugin() {
  const item = plugin.value
  if (!item || deleting.value || uploadingCover.value || auth.isAdmin || !isAuthor.value) return
  if (!confirm(`${t('store.delete.confirm_before')} “${item.name}” (${t(`store.branch.${item.branch}` as const)})${t('store.delete.confirm_after')}`)) return
  deleting.value = true
  deleteError.value = ''
  try {
    const resp = await fetch(`/plugins/${encodeURIComponent(item.entry)}?branches=${item.branch}`, {
      method: 'DELETE',
      headers: auth.bearerHeaders(),
    })
    if (resp.status === 401) {
      auth.clearUserAuth()
      deleteError.value = t('comments.auth_expired')
    } else if (!resp.ok) {
      deleteError.value = await resp.text()
    } else if (plugin.value === item) {
      await router.replace(backTo.value)
    }
  } catch (error) {
    deleteError.value = t('common.network_error_detail', { error: String(error) })
  } finally {
    deleting.value = false
  }
}

</script>

<template>
  <main class="plugin-detail-page">
    <div class="detail-layout" :class="{ 'show-comments': showComments }">
      <nav class="detail-navigation" :aria-label="t('dev.plugin_detail')">
        <RouterLink class="btn detail-back" :to="backTo">← {{ t(fromMessages ? 'store.detail.back_messages' : fromAuthor ? 'store.detail.back_author' : 'dev.back_to_store') }}</RouterLink>
        <template v-if="plugin">
          <button type="button" class="btn" :aria-pressed="!showComments" aria-controls="detail-introduction"
            @click="showIntroduction">
            {{ t('store.detail.introduction') }}
          </button>
          <button type="button" class="btn" :aria-pressed="showComments" aria-controls="detail-comments"
            @click="openComments">
            {{ t('common.comments') }}
          </button>
        </template>
      </nav>

      <div class="detail-main">
        <p v-if="loading" role="status">{{ t('common.loading') }}</p>
        <p v-else-if="failed" role="alert">
          {{ t('common.load_failed') }} <button type="button" class="btn" @click="reload">{{ t('common.retry') }}</button>
        </p>
        <p v-else-if="!plugin" role="status">{{ t('store.detail.not_found') }}</p>
        <template v-else>
          <section class="detail-overview" :aria-label="t('dev.plugin_detail')">
            <PluginCover :key="plugin.entry" :plugin="plugin" :revision="pluginCoverRevision(plugin.entry)" full />
            <div class="detail-summary">
              <div class="detail-tags">
                <span :class="['card-category', 'cat-' + plugin.category]">{{ category.icon }} {{ category.name }}</span>
                <span :class="['card-branch', 'card-branch-' + plugin.branch]">{{ t(`store.branch.${plugin.branch}` as const) }}</span>
                <button v-if="!auth.isAdmin && isAuthor" type="button"
                  class="btn-sm btn-danger-sm detail-delete" :disabled="deleting || uploadingCover" @click="deletePlugin">{{ t('common.delete') }}</button>
              </div>
              <div class="detail-title">
                <h1>{{ plugin.name }}</h1>
                <button v-if="isAuthor" type="button" class="btn detail-change-cover" :disabled="uploadingCover || deleting"
                  :aria-busy="uploadingCover" @click="changeCover">
                  {{ t(uploadingCover ? 'store.uploading' : 'store.detail.change_cover') }}
                </button>
              </div>
              <p v-if="coverStatus" class="cover-status" :class="{ 'detail-error': coverStatus.error }"
                :role="coverStatus.error ? 'alert' : 'status'">{{ coverStatus.text }}</p>
              <RouterLink :to="{ name: 'developer', params: { username: plugin.by } }" class="detail-author">
                <img :src="'/api/users/' + encodeURIComponent(plugin.by) + '/avatar'" alt=""
                  @error="($event.target as HTMLImageElement).hidden = true" />
                {{ plugin.by }}
              </RouterLink>
              <p v-if="plugin.desc" class="detail-description">{{ plugin.desc }}</p>
              <dl class="detail-facts">
                <div><dt>{{ t('dev.field.version') }}</dt><dd>{{ plugin.version }}</dd></div>
                <div v-if="plugin.branch === 'dev' && plugin.release_version">
                  <dt>{{ t('store.field.release_version') }}</dt><dd>{{ plugin.release_version }}</dd>
                </div>
                <div><dt>{{ t('dev.field.published') }}</dt><dd>{{ plugin.published_at?.slice(0, 10) || '—' }}</dd></div>
              </dl>
              <PluginActions :plugin="plugin" :comments-open="showComments" @open-comments="openComments"
                @need-login="auth.loginOpen = true" @like-count="plugin.like_count = $event"
                @favorite-count="plugin.favorite_count = $event" />
              <div v-if="packages.length" class="detail-package-sizes">
                <h2>{{ t('store.field.package_size') }}</h2>
                <dl class="detail-facts">
                  <div v-for="pack in packages" :key="pack.platform">
                    <dt>{{ pack.label }}</dt><dd>{{ formatBytes(pack.bytes) }}</dd>
                  </div>
                </dl>
              </div>
              <p v-if="deleteError" class="detail-error" role="alert">{{ deleteError }}</p>
            </div>
          </section>

          <section v-if="plugin.deprecated" class="detail-deprecated">
            <h2>⛔ {{ t('store.deprecated.label') }}</h2>
            <p>{{ t('store.deprecated.reason') }}</p>
            <template v-if="plugin.deprecated_reason">
              <pre>{{ plugin.deprecated_reason }}</pre>
              <button type="button" class="btn" @click="copyReason">{{ t('store.deprecated.copy') }}</button>
              <span class="copy-status" role="status">{{ copyStatus }}</span>
            </template>
            <p v-else>{{ t('store.deprecated.no_reason') }}</p>
          </section>

          <section id="detail-introduction" ref="introductionSection" class="detail-readme"
            :class="{ 'readme-empty': !readmeLoading && !readmeFailed && !readme && plugin.desc }"
            tabindex="-1" :aria-label="t('store.detail.introduction')">
            <p v-if="readmeLoading" role="status">{{ t('common.loading') }}</p>
            <p v-else-if="readmeFailed" role="alert">{{ t('common.load_failed') }}</p>
            <div v-else-if="readme" class="readme-content" v-html="readme"></div>
            <p v-else>{{ t(plugin.desc ? 'store.no_readme' : 'dev.no_plugin_desc') }}</p>
          </section>

          <section id="detail-comments" ref="commentsSection" class="detail-comments" tabindex="-1" aria-labelledby="detail-comments-title">
            <div class="detail-comments-heading">
              <h2 id="detail-comments-title">💬 {{ t('common.comments') }} ({{ plugin.comment_count || 0 }})</h2>
              <button type="button" class="btn" :aria-expanded="showComments" aria-controls="detail-comments-body"
                @click="showComments ? (showComments = false) : openComments()">
                {{ t(showComments ? 'store.comments.collapse' : 'store.comments.expand') }}
              </button>
            </div>
            <div id="detail-comments-body">
              <PluginCommentsModal :key="plugin.entry" v-model="showComments" inline :entry="plugin.entry"
                :plugin-name="plugin.name" :plugin-author="plugin.by" :comment-anchor="commentAnchor"
                :reply-on-arrival="fromMessages && route.query.comments === 'reply'"
                @count-change="(_, count) => { if (plugin) plugin.comment_count = count }" @need-login="auth.loginOpen = true" />
            </div>
          </section>
        </template>
      </div>
    </div>

  </main>
</template>

<style scoped>
.plugin-detail-page { width: min(100%, 1120px); margin: auto; overflow-wrap: anywhere; }
.detail-back { text-decoration: none; white-space: normal; }
.detail-overview { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: clamp(16px, 3vw, 34px); border-bottom: 1px solid var(--border); padding-bottom: 20px; }
.detail-overview :deep(.card-cover) { border: 1px solid var(--border); border-radius: 10px; align-self: start; }
.detail-overview :deep(.card-cover img) { object-fit: contain; }
.detail-title { display: flex; align-items: center; gap: 12px; margin: 8px 0; }
.detail-title h1 { flex: 1; min-width: 0; font-size: clamp(1.45rem, 4vw, 2.25rem); line-height: 1.2; margin: 0; color: var(--text-strong); }
.detail-change-cover { flex: none; white-space: nowrap; }
.cover-status { margin: 0 0 8px; font-size: .9rem; }
.detail-tags, .detail-facts { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; }
.detail-author { color: var(--accent2); display: inline-flex; align-items: center; gap: 7px; }
.detail-author img[hidden] { display: none; }
.detail-author img { width: 24px; height: 24px; border-radius: 50%; object-fit: cover; background: var(--surface); }
.detail-description { margin: 8px 0; white-space: pre-wrap; }
.detail-facts { gap: 8px 22px; margin: 12px 0; }
.detail-facts dt { font-size: .8rem; color: var(--text-dim); }
.detail-facts dd { font-weight: 600; margin: 0; }
.detail-package-sizes { margin-block-start: 16px; }
.detail-package-sizes h2 { font-size: .9rem; margin: 0; color: var(--text-strong); }
.detail-package-sizes .detail-facts { margin-block: 4px 0; font-variant-numeric: tabular-nums; }
.detail-delete { margin-inline-start: auto; }
.detail-error { color: var(--danger); }
.detail-deprecated, .detail-readme, .detail-comments { margin-top: 16px; padding: clamp(10px, 2vw, 20px); border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
.detail-deprecated { border-color: var(--danger); }
.detail-deprecated h2 { color: var(--danger); }
.detail-deprecated pre { max-height: 45vh; }
.copy-status { margin-inline-start: 8px; }
.readme-content { max-width: 80ch; margin-inline: auto; }
.readme-content :deep(img) { max-width: 100%; height: auto; }
.readme-content :deep(table) { display: block; overflow: auto; padding-block-end: var(--scrollbar-overlay-inset); }
.detail-readme, .detail-comments { scroll-margin-top: 64px; }
.detail-comments-heading { display: flex; gap: 10px; align-items: center; justify-content: space-between; }
.detail-comments-heading h2 { margin: 0; font-size: 1.15rem; }
@media (min-width: 761px) {
  .plugin-detail-page { width: 100%; }
  .detail-layout {
    display: grid;
    grid-template-columns: clamp(132px, 13vw, 205px) minmax(0, 1fr);
    gap: clamp(16px, 2vw, 36px);
    align-items: start;
    padding-block-start: 16px;
  }
  .detail-navigation {
    position: sticky;
    top: 64px;
    display: grid;
    gap: 4px;
    padding-inline-end: 12px;
    border-inline-end: 1px solid var(--border);
  }
  .detail-navigation .btn {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    text-align: start;
    border-color: transparent;
    background: transparent;
  }
  .detail-navigation .btn:hover { border-color: var(--border); background: var(--surface); }
  .detail-navigation .btn[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-tint); color: var(--accent); }
  .detail-overview { grid-template-columns: minmax(0, clamp(240px, 32vw, 620px)) minmax(0, 1fr); }
  .detail-description { max-width: 100ch; }
  .detail-readme { padding: 0; border: 0; border-radius: 0; background: transparent; }
  .readme-content { max-width: none; margin: 0; }
  .readme-content :deep(> p:not(:has(img))), .readme-content :deep(> ul), .readme-content :deep(> ol) {
    max-width: 115ch;
  }
  .readme-content :deep(table) {
    display: table;
    width: auto;
    min-width: min(100%, 54rem);
    max-width: 100%;
  }
  .detail-layout:not(.show-comments) .detail-comments,
  .detail-layout.show-comments .detail-readme,
  .detail-comments-heading > button { display: none; }
}
@media (max-width: 760px) {
  .detail-navigation button { display: none; }
  .detail-back { display: inline-block; margin: 16px 0; }
  .detail-overview { grid-template-columns: minmax(0, 1fr); }
  .detail-overview :deep(.card-cover) { max-height: 38dvh; }
  .detail-readme.readme-empty { display: none; }
}
</style>
