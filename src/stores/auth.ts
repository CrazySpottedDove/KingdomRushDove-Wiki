import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { getCookie, setCookie, deleteCookie } from '../utils/cookies'

interface UserAuth {
  username: string
  token: string
  is_admin?: boolean
}

export const useAuthStore = defineStore('auth', () => {
  const userAuth = ref<UserAuth | null>(null)
  const loginOpen = ref(false)
  const restoring = ref(true)
  const loadingReactions = ref(false)
  const myLikes = ref(new Set<string>())
  const myChallengeLikes = ref(new Set<number>())
  const myFollows = ref(new Set<string>())
  const myFollowedDevs = ref(new Set<string>())

  const isLoggedIn = computed(() => userAuth.value !== null)
  const isAdmin = computed(() => userAuth.value?.is_admin === true)

  function bearerHeaders(): Record<string, string> {
    return userAuth.value ? { Authorization: 'Bearer ' + userAuth.value.token } : {}
  }

  function setUserAuth(user: UserAuth) {
    setCookie('krd_user', JSON.stringify({ username: user.username, token: user.token }), 30)
    void useSession(user)
  }

  async function useSession(user: UserAuth) {
    userAuth.value = user
    const headers = bearerHeaders()
    loadingReactions.value = true
    async function loadList<T>(path: string, list: Set<T>) {
      const response = await fetch(path, { headers })
      if (!response.ok) return
      const entries: T[] = await response.json()
      if (userAuth.value?.token !== user.token) return
      for (const entry of entries) list.add(entry)
    }
    await Promise.allSettled([
      loadList('/plugins/my_likes', myLikes.value),
      loadList('/plugins/my_follows', myFollows.value),
      loadList('/challenges/my_likes', myChallengeLikes.value),
      loadList('/developers/my_follows', myFollowedDevs.value),
    ])
    if (userAuth.value?.token === user.token) loadingReactions.value = false
  }

  function clearUserAuth() {
    if (userAuth.value) {
      fetch('/plugins/logout', { method: 'POST', headers: bearerHeaders() }).catch(() => {})
    }
    userAuth.value = null
    loadingReactions.value = false
    myLikes.value.clear()
    myChallengeLikes.value.clear()
    myFollows.value.clear()
    myFollowedDevs.value.clear()
    deleteCookie('krd_user')
  }

  async function restoreSession() {
    deleteCookie('krd_admin')
    try {
      const cookie = getCookie('krd_user')
      const saved = JSON.parse(cookie ?? 'null')
      if (typeof saved?.token !== 'string') return
      const response = await fetch('/api/session', {
        headers: { Authorization: 'Bearer ' + saved.token },
        cache: 'no-store',
      })
      if (userAuth.value || getCookie('krd_user') !== cookie) return
      if (response.status === 401) {
        deleteCookie('krd_user')
      } else if (response.ok) {
        const user = await response.json()
        if (!userAuth.value && getCookie('krd_user') === cookie) {
          void useSession({ ...user, token: saved.token })
        }
      }
    } catch { /* The user can still sign in if the saved session fails to load. */ }
    finally {
      restoring.value = false
    }
  }

  return {
    userAuth, loginOpen, restoring, loadingReactions, myLikes, myChallengeLikes, myFollows, myFollowedDevs,
    isLoggedIn, isAdmin, bearerHeaders, setUserAuth, clearUserAuth, restoreSession,
  }
})
