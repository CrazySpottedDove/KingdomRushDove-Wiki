<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useMessagesStore } from '../stores/messages'
import { useI18n, type Locale } from '../i18n'

const links = [
  ['/_assets', '🎨', 'nav.assets'],
  ['/history', '📋', 'nav.history'],
  ['/plugins', '🧩', 'nav.plugins'],
  ['/challenges', '🏁', 'nav.challenges'],
  ['/wiki', '📖', 'nav.wiki'],
  ['/admin/traffic', '📊', 'nav.traffic'],
  ['/admin/logs', '🗒', 'nav.logs'],
] as const

const visitCount = ref('—')
const menuOpen = ref(false)
const menuButton = ref<HTMLButtonElement | null>(null)
const auth = useAuthStore()
const inbox = useMessagesStore()
const route = useRoute()
const { t, locale, setLocale, locales } = useI18n()
const profileLabel = computed(() => inbox.unread
  ? t('store.my_profile') + ' · ' + t('store.notif.unread', { count: inbox.unread })
  : t('store.my_profile'))
const palettes = ['classic', 'pine', 'ember', 'ocean', 'amber', 'lavender', 'sunset', 'matcha', 'mono', 'light', 'sakura'] as const
const palette = ref<(typeof palettes)[number]>('classic')
const paletteStorageKey = 'krdove_palette'

function applyPalette(value: string | null) {
  palette.value = palettes.find(item => item === value) ?? 'classic'
  document.documentElement.dataset.palette = palette.value
}

try {
  applyPalette(localStorage.getItem(paletteStorageKey))
} catch { /* The default palette also works without localStorage. */ }

function onPaletteChange(event: Event) {
  applyPalette((event.target as HTMLSelectElement).value)
  try {
    localStorage.setItem(paletteStorageKey, palette.value)
  } catch { /* Keep the selection for the current page. */ }
}

function onLocaleChange(e: Event) {
  setLocale((e.target as HTMLSelectElement).value as Locale)
}

function closeMenuWithKeyboard() {
  if (!menuOpen.value) return
  menuOpen.value = false
  menuButton.value?.focus()
}

watch(() => route.fullPath, () => { menuOpen.value = false })

onMounted(async () => {
  try {
    const res = await fetch('/api/visits')
    if (!res.ok) return
    const data = await res.json()
    if (data.site_total !== undefined) visitCount.value = data.site_total
  } catch { /* Visit count is supplementary. */ }
})
</script>

<template>
  <div class="site-header">
    <nav class="site-nav" :aria-label="t('nav.menu')" @keydown.esc="closeMenuWithKeyboard">
      <div class="site-nav-inner">
        <router-link class="site-nav-brand" to="/" @click="menuOpen = false">🏰 KRDove</router-link>
        <button ref="menuButton" type="button" class="menu-button" aria-controls="site-nav-links" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
          {{ t('nav.menu') }} <span aria-hidden="true">{{ menuOpen ? '▴' : '▾' }}</span>
        </button>
        <div id="site-nav-links" class="site-nav-links" :class="{ 'menu-open': menuOpen }">
          <router-link
            v-for="[path, icon, label] in links"
            :key="path"
            :to="path"
            :class="{ current: route.path === path || route.path.startsWith(path + '/') }"
            @click="menuOpen = false"
          >
            <span aria-hidden="true">{{ icon }}</span> {{ t(label) }}
          </router-link>
          <div class="nav-preferences">
            <select :value="locale" :aria-label="t('nav.language')" @change="onLocaleChange">
              <option v-for="l in locales" :key="l.value" :value="l.value">{{ l.label }}</option>
            </select>
            <select :value="palette" :aria-label="t('nav.palette')" :title="t('nav.palette')" @change="onPaletteChange">
              <option v-for="item in palettes" :key="item" :value="item">{{ t(`nav.palette.${item}`) }}</option>
            </select>
          </div>
          <span class="visit-count">{{ t('nav.visits', { count: visitCount }) }}</span>
        </div>
        <div class="account-tools">
          <RouterLink v-if="auth.userAuth" class="account-link"
            :to="{ name: 'developer', params: { username: auth.userAuth.username } }"
            :title="profileLabel" :aria-label="profileLabel">
            <span class="account-avatar">
              <span aria-hidden="true">👤</span>
              <img :key="auth.userAuth.username" :src="'/api/users/' + encodeURIComponent(auth.userAuth.username) + '/avatar'" alt=""
                @error="($event.target as HTMLImageElement).hidden = true" />
            </span>
            <span v-if="inbox.unread" class="account-unread" aria-hidden="true"></span>
          </RouterLink>
          <button v-else-if="!auth.restoring" type="button" class="btn" @click="auth.loginOpen = true">{{ t('store.user.login') }}</button>
        </div>
      </div>
    </nav>
  </div>
</template>

<style scoped>
.account-tools { display: flex; align-items: center; gap: 8px; min-width: 0; margin-inline-start: auto; }
.account-tools > :not(.account-link) { flex-shrink: 0; }
.account-link { position: relative; display: grid; place-items: center; width: 40px; min-height: 40px; flex-shrink: 0; }
.account-avatar { position: relative; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; overflow: hidden; background: var(--bg); }
.account-avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; background: var(--bg); }
.account-unread { position: absolute; inset-block-start: 4px; inset-inline-end: 4px; width: 10px; height: 10px; border: 2px solid var(--surface-solid); border-radius: 50%; background: var(--danger); }
.site-header {
  position: sticky;
  top: 0;
  z-index: 50;
  margin-inline: -16px;
  padding-inline: 16px;
  background: var(--surface);
}
.site-nav { border-bottom: 1px solid var(--border); }
.site-nav-inner {
  display: flex;
  align-items: center;
  gap: 8px;
  position: relative;
  min-height: 54px;
}
.site-nav-brand { color: var(--text-strong); font-size: .95rem; font-weight: 700; white-space: nowrap; padding-right: 8px; }
.site-nav-brand:hover { color: var(--accent); text-decoration: none; }
.site-nav-links, .nav-preferences { display: flex; align-items: center; gap: 4px; }
.site-nav-links { flex: 1; }
.site-nav-links a { color: var(--text); padding: 7px 8px; border-radius: 6px; font-size: .85rem; white-space: nowrap; }
.site-nav-links a:hover, .site-nav-links a.current { background: var(--bg); color: var(--accent); text-decoration: none; }
.nav-preferences { margin-inline: auto 4px; }
.nav-preferences select, .menu-button {
  min-height: 40px;
  padding: 4px 7px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: .85rem;
  cursor: pointer;
}
.nav-preferences select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.menu-button { display: none; }
.visit-count { color: var(--text-dim); white-space: nowrap; font-size: .78rem; }

@media (max-width: 1380px) {
  .visit-count { display: none; }
}
@media (1120px < width <= 1240px) {
  .site-nav-links { gap: 3px; }
  .site-nav-links a { padding-inline: 5px; }
}
@media (max-width: 1120px) {
  .menu-button { display: inline-block; }
  .site-nav-links {
    display: none;
    position: absolute;
    inset: calc(100% + 1px) 0 auto 0;
    padding: 8px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 0 0 10px 10px;
    box-shadow: 0 12px 24px var(--shadow-color);
    max-height: calc(100dvh - 66px);
    overflow: auto;
    padding-inline-end: max(8px, var(--scrollbar-overlay-inset));
  }
  .site-nav-links.menu-open { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .nav-preferences { grid-column: 1 / -1; justify-content: flex-end; margin: 4px 0 0; padding-top: 8px; border-top: 1px solid var(--border); }
  .nav-preferences select { min-width: 0; }
  .site-nav-links a { min-height: 40px; white-space: normal; overflow-wrap: anywhere; }
}
@media (max-width: 768px) {
  .site-header { margin-inline: -8px; padding-inline: 8px; }
}
@media (max-width: 420px) {
  .site-nav-inner { gap: 4px; }
  .site-nav-brand { padding-right: 0; }
  .account-tools { gap: 4px; }
  .nav-preferences select, .menu-button { padding-inline: 4px; font-size: .8rem; }
}
</style>
