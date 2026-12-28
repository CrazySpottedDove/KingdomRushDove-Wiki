<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { useMessagesStore, type Notification } from '../stores/messages'
import { useAuthStore } from '../stores/auth'
import { t, type MessageKey } from '../i18n'
import { pluginCommentHash } from '../utils/plugins'

const props = defineProps<{ embedded?: boolean }>()
const auth = useAuthStore()
const inbox = useMessagesStore()

function shortcut(item: Notification): { to: RouteLocationRaw; replyTo?: RouteLocationRaw; label: MessageKey } | undefined {
  if (!item.related_entry) return
  const params = { entry: item.related_entry }
  const query = { via: 'messages', from: props.embedded ? auth.userAuth?.username : undefined }
  switch (item.notification_type) {
    case 'reply':
    case 'plugin_comment': {
      const hash = item.related_comment_id ? pluginCommentHash(item.related_comment_id) : undefined
      const detail = { name: 'pluginDetail', params, hash }
      return {
        to: { ...detail, query: { ...query, comments: '1' } },
        replyTo: hash ? { ...detail, query: { ...query, comments: 'reply' } } : undefined,
        label: hash ? 'store.notif.open_comment' : 'store.notif.open_comments',
      }
    }
    case 'favorite_plugin_update':
    case 'followed_developer_release':
      return { to: { name: 'pluginDetail', params, query }, label: 'store.notif.open_plugin' }
  }
}

const view = ref<'list' | 'settings'>('list')
const items = computed(() => inbox.items?.map(item => ({ ...item, shortcut: shortcut(item) })) ?? [])
const selected = ref(new Set<number>())
const selectedIds = computed(() => items.value.filter(item => selected.value.has(item.id)).map(item => item.id))
const busy = ref(false)
const canSelect = computed(() => !busy.value && !inbox.deleting)
const allSelected = computed(() => selectedIds.value.length === items.value.length)
const error = ref<MessageKey | ''>('')
const message = ref<MessageKey | ''>('')
const draft = ref<boolean | null>(null)
const original = ref<boolean | null>(null)
let panelRequest: AbortController | undefined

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

function openList(force = false) {
  view.value = 'list'
  return run(() => inbox.loadList(force), 'store.notif.list_failed')
}

function markAll() {
  return run(async signal => {
    await request('/notifications/read_all', { method: 'PUT', signal })
    if (signal.aborted) return
    inbox.markListRead()
    void inbox.refresh()
    try {
      await inbox.loadList()
    } catch {
      if (!signal.aborted) error.value = 'store.notif.list_failed'
    }
  }, 'store.notif.mark_failed')
}

function toggleMessage(id: number) {
  if (!canSelect.value) return
  if (!selected.value.delete(id)) selected.value.add(id)
}

function toggleAll() {
  if (allSelected.value) selected.value.clear()
  else selected.value = new Set(items.value.map(item => item.id))
}

function deleteSelected() {
  const ids = selectedIds.value
  if (!canSelect.value || !ids.length || !confirm(t('store.notif.delete_confirm', { count: ids.length }))) return
  return run(async signal => {
    await inbox.deleteItems(ids)
    if (signal.aborted) return
    selected.value.clear()
    message.value = 'store.notif.deleted'
  }, 'store.notif.delete_failed')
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
  busy.value = false
  selected.value.clear()
  if (token) void openList()
}, { immediate: true })

watch(() => inbox.unread, () => {
  if (auth.isLoggedIn && view.value === 'list' && !busy.value && !error.value && inbox.items) {
    void openList(true)
  }
})
onUnmounted(() => panelRequest?.abort())
</script>

<template>
  <component :is="embedded ? 'section' : 'main'" class="messages-page" :class="embedded ? 'messages-embedded' : 'page-wrap'">
    <header class="messages-header">
      <component :is="embedded ? 'h2' : 'h1'">{{ t(view === 'settings' && auth.isLoggedIn ? 'store.notif.settings' : 'store.notif.title') }}</component>
      <div v-if="auth.isLoggedIn && view === 'list'" class="actions">
        <button class="btn" :disabled="busy || inbox.deleting || (!inbox.unread && !items.some(item => !item.is_read))" @click="markAll">{{ t('store.notif.mark_all') }}</button>
        <button v-if="items.length" type="button" class="btn" :disabled="!canSelect" @click="toggleAll">
          {{ t(allSelected ? 'store.notif.deselect_all' : 'common.select_all') }}
        </button>
        <button v-if="items.length" type="button" class="btn btn-danger" :disabled="!canSelect || !selectedIds.length" @click="deleteSelected">
          {{ selectedIds.length ? t('store.notif.delete_selected_count', { count: selectedIds.length }) : t('store.notif.delete_selected') }}
        </button>
        <button class="btn" :disabled="busy" @click="openSettings">{{ t('store.notif.settings') }}</button>
      </div>
    </header>

    <p v-if="auth.restoring" role="status">{{ t('common.loading') }}</p>
    <p v-else-if="!auth.isLoggedIn" class="messages-sign-in">
      {{ t('store.need_login') }}
      <button type="button" class="btn btn-primary" @click="auth.loginOpen = true">{{ t('store.user.login') }}</button>
    </p>
    <template v-else-if="view === 'list'">
      <p v-if="message" role="status">{{ t(message) }}</p>
      <p v-if="busy && !inbox.items" role="status">{{ t('common.loading') }}</p>
      <p v-else-if="error" role="alert" class="error">
        {{ t(error) }}
        <button v-if="error !== 'store.notif.delete_failed'" class="btn" @click="openList()">{{ t('common.retry') }}</button>
      </p>
      <p v-else-if="!items.length">{{ t('store.notif.empty') }}</p>
      <ul v-if="items.length" class="messages" :class="{ 'can-select': canSelect }">
        <li v-for="item in items" :key="item.id" :class="{ unread: !item.is_read, selected: selected.has(item.id) }"
          @click="toggleMessage(item.id)">
          <div>
            <button type="button" class="message-title" :aria-pressed="selected.has(item.id)"
              :aria-label="t('store.notif.select', { title: item.title })" :disabled="!canSelect"
              @click.stop="toggleMessage(item.id)">{{ item.title }}</button>
            <span v-if="!item.is_read" class="unread-label">{{ t('store.notif.unread_item') }}</span>
          </div>
          <p>{{ item.content }}</p>
          <div class="message-footer">
            <small>{{ item.created_at }}</small>
            <div v-if="item.shortcut" class="actions">
              <RouterLink class="btn" :to="item.shortcut.to" @click.stop>{{ t(item.shortcut.label) }}</RouterLink>
              <RouterLink v-if="item.shortcut.replyTo" class="btn btn-primary" :to="item.shortcut.replyTo"
                @click.stop>{{ t('comments.reply') }}</RouterLink>
            </div>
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
  </component>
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
.messages-header :is(h1, h2) { margin: 0; font-size: 1.5rem; }
.messages-embedded { flex: 1; min-height: 0; overflow: auto; padding: 0 14px 24px; }
.messages-embedded .messages-header { margin-block-start: 12px; }
.messages-embedded .messages-header h2 { font-size: 1.1rem; }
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
.messages.can-select li { cursor: pointer; }
.messages.can-select li:not(.selected):hover { background: var(--surface-hover); }
.messages li.selected { background: var(--accent-tint); box-shadow: inset 0 0 0 1px var(--accent); }
.message-title { padding: 0; border: 0; background: transparent; color: inherit; font: inherit; font-weight: 700; text-align: start; overflow-wrap: anywhere; cursor: inherit; }
.messages p { margin: 4px 0; white-space: pre-wrap; }
.messages small { color: var(--text-dim); }
.message-footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.message-footer .btn:hover { text-decoration: none; }
.unread-label { color: var(--accent); margin-inline-start: 8px; font-size: .8rem; }
.error { color: var(--danger); }
</style>
