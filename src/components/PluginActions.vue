<script setup lang="ts">
import { reactive } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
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
    <button type="button" class="card-action" :class="{ liked: auth.myLikes.has(plugin.entry) }"
      :title="t(auth.myLikes.has(plugin.entry) ? 'dev.unlike' : 'dev.like')"
      :aria-pressed="auth.myLikes.has(plugin.entry)"
      :disabled="auth.loadingReactions || pending.has('like:' + plugin.entry)" @click="toggle('like')">
      <span><span aria-hidden="true">{{ auth.myLikes.has(plugin.entry) ? '❤' : '♡' }}</span> {{ plugin.like_count || 0 }}</span>
      <span>{{ t('dev.like') }}</span>
    </button>
    <button type="button" class="card-action" :class="{ favorited: auth.myFollows.has(plugin.entry) }"
      :title="t(auth.myFollows.has(plugin.entry) ? 'dev.unfavorite' : 'dev.favorite')"
      :aria-pressed="auth.myFollows.has(plugin.entry)"
      :disabled="auth.loadingReactions || pending.has('follow:' + plugin.entry)" @click="toggle('follow')">
      <span><span aria-hidden="true">{{ auth.myFollows.has(plugin.entry) ? '★' : '☆' }}</span> {{ plugin.favorite_count || 0 }}</span>
      <span>{{ t('store.card.favorite') }}</span>
    </button>
    <component :is="plugin.deprecated ? 'button' : 'a'" class="card-action"
      v-bind="plugin.deprecated
        ? { type: 'button', disabled: true, title: t('store.deprecated.label') }
        : { href: downloadPluginUrl(plugin) }">
      <span><span aria-hidden="true">⬇</span> {{ plugin.downloads }}</span>
      <span>{{ t('common.download') }}</span>
    </component>
    <component :is="commentsTo ? RouterLink : 'button'" class="card-action"
      v-bind="commentsTo
        ? { to: commentsTo }
        : { type: 'button', 'aria-controls': 'detail-comments-body', 'aria-expanded': commentsOpen }"
      @click="!commentsTo && emit('open-comments')">
      <span><span aria-hidden="true">💬</span> {{ plugin.comment_count || 0 }}</span>
      <span>{{ t('common.comments') }}</span>
    </component>
  </div>
</template>
