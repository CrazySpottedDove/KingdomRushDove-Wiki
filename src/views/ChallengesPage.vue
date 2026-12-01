<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import LoginDialog from '../components/LoginDialog.vue'
import { useAuthStore, type UserAuth } from '../stores/auth'
import { mdToHtml } from '../utils/markdown'
import { t } from '../i18n'

const auth = useAuthStore()
const PAGE_SIZE = 12

const currentSort = ref<'default' | 'hot' | 'newest'>('default')
const currentPage = ref(1)
const currentSearch = ref('')
const totalChallenges = ref(0)
const currentItems = ref<any[]>([])
const loading = ref(true)
const loadError = ref('')

const challengeTitle = ref('')
const challengeContent = ref('')
const publishStatus = ref('')
const publishStatusColor = ref('')

const showUserModal = ref(false)
const showPublish = ref(false)
const publishVisible = computed(() => showPublish.value && auth.isLoggedIn)
const showAdminModal = ref(false)
const adminTokenInput = ref('')
const adminErr = ref('')
const adminSubmitting = ref(false)
const adminTokenInputRef = ref<HTMLInputElement | null>(null)

const showCommentsModal = ref(false)
const commentChallengeId = ref<number | null>(null)
const commentChallengeTitle = ref('')
const comments = ref<any[]>([])
const loadingComments = ref(false)
const commentContent = ref('')
const commentStatus = ref('')
const commentStatusColor = ref('')

let searchTimer: ReturnType<typeof setTimeout> | null = null

const totalPages = computed(() => Math.max(1, Math.ceil(totalChallenges.value / PAGE_SIZE)))

const adminBtnLabel = computed(() => (auth.adminToken ? t('store.admin.exit') : t('store.admin.enter')))

function fmtDate(s: string | null | undefined): string {
  return s ? s.slice(0, 16).replace('T', ' ') : '—'
}

async function fetchPage() {
  loading.value = true
  loadError.value = ''
  const params = new URLSearchParams({
    sort: currentSort.value,
    page: String(currentPage.value),
    limit: String(PAGE_SIZE),
  })
  if (currentSearch.value.trim()) params.set('q', currentSearch.value.trim())
  try {
    const resp = await fetch('/challenges/list?' + params)
    if (!resp.ok) throw new Error(await resp.text())
    const data = await resp.json()
    totalChallenges.value = data.total || 0
    currentItems.value = data.items || []
  } catch (e: any) {
    loadError.value = t('challenge.load_failed', { error: e.message || t('common.unknown') })
  } finally {
    loading.value = false
  }
}

function setPage(p: number) {
  if (p < 1 || p > totalPages.value) return
  currentPage.value = p
  fetchPage()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function setSort(mode: 'default' | 'hot' | 'newest') {
  currentSort.value = mode
  currentPage.value = 1
  fetchPage()
}

function onSearch() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    currentPage.value = 1
    fetchPage()
  }, 350)
}

function toggleUser() {
  if (auth.isLoggedIn) {
    showPublish.value = false
    auth.clearUserAuth()
    fetchPage()
    return
  }
  showUserModal.value = true
}

function toggleAdmin() {
  if (auth.adminToken) {
    auth.clearAdminToken()
    return
  }
  adminErr.value = ''
  adminTokenInput.value = ''
  showAdminModal.value = true
  nextTick(() => adminTokenInputRef.value?.focus())
}

async function confirmAdmin() {
  const token = adminTokenInput.value.trim()
  if (!token) {
    adminErr.value = t('store.admin.token_required')
    return
  }
  adminSubmitting.value = true
  adminErr.value = ''
  try {
    const resp = await fetch('/api/admin/traffic?hours=1&days=1', {
      headers: { 'X-Admin-Token': token },
    })
    if (!resp.ok) {
      adminErr.value = resp.status === 401 ? t('store.admin.bad_token') : t('store.admin.verify_failed')
      return
    }
    auth.setAdminToken(token)
    showAdminModal.value = false
  } catch {
    adminErr.value = t('store.network_error_retry')
  } finally {
    adminSubmitting.value = false
  }
}

function closeLogin() {
  showUserModal.value = false
  if (!auth.isLoggedIn) showPublish.value = false
}

async function onAuthenticated(user: UserAuth) {
  await auth.loadChallengeLikes(user.token)
  fetchPage()
}

function togglePublish() {
  showPublish.value = !publishVisible.value
  if (!auth.isLoggedIn) showUserModal.value = true
}

async function createChallenge() {
  const title = challengeTitle.value.trim()
  const content_md = challengeContent.value.trim()
  if (!auth.isLoggedIn) {
    publishStatusColor.value = 'var(--danger)'
    publishStatus.value = t('challenge.need_login')
    return
  }
  if (!title || !content_md) {
    publishStatusColor.value = 'var(--danger)'
    publishStatus.value = t('challenge.title_content_required')
    return
  }
  publishStatusColor.value = 'var(--text-dim)'
  publishStatus.value = t('challenge.posting')
  try {
    const resp = await fetch('/challenges', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...auth.bearerHeaders(),
      },
      body: JSON.stringify({ title, content_md }),
    })
    if (!resp.ok) {
      if (resp.status === 401) auth.clearUserAuth()
      publishStatusColor.value = 'var(--danger)'
      publishStatus.value = '❌ ' + (await resp.text())
      return
    }
    challengeTitle.value = ''
    challengeContent.value = ''
    publishStatusColor.value = 'var(--accent2)'
    publishStatus.value = t('challenge.published')
    currentPage.value = 1
    await fetchPage()
    setTimeout(() => { publishStatus.value = '' }, 1500)
  } catch (e: any) {
    publishStatusColor.value = 'var(--danger)'
    publishStatus.value = t('challenge.network_error_detail', { error: e.message })
  }
}

async function deleteChallenge(id: number) {
  if (!confirm(t('challenge.delete_confirm'))) return
  try {
    const resp = await fetch(`/challenges/${id}`, {
      method: 'DELETE',
      headers: { ...auth.bearerHeaders(), ...auth.adminHeaders() },
    })
    if (!resp.ok) {
      if (resp.status === 401) auth.clearUserAuth()
      if (resp.status === 401 || resp.status === 403) auth.clearAdminToken()
      alert('❌ ' + (await resp.text()))
      return
    }
    await fetchPage()
  } catch (e: any) {
    alert(t('challenge.network_error_detail', { error: e.message }))
  }
}

async function toggleLike(id: number) {
  if (!auth.isLoggedIn) {
    toggleUser()
    return
  }
  const liked = auth.myChallengeLikes.has(id)
  try {
    const resp = await fetch(`/challenges/${id}/like`, {
      method: liked ? 'DELETE' : 'POST',
      headers: auth.bearerHeaders(),
    })
    if (!resp.ok) {
      if (resp.status === 401) auth.clearUserAuth()
      alert('❌ ' + (await resp.text()))
      return
    }
    const data = await resp.json()
    if (liked) auth.myChallengeLikes.delete(id)
    else auth.myChallengeLikes.add(id)
    const item = currentItems.value.find((x: any) => x.id === id)
    if (item) item.like_count = data.like_count
  } catch (e: any) {
    alert(t('challenge.network_error_detail', { error: e.message }))
  }
}

async function openComments(id: number, title: string) {
  commentChallengeId.value = id
  commentChallengeTitle.value = title
  comments.value = []
  loadingComments.value = true
  commentContent.value = ''
  commentStatus.value = ''
  showCommentsModal.value = true
  await loadComments(id)
}

async function loadComments(id: number) {
  try {
    const resp = await fetch(`/challenges/${id}/comments`)
    if (!resp.ok) throw new Error(await resp.text())
    comments.value = await resp.json()
  } catch {
    comments.value = []
  } finally {
    loadingComments.value = false
  }
}

async function postComment() {
  const content = commentContent.value.trim()
  if (!content) {
    commentStatus.value = t('challenge.empty_comment')
    commentStatusColor.value = 'var(--danger)'
    return
  }
  commentStatus.value = t('challenge.posting')
  commentStatusColor.value = 'var(--text-dim)'
  try {
    const resp = await fetch(`/challenges/${commentChallengeId.value}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...auth.bearerHeaders(),
      },
      body: JSON.stringify({ content }),
    })
    if (!resp.ok) {
      if (resp.status === 401) auth.clearUserAuth()
      commentStatus.value = '❌ ' + (await resp.text())
      commentStatusColor.value = 'var(--danger)'
      return
    }
    commentStatus.value = ''
    commentContent.value = ''
    await loadComments(commentChallengeId.value!)
    const item = currentItems.value.find((x: any) => x.id === commentChallengeId.value)
    if (item) item.comment_count = (item.comment_count || 0) + 1
  } catch (e: any) {
    commentStatus.value = t('challenge.network_error_detail', { error: e.message })
    commentStatusColor.value = 'var(--danger)'
  }
}

onMounted(async () => {
  await auth.restoreSession('challenges')
  await fetchPage()
})
</script>

<template>
  <main class="page-wrap challenges-page">
    <div class="top-bar">
      <h1>{{ t('challenge.title') }}</h1>
      <div class="top-bar-actions">
        <button type="button" class="btn" aria-controls="challenge-publish" :aria-expanded="publishVisible" @click="togglePublish">{{ t('challenge.post.title') }}</button>
        <button class="btn btn-admin" :class="{ active: auth.isAdmin }" @click="toggleAdmin">
          {{ adminBtnLabel }}
        </button>
        <button class="btn" :class="{ active: auth.isLoggedIn }" @click="toggleUser">
          {{ auth.isLoggedIn ? t('challenge.hero.logged_in', { name: auth.userAuth!.username }) : t('challenge.hero.login') }}
        </button>
      </div>
    </div>

    <section v-show="publishVisible" id="challenge-publish" class="publish-box">
      <h2>{{ t('challenge.post.title') }}</h2>
      <details class="challenge-rules">
        <summary>{{ t('challenge.notice.title') }}</summary>
        <ul>
          <li>{{ t('challenge.notice.1') }}</li>
          <li>{{ t('challenge.notice.2') }}</li>
          <li>{{ t('challenge.notice.3') }}</li>
          <li>{{ t('challenge.notice.4') }}</li>
        </ul>
      </details>
      <label for="challenge-title">{{ t('challenge.field.title') }}</label>
      <input id="challenge-title" type="text" v-model="challengeTitle" :placeholder="t('challenge.title_placeholder')" maxlength="120" />
      <div style="height: 8px"></div>
      <label for="challenge-content">{{ t('challenge.field.content') }}</label>
      <textarea id="challenge-content" v-model="challengeContent" :placeholder="t('challenge.content_placeholder')"></textarea>
      <div class="publish-hint">
        {{ t('challenge.example') }}
      </div>
      <div class="publish-actions">
        <span class="publish-hint" :style="{ color: publishStatusColor }">{{ publishStatus }}</span>
        <button class="btn btn-primary" @click="createChallenge">{{ t('challenge.publish') }}</button>
      </div>
    </section>

    <div class="tools-row">
      <input type="search" id="searchBox" :placeholder="t('challenge.search_placeholder')" :aria-label="t('challenge.search_placeholder')" v-model="currentSearch" @input="onSearch" />
      <button class="btn" :class="{ active: currentSort === 'default' }" @click="setSort('default')">{{ t('challenge.sort.default') }}</button>
      <button class="btn" :class="{ active: currentSort === 'hot' }" @click="setSort('hot')">{{ t('challenge.sort.hot') }}</button>
      <button class="btn" :class="{ active: currentSort === 'newest' }" @click="setSort('newest')">{{ t('challenge.sort.newest') }}</button>
    </div>

    <div class="challenge-grid">
      <template v-if="loading">
        <div style="grid-column:1/-1;text-align:center;color:var(--text-dim);padding:32px 0;">{{ t('common.loading') }}</div>
      </template>
      <template v-else-if="loadError">
        <div style="grid-column:1/-1;text-align:center;color:var(--danger);padding:32px 0;">{{ loadError }}</div>
      </template>
      <template v-else-if="currentItems.length === 0">
        <div style="grid-column:1/-1;text-align:center;color:var(--text-dim);padding:36px 0;">{{ t('challenge.empty') }}</div>
      </template>
      <template v-else>
        <div v-for="c in currentItems" :key="c.id" class="challenge-card">
          <div class="card-head">
            <div class="card-title">{{ c.title }}</div>
            <div class="card-meta">{{ t('challenge.card.meta', { author: c.author, date: fmtDate(c.created_at) }) }}</div>
          </div>
          <div class="card-body" v-html="mdToHtml(c.content_md)"></div>
          <div class="card-footer">
            <div class="card-stats">
              <span>👍 {{ c.like_count || 0 }}</span>
              <span>💬 {{ c.comment_count || 0 }}</span>
            </div>
            <div class="card-actions">
              <button class="btn btn-sm btn-like" :class="{ liked: auth.myChallengeLikes.has(c.id) }" @click="toggleLike(c.id)">{{ auth.myChallengeLikes.has(c.id) ? t('challenge.like.liked') : t('challenge.like.like') }}</button>
              <button class="btn btn-sm" @click="openComments(c.id, c.title)">{{ t('challenge.btn.comments') }}</button>
              <button v-if="auth.isAdmin || auth.userAuth?.username === c.author" class="btn btn-sm btn-danger" @click="deleteChallenge(c.id)">{{ t('challenge.btn.delete') }}</button>
            </div>
          </div>
        </div>
      </template>
    </div>

    <div class="pagination" v-if="totalPages > 1">
      <button class="btn" :disabled="currentPage <= 1" @click="setPage(currentPage - 1)">‹ {{ t('common.prev') }}</button>
      <span style="font-size:0.83rem;color:var(--text-dim)">{{ t('challenge.page_info', { page: currentPage, total: totalPages, count: totalChallenges }) }}</span>
      <button class="btn" :disabled="currentPage >= totalPages" @click="setPage(currentPage + 1)">{{ t('common.next') }} ›</button>
    </div>
  </main>

  <div class="modal-backdrop" :class="{ show: showCommentsModal }" @click.self="showCommentsModal = false">
    <div class="modal">
      <div class="modal-header">
        <h3 id="commentsTitle">{{ t('challenge.comments.title', { title: commentChallengeTitle }) }}</h3>
        <button class="modal-close" @click="showCommentsModal = false">×</button>
      </div>
      <div class="comments-scroll" id="commentsList">
        <div v-if="loadingComments" style="text-align:center;color:var(--text-dim);padding:16px 0;">{{ t('common.loading') }}</div>
        <div v-else-if="comments.length === 0" style="text-align:center;color:var(--text-dim);padding:16px 0;">{{ t('challenge.comments.empty') }}</div>
        <template v-else>
          <div v-for="c in comments" :key="c.id || c.created_at" class="comment">
            <div class="comment-head">
              <span>{{ c.username }}</span>
              <span>{{ fmtDate(c.created_at) }}</span>
            </div>
            <div class="comment-body" v-html="mdToHtml(c.content)"></div>
          </div>
        </template>
      </div>
      <div class="comment-form">
        <template v-if="!auth.isLoggedIn">
          <p style="text-align:center;color:var(--text-dim);font-size:0.84rem;margin:4px 0;">
            <a href="javascript:void(0)" @click="showCommentsModal = false; toggleUser()" style="color:var(--accent2);">{{ t('challenge.comment_login.before') }}</a>{{ t('challenge.comment_login.after') }}
          </p>
        </template>
        <template v-else>
          <textarea v-model="commentContent" :placeholder="t('challenge.comment_placeholder')"></textarea>
          <div class="comment-form-actions">
            <span style="font-size:0.8rem;flex:1;" :style="{ color: commentStatusColor || 'var(--text-dim)' }">{{ commentStatus }}</span>
            <button class="btn btn-primary" @click="postComment">{{ t('challenge.comment.publish') }}</button>
          </div>
        </template>
      </div>
    </div>
  </div>

  <div class="modal-backdrop" :class="{ show: showAdminModal }" @click.self="showAdminModal = false">
    <div class="modal" style="width: min(440px, 96vw)">
      <div class="modal-header">
        <h3>{{ t('store.admin.title') }}</h3>
        <button class="modal-close" @click="showAdminModal = false">×</button>
      </div>
      <p class="publish-hint" style="margin-top:0;">{{ t('challenge.admin.hint') }}</p>
      <label>{{ t('store.admin.token_placeholder') }}</label>
      <input
        ref="adminTokenInputRef"
        type="password"
        v-model="adminTokenInput"
        :placeholder="t('store.admin.token_placeholder')"
        @keydown.enter="confirmAdmin"
      />
      <div class="modal-btns">
        <button class="btn" @click="showAdminModal = false">{{ t('common.cancel') }}</button>
        <button class="btn btn-primary" :disabled="adminSubmitting" @click="confirmAdmin">
          {{ adminSubmitting ? t('traffic.auth.submitting') : t('store.admin.confirm') }}
        </button>
      </div>
      <div class="modal-err" v-if="adminErr">{{ adminErr }}</div>
    </div>
  </div>

  <LoginDialog :open="showUserModal" @close="closeLogin" @authenticated="onAuthenticated" />
</template>

<style scoped>
.challenges-page { max-width: 1160px; }
.top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 22px 0 12px;
}
.top-bar h1 {
  font-size: 1.5rem;
  color: var(--text-strong);
  margin: 0;
}
.top-bar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.btn-admin.active {
  border-color: var(--accent2);
  background: var(--accent-tint);
  color: var(--accent2);
}
.challenge-rules { margin-bottom: 12px; color: var(--text-dim); font-size: .9rem; }
.challenge-rules summary { cursor: pointer; }
.challenge-rules ul { margin-bottom: 2px; }
.publish-box {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
  margin-bottom: 14px;
}
.publish-box h2 {
  font-size: 1rem;
  margin: 0 0 8px;
}
.publish-box textarea {
  width: 100%;
  min-height: 180px;
  resize: vertical;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text);
  padding: 10px 12px;
  font-family: inherit;
  font-size: 0.9rem;
  line-height: 1.6;
}
.publish-box textarea:focus {
  outline: none;
  border-color: var(--accent);
}
.publish-hint {
  font-size: 0.82rem;
  color: var(--text-dim);
  margin-top: 6px;
}
.publish-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}
.tools-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.tools-row .btn.active {
  border-color: var(--accent);
  background: var(--accent-tint);
  color: var(--accent);
}
#searchBox {
  flex: 1 1 240px;
  min-width: 0;
}
.challenge-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  gap: 12px;
}
.challenge-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  min-height: 260px;
  overflow: hidden;
}
.challenge-card:hover {
  border-color: var(--accent);
}
.card-head {
  padding: 12px 14px 0;
}
.card-title {
  font-size: 1rem;
  font-weight: 700;
  color: var(--text-strong);
  margin-bottom: 6px;
  word-break: break-word;
}
.card-meta {
  font-size: 0.8rem;
  color: var(--text-dim);
}
.card-body {
  padding: 10px 14px;
  padding-inline-end: max(14px, var(--scrollbar-overlay-inset));
  flex: 1;
  overflow: auto;
  font-size: 0.88rem;
}
.card-body :deep(h1),
.card-body :deep(h2),
.card-body :deep(h3) {
  font-size: 1rem;
  margin: 10px 0 6px;
}
.card-body :deep(p) {
  margin: 0 0 8px;
}
.card-body :deep(pre) {
  padding: 10px 12px;
  font-size: 0.8rem;
}
.card-footer {
  border-top: 1px solid var(--border);
  padding: 10px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.card-stats {
  font-size: 0.82rem;
  color: var(--text-dim);
  display: flex;
  gap: 10px;
}
.card-actions {
  display: flex;
  gap: 6px;
}
.btn-sm {
  padding: 4px 10px;
  font-size: 0.8rem;
}
.btn-like.liked {
  background: var(--danger-tint);
  border-color: var(--danger);
  color: var(--danger);
}
.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 14px;
  flex-wrap: wrap;
}
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: var(--overlay);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 18px;
  z-index: 1000;
}
.modal-backdrop.show {
  display: flex;
}
.modal {
  width: min(760px, 96vw);
  max-height: 90vh;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: auto;
  padding: 14px;
  padding-inline-end: max(14px, var(--scrollbar-overlay-inset));
}
.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}
.modal-close {
  background: transparent;
  border: none;
  color: var(--text-dim);
  font-size: 1.2rem;
  cursor: pointer;
}
.comments-scroll {
  max-height: 52vh;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 10px;
  padding-inline-end: max(10px, var(--scrollbar-overlay-inset));
  background: var(--surface-inset);
}
.comment {
  border-bottom: 1px dashed var(--border);
  padding: 8px 2px;
}
.comment:last-child {
  border-bottom: none;
}
.comment-head {
  display: flex;
  gap: 8px;
  font-size: 0.78rem;
  color: var(--text-dim);
  margin-bottom: 4px;
}
.comment-body :deep(p) {
  margin: 0 0 6px;
}
.comment-body :deep(pre) {
  padding: 8px 10px;
  font-size: 0.8rem;
}
.comment-form {
  margin-top: 10px;
}
.comment-form textarea {
  width: 100%;
  min-height: 90px;
  resize: vertical;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text);
  padding: 8px 10px;
  font-family: inherit;
}
.comment-form-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}
.modal-btns {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 10px;
}
.modal-err {
  margin-top: 8px;
  color: var(--danger);
  font-size: 0.84rem;
}
@media (max-width: 720px) {
  .challenge-grid {
    grid-template-columns: 1fr;
  }
  #searchBox { flex-basis: 100%; }
}
</style>
