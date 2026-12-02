import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useAuthStore } from './auth'

export interface Notification {
  id: number
  title: string
  content: string
  created_at: string
  is_read: boolean
  notification_type: string
  related_entry: string | null
  related_comment_id: number | null
}

export const useMessagesStore = defineStore('messages', () => {
  const auth = useAuthStore()
  const unread = ref(0)
  const items = ref<Notification[] | null>(null)
  const deleting = ref(false)
  let request: AbortController | undefined
  let listRequest: { controller: AbortController; response: Promise<void> } | undefined
  let fetchedAt = 0

  async function loadList(force = false) {
    if (!auth.isLoggedIn) return
    if (listRequest) return listRequest.response
    if (!force && items.value && Date.now() - fetchedAt < 30_000) return

    const controller = new AbortController()
    const response = fetch('/notifications', {
      headers: auth.bearerHeaders(), signal: controller.signal, cache: 'no-store',
    }).then(async reply => {
      if (!reply.ok) throw new Error(String(reply.status))
      const data: Notification[] = await reply.json()
      if (!controller.signal.aborted) {
        items.value = data
        fetchedAt = Date.now()
      }
    }).finally(() => {
      if (listRequest?.controller === controller) listRequest = undefined
    })
    listRequest = { controller, response }
    return response
  }

  async function refresh() {
    if (!auth.isLoggedIn || document.hidden || request) return
    const pending = new AbortController()
    request = pending
    try {
      const response = await fetch('/api/notifications/unread', {
        headers: auth.bearerHeaders(),
        signal: pending.signal,
        cache: 'no-store',
      })
      if (pending.signal.aborted) return
      if (response.status === 401) auth.clearUserAuth()
      if (!response.ok) return
      const { count } = await response.json()
      if (!pending.signal.aborted && unread.value !== count) {
        fetchedAt = 0
        unread.value = count
      }
    } catch { /* Keep the last successful count. */ }
    finally {
      if (request === pending) request = undefined
    }
  }

  function setUnread(count: number) {
    request?.abort()
    request = undefined
    unread.value = count
  }

  function invalidateList() {
    listRequest?.controller.abort()
    listRequest = undefined
    fetchedAt = 0
  }

  function markListRead() {
    invalidateList()
    if (items.value) items.value = items.value.map(item => ({ ...item, is_read: true }))
    setUnread(0)
  }

  async function deleteItems(ids: number[]) {
    const token = auth.userAuth?.token
    if (!token || deleting.value) return
    deleting.value = true
    try {
      const response = await fetch('/notifications', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', ...auth.bearerHeaders() },
        body: JSON.stringify({ ids }),
        cache: 'no-store',
      })
      if (!response.ok) throw new Error(String(response.status))
      const { count } = await response.json()
      if (auth.userAuth?.token !== token) return
      invalidateList()
      const removed = new Set(ids)
      if (items.value) items.value = items.value.filter(item => !removed.has(item.id))
      setUnread(count)
      void loadList().catch(() => {})
    } finally {
      if (auth.userAuth?.token === token) deleting.value = false
    }
  }

  watch(() => auth.userAuth?.token, () => {
    invalidateList()
    items.value = null
    deleting.value = false
    setUnread(0)
    void refresh()
  }, { immediate: true, flush: 'sync' })

  return { unread, items, deleting, refresh, loadList, markListRead, deleteItems }
})
