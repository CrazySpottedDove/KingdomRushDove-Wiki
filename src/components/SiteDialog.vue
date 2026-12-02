<script setup lang="ts">
import { onBeforeUnmount, ref, useId, watchPostEffect } from 'vue'
import { t } from '../i18n'

const props = defineProps<{ open: boolean; title: string; size?: 'wide' | 'large' }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const titleId = useId()

watchPostEffect(() => {
  const element = dialog.value
  if (!element) return
  if (props.open && !element.open) element.showModal()
  if (!props.open && element.open) element.close()
})
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" :class="size" :aria-labelledby="titleId" @keydown.esc.stop @cancel.prevent="emit('close')" @click.self="emit('close')">
    <div v-if="open" class="dialog-content">
      <div class="dialog-heading">
        <h2 :id="titleId">{{ title }}</h2>
        <button type="button" class="dialog-close" :aria-label="t('common.close')" @click="emit('close')">×</button>
      </div>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  margin: auto;
  width: min(100% - 24px, var(--dialog-width, 460px));
  max-height: calc(100dvh - 32px);
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
  overflow: auto;
  box-shadow: 0 12px 40px var(--shadow-color);
}
dialog.wide { --dialog-width: 760px; }
dialog.large { --dialog-width: 860px; }
dialog::backdrop { background: var(--overlay); }
.dialog-content { padding: clamp(14px, 4vw, 24px); padding-inline-end: clamp(max(14px, var(--scrollbar-overlay-inset)), 4vw, 24px); }
.dialog-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; flex-shrink: 0; }
.dialog-heading h2 { font-size: 1.2rem; }
.dialog-close { width: 36px; min-height: 36px; border: 0; background: transparent; color: var(--text); font-size: 1.5rem; cursor: pointer; }
.dialog-close:hover { color: var(--accent); }
</style>
