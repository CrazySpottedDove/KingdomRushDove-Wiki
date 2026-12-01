<script setup lang="ts">
import { ref, useId } from 'vue'

defineProps<{ label: string; summary?: string }>()

const id = useId()
const open = ref(false)
const toggle = ref<HTMLButtonElement>()

function close() {
  if (!open.value) return
  open.value = false
  toggle.value?.focus()
}

defineExpose({ close })
</script>

<template>
  <aside class="sidebar-panel" @keydown.esc="close">
    <button ref="toggle" type="button" class="btn sidebar-toggle"
      :aria-controls="id" :aria-expanded="open" @click="open = !open">
      {{ label }}
      <span v-if="summary" class="sidebar-summary">{{ summary }}</span>
      <span class="sidebar-chevron" aria-hidden="true">{{ open ? '▴' : '▾' }}</span>
    </button>
    <div :id="id" class="sidebar-content" :class="{ open }">
      <slot />
    </div>
  </aside>
</template>

<style scoped>
.sidebar-panel { min-width: 0; min-height: 0; }
.sidebar-content {
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  padding: 4px 10px 10px 2px;
  padding-inline-end: max(10px, var(--scrollbar-overlay-inset));
  border-inline-end: 1px solid var(--border);
}
.sidebar-toggle { display: none; }
.sidebar-summary { margin-inline-start: auto; color: var(--text-dim); font-size: .8rem; }
.sidebar-chevron { margin-inline-start: auto; }
.sidebar-summary + .sidebar-chevron { margin-inline-start: 0; }

@media (max-width: 760px) {
  .sidebar-panel { position: relative; z-index: 10; padding-bottom: 6px; }
  .sidebar-toggle { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 36px; padding-block: 5px; }
  .sidebar-content { display: none; }
  .sidebar-content.open {
    display: block;
    position: absolute;
    inset: calc(100% - 3px) 0 auto;
    height: auto;
    max-height: 43dvh;
    padding: 8px;
    padding-inline-end: max(8px, var(--scrollbar-overlay-inset));
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    box-shadow: 0 10px 24px var(--shadow-color);
  }
}
</style>
