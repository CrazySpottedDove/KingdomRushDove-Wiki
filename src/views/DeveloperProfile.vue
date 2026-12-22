<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useMessagesStore } from '../stores/messages'
import PluginCatalog from '../components/PluginCatalog.vue'
import PluginUpload from '../components/PluginUpload.vue'
import ProfileActivityDialog from '../components/ProfileActivityDialog.vue'
import SiteDialog from '../components/SiteDialog.vue'
import { pickImage } from '../utils/filePicker'
import { mdToHtml } from '../utils/markdown'
import { PLUGIN_COVER_MAX_BYTES, PLUGIN_COVER_MAX_LABEL } from '../utils/plugins'
import MessagesPage from './MessagesPage.vue'
import { t } from '../i18n'

const route = useRoute()
const auth = useAuthStore()
const inbox = useMessagesStore()
const showPlugins = computed(() => route.query.section === 'plugins')
const pluginsSection = computed(() => ({ query: { ...route.query, section: 'plugins' } }))

interface DevData {
  username: string
  display_name?: string
  avatar_filename?: string
  banner_filename?: string
  donation_filename?: string
  signature?: string
  bio_md?: string
  level: number
  score: number
  plugin_count: number
  total_downloads: number
  total_likes: number
  social_links?: string | Record<string, string>
}

const LEVEL_THRESHOLDS = [0, 500, 2000, 10000, 50000]
const LEVEL_NAMES = computed(() => [t('dev.level.1'), t('dev.level.2'), t('dev.level.3'), t('dev.level.4'), t('dev.level.5')])

const targetUser = computed(() => route.params.username as string)
const devData = ref<DevData | null>(null)
const bannerUrl = computed(() => {
  const profile = devData.value
  return profile && profile.username === targetUser.value && profile.banner_filename
    ? `/api/users/${encodeURIComponent(profile.username)}/banner?v=${encodeURIComponent(profile.banner_filename)}`
    : ''
})
const loading = ref(true)
const notFound = ref(false)

// Editing state
const editingBio = ref(false)
const bioText = ref('')
const bioStatus = ref('')
const bioInput = ref<HTMLTextAreaElement>()
const bioPreview = computed(() => mdToHtml(bioText.value))

// Manage mode
const manageMode = ref(false)
const selectedPlugins = ref<Set<string>>(new Set())
const catalog = ref<InstanceType<typeof PluginCatalog>>()
const coverRevisions = ref<Record<string, number>>({})
const showUpload = ref(false)

// Login modal
const showDonation = ref(false)

async function loadProfile(signal?: AbortSignal) {
  const username = targetUser.value
  loading.value = !devData.value || devData.value.username !== username
  notFound.value = false
  try {
    const resp = await fetch('/plugins/developer/' + encodeURIComponent(username), { signal })
    if (!resp.ok) throw new Error(String(resp.status))
    const data = await resp.json()
    if (!signal?.aborted && targetUser.value === username) devData.value = data
  } catch {
    if (!signal?.aborted && targetUser.value === username) notFound.value = true
  } finally {
    if (!signal?.aborted && targetUser.value === username) loading.value = false
  }
}

const levelIndex = computed(() => Math.max(0, Math.min(LEVEL_THRESHOLDS.length - 1, (devData.value?.level || 1) - 1)))
const nextThreshold = computed(() => LEVEL_THRESHOLDS[levelIndex.value + 1])
const levelProgress = computed(() => {
  const start = LEVEL_THRESHOLDS[levelIndex.value] ?? 0
  const end = nextThreshold.value
  if (!end) return 100
  const score = devData.value?.score || 0
  return Math.max(0, Math.min(100, (score - start) / (end - start) * 100))
})
const isOwnProfile = computed(() => auth.userAuth && auth.userAuth.username === targetUser.value)

const showMessages = computed(() => !!isOwnProfile.value && route.query.section === 'messages')
const profileList = ref<'following' | 'favorites' | null>(null)

watch([() => route.query.section, () => auth.userAuth?.token], () => { profileList.value = null })
watch([showPlugins, isOwnProfile], () => { showUpload.value = false })
watch([isOwnProfile, () => auth.userAuth?.token], ([own]) => {
  if (own) void inbox.loadList().catch(() => {})
}, { immediate: true })

const socialLinksEntries = computed<[string, string][]>(() => {
  const raw = devData.value?.social_links
  if (!raw) return []
  const obj: Record<string, string> = typeof raw === 'string'
    ? (() => { try { return JSON.parse(raw) } catch { return {} } })()
    : raw as Record<string, string>
  return Object.entries(obj)
})

const signatureDraft = ref('')
const signatureLength = computed(() => Array.from(signatureDraft.value.trim()).length)
const signatureOpen = ref(false)
const signatureError = ref('')
const savingSignature = ref(false)

watch([targetUser, () => auth.userAuth?.token], () => {
  signatureOpen.value = false
  savingSignature.value = false
})

function editSignature() {
  signatureDraft.value = devData.value?.signature || ''
  signatureError.value = ''
  signatureOpen.value = true
}

async function saveSignature() {
  if (!isOwnProfile.value || savingSignature.value || signatureLength.value > 80) return
  const username = targetUser.value
  const signature = signatureDraft.value.trim()
  const session = auth.userAuth
  savingSignature.value = true
  signatureError.value = ''
  try {
    const resp = await fetch('/api/users/' + encodeURIComponent(username) + '/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...auth.bearerHeaders() },
      body: JSON.stringify({ bio: signature }),
    })
    if (!resp.ok) throw new Error(await resp.text())
    if (session !== auth.userAuth || targetUser.value !== username) return
    if (devData.value) devData.value.signature = signature
    signatureOpen.value = false
  } catch (error) {
    if (session === auth.userAuth && targetUser.value === username)
      signatureError.value = t('common.network_error_detail', { error: String(error) })
  } finally {
    if (session === auth.userAuth && targetUser.value === username) savingSignature.value = false
  }
}

async function startBioEdit() {
  editingBio.value = true
  bioText.value = devData.value?.bio_md || ''
  await nextTick()
  bioInput.value?.focus()
}

function cancelBioEdit() {
  editingBio.value = false
  bioText.value = ''
  bioStatus.value = ''
}

async function saveBio() {
  if (!auth.userAuth || !targetUser.value) return
  bioStatus.value = t('dev.saving')
  try {
    const resp = await fetch(`/plugins/developer/${encodeURIComponent(targetUser.value)}/bio`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...auth.bearerHeaders() },
      body: JSON.stringify({ bio_md: bioText.value }),
    })
    if (resp.ok) {
      if (devData.value) devData.value.bio_md = bioText.value
      cancelBioEdit()
    } else {
      bioStatus.value = '❌ ' + (await resp.text())
    }
  } catch (e: any) {
    bioStatus.value = t('common.network_error_detail', { error: e.message })
  }
}

// Manage Mode functions
function toggleManageMode() {
  showUpload.value = false
  manageMode.value = !manageMode.value
  if (!manageMode.value) {
    selectedPlugins.value.clear()
  }
}

function onPluginUploaded(entry: string, hasNewCover: boolean) {
  if (hasNewCover) coverRevisions.value[entry] = Date.now()
  void catalog.value?.reload()
}

function selectAllPlugins() {
  selectedPlugins.value = new Set(catalog.value?.items.map(plugin => plugin.entry))
}

function deselectAllPlugins() {
  selectedPlugins.value.clear()
}

const selectionCount = computed(() => selectedPlugins.value.size)

async function batchChangeCover() {
  if (selectedPlugins.value.size === 0) { alert(t('dev.select_for_cover')); return }
  for (const entry of selectedPlugins.value) {
    await changeCoverForEntry(entry)
  }
}

async function changeCoverForEntry(entry: string) {
  const file = await pickImage()
  if (!file) return
  if (file.size > PLUGIN_COVER_MAX_BYTES) {
    alert(t('dev.cover_too_large', { entry, limit: PLUGIN_COVER_MAX_LABEL }))
    return
  }
  try {
    const resp = await fetch(`/plugins/${encodeURIComponent(entry)}/cover`, {
      method: 'POST',
      headers: auth.bearerHeaders(),
      body: file,
    })
    if (resp.ok) coverRevisions.value[entry] = Date.now()
    else alert(t('dev.cover_upload_failed', { entry, error: await resp.text() }))
  } catch (error) {
    alert(t('dev.cover_upload_failed', { entry, error: String(error) }))
  }
}

async function batchDelete() {
  if (selectedPlugins.value.size === 0) { alert(t('dev.select_for_delete')); return }
  if (!confirm(t('dev.delete_selected_confirm', { count: selectedPlugins.value.size }))) return
  const plugins = catalog.value?.items.filter(plugin => selectedPlugins.value.has(plugin.entry)) ?? []
  let success = 0, failed = 0
  for (const { entry, branch } of plugins) {
    try {
      const resp = await fetch(`/plugins/${encodeURIComponent(entry)}?branches=${branch}`, {
        method: 'DELETE',
        headers: auth.bearerHeaders(),
      })
      if (resp.ok) {
        success++
        selectedPlugins.value.delete(entry)
      } else {
        failed++
      }
    } catch { failed++ }
  }
  alert(t('dev.delete_done', { success, failed }))
  if (success > 0) {
    await Promise.all([loadProfile(), catalog.value?.reload()])
  }
}

async function toggleFollowDeveloper() {
  if (!auth.userAuth || !targetUser.value) return
  const isFollowing = auth.myFollowedDevs.has(targetUser.value)
  try {
    const resp = await fetch(`/developers/${encodeURIComponent(targetUser.value)}/follow`, {
      method: isFollowing ? 'DELETE' : 'POST',
      headers: auth.bearerHeaders(),
    })
    if (resp.ok) {
      if (isFollowing) auth.myFollowedDevs.delete(targetUser.value)
      else auth.myFollowedDevs.add(targetUser.value)
    } else if (resp.status === 401) { auth.clearUserAuth(); auth.loginOpen = true }
  } catch { /* ignore */ }
}

async function editProfileImage(kind: 'avatar' | 'banner') {
  if (!isOwnProfile.value) return
  const username = targetUser.value
  const file = await pickImage()
  if (!file || targetUser.value !== username || !isOwnProfile.value) return
  const resp = await fetch(`/api/users/${encodeURIComponent(username)}/${kind}`, {
    method: 'POST',
    headers: auth.bearerHeaders(),
    body: file,
  })
  if (resp.ok && targetUser.value === username) await loadProfile()
}

function donationCodeUrl() {
  return `/api/users/${encodeURIComponent(targetUser.value!)}/donation`
}

async function uploadDonationCode() {
  if (!isOwnProfile.value) return
  const username = targetUser.value
  const file = await pickImage('image/png,image/jpeg,image/webp')
  if (!file || targetUser.value !== username || !isOwnProfile.value) return
  if (file.size > 5 * 1024 * 1024) {
    alert(t('dev.donation_too_large'))
    return
  }
  try {
    const resp = await fetch(donationCodeUrl(), {
      method: 'POST',
      headers: auth.bearerHeaders(),
      body: file,
    })
    if (!resp.ok) alert(t('dev.donation_upload_failed', { error: await resp.text() }))
    else if (targetUser.value === username) await loadProfile()
  } catch (e: any) {
    alert(t('dev.donation_upload_failed', { error: e.message }))
  }
}

async function deleteDonationCode() {
  if (!isOwnProfile.value || !confirm(t('dev.donation_delete_confirm'))) return
  const resp = await fetch(donationCodeUrl(), {
    method: 'DELETE',
    headers: auth.bearerHeaders(),
  })
  if (resp.ok) {
    showDonation.value = false
    await loadProfile()
  } else {
    alert(t('dev.donation_upload_failed', { error: await resp.text() }))
  }
}

watch(targetUser, (_, __, onCleanup) => {
  const request = new AbortController()
  onCleanup(() => request.abort())
  manageMode.value = false
  selectedPlugins.value = new Set()
  cancelBioEdit()
  showDonation.value = false
  profileList.value = null
  loadProfile(request.signal)
}, { immediate: true })
</script>

<template>
  <main class="page-wrap developer-page" :class="{ 'has-profile-banner': bannerUrl }">
    <div v-if="bannerUrl" class="profile-background" aria-hidden="true"
      :style="{ '--profile-banner': `url(${JSON.stringify(bannerUrl)})` }"></div>
    <div v-if="loading" style="text-align:center;padding:60px;color:var(--text-dim)">⏳ {{ t('common.loading') }}</div>

    <div v-else-if="notFound" class="not-found">
      <h2>👤 {{ t('dev.not_found') }}</h2>
      <p>{{ t('dev.not_found_body') }}</p>
      <router-link to="/plugins" class="btn btn-primary" style="margin-top:16px;display:inline-block">← {{ t('dev.back_to_store') }}</router-link>
    </div>

    <div v-else-if="devData" class="profile-content" :key="targetUser">
      <div class="profile-top">
        <div class="profile-header">
          <component :is="isOwnProfile ? 'button' : 'div'" class="profile-avatar"
            :type="isOwnProfile ? 'button' : undefined" :aria-label="isOwnProfile ? t('dev.change_avatar') : undefined"
            @click="isOwnProfile && editProfileImage('avatar')">
            <img v-if="devData.avatar_filename"
              :src="`/api/users/${encodeURIComponent(devData.username)}/avatar?v=${encodeURIComponent(devData.avatar_filename)}`" alt="" />
            <span v-else class="profile-avatar-placeholder" aria-hidden="true">{{ ['🌱','⭐','🔥','💎','👑'][levelIndex] }}</span>
            <span v-if="isOwnProfile" class="avatar-edit-overlay" aria-hidden="true">📷</span>
          </component>
          <div class="profile-info">
            <h1 class="profile-display-name">{{ devData.display_name || devData.username }}</h1>
            <div v-if="devData.display_name && devData.display_name !== devData.username" class="profile-username">@{{ devData.username }}</div>
            <div v-if="devData.signature || isOwnProfile" class="signature">
              <span v-if="devData.signature">{{ devData.signature }}</span>
              <button v-if="isOwnProfile" type="button" @click="editSignature">
                {{ t(devData.signature ? 'dev.edit_signature' : 'dev.add_signature') }}
              </button>
            </div>
          </div>
          <div class="profile-actions">
            <button v-if="auth.userAuth && !isOwnProfile" type="button" class="btn btn-follow-dev"
              :class="{ 'btn-primary': !auth.myFollowedDevs.has(targetUser) }"
              @click="toggleFollowDeveloper">
              {{ auth.myFollowedDevs.has(targetUser!) ? t('dev.following') : t('dev.follow') }}
            </button>
          </div>
        </div>

        <div class="profile-navigation">
          <nav class="view-switch" :aria-label="devData.display_name || devData.username">
            <RouterLink v-for="section in (isOwnProfile ? ['about', 'plugins', 'messages'] : ['about', 'plugins'])" :key="section" custom
              :to="{ query: { ...route.query, section: section === 'about' ? undefined : section } }" v-slot="{ href, navigate }">
              <a class="view-switch-btn profile-tab" :href="href"
                :aria-current="section === (showMessages ? 'messages' : showPlugins ? 'plugins' : 'about') ? 'page' : undefined"
                :aria-label="section === 'messages' && inbox.unread ? t('store.tab.notifications') + ' · ' + t('store.notif.unread', { count: inbox.unread }) : undefined"
                @click="navigate">
                {{ t(section === 'messages' ? 'store.tab.notifications' : section === 'about' ? 'dev.about' : isOwnProfile ? 'dev.my_plugins_title' : 'dev.plugins_title') }}
                <span v-if="section === 'messages' && inbox.unread" class="message-count" aria-hidden="true">{{ inbox.unread > 99 ? '99+' : inbox.unread }}</span>
              </a>
            </RouterLink>
          </nav>
          <button v-if="isOwnProfile" class="btn profile-logout" type="button" @click="auth.clearUserAuth()">{{ t('common.logout') }}</button>
        </div>
      </div>

      <MessagesPage v-if="showMessages" embedded class="profile-inbox" />
      <section v-else-if="!showPlugins" class="profile-about" :aria-label="t('dev.about')" tabindex="0">
        <div class="bio-section">
          <div class="section-title">
            <h2>{{ t('dev.about') }}</h2>
            <button v-if="isOwnProfile && !editingBio" class="btn" type="button" @click="startBioEdit">{{ t('common.edit') }}</button>
          </div>
          <div v-if="!editingBio" class="bio-content" :class="{ empty: !devData.bio_md || !devData.bio_md.trim() }" v-html="devData.bio_md && devData.bio_md.trim() ? mdToHtml(devData.bio_md) : t('dev.no_bio')"></div>
          <div v-else class="bio-editor">
            <p class="bio-editor-hint">{{ t('dev.bio_hint') }}</p>
            <div class="bio-editor-panes">
              <textarea ref="bioInput" v-model="bioText" :placeholder="t('dev.bio_placeholder')" :aria-label="t('dev.about')"></textarea>
              <section class="bio-preview" :aria-label="t('dev.bio_preview')" tabindex="0">
                <h3>{{ t('dev.bio_preview') }}</h3>
                <div v-if="bioText.trim()" class="bio-content" v-html="bioPreview"></div>
              </section>
            </div>
            <div class="bio-actions">
              <span role="status">{{ bioStatus }}</span>
              <button class="btn" type="button" @click="cancelBioEdit">{{ t('common.cancel') }}</button>
              <button class="btn btn-primary" type="button" @click="saveBio">{{ t('common.save') }}</button>
            </div>
          </div>
        </div>
        <aside class="about-sidebar">
          <div class="profile-stats">
            <RouterLink v-for="[label, count] in ([
              ['dev.stat.plugins', devData.plugin_count],
              ['dev.stat.downloads', devData.total_downloads],
              ['dev.stat.likes', devData.total_likes],
            ] as const)" :key="label" :to="pluginsSection" class="stat-item stat-link">
              <strong>{{ count || 0 }}</strong>{{ t(label) }} <span aria-hidden="true">›</span>
            </RouterLink>
            <button v-if="isOwnProfile" type="button" class="stat-item stat-link" aria-haspopup="dialog" @click="profileList = 'following'">
              <strong>{{ auth.loadingReactions ? '—' : auth.myFollowedDevs.size }}</strong>{{ t('dev.followed_users') }} <span aria-hidden="true">›</span>
            </button>
            <button v-if="isOwnProfile" type="button" class="stat-item stat-link" aria-haspopup="dialog" @click="profileList = 'favorites'">
              <strong>{{ auth.loadingReactions ? '—' : auth.myFollows.size }}</strong>{{ t('dev.favorite_plugins') }} <span aria-hidden="true">›</span>
            </button>
          </div>
          <div class="score-section">
            <div class="score-label">
              <strong>{{ LEVEL_NAMES[levelIndex] }}</strong>
              <span>{{ devData.score || 0 }} {{ t('dev.stat.score') }}</span>
            </div>
            <progress :value="levelProgress" max="100" :aria-label="t('dev.level_score')"></progress>
            <p>{{ nextThreshold ? t('dev.next_level', { name: LEVEL_NAMES[levelIndex + 1], score: nextThreshold }) : t('dev.max_level') }}</p>
          </div>
          <div v-if="socialLinksEntries.length" class="social-links">
            <a v-for="[key, url] in socialLinksEntries" :key="key" :href="url" class="social-link" target="_blank" rel="noopener">
              {{ key === 'github' ? 'GitHub' : key === 'twitter' ? 'Twitter' : key === 'website' ? t('dev.link.website') : key === 'email' ? t('dev.link.email') : key }}
            </a>
          </div>
          <div v-if="devData.donation_filename || isOwnProfile" class="donation-section">
            <div class="section-title">
              <h2>{{ t('dev.donation_title') }}</h2>
              <button v-if="isOwnProfile" class="btn" type="button" @click="uploadDonationCode">
                {{ devData.donation_filename ? t('dev.donation_change') : t('dev.donation_upload') }}
              </button>
              <button v-if="isOwnProfile && devData.donation_filename" class="btn" type="button" @click="deleteDonationCode">
                {{ t('common.delete') }}
              </button>
            </div>
            <div v-if="devData.donation_filename" class="donation-card">
              <p>{{ t('dev.donation_hint') }}</p>
              <button class="btn btn-primary" @click="showDonation = true">💖 {{ t('dev.donation_view') }}</button>
            </div>
            <div v-else-if="isOwnProfile" class="donation-empty">{{ t('dev.donation_empty') }}</div>
          </div>
          <button v-if="isOwnProfile" class="btn" type="button" @click="editProfileImage('banner')">{{ t('dev.change_banner') }}</button>
        </aside>
      </section>

      <PluginCatalog v-else ref="catalog" class="profile-catalog" :author="targetUser" :selectable="manageMode && !!isOwnProfile"
        v-model:selected="selectedPlugins" :cover-revisions="coverRevisions" @need-login="auth.loginOpen = true">
        <template v-if="isOwnProfile && !manageMode" #tools>
          <button type="button" class="btn" aria-controls="profile-plugin-upload" :aria-expanded="showUpload"
            @click="showUpload = !showUpload">{{ t('store.upload.title') }}</button>
          <button type="button" class="btn" @click="toggleManageMode">{{ t('dev.manage_plugins') }}</button>
        </template>
        <template v-if="isOwnProfile" #manage>
          <PluginUpload v-show="showUpload" id="profile-plugin-upload" @uploaded="onPluginUploaded" />
          <div v-if="manageMode" id="manageToolbar" class="manage-toolbar">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <button class="btn" @click="selectAllPlugins">{{ t('store.admin.select_all') }}</button>
              <button class="btn" @click="deselectAllPlugins">{{ t('dev.deselect') }}</button>
              <span style="color:var(--text-dim);margin:0 8px">{{ t('dev.selected_count', { count: selectionCount }) }}</span>
              <div style="flex:1"></div>
              <button class="btn" :disabled="selectionCount === 0" @click="batchChangeCover">📷 {{ t('dev.batch_cover') }}</button>
              <button class="btn btn-danger" :disabled="selectionCount === 0" @click="batchDelete">🗑 {{ t('dev.delete_selected') }}</button>
              <button class="btn" @click="toggleManageMode">{{ t('dev.exit_manage') }}</button>
            </div>
          </div>
        </template>
      </PluginCatalog>
    </div>

    <ProfileActivityDialog v-if="isOwnProfile && profileList" :key="profileList"
      :kind="profileList" :username="targetUser" @close="profileList = null" />

    <SiteDialog v-if="isOwnProfile" :open="signatureOpen" :title="t('dev.signature')" @close="!savingSignature && (signatureOpen = false)">
      <form class="signature-form" @submit.prevent="saveSignature">
        <input v-model="signatureDraft" type="text" autofocus :disabled="savingSignature"
          :aria-label="t('dev.signature')" aria-describedby="signature-hint" :aria-invalid="signatureLength > 80" />
        <p id="signature-hint">{{ t('dev.signature_hint') }}</p>
        <p v-if="signatureError" role="alert">{{ signatureError }}</p>
        <div class="bio-actions">
          <span role="status">{{ signatureLength }} / 80</span>
          <button class="btn" type="button" :disabled="savingSignature" @click="signatureOpen = false">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary" type="submit" :disabled="savingSignature || signatureLength > 80">
            {{ t(savingSignature ? 'dev.saving' : 'common.save') }}
          </button>
        </div>
      </form>
    </SiteDialog>

    <SiteDialog :open="showDonation" :title="'💖 ' + t('dev.donation_title')" class="donation-modal"
      @close="showDonation = false">
      <img v-if="showDonation && devData?.donation_filename" :src="donationCodeUrl() + '?t=' + devData.donation_filename" :alt="t('dev.donation_alt')" />
      <p>{{ t('dev.donation_scan_hint') }}</p>
    </SiteDialog>
  </main>
</template>

<style scoped>
:global(body:has(#app > .developer-page)) { padding-bottom: 0; overflow: hidden; }
:global(#app:has(> .developer-page)) { height: 100dvh; display: grid; grid-template-rows: auto minmax(0, 1fr); }
.developer-page { width: 100%; max-width: none; min-width: 0; min-height: 0; isolation: isolate; }
.profile-content { height: 100%; display: flex; flex-direction: column; }
.profile-background {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: linear-gradient(to bottom,
    color-mix(in srgb, var(--profile-overlay) 75%, transparent),
    color-mix(in srgb, var(--profile-overlay) 25%, transparent) 65%),
    var(--profile-banner) center / cover;
}
.profile-about, .profile-catalog, .profile-inbox {
  margin-block-end: 8px;
  border-radius: 14px;
  border: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
}
.profile-catalog { overflow: clip; }
.has-profile-banner :is(.profile-about, .profile-inbox) {
  background: color-mix(in srgb, var(--bg) 52%, transparent);
}
.has-profile-banner .profile-catalog {
  --catalog-background: color-mix(in srgb, var(--bg) 62%, transparent);
  background: var(--catalog-background);
}
.has-profile-banner .profile-catalog :deep(.catalog-sidebar),
.has-profile-banner .profile-catalog :deep(.catalog-pages),
.has-profile-banner .profile-catalog :deep(.catalog-sort),
.has-profile-banner .profile-catalog :deep(.catalog-tools input[type="search"]) {
  background: var(--catalog-background);
}
.profile-header, .profile-navigation {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}
.profile-top { display: grid; gap: 8px; margin-block: 10px; }
.profile-header { min-width: 0; gap: 10px; }
.profile-avatar {
  position: relative;
  flex: none;
  width: 42px;
  aspect-ratio: 1;
  padding: 0;
  border: 2px solid var(--border);
  border-radius: 50%;
  background: var(--surface);
  overflow: hidden;
}
button.profile-avatar { cursor: pointer; }
.profile-avatar img { display: block; width: 100%; height: 100%; object-fit: cover; }
.profile-avatar-placeholder, .avatar-edit-overlay { display: grid; place-items: center; height: 100%; }
.profile-avatar-placeholder { font-size: 1.3rem; }
.avatar-edit-overlay { position: absolute; inset: 0; background: rgb(0 0 0 / .62); opacity: 0; }
.profile-avatar:is(:hover, :focus-visible) .avatar-edit-overlay { opacity: 1; }
.profile-info { flex: 1; min-width: min(100%, 90px); }
.profile-display-name { margin: 0; line-height: 1.15; overflow-wrap: anywhere; font-size: clamp(1.2rem, 3vw, 1.6rem); color: var(--text-strong); }
.profile-username { font-size: .85rem; color: var(--text-dim); overflow-wrap: anywhere; }
.signature { margin-top: 4px; font-size: .87rem; overflow-wrap: anywhere; }
.signature button { padding: 2px 0; background: none; border: 0; color: var(--accent); font-size: .82rem; cursor: pointer; }
.signature button:hover { text-decoration: underline; }
.signature span + button { margin-inline-start: 8px; }
.signature-form input { width: 100%; padding: 9px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface-inset); color: var(--text); font: inherit; }
.signature-form p { margin: 8px 0; color: var(--text-dim); font-size: .84rem; }
.signature-form input[aria-invalid="true"] { border-color: var(--danger, #e65b54); }
.profile-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.profile-tab { display: inline-flex; align-items: center; gap: 5px; }
.message-count { border-radius: 999px; background: var(--accent-tint); color: var(--accent); font-size: .75rem; font-weight: 700; padding-inline: 5px; }
.profile-navigation { gap: 6px 8px; }
.profile-navigation .view-switch { flex-shrink: 1; flex-wrap: wrap; }
.profile-logout { margin-inline-start: auto; }
.profile-about {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(240px, 31%);
  align-items: start;
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding-block-end: 24px;
  padding-inline-end: var(--scrollbar-overlay-inset);
}
.bio-section, .about-sidebar { min-width: 0; padding: clamp(12px, 2vw, 24px); }
.about-sidebar { display: flex; flex-direction: column; gap: 20px; border-inline-start: 1px solid var(--border); }
.about-sidebar > .btn { align-self: flex-start; }
.section-title { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.section-title h2 { font-size: 1rem; color: var(--text-strong); margin: 0; margin-inline-end: auto; }
.section-title .btn { font-size: .8rem; padding: 3px 8px; }
.bio-content { overflow-wrap: anywhere; line-height: 1.75; }
.bio-content :deep(> p:not(:has(img))), .bio-content :deep(> ul), .bio-content :deep(> ol) { max-width: 85ch; }
.bio-content :deep(> * + *) { margin-block-start: .65em; }
.bio-content :deep(:is(ul, ol)) { padding-inline-start: 1.5em; }
.bio-content.empty { color: var(--text-dim); }
.bio-content :deep(img) { max-width: 100%; height: auto; }
.bio-content :deep(:is(table, pre)) { display: block; overflow: auto; }
.bio-editor-panes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.bio-editor textarea, .bio-preview {
  width: 100%;
  height: clamp(240px, 55dvh, 720px);
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg);
  color: var(--text);
}
.bio-editor textarea { resize: vertical; font: inherit; }
.bio-preview { overflow: auto; }
.bio-preview h3 { margin: 0 0 10px; color: var(--text-dim); font-size: .85rem; }
.bio-editor-hint, .bio-actions [role="status"] { font-size: .8rem; color: var(--text-dim); }
.bio-editor-hint { margin-bottom: 6px; }
.bio-actions { display: flex; gap: 8px; align-items: center; justify-content: flex-end; flex-wrap: wrap; margin-top: 8px; }
.bio-actions [role="status"] { margin-inline-end: auto; }
.profile-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: start; gap: 12px 8px; }
.stat-item { font-size: .8rem; color: var(--text-dim); }
.stat-item strong { display: block; color: var(--text-strong); font-size: 1.2rem; font-variant-numeric: tabular-nums; }
.stat-link { padding: 0; border: 0; background: transparent; font-family: inherit; text-align: start; cursor: pointer; }
.stat-link span { color: var(--accent); }
.stat-link:hover, .stat-link:focus-visible { color: var(--accent); }
.stat-link:hover strong, .stat-link:focus-visible strong { color: inherit; }
.score-label { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px; font-size: .85rem; }
.score-label strong { color: var(--text-strong); }
.score-section progress { width: 100%; height: 8px; accent-color: var(--accent); }
.score-section p, .donation-card p, .donation-empty { color: var(--text-dim); font-size: .82rem; margin: 0; }
.social-links { display: flex; gap: 8px 12px; flex-wrap: wrap; font-size: .85rem; }
.social-link { overflow-wrap: anywhere; }
.donation-section { border-top: 1px solid var(--border); padding-top: 14px; }
.donation-card { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.donation-modal { --dialog-width: 520px; text-align: center; }
.donation-modal img { display: block; max-width: min(100%, 420px); max-height: 65vh; margin: 0 auto; object-fit: contain; background: #fff; border-radius: 6px; }
.donation-modal p { color: var(--text-dim); margin: 14px 0 0; font-size: .86rem; }
.manage-toolbar { background: var(--surface-inset); border: 1px solid var(--border); border-radius: 8px; padding: 12px; margin-bottom: 16px; }
.btn-follow-dev:not(.btn-primary) { color: var(--accent); border-color: var(--accent); background: var(--accent-tint); }
.btn-follow-dev:not(.btn-primary):hover { background: var(--surface-hover); }
@media (max-width: 1000px) {
  .bio-editor-panes { grid-template-columns: minmax(0, 1fr); }
  .bio-preview { height: auto; min-height: 120px; max-height: 55dvh; }
}
@media (max-width: 760px) {
  .has-profile-banner .profile-catalog :deep(.catalog-sidebar) { background: transparent; }
  .has-profile-banner .profile-catalog :deep(.sidebar-content.open) {
    background: color-mix(in srgb, var(--surface-solid) 84%, transparent);
    backdrop-filter: blur(12px);
  }
}
@media (max-width: 480px) {
  .profile-tab { padding-inline: 8px; }
  .profile-navigation > .btn { padding-inline: 9px; }
}
@media (max-width: 360px) {
  .profile-tab { padding-inline: 5px; font-size: .8rem; }
  .profile-navigation > .btn { padding-inline: 7px; }
}
@media (max-width: 640px) {
  .profile-about { grid-template-columns: minmax(0, 1fr); align-content: start; }
  .about-sidebar { border-inline-start: 0; border-block-start: 1px solid var(--border); }
}
</style>
