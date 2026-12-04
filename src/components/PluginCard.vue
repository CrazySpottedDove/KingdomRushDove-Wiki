<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import PluginCover from './PluginCover.vue'
import { t } from '../i18n'
import { dateOnly, formatBytes } from '../utils/format'
import { getCategory, pluginPackages, pluginSortPackage, type Plugin, type PluginSortPlatform } from '../utils/plugins'

const props = defineProps<{
  item: Pick<Plugin, 'entry' | 'name' | 'by' | 'category' | 'version' | 'published_at' | 'desc' | 'has_cover' | 'package_sizes'>
    & Partial<Pick<Plugin, 'branch' | 'release_version'>>
  detailTo?: RouteLocationRaw
  kind?: 'pack'
  revision?: number
  selected?: boolean
  deprecated?: boolean
  sortPlatform?: PluginSortPlatform
}>()
defineEmits<{ open: [] }>()
const category = computed(() => getCategory(props.item.category || 'other'))
const date = computed(() => dateOnly(props.item.published_at))
const packages = computed(() => {
  const available = pluginPackages(props.item.package_sizes)
  const platformPackages = available.filter(pack => pack.platform !== 'full')
  return platformPackages.length ? platformPackages : available
})
const sortPackage = computed(() => props.sortPlatform && pluginSortPackage(props.item.package_sizes, props.sortPlatform))
const sizePreview = computed(() => {
  if (props.sortPlatform) return sortPackage.value ? formatBytes(sortPackage.value.bytes) : ''
  if (!packages.value.length) return ''
  const bytes = packages.value.map(pack => pack.bytes)
  const smallest = formatBytes(Math.min(...bytes))
  const largest = formatBytes(Math.max(...bytes))
  if (smallest === largest) return smallest
  const [minValue, minUnit] = smallest.split(' ')
  const [maxValue, maxUnit] = largest.split(' ')
  return minUnit === maxUnit ? `${minValue}-${maxValue}${maxUnit}` : `${smallest} – ${largest}`
})
const sizeBreakdown = computed(() => packages.value.map(({ label, bytes }) => `${label} ${formatBytes(bytes)}`).join('\n'))
</script>

<template>
  <article class="plugin-card plugin-card-link" :title="sizeBreakdown || undefined"
    :class="{ 'plugin-card-deprecated': deprecated, 'plugin-card-selected': selected }">
    <div v-if="$slots.management" class="card-management"><slot name="management" /></div>
    <PluginCover :plugin="item" :kind="kind" :revision="revision" />
    <div class="card-body">
      <div class="card-summary">
        <div class="card-summary-row">
          <div class="card-heading">
            <h3 class="card-title" :title="item.name">
              <RouterLink v-if="detailTo" class="card-detail-link" :to="detailTo">{{ item.name }}</RouterLink>
              <button v-else type="button" class="card-detail-link" @click="$emit('open')">{{ item.name }}</button>
            </h3>
            <span class="card-version" :title="item.version">v{{ item.version }}</span>
          </div>
          <span v-if="sizePreview" class="card-package-size" :aria-label="t('store.field.package_size') + ' ' + sizePreview"
            :title="sortPackage?.label">
            {{ sizePreview }}
          </span>
        </div>
        <div class="card-summary-row">
          <div class="card-meta">
            <RouterLink :to="{ name: 'developer', params: { username: item.by } }" class="card-author-profile" :title="item.by">
              <span class="author-avatar-link">
                <img :src="'/api/users/' + encodeURIComponent(item.by) + '/avatar'" alt="" loading="lazy"
                  @error="($event.target as HTMLImageElement).hidden = true" />
              </span>
              <span class="card-author-name">{{ item.by }}</span>
            </RouterLink>
            <span v-if="item.branch" :class="['card-branch', 'card-branch-' + item.branch]">{{ item.branch }}</span>
            <span :class="['card-category', 'cat-' + category.slug]" :title="category.name">{{ category.icon }} {{ category.name }}</span>
            <slot name="metadata" />
          </div>
          <time v-if="date" class="card-date" :datetime="date"
            :title="t(kind === 'pack' ? 'dev.field.published' : 'store.field.updated')">{{ date }}</time>
        </div>
        <span v-if="item.branch === 'dev' && item.release_version" class="card-release-version">
          {{ t('store.field.release_version') }} {{ item.release_version }}
        </span>
      </div>
      <div v-if="deprecated" class="card-deprecated-badge">⛔ {{ t('store.deprecated.label') }}</div>
      <p class="card-desc">{{ item.desc || (kind === 'pack' ? t('store.no_desc') : '') }}</p>
    </div>
    <div class="card-footer"><slot name="actions" /></div>
  </article>
</template>
