<script setup lang="ts">
import { reactive } from 'vue'
import { t } from '../i18n'
import { useAuthStore } from '../stores/auth'
import type { Plugin } from '../utils/plugins'

const props = defineProps<{ plugin: Plugin; labeled?: boolean }>()
const emit = defineEmits<{ 'need-login': []; 'like-count': [number] }>()
const auth = useAuthStore()
const pending = reactive(new Set<string>())

async function toggle(kind: 'like' | 'follow') {
  const token = auth.userAuth?.token
  if (!token) {
    emit('need-login')
    return
  }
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
      const count = kind === 'like' ? (await resp.json()).like_count : undefined
      if (auth.userAuth?.token !== token) return
      if (active) reactions.delete(entry)
      else reactions.add(entry)
      if (typeof count === 'number' && props.plugin.entry === entry) emit('like-count', count)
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
  <div class="reaction-buttons">
    <button type="button" :class="[labeled ? 'btn' : 'btn-like', { favorited: auth.myFollows.has(plugin.entry) }]"
      :title="t(auth.myFollows.has(plugin.entry) ? 'dev.unfavorite' : 'dev.favorite')" :aria-label="labeled ? undefined : t(auth.myFollows.has(plugin.entry) ? 'dev.unfavorite' : 'dev.favorite')"
      :aria-pressed="auth.myFollows.has(plugin.entry)" :disabled="pending.has('follow:' + plugin.entry)" @click="toggle('follow')">
      {{ auth.myFollows.has(plugin.entry) ? '⭐' : '☆' }}
      <template v-if="labeled">{{ t(auth.myFollows.has(plugin.entry) ? 'dev.unfavorite' : 'dev.favorite') }}</template>
    </button>
    <button type="button" :class="[labeled ? 'btn' : 'btn-like', { liked: auth.myLikes.has(plugin.entry) }]"
      :title="t(auth.myLikes.has(plugin.entry) ? 'dev.unlike' : 'dev.like')" :aria-label="labeled ? undefined : t(auth.myLikes.has(plugin.entry) ? 'dev.unlike' : 'dev.like')"
      :aria-pressed="auth.myLikes.has(plugin.entry)" :disabled="pending.has('like:' + plugin.entry)" @click="toggle('like')">
      {{ auth.myLikes.has(plugin.entry) ? '❤' : '♡' }}
      <template v-if="labeled">{{ t(auth.myLikes.has(plugin.entry) ? 'dev.unlike' : 'dev.like') }}</template>
      {{ plugin.like_count || 0 }}
    </button>
  </div>
</template>

<style scoped>
.reaction-buttons { display: flex; gap: 4px; }
</style>
