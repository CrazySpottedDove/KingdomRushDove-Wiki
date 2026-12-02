<script setup lang="ts">
import { onMounted } from 'vue'
import LoginDialog from './components/LoginDialog.vue'
import MessageAnnouncement from './components/MessageAnnouncement.vue'
import { useAuthStore } from './stores/auth'
import SiteNav from './components/SiteNav.vue'
const auth = useAuthStore()
onMounted(() => auth.restoreSession())
</script>

<template>
  <SiteNav />
  <router-view />
  <LoginDialog :open="auth.loginOpen" @close="auth.loginOpen = false" />
  <MessageAnnouncement />
</template>
