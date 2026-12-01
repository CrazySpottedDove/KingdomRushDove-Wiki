<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import SiteDialog from './SiteDialog.vue'
import { useAuthStore, type UserAuth } from '../stores/auth'
import { t } from '../i18n'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; authenticated: [user: UserAuth] }>()
const auth = useAuthStore()
const mode = ref<'login' | 'register'>('login')
const username = ref('')
const password = ref('')
const usernameInput = ref<HTMLInputElement | null>(null)
const error = ref('')
const busy = ref(false)
let request: AbortController | undefined

watch(() => props.open, (open, _, onCleanup) => {
  if (!open) return
  mode.value = 'login'
  username.value = ''
  password.value = ''
  error.value = ''
  onCleanup(() => request?.abort())
})

function changeMode(next: 'login' | 'register') {
  if (next === mode.value) return
  mode.value = next
  password.value = ''
  error.value = ''
  nextTick(() => usernameInput.value?.focus())
}

async function submit() {
  if (busy.value) return
  if (!username.value.trim() || !password.value.trim()) {
    error.value = t('common.need_credentials')
    return
  }
  const controller = new AbortController()
  request = controller
  busy.value = true
  error.value = ''
  try {
    const reply = await fetch(mode.value === 'login' ? '/plugins/login' : '/plugins/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.value.trim(), password: password.value }),
      signal: controller.signal,
    })
    if (!reply.ok) {
      error.value = (await reply.text()) || t('common.load_failed')
      return
    }
    const user: UserAuth = await reply.json()
    if (controller.signal.aborted) return
    auth.setUserAuth(user.username, user.token)
    emit('close')
    emit('authenticated', user)
  } catch {
    if (!controller.signal.aborted) error.value = t('common.network_error')
  } finally {
    if (request === controller) {
      request = undefined
      busy.value = false
    }
  }
}
</script>

<template>
  <SiteDialog :open="open" :title="t('challenge.user.title')" @close="emit('close')">
    <div class="login-modes">
      <button type="button" class="btn" :class="{ 'btn-primary': mode === 'login' }" :aria-pressed="mode === 'login'" :disabled="busy" @click="changeMode('login')">{{ t('challenge.user.tab.login') }}</button>
      <button type="button" class="btn" :class="{ 'btn-primary': mode === 'register' }" :aria-pressed="mode === 'register'" :disabled="busy" @click="changeMode('register')">{{ t('challenge.user.tab.register') }}</button>
    </div>
    <form @submit.prevent="submit">
      <label>
        {{ t('common.username') }}
        <input ref="usernameInput" v-model="username" type="text" autocomplete="username" autofocus />
      </label>
      <label>
        {{ t('common.password') }}
        <input :key="mode" v-model="password" type="password" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" />
      </label>
      <p v-if="mode === 'register'" class="register-hint" v-html="t('store.user.username_hint')"></p>
      <p v-if="mode === 'register'" class="register-hint">{{ t('store.user.password_short') }}</p>
      <p v-if="error" role="alert" class="login-error">{{ error }}</p>
      <div class="login-actions">
        <button type="button" class="btn" @click="emit('close')">{{ t('common.cancel') }}</button>
        <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy ? t('common.loading') : t(mode === 'login' ? 'challenge.user.tab.login' : 'challenge.user.tab.register') }}</button>
      </div>
    </form>
  </SiteDialog>
</template>

<style scoped>
.login-modes, .login-actions { display: flex; gap: 8px; }
.login-modes { margin-bottom: 12px; }
.login-actions { justify-content: flex-end; margin-top: 14px; }
label { display: block; margin-bottom: 8px; }
.register-hint { color: var(--text-dim); font-size: .83rem; margin: 6px 0; }
.login-error { color: var(--danger); font-size: .9rem; }
</style>
