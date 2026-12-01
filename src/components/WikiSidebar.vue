<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import SidebarNode from './SidebarNode.vue'
import type { WikiEntry } from './SidebarNode.vue'
import { t, useI18n } from '../i18n'

const route = useRoute()
const { locale } = useI18n()
const entries = ref<WikiEntry[]>([])
const expanded = ref<Set<string>>(new Set())

const menuOpen = ref(false)
const menuButton = ref<HTMLButtonElement | null>(null)

function toggle(path: string) {
  if (expanded.value.has(path)) expanded.value.delete(path)
  else expanded.value.add(path)
}

function expandActive(list: WikiEntry[]) {
  for (const entry of list) {
    if (!entry.is_dir || (route.path !== entry.path && !route.path.startsWith(entry.path + '/'))) continue
    expanded.value.add(entry.path)
    expandActive(entry.children)
  }
}

function closeMenu() {
  if (!menuOpen.value) return
  menuOpen.value = false
  menuButton.value?.focus()
}

async function loadSidebar() {
  try {
    const resp = await fetch(`/api/wiki/sidebar?lang=${locale.value}`)
    if (resp.ok) {
      entries.value = await resp.json()
      expandActive(entries.value)
    }
  } catch { /* ignore */ }
}

onMounted(loadSidebar)
watch(() => route.path, () => {
  closeMenu()
  expandActive(entries.value)
})
// 切换语言后目录标题要跟着换（en 走 frontend/wiki/en 树）
watch(locale, () => {
  expanded.value.clear()
  loadSidebar()
})
</script>

<template>
  <aside class="wiki-sidebar">
    <button ref="menuButton" type="button" class="btn wiki-menu" aria-controls="wiki-nav-tree" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
      {{ t('wiki.contents') }} <span aria-hidden="true">{{ menuOpen ? '▴' : '▾' }}</span>
    </button>
    <nav id="wiki-nav-tree" :aria-label="t('wiki.contents')" :class="{ expanded: menuOpen }" @keydown.esc="closeMenu">
      <router-link to="/wiki" class="sidebar-home" :class="{ active: route.path === '/wiki' }" @click="closeMenu">
        🏠 {{ t('wiki.home') }}
      </router-link>
      <SidebarNode
        v-for="e in entries"
        :key="e.path"
        :entry="e"
        :depth="0"
        :expanded="expanded"
        @toggle="toggle"
        @navigate="closeMenu"
      />
    </nav>
  </aside>
</template>

<style scoped>
.wiki-sidebar {
  width: 200px;
  flex-shrink: 0;
  position: sticky;
  top: 62px;
}
.wiki-sidebar nav {
  max-height: calc(100dvh - 80px);
  overflow-y: auto;
  padding: 8px 0;
}
.sidebar-home {
  display: block;
  padding: 6px 12px;
  font-size: 0.88rem;
  color: var(--text);
  text-decoration: none;
  border-radius: 6px;
  margin-bottom: 4px;
  font-weight: 600;
}
.sidebar-home:hover, .sidebar-home.active { background: var(--surface); }

.wiki-menu { display: none; }

@media (max-width: 768px) {
  .wiki-sidebar { position: static; width: 100%; }
  .wiki-menu { display: inline-block; min-height: 40px; }
  .wiki-sidebar nav { display: none; }
  .wiki-sidebar nav.expanded {
    display: block;
    max-height: 40dvh;
    margin-top: 8px;
    border-block: 1px solid var(--border);
  }
}
</style>
