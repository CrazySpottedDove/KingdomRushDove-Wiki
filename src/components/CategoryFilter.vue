<script setup lang="ts">
import { t } from '../i18n'
import { CATEGORIES } from '../utils/plugins'

defineProps<{ category: string }>()
defineEmits<{ change: [string] }>()
</script>

<template>
  <div class="sidebar-group sidebar-group-columns" role="group" :aria-label="t('dev.field.category')">
    <button v-for="option in CATEGORIES" :key="option.slug" type="button" class="btn sidebar-option sidebar-option-flat"
      :aria-pressed="category === option.slug" @click="$emit('change', option.slug)">
      {{ option.icon }} {{ option.name }}
    </button>
  </div>
</template>
