<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import LoginDialog from '../components/LoginDialog.vue'
import { useAuthStore, type UserAuth } from '../stores/auth'
import PluginCatalog from '../components/PluginCatalog.vue'
import { mdToHtml } from '../utils/markdown'
import { t } from '../i18n'

const route = useRoute()
const auth = useAuthStore()

interface DevData {
  username: string
  display_name?: string
  avatar_filename?: string
  banner_filename?: string
  donation_filename?: string
  bio_md?: string
  level: number
  level_name: string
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
    ? `/api/users/${encodeURIComponent(profile.username)}/banner`
    : ''
})
const loading = ref(true)
const notFound = ref(false)

// Editing state
const editingBio = ref(false)
const bioText = ref('')
const bioStatus = ref('')

// Manage mode
const manageMode = ref(false)
const selectedPlugins = ref<Set<string>>(new Set())
const catalog = ref<InstanceType<typeof PluginCatalog>>()
const coverRevisions = ref<Record<string, number>>({})

// Login modal
const showLogin = ref(false)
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

const isOwnProfile = computed(() => auth.userAuth && auth.userAuth.username === targetUser.value)

const socialLinksEntries = computed<[string, string][]>(() => {
  const raw = devData.value?.social_links
  if (!raw) return []
  const obj: Record<string, string> = typeof raw === 'string'
    ? (() => { try { return JSON.parse(raw) } catch { return {} } })()
    : raw as Record<string, string>
  return Object.entries(obj)
})

function toggleBioEdit() {
  editingBio.value = true
  bioText.value = devData.value?.bio_md || ''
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
  manageMode.value = !manageMode.value
  if (!manageMode.value) {
    selectedPlugins.value.clear()
  }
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

function changeCoverForEntry(entry: string): Promise<void> {
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.oncancel = () => resolve()
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) { resolve(); return }
      if (file.size > 2 * 1024 * 1024) {
        alert(t('dev.cover_too_large', { entry }))
        resolve(); return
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
      resolve()
    }
    input.click()
  })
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
    } else if (resp.status === 401) { auth.clearUserAuth(); showLogin.value = true }
  } catch { /* ignore */ }
}

async function onAuthenticated(user: UserAuth) {
  await auth.loadDevReactionState(user.token)
}

// Edit avatar/banner
function editAvatar() {
  if (!isOwnProfile.value) return
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    const resp = await fetch(`/api/users/${encodeURIComponent(targetUser.value!)}/avatar`, {
      method: 'POST',
      headers: auth.bearerHeaders(),
      body: file,
    })
    if (resp.ok) await loadProfile()
  }
  input.click()
}

function editBanner() {
  if (!isOwnProfile.value) return
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    const resp = await fetch(`/api/users/${encodeURIComponent(targetUser.value!)}/banner`, {
      method: 'POST',
      headers: auth.bearerHeaders(),
      body: file,
    })
    if (resp.ok) await loadProfile()
  }
  input.click()
}

function donationCodeUrl() {
  return `/api/users/${encodeURIComponent(targetUser.value!)}/donation`
}

function uploadDonationCode() {
  if (!isOwnProfile.value) return
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/png,image/jpeg,image/webp'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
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
      else await loadProfile()
    } catch (e: any) {
      alert(t('dev.donation_upload_failed', { error: e.message }))
    }
  }
  input.click()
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

onMounted(() => auth.restoreSession('developer'))
watch(targetUser, (_, __, onCleanup) => {
  const request = new AbortController()
  onCleanup(() => request.abort())
  manageMode.value = false
  selectedPlugins.value = new Set()
  editingBio.value = false
  loadProfile(request.signal)
}, { immediate: true })
</script>

<template>
  <div id="pageBackground" class="page-background" :class="{ 'has-banner': bannerUrl }">
    <div v-if="bannerUrl" id="pageBgImage" class="page-background-image" :style="{ backgroundImage: `url('${bannerUrl}')` }"></div>
    <div class="page-background-overlay"></div>
  </div>

  <main class="page-wrap developer-page">
    <div v-if="loading" style="text-align:center;padding:60px;color:var(--text-dim)">⏳ {{ t('common.loading') }}</div>

    <div v-else-if="notFound" class="not-found">
      <h2>👤 {{ t('dev.not_found') }}</h2>
      <p>{{ t('dev.not_found_body') }}</p>
      <router-link to="/plugins" class="btn btn-primary" style="margin-top:16px;display:inline-block">← {{ t('dev.back_to_store') }}</router-link>
    </div>

    <div v-else-if="devData" class="profile-content" :class="{ 'has-banner': bannerUrl }" :key="targetUser">
      <div class="profile-header">
        <div class="profile-avatar" id="profileAvatar" :class="{ 'can-edit': isOwnProfile }" @click="isOwnProfile && editAvatar()">
          <template v-if="devData.avatar_filename">
            <img :src="'/api/users/' + encodeURIComponent(devData.username) + '/avatar'" alt="Avatar" loading="lazy" />
          </template>
          <template v-else>
            <div class="profile-avatar-placeholder">{{ ['🌱','⭐','🔥','💎','👑'][devData.level - 1] || '👤' }}</div>
          </template>
          <div v-if="isOwnProfile" class="avatar-edit-overlay">📷 {{ t('dev.change_avatar') }}</div>
        </div>
        <div class="profile-info">
          <div class="profile-display-name" id="profileDisplayName">
            {{ devData.display_name || devData.username }}
            <button v-show="isOwnProfile" class="btn edit-profile-btn" id="editProfileBtn">{{ t('common.edit') }}</button>
          </div>
          <div class="profile-username" v-if="devData.display_name && devData.display_name !== devData.username">@{{ devData.username }}</div>
          <div style="display:none">
            <span id="profileUsername">{{ devData.username }}</span>
            <span :class="['level-badge', 'level-' + devData.level]">{{ devData.level_name }}</span>
          </div>
        </div>
        <div class="profile-actions">
          <button class="btn btn-user" id="pageUserBtn" @click="auth.userAuth ? auth.clearUserAuth() : (showLogin = true)">
            {{ auth.userAuth ? t('dev.login.logged_in', { name: auth.userAuth.username }) : t('dev.login.login') }}
          </button>
          <button v-if="auth.userAuth && !isOwnProfile"
            :class="['btn', 'btn-follow-dev', { following: auth.myFollowedDevs.has(targetUser!) }]"
            @click="toggleFollowDeveloper">
            {{ auth.myFollowedDevs.has(targetUser!) ? t('dev.following') : t('dev.follow') }}
          </button>
        </div>
      </div>

      <details class="profile-more">
        <summary>{{ t('dev.about') }}</summary>
        <div class="profile-more-content">
          <div class="banner-edit-inline" id="bannerEditInline" v-show="isOwnProfile">
            <button class="btn" @click="editBanner">📷 {{ t('dev.change_banner') }}</button>
          </div>

          <div class="profile-stats" id="profileStats">
            <div class="stat-item"><strong>{{ devData.plugin_count || 0 }}</strong>{{ t('dev.stat.plugins') }}</div>
            <div class="stat-item"><strong>{{ devData.total_downloads || 0 }}</strong>{{ t('dev.stat.downloads') }}</div>
            <div class="stat-item"><strong>{{ devData.total_likes || 0 }}</strong>{{ t('dev.stat.likes') }}</div>
            <div class="stat-item"><strong>{{ devData.score || 0 }}</strong>{{ t('dev.stat.score') }}</div>
          </div>
          <div class="social-links" id="socialLinks">
            <template v-if="socialLinksEntries.length">
              <a v-for="[key, url] in socialLinksEntries" :key="key" :href="url" class="social-link" target="_blank" rel="noopener">
                {{ key === 'github' ? '🐙 GitHub' : key === 'twitter' ? '🐦 Twitter' : key === 'website' ? t('dev.link.website') : key === 'email' ? t('dev.link.email') : key }}
              </a>
            </template>
          </div>
          <div class="score-section">
            <div class="score-label">
              <span>{{ t('dev.level_score') }}: <strong style="color:var(--text)">{{ devData.score || 0 }}</strong></span>
              <span v-if="LEVEL_THRESHOLDS[(devData.level || 1) - 1 + 1]">{{ t('dev.next_level', { name: LEVEL_NAMES[(devData.level || 1) - 1 + 1], score: LEVEL_THRESHOLDS[(devData.level || 1) - 1 + 1] }) }}</span>
              <span v-else>{{ t('dev.max_level') }}</span>
            </div>
            <div class="score-bar">
              <div class="score-fill" :style="{ width: Math.min(100, devData.level ? Math.round(((devData.score || 0) - (LEVEL_THRESHOLDS[devData.level - 1] || 0)) / ((LEVEL_THRESHOLDS[devData.level] || 0) - (LEVEL_THRESHOLDS[devData.level - 1] || 0)) * 100) : 100) + '%' }"></div>
            </div>
            <div class="level-milestones">
              <span>{{ LEVEL_THRESHOLDS[(devData.level || 1) - 1] || 0 }}</span>
              <span v-if="LEVEL_THRESHOLDS[(devData.level || 1) - 1 + 1]">{{ LEVEL_THRESHOLDS[(devData.level || 1) - 1 + 1] }}</span>
            </div>
          </div>

          <div class="bio-section">
            <div class="section-title">
              📝 {{ t('dev.about') }}
              <button v-show="isOwnProfile" class="btn" style="padding:3px 10px;font-size:0.8rem" @click="toggleBioEdit">{{ t('common.edit') }}</button>
            </div>
            <div v-if="!editingBio" class="bio-content" :class="{ empty: !devData.bio_md || !devData.bio_md.trim() }" v-html="devData.bio_md && devData.bio_md.trim() ? mdToHtml(devData.bio_md) : t('dev.no_bio')"></div>
            <div v-else class="bio-editor" style="display:block">
              <textarea id="bioTextarea" v-model="bioText" :placeholder="t('dev.bio_placeholder')" style="width:100%;box-sizing:border-box;min-height:140px;resize:vertical;border:1px solid var(--border);border-radius:6px;color:var(--text);padding:10px 12px;font-family:inherit;font-size:0.88rem;outline:none;line-height:1.65"></textarea>
              <p class="bio-editor-hint">{{ t('dev.bio_hint') }}</p>
              <div class="bio-actions">
                <span id="bioStatus" style="font-size:0.8rem;flex:1">{{ bioStatus }}</span>
                <button class="btn" @click="cancelBioEdit">{{ t('common.cancel') }}</button>
                <button class="btn btn-primary" @click="saveBio">{{ t('common.save') }}</button>
              </div>
            </div>
          </div>

          <div v-if="devData.donation_filename || isOwnProfile" class="donation-section">
            <div class="section-title">
              💖 {{ t('dev.donation_title') }}
              <button v-if="isOwnProfile" class="btn" style="padding:3px 10px;font-size:0.8rem" @click="uploadDonationCode">
                {{ devData.donation_filename ? t('dev.donation_change') : t('dev.donation_upload') }}
              </button>
              <button v-if="isOwnProfile && devData.donation_filename" class="btn" style="padding:3px 10px;font-size:0.8rem" @click="deleteDonationCode">
                {{ t('common.delete') }}
              </button>
            </div>
            <div v-if="devData.donation_filename" class="donation-card">
              <p>{{ t('dev.donation_hint') }}</p>
              <button class="btn btn-primary" @click="showDonation = true">💖 {{ t('dev.donation_view') }}</button>
            </div>
            <div v-else-if="isOwnProfile" class="donation-empty">{{ t('dev.donation_empty') }}</div>
          </div>

        </div>
      </details>

      <div class="profile-plugins-title section-title">
        🧩 {{ t('dev.plugins_title') }}
        <button v-if="isOwnProfile" type="button" class="btn" @click="toggleManageMode">
          {{ manageMode ? t('dev.exit_manage') : t('dev.manage_plugins') }}
        </button>
      </div>
      <PluginCatalog ref="catalog" :author="targetUser" :selectable="manageMode && !!isOwnProfile"
        v-model:selected="selectedPlugins" :cover-revisions="coverRevisions" @need-login="showLogin = true">
        <template v-if="manageMode && isOwnProfile" #manage>
          <div id="manageToolbar" class="manage-toolbar">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <button class="btn-sm" style="border-color:#4a9eff" @click="selectAllPlugins">{{ t('store.admin.select_all') }}</button>
              <button class="btn-sm" style="border-color:#666" @click="deselectAllPlugins">{{ t('dev.deselect') }}</button>
              <span style="color:var(--text-dim);margin:0 8px">{{ t('dev.selected_count', { count: selectionCount }) }}</span>
              <div style="flex:1"></div>
              <button class="btn-sm" style="border-color:#ffa94d;color:#ffa94d" :disabled="selectionCount === 0" @click="batchChangeCover">📷 {{ t('dev.batch_cover') }}</button>
              <button class="btn-sm btn-danger-sm" :disabled="selectionCount === 0" @click="batchDelete">🗑 {{ t('dev.delete_selected') }}</button>
              <button class="btn-sm" style="border-color:#51cf66;color:#51cf66" @click="toggleManageMode">{{ t('dev.exit_manage') }}</button>
            </div>
          </div>
        </template>
      </PluginCatalog>
    </div>

    <!-- Donation code modal -->
    <Teleport to="body">
      <div class="modal-backdrop" :class="{ show: showDonation }" @click.self="showDonation = false">
        <div class="modal donation-modal">
          <div class="modal-header">
            <h3>💖 {{ t('dev.donation_title') }}</h3>
            <button class="modal-close" @click="showDonation = false">×</button>
          </div>
          <img v-if="showDonation && devData?.donation_filename" :src="donationCodeUrl() + '?t=' + devData.donation_filename" :alt="t('dev.donation_alt')" />
          <p>{{ t('dev.donation_scan_hint') }}</p>
        </div>
      </div>
    </Teleport>

    <LoginDialog :open="showLogin" @close="showLogin = false" @authenticated="onAuthenticated" />
  </main>
</template>

<style scoped>
:global(body:has(#app > .developer-page)) { padding-bottom: 0; overflow: hidden; }
:global(#app:has(> .developer-page)) { height: 100dvh; display: grid; grid-template-rows: auto minmax(0, 1fr); }
.developer-page { width: 100%; max-width: none; min-width: 0; min-height: 0; }
.profile-content { height: 100%; display: flex; flex-direction: column; }
.profile-content.has-banner {
  --surface: color-mix(in srgb, var(--surface-solid) 70%, transparent);
  --accent: var(--banner-accent);
  --text-dim: #b8bec8;
  --text-strong: #fff;
}
.profile-content.has-banner :deep(.card-cover-placeholder) {
  background-color: color-mix(in srgb, var(--code-bg) 48%, transparent);
}
.profile-content.has-banner :deep(.catalog-tools input[type="search"]),
.profile-content.has-banner :is(.bio-editor textarea, .manage-toolbar) {
  background-color: color-mix(in srgb, var(--bg) 78%, transparent);
}
.profile-content.has-banner :deep(.sidebar-content.open) {
  background-color: color-mix(in srgb, var(--surface-solid) 94%, transparent);
}
.profile-more { margin-bottom: 6px; }
.profile-more summary { width: fit-content; cursor: pointer; color: var(--accent); }
.profile-more-content { overflow: auto; overscroll-behavior: contain; max-height: 29dvh; padding: 6px 8px; padding-inline-end: max(8px, var(--scrollbar-overlay-inset)); }
.profile-plugins-title { margin: 4px 0; justify-content: space-between; }
.profile-plugins-title .btn { padding: 3px 10px; font-size: .82rem; }
@media (max-width: 760px) {
  .profile-content .profile-header { gap: 8px; }
  .profile-content .profile-avatar { width: 38px; height: 38px; }
  .profile-content .profile-avatar-placeholder { font-size: 1.25rem; }
  .profile-content .profile-display-name { font-size: 1.1rem; }
  .profile-content .profile-info { min-width: 100px; }
  .profile-username { margin-bottom: 0; }
}
.page-background { position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: -1; background: var(--bg); }
.page-background-image { position: absolute; inset: 0; background-size: cover; background-position: center; opacity: .82; filter: brightness(.6); }
.page-background-overlay { position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: linear-gradient(to bottom, color-mix(in srgb, var(--profile-overlay) 50%, transparent) 0%, color-mix(in srgb, var(--profile-overlay) 80%, transparent) 50%, color-mix(in srgb, var(--profile-overlay) 95%, transparent) 100%); }
.page-background.has-banner .page-background-overlay {
  background: linear-gradient(to bottom, color-mix(in srgb, var(--profile-overlay) 50%, transparent), color-mix(in srgb, var(--profile-overlay) 48%, transparent) 50%, color-mix(in srgb, var(--profile-overlay) 58%, transparent));
}
.banner-edit-inline { margin-bottom: 12px; display: flex; justify-content: flex-end; }
.profile-header { display: flex; align-items: flex-start; gap: 14px; padding: 8px 0; border-bottom: 1px solid var(--border); margin-bottom: 6px; flex-wrap: wrap; }
.profile-avatar { width: 80px; height: 80px; border-radius: 50%; background: var(--surface); border: 2px solid var(--border); overflow: hidden; flex-shrink: 0; position: relative; }
.profile-avatar.can-edit { cursor: pointer; }
.profile-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
.profile-avatar-placeholder { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; font-size: 2.5rem; }
.avatar-edit-overlay { position: absolute; inset: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; opacity: 0; transition: opacity .2s; color: #fff; font-size: 0.7rem; border-radius: 50%; }
.profile-avatar:hover .avatar-edit-overlay { opacity: 1; }
.profile-info { flex: 1; min-width: 200px; }
.profile-display-name { overflow-wrap: anywhere; font-size: 1.8rem; font-weight: 700; color: var(--text-strong); margin-bottom: 2px; display: flex; align-items: center; gap: 10px; }
.profile-username { font-size: 0.85rem; color: var(--text-dim); margin-bottom: 8px; }
.edit-profile-btn { padding: 2px 8px; font-size: 0.75rem; margin-left: 8px; }
.social-links { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
.social-link { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 6px; font-size: 0.8rem; color: var(--text-dim); background: var(--surface); border: 1px solid var(--border); text-decoration: none; transition: all .15s; }
.social-link:hover { color: var(--accent); border-color: var(--accent); text-decoration: none; }
.level-badge { font-size: 0.82rem; padding: 3px 10px; border-radius: 12px; font-weight: 600; border: 1px solid; }
.level-1 { color: #a3e635; border-color: #4d7c0f; background: #1a2e0a; }
.level-2 { color: #fbbf24; border-color: #92400e; background: #2a1a05; }
.level-3 { color: #f97316; border-color: #9a3412; background: #2a1005; }
.level-4 { color: #60a5fa; border-color: #1d4ed8; background: #0a1a3a; }
.level-5 { color: #e879f9; border-color: #7e22ce; background: #1a0a2a; }
.profile-stats { display: flex; gap: 20px; flex-wrap: wrap; margin-top: 8px; }
.stat-item { font-size: 0.85rem; color: var(--text-dim); }
.stat-item strong { color: var(--text); font-size: 1rem; display: block; }
.profile-actions { display: flex; gap: 8px; align-items: flex-start; flex-wrap: wrap; }
.score-section { margin-bottom: 24px; }
.score-label { font-size: 0.82rem; color: var(--text-dim); margin-bottom: 6px; display: flex; justify-content: space-between; }
.score-bar { height: 6px; background: var(--border); border-radius: 3px; overflow: hidden; }
.score-fill { height: 100%; border-radius: 3px; background: linear-gradient(90deg, var(--accent) 0%, var(--accent2) 100%); transition: width .6s ease; }
.level-milestones { display: flex; justify-content: space-between; font-size: 0.72rem; color: var(--text-dim); margin-top: 4px; }
.bio-section { margin-bottom: 28px; }
.donation-section { margin-bottom: 28px; }
.donation-card { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 14px 16px; }
.donation-card p, .donation-empty { color: var(--text-dim); font-size: 0.88rem; margin: 0; }
.donation-modal { max-width: 520px; text-align: center; }
.donation-modal img { display: block; max-width: min(100%, 420px); max-height: 65vh; margin: 0 auto; object-fit: contain; background: #fff; border-radius: 6px; }
.donation-modal p { color: var(--text-dim); margin: 14px 0 0; font-size: .86rem; }
.section-title { font-size: 1rem; font-weight: 700; color: var(--text-strong); margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }
.bio-content { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 16px 20px; line-height: 1.75; font-size: 0.9rem; min-height: 60px; }
.bio-content.empty { color: var(--text-dim); font-style: italic; }
.bio-editor { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 12px; }
.bio-editor textarea { background: var(--bg); }
.manage-toolbar { background: var(--surface-inset); border: 1px solid var(--border); border-radius: 8px; padding: 12px; margin-bottom: 16px; }
.bio-editor-hint { font-size: 0.78rem; color: var(--text-dim); margin-top: 6px; }
.bio-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 8px; }
.btn-sm { padding: 3px 9px; font-size: 0.78rem; border-radius: 4px; border: 1px solid var(--border); background: var(--surface); color: var(--text-dim); cursor: pointer; font-family: inherit; transition: all .15s; text-decoration: none; display: inline-block; }
.btn-sm:hover { background: var(--surface-hover); color: var(--text); text-decoration: none; }
.btn-follow-dev { padding: 8px 16px; border: 1px solid #6c5ce7; background: #1e1845; color: #a29bfe; cursor: pointer; border-radius: 4px; font-size: 0.9rem; transition: all .2s; }
.btn-follow-dev:hover { background: #2d1f6e; transform: translateY(-1px); }
.btn-follow-dev.following { border-color: #a29bfe; color: #fff; background: #6c5ce7; }
.modal-backdrop { display: none; position: fixed; inset: 0; background: var(--overlay); z-index: 100; align-items: center; justify-content: center; padding: 16px; }
.modal-backdrop.show { display: flex; }
.modal { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 24px 28px; max-width: 860px; width: 100%; box-shadow: 0 12px 40px var(--shadow-color); }
.modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }
.modal-header h3 { margin: 0; font-size: 1.05rem; color: var(--text-strong); }
.modal-close { background: none; border: none; font-size: 22px; cursor: pointer; color: var(--text-dim); line-height: 1; transition: color .15s; }
.modal-close:hover { color: var(--text-strong); }
.not-found { text-align: center; padding: 80px 20px; color: var(--text-dim); }
.not-found h2 { color: var(--text-strong); margin-bottom: 12px; }
</style>
