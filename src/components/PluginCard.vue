<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import PluginCover from './PluginCover.vue'
import { t } from '../i18n'
import { dateOnly } from '../utils/format'
import { getCategory, type Plugin } from '../utils/plugins'

const props = defineProps<{
  item: Pick<Plugin, 'entry' | 'name' | 'by' | 'category' | 'version' | 'published_at' | 'desc' | 'has_cover'>
  detailTo?: RouteLocationRaw
  kind?: 'pack'
  revision?: number
  selected?: boolean
  deprecated?: boolean
}>()
defineEmits<{ open: [] }>()
const category = computed(() => getCategory(props.item.category || 'other'))
const date = computed(() => dateOnly(props.item.published_at))
</script>

<template>
  <article class="plugin-card plugin-card-link"
    :class="{ 'plugin-card-deprecated': deprecated, 'plugin-card-selected': selected }">
    <div v-if="$slots.management" class="card-management"><slot name="management" /></div>
    <PluginCover :plugin="item" :kind="kind" :revision="revision" />
    <div class="card-body">
      <div class="card-meta-row">
        <span :class="['card-category', 'cat-' + category.slug]">{{ category.icon }} {{ category.name }}</span>
        <time class="card-date" :datetime="date || undefined" :title="t('dev.field.published')">{{ date || '—' }}</time>
      </div>
      <h3 class="card-title" :title="item.name">
        <RouterLink v-if="detailTo" class="card-detail-link" :to="detailTo">{{ item.name }}</RouterLink>
        <button v-else type="button" class="card-detail-link" @click="$emit('open')">{{ item.name }}</button>
      </h3>
      <div v-if="deprecated" class="card-deprecated-badge">⛔ {{ t('store.deprecated.label') }}</div>
      <div class="card-author">
        <RouterLink :to="{ name: 'developer', params: { username: item.by } }" class="card-author-profile">
          <span class="author-avatar-link">
            <img :src="'/api/users/' + encodeURIComponent(item.by) + '/avatar'" alt="" loading="lazy"
              @error="($event.target as HTMLImageElement).hidden = true" />
          </span>
          {{ item.by }}
        </RouterLink>
        <span class="card-version">v{{ item.version }}</span>
        <slot name="metadata" />
      </div>
      <p class="card-desc">{{ item.desc || (kind === 'pack' ? t('store.no_desc') : '') }}</p>
    </div>
    <div class="card-footer"><slot name="actions" /></div>
  </article>
</template>
