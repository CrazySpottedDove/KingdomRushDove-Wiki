import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useAuthStore } from './auth'

export const useMessagesStore = defineStore('messages', () => {
  const auth = useAuthStore()
  const unread = ref(0)
  let request: AbortController | undefined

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
      if (!pending.signal.aborted) unread.value = count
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

  watch(() => auth.userAuth?.token, () => {
    resetUnread()
    void refresh()
  }, { immediate: true })

  return { unread, refresh, resetUnread }
})
