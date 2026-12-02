<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { useMessagesStore } from '../stores/messages'
import { useAuthStore } from '../stores/auth'
import { t, type MessageKey } from '../i18n'
import { pluginCommentHash } from '../utils/plugins'

interface Notification {
  id: number
  title: string
  content: string
  created_at: string
  is_read: boolean
  notification_type: string
  related_entry: string | null
  related_comment_id: number | null
}

function shortcut(item: Notification): { to: RouteLocationRaw; label: MessageKey } | undefined {
  if (!item.related_entry) return
  const params = { entry: item.related_entry }
  const query = { via: 'messages' }
  switch (item.notification_type) {
    case 'reply':
    case 'plugin_comment':
      return {
        to: {
          name: 'pluginDetail', params, query: { ...query, comments: '1' },
          hash: item.related_comment_id ? pluginCommentHash(item.related_comment_id) : undefined,
        },
        label: item.related_comment_id ? 'store.notif.open_comment' : 'store.notif.open_comments',
      }
    case 'favorite_plugin_update':
    case 'followed_developer_release':
      return { to: { name: 'pluginDetail', params, query }, label: 'store.notif.open_plugin' }
  }
}

const auth = useAuthStore()
const inbox = useMessagesStore()
const view = ref<'list' | 'settings'>('list')
const items = ref<(Notification & { shortcut: ReturnType<typeof shortcut> })[]>([])
const busy = ref(false)
const error = ref<MessageKey | ''>('')
const message = ref<MessageKey | ''>('')
const draft = ref<boolean | null>(null)
const original = ref<boolean | null>(null)
let panelRequest: AbortController | undefined
let listedCount: number | undefined

async function request(path: string, options: RequestInit = {}) {
  const headers = { ...auth.bearerHeaders(), ...options.headers }
  const response = await fetch(path, { ...options, headers, cache: 'no-store' })
  if (!response.ok) throw new Error(String(response.status))
  return response
}

async function run(action: (signal: AbortSignal) => Promise<void>, failure: MessageKey) {
  panelRequest?.abort()
  const controller = new AbortController()
  panelRequest = controller
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    await action(controller.signal)
  } catch {
    if (!controller.signal.aborted) error.value = failure
  } finally {
    if (panelRequest === controller) {
      panelRequest = undefined
      busy.value = false
    }
  }
}

async function loadItems(signal: AbortSignal) {
  const count = inbox.unread
  const response = await request('/notifications', { signal })
  const data: Notification[] = await response.json()
  if (!signal.aborted) {
    items.value = data.map(item => ({ ...item, shortcut: shortcut(item) }))
    listedCount = count
  }
}

function openList() {
  view.value = 'list'
  return run(loadItems, 'store.notif.list_failed')
}

function markAll() {
  return run(async signal => {
    await request('/notifications/read_all', { method: 'PUT', signal })
    if (signal.aborted) return
    inbox.resetUnread()
    items.value = items.value.map(item => ({ ...item, is_read: true }))
    void inbox.refresh()
    try {
      await loadItems(signal)
    } catch {
      if (!signal.aborted) error.value = 'store.notif.list_failed'
    }
  }, 'store.notif.mark_failed')
}

function openSettings() {
  view.value = 'settings'
  draft.value = original.value = null
  return run(async signal => {
    const response = await request('/notifications/settings', { signal })
    const settings = await response.json()
    if (!signal.aborted) draft.value = original.value = settings.reply_notifications
  }, 'store.notif_load_failed')
}

function saveSettings() {
  if (draft.value === null || draft.value === original.value || busy.value) return
  return run(async signal => {
    await request('/notifications/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reply_notifications: draft.value }),
      signal,
    })
    if (signal.aborted) return
    original.value = draft.value
    message.value = 'store.notif_updated'
  }, 'store.notif.save_failed')
}

watch(() => auth.userAuth?.token, token => {
  panelRequest?.abort()
  panelRequest = undefined
  items.value = []
  listedCount = undefined
  busy.value = false
  if (token) void openList()
}, { immediate: true })

watch([() => inbox.unread, busy], () => {
  if (auth.isLoggedIn && view.value === 'list' && !busy.value && !error.value && listedCount !== inbox.unread) {
    void openList()
  }
})
onUnmounted(() => panelRequest?.abort())
</script>

<template>
  <main class="page-wrap messages-page">
    <header class="messages-header">
      <h1>{{ t(view === 'settings' && auth.isLoggedIn ? 'store.notif.settings' : 'store.notif.title') }}</h1>
      <div v-if="auth.isLoggedIn && view === 'list'" class="actions">
        <button class="btn" :disabled="busy || (!inbox.unread && !items.some(item => !item.is_read))" @click="markAll">{{ t('store.notif.mark_all') }}</button>
        <button class="btn" :disabled="busy" @click="openSettings">{{ t('store.notif.settings') }}</button>
      </div>
    </header>

    <p v-if="auth.restoring" role="status">{{ t('common.loading') }}</p>
    <p v-else-if="!auth.isLoggedIn" class="messages-sign-in">
      {{ t('store.need_login') }}
      <button type="button" class="btn btn-primary" @click="auth.loginOpen = true">{{ t('store.user.login') }}</button>
    </p>
    <template v-else-if="view === 'list'">
      <p v-if="busy" role="status">{{ t('common.loading') }}</p>
      <p v-else-if="error" role="alert" class="error">{{ t(error) }} <button class="btn" @click="openList()">{{ t('common.retry') }}</button></p>
      <p v-else-if="!items.length">{{ t('store.notif.empty') }}</p>
      <ul v-if="items.length" class="messages">
        <li v-for="item in items" :key="item.id" :class="{ unread: !item.is_read }">
          <div><strong>{{ item.title }}</strong><span v-if="!item.is_read" class="unread-label">{{ t('store.notif.unread_item') }}</span></div>
          <p>{{ item.content }}</p>
          <div class="message-footer">
            <small>{{ item.created_at }}</small>
            <RouterLink v-if="item.shortcut" class="btn" :to="item.shortcut.to">{{ t(item.shortcut.label) }}</RouterLink>
          </div>
        </li>
      </ul>
    </template>
    <form v-else @submit.prevent="saveSettings">
      <label v-if="draft !== null"><input v-model="draft" type="checkbox" :disabled="busy" /> {{ t('store.notif.reply') }}</label>
      <p v-else-if="busy" role="status">{{ t('common.loading') }}</p>
      <p v-if="error" role="alert" class="error">{{ t(error) }} <button v-if="draft === null" type="button" class="btn" @click="openSettings">{{ t('common.retry') }}</button></p>
      <p v-if="message" role="status">{{ t(message) }}</p>
      <div class="actions settings-actions">
        <button type="button" class="btn" :disabled="busy" @click="openList()">{{ t(draft === original ? 'common.back' : 'common.cancel') }}</button>
        <button type="submit" class="btn btn-primary" :disabled="busy || draft === null || draft === original">{{ t('common.save') }}</button>
      </div>
    </form>
  </main>
</template>

<style scoped>
.messages-page { padding-bottom: 32px; }
.messages-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-block: 20px 12px;
  padding: 0;
  border: 0;
}
.messages-header h1 { margin: 0; font-size: 1.5rem; }
.actions, .messages-sign-in { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.settings-actions { margin-top: 16px; }
.messages { list-style: none; padding: 0; margin: 0; border-block: 1px solid var(--border); }
.messages li {
  border-inline-start: 3px solid transparent;
  padding: 12px 16px;
  overflow-wrap: anywhere;
}
.messages li + li { border-top: 1px solid var(--border); }
.messages li.unread { border-inline-start-color: var(--accent); background: var(--surface); }
.messages p { margin: 4px 0; white-space: pre-wrap; }
.messages small { color: var(--text-dim); }
.message-footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.message-footer .btn:hover { text-decoration: none; }
.unread-label { color: var(--accent); margin-inline-start: 8px; font-size: .8rem; }
.error { color: var(--danger); }
</style>
