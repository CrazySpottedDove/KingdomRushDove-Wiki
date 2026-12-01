<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import SidebarPanel from './SidebarPanel.vue'
import SidebarNode from './SidebarNode.vue'
import type { WikiEntry } from './SidebarNode.vue'
import { t, useI18n } from '../i18n'

const route = useRoute()
const { locale } = useI18n()
const entries = ref<WikiEntry[]>([])
const expanded = ref<Set<string>>(new Set())

const panel = ref<InstanceType<typeof SidebarPanel>>()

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
  panel.value?.close()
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
  <SidebarPanel ref="panel" class="wiki-sidebar" :label="t('wiki.contents')">
    <nav class="sidebar-group" :aria-label="t('wiki.contents')">
      <router-link to="/wiki" class="btn sidebar-option sidebar-option-flat" @click="closeMenu">
        🏠 {{ t('wiki.home') }}
      </router-link>
      <SidebarNode
        v-for="e in entries"
        :key="e.path"
        :entry="e"
        :expanded="expanded"
        @toggle="toggle"
        @navigate="closeMenu"
      />
    </nav>
  </SidebarPanel>
</template>

<style scoped>
.wiki-sidebar { flex: 0 0 var(--sidebar-width); }

@media (max-width: 760px) {
  .wiki-sidebar { flex: none; }
}
</style>
