import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { getCookie, setCookie, deleteCookie } from '../utils/cookies'

export interface UserAuth {
  username: string
  token: string
}

export const useAuthStore = defineStore('auth', () => {
  const userAuth = ref<UserAuth | null>(null)
  const adminToken = ref<string | null>(null)
  const myLikes = ref<Set<string>>(new Set())
  const myChallengeLikes = ref<Set<number>>(new Set())
  const myFollows = ref<Set<string>>(new Set())
  const myCollectionFollows = ref<Set<number>>(new Set())
  const myFollowedDevs = ref<Set<string>>(new Set())

  const isLoggedIn = computed(() => userAuth.value !== null)
  const isAdmin = computed(() => adminToken.value !== null)

  function bearerHeaders(): Record<string, string> {
    return userAuth.value
      ? { Authorization: 'Bearer ' + userAuth.value.token }
      : {}
  }

  function adminHeaders(): Record<string, string> {
    return adminToken.value ? { 'X-Admin-Token': adminToken.value } : {}
  }

  function setUserAuth(username: string, token: string) {
    userAuth.value = { username, token }
    setCookie('krd_user', JSON.stringify({ username, token }), 30)
  }

  function clearUserAuth() {
    if (userAuth.value) {
      fetch('/plugins/logout', {
        method: 'POST',
        headers: bearerHeaders(),
      }).catch(() => {})
    }
    resetUserSession()
    clearAdminToken()
  }

  function resetUserSession() {
    userAuth.value = null
    myLikes.value = new Set()
    myChallengeLikes.value = new Set()
    myFollows.value = new Set()
    myCollectionFollows.value = new Set()
    myFollowedDevs.value = new Set()
    deleteCookie('krd_user')
  }

  function setAdminToken(token: string) {
    adminToken.value = token
    setCookie('krd_admin', token, 30)
  }

  function clearAdminToken() {
    adminToken.value = null
    deleteCookie('krd_admin')
  }

  function readSavedUser(): UserAuth | null {
    try {
      const saved = JSON.parse(getCookie('krd_user') ?? 'null')
      return typeof saved?.username === 'string' && typeof saved?.token === 'string' ? saved : null
    } catch {
      return null
    }
  }

  function isCurrentToken(token: string) {
    return (userAuth.value?.token ?? readSavedUser()?.token) === token
  }

  function checkReactionResponses(token: string, responses: Response[]) {
    if (!isCurrentToken(token)) return false
    if (responses.some(response => response.status === 401)) {
      resetUserSession()
      return false
    }
    return responses.every(response => response.ok)
  }

  async function loadUserReactionState(token: string): Promise<boolean> {
    const headers = { Authorization: 'Bearer ' + token }
    try {
      const responses = await Promise.all([
        fetch('/plugins/my_likes', { headers }),
        fetch('/plugins/my_follows', { headers }),
      ])
      if (!checkReactionResponses(token, responses)) return false
      const [likes, follows] = await Promise.all(responses.map(response => response.json()))
      if (!isCurrentToken(token)) return false
      myLikes.value = new Set(likes)
      myFollows.value = new Set(follows)
      return true
    } catch {
      return false
    }
  }

  async function loadDevReactionState(token: string): Promise<boolean> {
    const loadReactions = loadUserReactionState(token)
    try {
      const response = await fetch('/developers/my_follows', {
        headers: { Authorization: 'Bearer ' + token },
      })
      if (response.ok) {
        const follows = await response.json()
        if (isCurrentToken(token)) myFollowedDevs.value = new Set(follows)
      }
    } catch { /* Plugin reactions can still load independently. */ }
    return loadReactions
  }

  async function loadChallengeLikes(token: string): Promise<boolean> {
    try {
      const response = await fetch('/challenges/my_likes', {
        headers: { Authorization: 'Bearer ' + token },
      })
      if (!checkReactionResponses(token, [response])) return false
      const likes = await response.json()
      if (!isCurrentToken(token)) return false
      myChallengeLikes.value = new Set(likes)
      return true
    } catch {
      return false
    }
  }

  async function restoreSession(type: 'plugins' | 'challenges' | 'developer' = 'plugins') {
    const savedAdmin = getCookie('krd_admin')
    if (savedAdmin) adminToken.value = savedAdmin

    const savedUser = readSavedUser()
    if (!savedUser) return
    const load = {
      plugins: loadUserReactionState,
      challenges: loadChallengeLikes,
      developer: loadDevReactionState,
    }[type]
    if (await load(savedUser.token) && isCurrentToken(savedUser.token) && !userAuth.value) {
      userAuth.value = savedUser
    }
  }

  return {
    userAuth,
    adminToken,
    myLikes,
    myChallengeLikes,
    myFollows,
    myCollectionFollows,
    myFollowedDevs,
    isLoggedIn,
    isAdmin,
    bearerHeaders,
    adminHeaders,
    setUserAuth,
    clearUserAuth,
    setAdminToken,
    clearAdminToken,
    loadUserReactionState,
    loadDevReactionState,
    loadChallengeLikes,
    restoreSession,
  }
})
