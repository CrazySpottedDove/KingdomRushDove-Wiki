<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import ActivityButton from './ActivityButton.vue'
import SiteDialog from './SiteDialog.vue'
import { t } from '../i18n'
import { useAuthStore } from '../stores/auth'
import { formatBytes } from '../utils/format'
import { downloadPluginUrl, pluginPackages, type Plugin } from '../utils/plugins'

const props = defineProps<{
  plugin: Plugin
  commentsTo?: RouteLocationRaw
  commentsOpen?: boolean
}>()
const emit = defineEmits<{ 'need-login': []; 'like-count': [number]; 'favorite-count': [number]; 'open-comments': [] }>()
const auth = useAuthStore()
const pending = reactive(new Set<string>())
const downloadOpen = ref(false)
const downloadOptions = computed(() => props.plugin.package_sizes
  ? pluginPackages(props.plugin.package_sizes)
  : [{ platform: 'full' as const, label: t('store.package.full'), bytes: undefined }])

async function toggle(kind: 'like' | 'follow') {
  const token = auth.userAuth?.token
  if (!token) {
    emit('need-login')
    return
  }
  if (auth.loadingReactions) return
  const entry = props.plugin.entry
  const key = kind + ':' + entry
  if (pending.has(key)) return
  pending.add(key)
  const reactions = kind === 'like' ? auth.myLikes : auth.myFollows
  const active = reactions.has(entry)
  try {
    const resp = await fetch(`/plugins/${encodeURIComponent(entry)}/${kind}`, {
      method: active ? 'DELETE' : 'POST',
      headers: auth.bearerHeaders(),
    })
    if (auth.userAuth?.token !== token) return
    if (resp.status === 401) {
      auth.clearUserAuth()
      emit('need-login')
    } else if (resp.ok) {
      const result = await resp.json()
      const count = kind === 'like' ? result.like_count : result.favorite_count
      if (auth.userAuth?.token !== token) return
      if (active) reactions.delete(entry)
      else reactions.add(entry)
      if (typeof count === 'number' && props.plugin.entry === entry) {
        if (kind === 'like') emit('like-count', count)
        else emit('favorite-count', count)
      }
    } else {
      alert(t(kind === 'like' ? 'store.like_failed' : 'store.favorite_failed', { error: await resp.text() }))
    }
  } catch (e) {
    alert(t('common.network_error_detail', { error: String(e) }))
  } finally {
    pending.delete(key)
  }
}
</script>

<template>
  <div class="card-activity">
    <ActivityButton :class="{ liked: auth.myLikes.has(plugin.entry) }"
      :icon="auth.myLikes.has(plugin.entry) ? '❤' : '♡'" :label="t('dev.like')" :count="plugin.like_count"
      :tooltip="t(auth.myLikes.has(plugin.entry) ? 'dev.unlike' : 'dev.like')"
      :aria-pressed="auth.myLikes.has(plugin.entry)"
      :disabled="auth.loadingReactions || pending.has('like:' + plugin.entry)" @click="toggle('like')" />
    <ActivityButton :class="{ favorited: auth.myFollows.has(plugin.entry) }"
      :icon="auth.myFollows.has(plugin.entry) ? '★' : '☆'" :label="t('store.card.favorite')" :count="plugin.favorite_count"
      :tooltip="t(auth.myFollows.has(plugin.entry) ? 'dev.unfavorite' : 'dev.favorite')"
      :aria-pressed="auth.myFollows.has(plugin.entry)"
      :disabled="auth.loadingReactions || pending.has('follow:' + plugin.entry)" @click="toggle('follow')" />
    <ActivityButton icon="⬇" :label="t('common.download')" :count="plugin.downloads"
      :tooltip="plugin.deprecated ? t('store.deprecated.label') : undefined"
      :disabled="plugin.deprecated || undefined" aria-haspopup="dialog" @click="downloadOpen = true" />
    <ActivityButton icon="💬" :label="t('common.comments')" :count="plugin.comment_count" :to="commentsTo"
      :aria-controls="commentsTo ? undefined : 'detail-comments-body'" :aria-expanded="commentsTo ? undefined : commentsOpen"
      @click="!commentsTo && emit('open-comments')" />
    <SiteDialog :open="downloadOpen && !plugin.deprecated" :title="t('store.package.choose')"
      class="plugin-download-dialog" @close="downloadOpen = false">
      <p class="download-plugin-name">{{ plugin.name }}</p>
      <ul v-if="downloadOptions.length" class="download-options">
        <li v-for="pack in downloadOptions" :key="pack.platform">
          <a class="btn download-option" :href="downloadPluginUrl(plugin, pack.platform)" @click="downloadOpen = false">
            <strong>{{ pack.label }}</strong>
            <span v-if="pack.bytes != null">{{ formatBytes(pack.bytes) }}</span>
          </a>
        </li>
      </ul>
      <p v-else>{{ t('store.package.unavailable') }}</p>
    </SiteDialog>
  </div>
</template>

<style scoped>
.plugin-download-dialog { background: var(--surface-solid); }
.download-plugin-name { margin-block: 0 14px; color: var(--text-dim); overflow-wrap: anywhere; }
.download-options { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.download-option {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding-inline: 12px;
  background: var(--bg);
}
.download-option strong { color: var(--text-strong); }
.download-option span { color: var(--text-dim); font-variant-numeric: tabular-nums; }
</style>
