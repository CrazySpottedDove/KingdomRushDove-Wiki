<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useMessagesStore } from '../stores/messages'
import { t } from '../i18n'

const auth = useAuthStore()
const inbox = useMessagesStore()
const route = useRoute()
const viewingMessages = computed(() => route.name === 'messages' ||
  (route.name === 'developer' && route.query.section === 'messages' && route.params.username === auth.userAuth?.username))
const announcement = ref('')
let dismissTimer: ReturnType<typeof setTimeout> | undefined
let interval: ReturnType<typeof setInterval> | undefined

watch(() => inbox.unread, (count, previous) => {
  if (count > previous && !viewingMessages.value) {
    announcement.value = t('store.notif.new', { count: count - previous })
    clearTimeout(dismissTimer)
    dismissTimer = setTimeout(() => { announcement.value = '' }, 7000)
  }
})
watch([viewingMessages, () => auth.userAuth?.token], () => {
  if (viewingMessages.value || !auth.isLoggedIn) announcement.value = ''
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
  <Teleport to="body">
    <div class="notification-announcement" :class="{ visible: announcement }" role="status">{{ announcement }}</div>
  </Teleport>
</template>

<style scoped>
.notification-announcement { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.notification-announcement.visible { position: fixed; z-index: 60; bottom: 16px; right: 16px; width: auto; height: auto; max-width: calc(100% - 32px); clip-path: none; background: var(--surface); border: 1px solid var(--accent); border-radius: 8px; padding: 8px 12px; pointer-events: none; }
</style>
