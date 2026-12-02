<script setup lang="ts">
import { reactive } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import ActivityButton from './ActivityButton.vue'
import { t } from '../i18n'
import { useAuthStore } from '../stores/auth'
import { downloadPluginUrl, type Plugin } from '../utils/plugins'

const props = defineProps<{
  plugin: Plugin
  commentsTo?: RouteLocationRaw
  commentsOpen?: boolean
}>()
const emit = defineEmits<{ 'need-login': []; 'like-count': [number]; 'favorite-count': [number]; 'open-comments': [] }>()
const auth = useAuthStore()
const pending = reactive(new Set<string>())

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
      :href="plugin.deprecated ? undefined : downloadPluginUrl(plugin)" :disabled="plugin.deprecated || undefined" />
    <ActivityButton icon="💬" :label="t('common.comments')" :count="plugin.comment_count" :to="commentsTo"
      :aria-controls="commentsTo ? undefined : 'detail-comments-body'" :aria-expanded="commentsTo ? undefined : commentsOpen"
      @click="!commentsTo && emit('open-comments')" />
  </div>
</template>
