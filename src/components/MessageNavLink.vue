<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useMessagesStore } from '../stores/messages'
import { t } from '../i18n'

const auth = useAuthStore()
const inbox = useMessagesStore()
const route = useRoute()
const announcement = ref('')
let dismissTimer: ReturnType<typeof setTimeout> | undefined
let interval: ReturnType<typeof setInterval> | undefined

watch(() => inbox.unread, (count, previous) => {
  if (count > previous && route.name !== 'messages') {
    announcement.value = t('store.notif.new', { count: count - previous })
    clearTimeout(dismissTimer)
    dismissTimer = setTimeout(() => { announcement.value = '' }, 7000)
  }
})
watch([() => route.name, () => auth.userAuth?.token], () => {
  if (route.name === 'messages' || !auth.isLoggedIn) announcement.value = ''
})
onMounted(() => {
  interval = setInterval(inbox.refresh, 30000)
  document.addEventListener('visibilitychange', inbox.refresh)
  window.addEventListener('focus', inbox.refresh)
})
onUnmounted(() => {
  clearInterval(interval)
  clearTimeout(dismissTimer)
  document.removeEventListener('visibilitychange', inbox.refresh)
  window.removeEventListener('focus', inbox.refresh)
})
</script>

<template>
  <RouterLink v-if="auth.isLoggedIn" :to="{ name: 'messages' }" class="messages-button"
    :aria-label="inbox.unread ? t('store.notif.unread', { count: inbox.unread }) : t('store.tab.notifications')"
    :title="inbox.unread ? t('store.notif.unread', { count: inbox.unread }) : t('store.tab.notifications')">
    <span aria-hidden="true">🔔</span>
    <span v-if="inbox.unread" class="unread-count" aria-hidden="true">{{ inbox.unread > 99 ? '99+' : inbox.unread }}</span>
  </RouterLink>
  <div class="notification-announcement" :class="{ visible: announcement }" role="status">{{ announcement }}</div>
</template>

<style scoped>
.messages-button { display: inline-flex; align-items: center; gap: 4px; justify-content: center; min-width: 40px; min-height: 40px; background: transparent; border: 1px solid var(--border); border-radius: 8px; color: var(--text); cursor: pointer; padding: 0 6px; }
.messages-button:hover, .messages-button.router-link-active { border-color: var(--accent); text-decoration: none; }
.unread-count { border-radius: 999px; background: var(--accent); color: var(--on-accent); font-size: .75rem; font-weight: 700; padding: 0 5px; }
.notification-announcement { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.notification-announcement.visible { position: fixed; z-index: 60; bottom: 16px; right: 16px; width: auto; height: auto; max-width: calc(100% - 32px); clip-path: none; background: var(--surface); border: 1px solid var(--accent); border-radius: 8px; padding: 8px 12px; pointer-events: none; }
</style>
