<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { t } from '../i18n'

const route = useRoute()
const catalog = computed(() => route.name === 'plugins')
const current = computed(() => catalog.value
  ? (route.query.view === 'packs' ? 'packs' : 'plugins')
  : route.name === 'authorRank' ? 'authors' : 'rank')

const tabs = [
  { key: 'plugins', icon: '🧩', name: 'plugins' },
  { key: 'packs', icon: '📦', name: 'plugins' },
  { key: 'authors', icon: '👤', name: 'authorRank' },
  { key: 'rank', icon: '📈', name: 'pluginRank' },
] as const

function target(tab: typeof tabs[number]) {
  if (tab.key === current.value) return route.fullPath
  if (tab.name === 'plugins') {
    return { name: tab.name, query: { ...(catalog.value ? route.query : {}), view: tab.key === 'packs' ? 'packs' : undefined } }
  }
  return { name: tab.name, query: { category: route.query.category } }
}
</script>

<template>
  <div class="page-wrap plugin-store">
    <div class="store-header">
      <h1><RouterLink to="/plugins">{{ t('store.title.plugins') }}</RouterLink></h1>
      <nav class="view-switch" id="storeViewSwitch" :aria-label="t('nav.plugins')">
        <RouterLink v-for="tab in tabs" :key="tab.key" :to="target(tab)" custom v-slot="{ href, navigate }">
          <a :href="href" class="view-switch-btn" :aria-current="tab.key === current ? 'page' : undefined" @click="navigate">
            <span aria-hidden="true">{{ tab.icon }}</span> {{ t(`store.tab.${tab.key}`) }}
          </a>
        </RouterLink>
      </nav>
      <div v-if="$slots.actions" class="store-actions"><slot name="actions" /></div>
    </div>
    <slot />
  </div>
</template>

<style scoped>
:global(body:has(#app > .plugin-store)) { padding-bottom: 0; overflow: hidden; }
:global(#app:has(> .plugin-store)) { height: 100dvh; display: grid; grid-template-rows: auto minmax(0, 1fr); }
.page-wrap.plugin-store { width: 100%; max-width: none; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.store-header, .store-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.store-header { margin: 10px 0; }
h1 { margin: 0; font-size: clamp(1.25rem, 3vw, 1.6rem); margin-inline-end: 10px; }
h1 a { color: var(--text-strong); }
.store-actions { margin-inline-start: auto; }
@media (max-width: 760px) {
  .store-header { margin: 6px 0; gap: 6px; }
  .view-switch { order: 1; display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); width: 100%; }
  .view-switch-btn { padding-inline: 0; text-align: center; }
  .store-actions :deep(.btn) { padding: 5px 8px; }
}
@media (max-width: 500px) {
  .view-switch-btn span { display: none; }
  .view-switch-btn { font-size: .8rem; }
}
</style>
