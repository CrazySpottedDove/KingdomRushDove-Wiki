<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { formatActivityCount, formatExactCount } from '../utils/plugins'

const props = withDefaults(defineProps<{
  icon: string
  label: string
  count?: number
  tooltip?: string
  href?: string
  to?: RouteLocationRaw
}>(), { count: 0 })

const visibleCount = computed(() => formatActivityCount(props.count))
const exactCount = computed(() => formatExactCount(props.count))
</script>

<template>
  <component :is="to ? RouterLink : href ? 'a' : 'button'" class="card-action"
    v-bind="to ? { to } : href ? { href } : { type: 'button' }"
    :aria-label="`${label} (${exactCount})`" :title="`${tooltip ?? label} (${exactCount})`">
    <span aria-hidden="true">{{ icon }} {{ visibleCount }}</span>
    <span>{{ label }}</span>
  </component>
</template>
