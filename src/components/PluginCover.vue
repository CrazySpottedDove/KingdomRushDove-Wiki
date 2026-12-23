<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getCategory, type Plugin } from '../utils/plugins'

const props = defineProps<{
  plugin: Pick<Plugin, 'entry' | 'has_cover' | 'category'>
  full?: boolean
  revision?: number
  kind?: 'pack'
  hideOnError?: boolean
}>()
const src = computed(() => {
  const route = props.kind === 'pack' ? 'packs' : 'plugins'
  const size = props.full ? 'full' : 'thumb'
  const version = props.full ? (props.kind === 'pack' ? '' : '&v=2') : '&v=3'
  const revision = props.revision ? '&t=' + props.revision : ''
  return `/${route}/${encodeURIComponent(props.plugin.entry)}/cover?size=${size}${version}${revision}`
})
const failed = ref(false)
watch([src, () => props.plugin.has_cover], () => { failed.value = false })
</script>

<template>
  <div v-if="!failed || !hideOnError" class="card-cover" :class="{ 'card-cover-placeholder': !(plugin.has_cover || revision) || failed }">
    <img v-if="(plugin.has_cover || revision) && !failed"
      :src="src"
      alt="" :loading="full ? 'eager' : 'lazy'" @error="failed = true" />
    <span v-else class="cover-icon" aria-hidden="true">{{ kind === 'pack' ? '📦' : getCategory(plugin.category).icon }}</span>
  </div>
</template>
