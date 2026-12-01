<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { t } from '../i18n'

export interface WikiEntry {
  name: string
  title: string
  path: string
  is_dir: boolean
  children: WikiEntry[]
}

const props = defineProps<{ entry: WikiEntry; expanded: Set<string> }>()

const emit = defineEmits<{ toggle: [path: string]; navigate: [] }>()
const route = useRoute()
const currentBranch = computed(() => route.path === props.entry.path || route.path.startsWith(props.entry.path + '/'))
</script>

<template>
  <div v-if="entry.is_dir">
    <button type="button" class="btn sidebar-option sidebar-option-flat sidebar-section"
      :class="{ active: currentBranch && !expanded.has(entry.path), 'sidebar-ancestor': currentBranch }"
      :aria-expanded="expanded.has(entry.path)" @click="emit('toggle', entry.path)">
      <span>📁 {{ entry.title || entry.name }}</span>
      <span class="tree-chevron" aria-hidden="true">{{ expanded.has(entry.path) ? '▴' : '▾' }}</span>
    </button>
    <div v-if="expanded.has(entry.path)" class="sidebar-group sidebar-children">
      <router-link :to="entry.path" class="btn sidebar-option sidebar-option-flat" @click="emit('navigate')">
        📖 {{ t('wiki.overview') }}
      </router-link>
      <SidebarNode v-for="child in entry.children" :key="child.path" :entry="child" :expanded="expanded"
        @toggle="emit('toggle', $event)" @navigate="emit('navigate')" />
    </div>
  </div>
  <router-link v-else :to="entry.path" class="btn sidebar-option sidebar-option-flat" @click="emit('navigate')">
    📄 {{ entry.title || entry.name }}
  </router-link>
</template>

<style scoped>
.sidebar-section { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.sidebar-ancestor { color: var(--accent); }
.tree-chevron { color: var(--text-dim); }
.sidebar-children { margin: 3px 0 3px 8px; padding-inline-start: 6px; border-inline-start: 1px solid var(--border); }
</style>
