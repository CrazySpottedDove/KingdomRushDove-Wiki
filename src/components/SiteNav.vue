<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import NotificationCenter from './NotificationCenter.vue'
import { useAuthStore } from '../stores/auth'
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
const route = useRoute()
const { t, locale, setLocale, locales } = useI18n()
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
  void auth.restoreSession()
  try {
    const res = await fetch('/api/visits')
    if (!res.ok) return
    const data = await res.json()
    if (data.site_total !== undefined) visitCount.value = data.site_total
  } catch { /* Visit count is supplementary. */ }
})
</script>

<template>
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
      </div>
      <div class="nav-tools">
        <NotificationCenter />
        <select :value="locale" :aria-label="t('nav.language')" @change="onLocaleChange">
          <option v-for="l in locales" :key="l.value" :value="l.value">{{ l.label }}</option>
        </select>
        <select :value="palette" :aria-label="t('nav.palette')" :title="t('nav.palette')" @change="onPaletteChange">
          <option v-for="item in palettes" :key="item" :value="item">{{ t(`nav.palette.${item}`) }}</option>
        </select>
        <span class="visit-count">{{ t('nav.visits', { count: visitCount }) }}</span>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.site-nav {
  position: sticky;
  top: 0;
  z-index: 50;
  margin-inline: -16px;
  padding-inline: 16px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}
.site-nav-inner {
  display: flex;
  align-items: center;
  gap: 8px;
  position: relative;
  min-height: 54px;
}
.site-nav-brand { color: var(--text-strong); font-size: .95rem; font-weight: 700; white-space: nowrap; padding-right: 8px; }
.site-nav-brand:hover { color: var(--accent); text-decoration: none; }
.site-nav-links, .nav-tools { display: flex; align-items: center; gap: 4px; }
.site-nav-links a { color: var(--text); padding: 7px 8px; border-radius: 6px; font-size: .85rem; white-space: nowrap; }
.site-nav-links a:hover, .site-nav-links a.current { background: var(--bg); color: var(--accent); text-decoration: none; }
.nav-tools { margin-inline-start: auto; gap: 8px; }
.nav-tools select, .menu-button {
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
.nav-tools select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.menu-button { display: none; }
.visit-count { color: var(--text-dim); white-space: nowrap; font-size: .78rem; }

@media (max-width: 1200px) {
  .visit-count { display: none; }
}
@media (max-width: 1050px) {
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
  .site-nav-links a { min-height: 40px; white-space: normal; overflow-wrap: anywhere; }
}
@media (max-width: 768px) {
  .site-nav { margin-inline: -8px; padding-inline: 8px; }
}
@media (max-width: 420px) {
  .site-nav-inner { flex-wrap: wrap; gap: 4px; padding-block: 6px; }
  .site-nav-brand { padding-right: 0; }
  .nav-tools { gap: 4px; }
  .nav-tools select, .menu-button { padding-inline: 4px; font-size: .8rem; }
}
</style>
