<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { t } from '../i18n'
import { useAuthStore } from '../stores/auth'
import { PLUGIN_COVER_MAX_BYTES, PLUGIN_COVER_MAX_LABEL } from '../utils/plugins'

const emit = defineEmits<{ uploaded: [entry: string, hasNewCover: boolean] }>()
const auth = useAuthStore()
const id = useId()
const zip = ref<File>()
const cover = ref<File>()
const coverTooLarge = computed(() => (cover.value?.size ?? 0) > PLUGIN_COVER_MAX_BYTES)
const coverPreview = ref('')
const dragging = ref<'zip' | 'cover'>()
const busy = ref(false)
const status = ref('')
const statusType = ref<'success' | 'error'>()

watch(cover, (file, _, onCleanup) => {
  coverPreview.value = file && !coverTooLarge.value ? URL.createObjectURL(file) : ''
  const url = coverPreview.value
  if (url) onCleanup(() => URL.revokeObjectURL(url))
})

function selectFile(kind: 'zip' | 'cover', file?: File) {
  if (!file || busy.value) return
  if (kind === 'zip') {
    if (!file.name.toLowerCase().endsWith('.zip')) return
    zip.value = file
  } else {
    if (!file.type.startsWith('image/')) return
    cover.value = file
  }
  status.value = ''
}

function dropFile(kind: 'zip' | 'cover', event: DragEvent) {
  dragging.value = undefined
  selectFile(kind, event.dataTransfer?.files[0])
}

async function upload() {
  if (busy.value || coverTooLarge.value) return
  const token = auth.userAuth?.token
  statusType.value = 'error'
  if (!token) {
    status.value = t('store.need_login')
    return
  }
  if (!zip.value) {
    status.value = t('store.select_zip')
    return
  }

  const headers = auth.bearerHeaders()
  busy.value = true
  statusType.value = undefined
  status.value = t('store.uploading')
  try {
    const resp = await fetch('/plugins/upload', { method: 'POST', headers, body: zip.value })
    if (!resp.ok) {
      statusType.value = 'error'
      if (resp.status === 401) {
        if (auth.userAuth?.token === token) auth.clearUserAuth()
        status.value = t('store.login_expired')
      } else {
        status.value = '❌ ' + await resp.text()
      }
      return
    }

    const { entry } = await resp.json()
    let coverError = ''
    let hasNewCover = false
    if (cover.value && entry) {
      status.value = t('store.uploading_cover')
      try {
        const result = await fetch(`/plugins/${encodeURIComponent(entry)}/cover`, {
          method: 'POST', headers, body: cover.value,
        })
        hasNewCover = result.ok
        if (!result.ok) coverError = await result.text() || String(result.status)
      } catch (error) {
        coverError = String(error)
      }
    }

    zip.value = undefined
    cover.value = undefined
    statusType.value = coverError ? 'error' : 'success'
    status.value = coverError
      ? t('store.upload.cover_failed', { error: coverError })
      : t('store.upload_ok')
    emit('uploaded', entry, hasNewCover)
  } catch (error) {
    statusType.value = 'error'
    status.value = t('common.network_error_detail', { error: error instanceof Error ? error.message : String(error) })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="upload-box" @submit.prevent="upload">
    <h2>{{ t('store.upload.title') }}</h2>
    <div class="upload-row">
      <div class="upload-col">
        <label :for="id + '-zip'">{{ t('store.upload.zip_label') }}</label>
        <div class="drop-zone" :class="{ 'has-file': zip, dragover: dragging === 'zip' && !busy }"
          @dragover.prevent="dragging = 'zip'" @dragleave="dragging = undefined" @drop.prevent="dropFile('zip', $event)">
          <input :id="id + '-zip'" type="file" accept=".zip" :disabled="busy"
            @change="selectFile('zip', ($event.target as HTMLInputElement).files?.[0])"
            @click="($event.target as HTMLInputElement).value = ''" />
          <div class="drop-zone-icon" aria-hidden="true">📦</div>
          <div class="drop-zone-label">{{ zip?.name || t('store.upload.drop') }}</div>
        </div>
      </div>
      <div class="upload-col">
        <label :for="id + '-cover'">{{ t('store.upload.cover_label', { limit: PLUGIN_COVER_MAX_LABEL }) }}</label>
        <div class="drop-zone" :class="{ 'has-file': cover, dragover: dragging === 'cover' && !busy }"
          @dragover.prevent="dragging = 'cover'" @dragleave="dragging = undefined" @drop.prevent="dropFile('cover', $event)">
          <input :id="id + '-cover'" type="file" accept="image/*" :disabled="busy"
            @change="selectFile('cover', ($event.target as HTMLInputElement).files?.[0])"
            @click="($event.target as HTMLInputElement).value = ''" />
          <div class="cover-preview">
            <img v-if="coverPreview" :src="coverPreview" :alt="t('store.upload.cover_preview')" />
            <span v-else aria-hidden="true">🖼</span>
          </div>
        </div>
      </div>
    </div>
    <div class="upload-actions">
      <button type="submit" class="btn btn-primary" :disabled="busy || coverTooLarge">{{ t('store.upload.submit') }}</button>
      <slot />
      <template v-if="coverTooLarge">
        <span class="upload-status error" role="alert">{{ t('store.cover_too_large', { limit: PLUGIN_COVER_MAX_LABEL }) }}</span>
        <button type="button" class="btn" @click="cover = undefined">{{ t('store.upload.remove_cover') }}</button>
      </template>
      <span v-else class="upload-status" :class="statusType" role="status">{{ status }}</span>
    </div>
    <p class="upload-hint" v-html="t('store.help.pkg')"></p>
  </form>
</template>

<style scoped>
.upload-box {
  border: 2px dashed var(--border);
  border-radius: 10px;
  padding: 20px 24px;
  margin-bottom: 20px;
  background: var(--surface);
  transition: border-color 0.2s;
}
.upload-box h2 {
  margin: 0 0 12px;
  font-size: 1rem;
  color: var(--text-strong);
}
.drop-zone {
  border: 2px dashed var(--border);
  border-radius: 8px;
  padding: 20px;
  text-align: center;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background 0.2s;
  position: relative;
  background: var(--bg);
  color: var(--text-dim);
  font-size: 0.88rem;
}
.drop-zone.dragover {
  border-color: var(--accent);
  background: var(--accent-tint);
  color: var(--accent);
}
.drop-zone input[type="file"] {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
  width: 100%;
  height: 100%;
}
.drop-zone-icon {
  font-size: 2rem;
  margin-bottom: 6px;
}
.drop-zone-label {
  font-size: 0.88rem;
}
.drop-zone.has-file {
  border-color: var(--accent2);
}
.drop-zone.has-file .drop-zone-label {
  color: var(--accent2);
}
.upload-row {
  display: flex;
  gap: 10px;
  align-items: stretch;
  flex-wrap: wrap;
}
.upload-col {
  flex: 1;
  min-width: min(100%, 200px);
  display: flex;
  flex-direction: column;
}
.upload-col label {
  font-size: 0.82rem;
  color: var(--text-dim);
  display: block;
  margin-bottom: 6px;
}
.upload-col .drop-zone {
  flex: 1;
}
.cover-preview {
  flex: 1;
  background: var(--bg);
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  overflow: hidden;
}
.cover-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.upload-status {
  font-size: 0.85rem;
  margin-top: 8px;
}
.upload-hint {
  font-size: 0.82rem;
  color: var(--text-dim);
  margin: 10px 0 0;
}
.drop-zone:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
.drop-zone-label { overflow-wrap: anywhere; }
.cover-preview img { max-height: 120px; object-fit: contain; }
.upload-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
.upload-status { color: var(--text-dim); }
.upload-status.success { color: var(--accent2); }
.upload-status.error { color: var(--danger); }
</style>
