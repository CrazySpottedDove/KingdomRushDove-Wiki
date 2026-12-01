<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import SiteDialog from './SiteDialog.vue'
import { useAuthStore } from '../stores/auth'
import { t, type MessageKey } from '../i18n'

interface Notification {
  id: number
  title: string
  content: string
  created_at: string
  is_read: boolean
}

const auth = useAuthStore()
const token = computed(() => auth.userAuth?.token)
const unread = ref(0)
const open = ref(false)
const view = ref<'list' | 'settings'>('list')
const items = ref<Notification[]>([])
const busy = ref(false)
const error = ref<MessageKey | ''>('')
const message = ref<MessageKey | ''>('')
const draft = ref<boolean | null>(null)
const original = ref<boolean | null>(null)
const announcement = ref('')
let dismissTimer: ReturnType<typeof setTimeout> | undefined
let interval: ReturnType<typeof setInterval> | undefined
let countRequest: AbortController | undefined
let panelRequest: AbortController | undefined
let listedCount: number | undefined

async function request(path: string, options: RequestInit = {}) {
  const headers = { ...auth.bearerHeaders(), ...options.headers }
  const response = await fetch(path, { ...options, headers, cache: 'no-store' })
  if (!response.ok) throw new Error(String(response.status))
  return response
}

async function refreshUnread() {
  if (!token.value || document.hidden || countRequest) return
  const controller = new AbortController()
  countRequest = controller
  try {
    const response = await request('/api/notifications/unread', { signal: controller.signal })
    const { count } = await response.json()
    if (controller.signal.aborted) return
    if (count > unread.value && !open.value) {
      announcement.value = t('store.notif.new', { count: count - unread.value })
      clearTimeout(dismissTimer)
      dismissTimer = setTimeout(() => { announcement.value = '' }, 7000)
    }
    unread.value = count
    if (open.value && view.value === 'list' && !busy.value && listedCount !== count) {
      void run(loadItems, 'store.notif.list_failed')
    }
  } catch {
    // Keep the last count until the next successful refresh.
  } finally {
    if (countRequest === controller) countRequest = undefined
  }
}

watch(token, () => {
  countRequest?.abort()
  countRequest = undefined
  close()
  items.value = []
  unread.value = 0
  refreshUnread()
})

onMounted(() => {
  refreshUnread()
  interval = setInterval(refreshUnread, 30000)
  document.addEventListener('visibilitychange', refreshUnread)
  window.addEventListener('focus', refreshUnread)
})

onUnmounted(() => {
  clearInterval(interval)
  clearTimeout(dismissTimer)
  countRequest?.abort()
  panelRequest?.abort()
  document.removeEventListener('visibilitychange', refreshUnread)
  window.removeEventListener('focus', refreshUnread)
})

function close() {
  open.value = false
  listedCount = undefined
  announcement.value = ''
  clearTimeout(dismissTimer)
  panelRequest?.abort()
  panelRequest = undefined
  busy.value = false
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
  const count = unread.value
  const response = await request('/notifications', { signal })
  const data: Notification[] = await response.json()
  if (!signal.aborted) {
    items.value = data
    listedCount = count
  }
}

function openList() {
  announcement.value = ''
  open.value = true
  view.value = 'list'
  refreshUnread()
  return run(loadItems, 'store.notif.list_failed')
}

function markAll() {
  return run(async signal => {
    await request('/notifications/read_all', { method: 'PUT', signal })
    if (signal.aborted) return
    countRequest?.abort()
    countRequest = undefined
    unread.value = 0
    items.value = items.value.map(item => ({ ...item, is_read: true }))
    refreshUnread()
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
</script>

<template>
  <button
    v-if="token"
    type="button"
    class="messages-button"
    :aria-label="unread ? t('store.notif.unread', { count: unread }) : t('store.tab.notifications')"
    :title="unread ? t('store.notif.unread', { count: unread }) : t('store.tab.notifications')"
    @click="openList()"
  >
    <span aria-hidden="true">🔔</span>
    <span v-if="unread" class="unread-count" aria-hidden="true">{{ unread > 99 ? '99+' : unread }}</span>
  </button>
  <div class="notification-announcement" :class="{ visible: announcement }" role="status">{{ announcement }}</div>

  <SiteDialog :open="open" :title="t(view === 'settings' ? 'store.notif.settings' : 'store.notif.title')" @close="close">
    <template v-if="view === 'list'">
      <div class="actions">
        <button class="btn" :disabled="busy || (!unread && !items.some(item => !item.is_read))" @click="markAll">{{ t('store.notif.mark_all') }}</button>
        <button class="btn" :disabled="busy" @click="openSettings">{{ t('store.notif.settings') }}</button>
      </div>
      <p v-if="busy" role="status">{{ t('common.loading') }}</p>
      <p v-else-if="error" role="alert" class="error">{{ t(error) }} <button class="btn" @click="openList()">{{ t('common.retry') }}</button></p>
      <p v-else-if="!items.length">{{ t('store.notif.empty') }}</p>
      <ul v-if="items.length" class="messages">
        <li v-for="item in items" :key="item.id" :class="{ unread: !item.is_read }">
          <div><strong>{{ item.title }}</strong><span v-if="!item.is_read" class="unread-label">{{ t('store.notif.unread_item') }}</span></div>
          <p>{{ item.content }}</p>
          <small>{{ item.created_at }}</small>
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
  </SiteDialog>
</template>

<style scoped>
.messages-button { display: inline-flex; align-items: center; gap: 4px; justify-content: center; min-width: 40px; min-height: 40px; background: transparent; border: 1px solid var(--border); border-radius: 8px; color: var(--text); cursor: pointer; padding: 0 6px; }
.messages-button:hover { border-color: var(--accent); }
.unread-count { border-radius: 999px; background: var(--accent); color: var(--on-accent); font-size: .75rem; font-weight: 700; padding: 0 5px; }
.notification-announcement { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.notification-announcement.visible { position: fixed; z-index: 60; bottom: 16px; right: 16px; width: auto; height: auto; max-width: calc(100% - 32px); clip-path: none; background: var(--surface); border: 1px solid var(--accent); border-radius: 8px; padding: 8px 12px; pointer-events: none; }
.actions { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
.settings-actions { margin: 12px 0 0; justify-content: flex-end; }
.messages { list-style: none; padding: 0; margin: 0; }
.messages li { padding: 8px 10px; margin: 8px 0; border: 1px solid var(--border); border-radius: 8px; overflow-wrap: anywhere; }
.messages li.unread { border-inline-start: 3px solid var(--accent); }
.messages p { margin: 4px 0; white-space: pre-wrap; }
.messages small { color: var(--text-dim); }
.unread-label { color: var(--accent); margin-inline-start: 8px; font-size: .8rem; }
.error { color: var(--danger); }
</style>
