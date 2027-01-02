<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { t } from '../i18n'
import { useAuthStore } from '../stores/auth'
import { CHUNK_THRESHOLD, uploadPluginFile, PLUGIN_UPLOAD_MAX_BYTES, PLUGIN_UPLOAD_MAX_LABEL, refreshPluginCover, uploadPluginCover } from '../utils/plugins'

const emit = defineEmits<{ uploaded: [], resumed: [] }>()
const auth = useAuthStore()
const id = useId()
const zip = ref<File>()
const cover = ref<File>()
const zipTooLarge = computed(() => (zip.value?.size ?? 0) > PLUGIN_UPLOAD_MAX_BYTES)
const coverTooLarge = computed(() => (cover.value?.size ?? 0) > PLUGIN_UPLOAD_MAX_BYTES)
const coverPreview = ref('')
const dragging = ref<'zip' | 'cover'>()
const busy = ref(false)
const status = ref('')
const statusType = ref<'success' | 'error'>()

watch(cover, (file, _, onCleanup) => {
  coverPreview.value = file && file.size < CHUNK_THRESHOLD ? URL.createObjectURL(file) : ''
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

interface JobRef {
  job_id: string
  entry: string
  mode: 'full' | 'cover'
}

interface Job extends JobRef {
  message: string
  outcome?: 'success' | 'error'
}

const jobs = ref<Job[]>([])
const prefix = (user: string) => 'krd_upload:' + encodeURIComponent(user) + ':'
let generation = 0

// Keep only the job reference. The server checks ownership on every poll.
function track(user: string, session: number, { job_id, entry, mode }: JobRef) {
  try {
    localStorage.setItem(prefix(user) + job_id, JSON.stringify({ entry, mode }))
  } catch { /* Polling still works without storage. */ }
  if (session === generation && !jobs.value.some(job => job.job_id === job_id)) {
    jobs.value = jobs.value.filter(job => !job.outcome || job.entry !== entry || job.mode !== mode)
    jobs.value.unshift({ job_id, entry, mode, message: t('store.upload.accepted') })
  }
}

watch(() => auth.userAuth, (user, _, onCleanup) => {
  const session = ++generation
  jobs.value = []
  busy.value = false
  status.value = ''
  zip.value = cover.value = undefined
  if (!user) return
  const key = prefix(user.username)
  try {
    for (const name of Object.keys(localStorage)) {
      if (!name.startsWith(key)) continue
      const job_id = name.slice(key.length)
      if (!/^[a-f0-9-]{36}$/.test(job_id)) continue
      const { entry, mode } = JSON.parse(localStorage.getItem(name) || '{}')
      if (typeof entry === 'string' && (mode === 'full' || mode === 'cover')) {
        jobs.value.push({ job_id, entry, mode, message: t('store.upload.accepted') })
      }
    }
  } catch { /* Storage may be unavailable. */ }
  if (jobs.value.length) emit('resumed')

  let timer: number
  let polling = false
  const stop = watch(() => jobs.value.some(job => !job.outcome), pending => {
    if (pending && !polling) void poll()
  }, { immediate: true })
  onCleanup(() => {
    generation++
    stop()
    window.clearTimeout(timer)
  })
  async function poll() {
    polling = true
    for (const job of jobs.value.filter(item => !item.outcome)) {
      if (session !== generation) return
      try {
        const resp = await fetch('/plugins/upload/jobs/' + job.job_id, {
          headers: auth.bearerHeaders(), cache: 'no-store', signal: AbortSignal.timeout?.(15000),
        })
        if (session !== generation) return
        if (resp.status === 401) {
          auth.clearUserAuth()
          return
        }
        if (resp.status === 404) {
          job.outcome = 'error'
          job.message = t('store.upload.expired')
        } else {
          if (!resp.ok) throw new Error(String(resp.status))
          const result = await resp.json()
          if (session !== generation) return
          if (result.state === 'queued' || result.state === 'running') {
            job.message = job.mode === 'cover' ? t('store.upload.cover_pending')
              : result.state === 'queued' ? t('store.upload.queued', { count: result.ahead ?? 0 })
              : t('store.upload.checking')
            continue
          }
          if (result.state === 'succeeded') {
            job.outcome = 'success'
            job.message = job.mode === 'cover' ? t('store.upload.cover_done') : t('store.upload.published')
            if (job.mode === 'cover') refreshPluginCover(job.entry)
            emit('uploaded')
          } else if (result.state === 'failed') {
            job.outcome = 'error'
            job.message = result.error || String(result.code)
          } else throw new Error('Unknown upload state')
        }
        try { localStorage.removeItem(key + job.job_id) } catch { /* optional */ }
      } catch {
        job.message = t('store.upload.retry')
      }
    }
    if (session !== generation) return
    polling = jobs.value.some(job => !job.outcome)
    if (polling) timer = window.setTimeout(poll, 3000)
  }
}, { immediate: true })

async function upload() {
  if (busy.value || zipTooLarge.value || coverTooLarge.value) return
  const user = auth.userAuth
  statusType.value = 'error'
  if (!user || !zip.value) {
    status.value = t(!user ? 'store.need_login' : 'store.select_zip')
    return
  }

  const session = generation
  const headers = { ...auth.bearerHeaders(), 'X-Upload-Async': '1' }
  const image = cover.value
  busy.value = true
  statusType.value = undefined
  status.value = t('store.uploading')
  try {
    const resp = await uploadPluginFile(zip.value, headers, percent => {
      if (session === generation) status.value = t('store.uploading') + ' ' + percent + '%'
    })
    if (!resp.ok) {
      if (session !== generation) return
      statusType.value = 'error'
      if (resp.status === 401) {
        auth.clearUserAuth()
        status.value = t('store.login_expired')
      } else {
        const reason = await resp.text()
        if (session === generation) status.value = reason || String(resp.status)
      }
      return
    }

    const job = await resp.json()
    track(user.username, session, job)
    if (session !== generation) return
    zip.value = undefined
    status.value = ''
    if (image) {
      status.value = t('store.uploading_cover')
      try {
        const result = await uploadPluginCover(job.entry, image, { ...headers, 'X-Upload-After': job.job_id }, percent => {
          if (session === generation) status.value = t('store.uploading_cover') + ' ' + percent + '%'
        })
        if (!result.ok) throw new Error(await result.text() || String(result.status))
        track(user.username, session, await result.json())
        if (session === generation) status.value = ''
      } catch (error) {
        if (session !== generation) return
        statusType.value = 'error'
        status.value = t('store.upload.cover_failed', { error: String(error) })
      }
    }
    if (session === generation) cover.value = undefined
  } catch (error) {
    if (session !== generation) return
    statusType.value = 'error'
    status.value = t('common.network_error_detail', { error: error instanceof Error ? error.message : String(error) })
  } finally {
    if (session === generation) busy.value = false
  }
}
</script>

<template>
  <form class="upload-box" @submit.prevent="upload">
    <h2>{{ t('store.upload.title') }}</h2>
    <div class="upload-row">
      <div class="upload-col">
        <label :for="id + '-zip'">{{ t('store.upload.zip_label', { limit: PLUGIN_UPLOAD_MAX_LABEL }) }}</label>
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
        <label :for="id + '-cover'">{{ t('store.upload.cover_label', { limit: PLUGIN_UPLOAD_MAX_LABEL }) }}</label>
        <div class="drop-zone" :class="{ 'has-file': cover, dragover: dragging === 'cover' && !busy }"
          @dragover.prevent="dragging = 'cover'" @dragleave="dragging = undefined" @drop.prevent="dropFile('cover', $event)">
          <input :id="id + '-cover'" type="file" accept="image/*" :disabled="busy"
            @change="selectFile('cover', ($event.target as HTMLInputElement).files?.[0])"
            @click="($event.target as HTMLInputElement).value = ''" />
          <div class="cover-preview">
            <img v-if="coverPreview" :src="coverPreview" :alt="t('store.upload.cover_preview')" />
            <span v-else-if="cover" class="drop-zone-label">{{ cover.name }}</span>
            <span v-else aria-hidden="true">🖼</span>
          </div>
        </div>
      </div>
    </div>
    <div class="upload-actions">
      <button type="submit" class="btn btn-primary" :disabled="busy || zipTooLarge || coverTooLarge">{{ t('store.upload.submit') }}</button>
      <slot />
      <span v-if="zipTooLarge" class="upload-status error" role="alert">{{ t('store.zip_too_large', { limit: PLUGIN_UPLOAD_MAX_LABEL }) }}</span>
      <template v-else-if="coverTooLarge">
        <span class="upload-status error" role="alert">{{ t('store.cover_too_large', { limit: PLUGIN_UPLOAD_MAX_LABEL }) }}</span>
        <button type="button" class="btn" @click="cover = undefined">{{ t('store.upload.remove_cover') }}</button>
      </template>
      <span v-else class="upload-status" :class="statusType" role="status">{{ status }}</span>
    </div>
    <div aria-live="polite">
      <div v-for="job in jobs" :key="job.job_id" class="upload-status" :class="job.outcome">
        <strong>{{ job.entry }}</strong> · {{ job.message }}
      </div>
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
