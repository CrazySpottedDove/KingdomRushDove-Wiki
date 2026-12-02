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

  function resetUnread() {
    request?.abort()
    request = undefined
    unread.value = 0
  }

  function markListRead() {
    listRequest?.controller.abort()
    listRequest = undefined
    fetchedAt = 0
    if (items.value) items.value = items.value.map(item => ({ ...item, is_read: true }))
    resetUnread()
  }

  watch(() => auth.userAuth?.token, () => {
    listRequest?.controller.abort()
    listRequest = undefined
    items.value = null
    fetchedAt = 0
    resetUnread()
    void refresh()
  }, { immediate: true, flush: 'sync' })

  return { unread, items, refresh, loadList, markListRead }
})
