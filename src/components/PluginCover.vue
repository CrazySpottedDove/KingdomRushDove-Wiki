<script setup lang="ts">
import { ref, watch } from 'vue'
import { getCategory, type Plugin } from '../utils/plugins'

const props = defineProps<{ plugin: Plugin; full?: boolean; revision?: number }>()
const failed = ref(false)
watch(() => [props.plugin.entry, props.plugin.has_cover, props.revision], () => { failed.value = false })
</script>

<template>
  <div class="card-cover" :class="{ 'card-cover-placeholder': !(plugin.has_cover || revision) || failed }">
    <img v-if="(plugin.has_cover || revision) && !failed"
      :src="'/plugins/' + encodeURIComponent(plugin.entry) + '/cover?size=' + (full ? 'full' : 'thumb') + '&v=2' + (revision ? '&t=' + revision : '')"
      alt="" :loading="full ? 'eager' : 'lazy'" @error="failed = true" />
    <span v-else class="cover-icon" aria-hidden="true">{{ getCategory(plugin.category).icon }}</span>
  </div>
</template>
