<script setup lang="ts">
import { ref, computed, watch, nextTick, onUnmounted } from 'vue'
import { useAuthStore } from '../stores/auth'
import { escHtml, mdToHtml } from '../utils/markdown'
import { t } from '../i18n'
import SiteDialog from './SiteDialog.vue'

const props = withDefaults(defineProps<{
  modelValue: boolean
  entry: string
  pluginName?: string
  pluginAuthor?: string
  kind?: 'plugin' | 'pack'
  inline?: boolean
  commentAnchor?: string
  replyOnArrival?: boolean
}>(), {
  pluginName: '',
  pluginAuthor: '',
  kind: 'plugin',
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'count-change': [entry: string, count: number]
  'close': []
  'need-login': []
}>()

const auth = useAuthStore()
const loading = ref(false)
const listHtml = ref('')
const formHtml = ref('')
const comments = ref<any[]>([])
const commentList = ref<HTMLElement>()
const missingComment = ref(false)
let request: AbortController | undefined

// 插件评论走 /plugins，整合包评论走 /packs（图片上传/访问仍是通用 /plugins/comments/*）
const isPack = computed(() => props.kind === 'pack')
const base = computed(() => (props.kind === 'pack' ? '/packs' : '/plugins'))

// 窗口内联回调按 kind 加前缀，避免同一页面两个弹窗实例互相覆盖
function winFn(name: string): string {
  return (isPack.value ? '__pack' : '__') + name.charAt(0).toUpperCase() + name.slice(1)
}

function close() {
  emit('update:modelValue', false)
  emit('close')
}

function findPluginAuthor(): string {
  return props.pluginAuthor || ''
}

function renderCommentItemHtml(c: any, isReply: boolean, pluginAuthor: string): string {
  const tagMap: Record<string, [string, string]> = {
    bug: ['tag-badge tag-bug', t('comments.tag.bug')],
    suggestion: ['tag-badge tag-suggestion', t('comments.tag.suggestion')],
    general: ['tag-badge tag-general', '💬'],
  }
  const [tagCls, tagLabel] = tagMap[c.tag] || tagMap.general
  const resolvedBadge = c.tag === 'bug' && c.resolved
    ? '<span class="resolved-badge">' + t('comments.resolved') + '</span>' : ''
  const canDel = auth.isAdmin ||
    (auth.userAuth && (auth.userAuth.username === c.username || auth.userAuth.username === pluginAuthor))
  const canResolve = !isReply && c.tag === 'bug' && auth.userAuth && auth.userAuth.username === pluginAuthor
  const delBtn = canDel
    ? `<button class="btn-cmt-sm btn-cmt-danger" onclick="window.${winFn('deleteCmt')}('${escHtml(c.entry)}',${c.id})">🗑</button>` : ''
  const resBtn = canResolve
    ? c.resolved
      ? `<button class="btn-cmt-sm btn-cmt-resolve" onclick="window.${winFn('toggleResolve')}('${escHtml(c.entry)}',${c.id},false)">${t('comments.unresolve')}</button>`
      : `<button class="btn-cmt-sm btn-cmt-resolve" onclick="window.${winFn('toggleResolve')}('${escHtml(c.entry)}',${c.id},true)">${t('comments.mark_resolved')}</button>`
    : ''
  const md = mdToHtml(c.content)
  const canReply = !isReply || !isPack.value
  const replyBtn = canReply
    ? `<button class="btn-cmt-sm" onclick="window.${winFn('openReply')}(${c.id})">${t('comments.reply')}</button>` : ''
  const repliesHtml = !isReply
    ? `
    <div class="comment-replies" id="replies-${c.id}">
      ${(c.replies || []).map((r: any) => renderCommentItemHtml(r, true, pluginAuthor)).join('')}
    </div>`
    : ''
  const replyForm = canReply ? `
    <div class="reply-form" id="reply-form-${c.id}" hidden>
      <label for="reply-content-${c.id}">${escHtml(t('comments.reply_to', { name: c.username }))}</label>
      <textarea rows="2" id="reply-content-${c.id}" placeholder="${t('comments.reply_placeholder')}"></textarea>
      <div style="display:flex;gap:6px;margin-top:6px;justify-content:flex-end">
        <button class="btn-cmt-sm" onclick="window.${winFn('closeReply')}(${c.id})">${t('common.cancel')}</button>
        <button class="btn btn-primary" style="padding:2px 10px;font-size:0.8rem" onclick="window.${winFn('submitReply')}(${c.id},${c.parent_id ?? c.id})">${t('comments.reply')}</button>
      </div>
    </div>`
    : ''
  return `<div class="comment${isReply ? ' comment-reply' : ''}" id="comment-${c.id}" tabindex="-1">
    <div class="comment-header">
      <span class="${tagCls}">${tagLabel}</span>${resolvedBadge}
      <span class="comment-author">${escHtml(c.username)}</span>
      <span class="comment-time">${c.created_at}</span>
      ${delBtn}${resBtn}
    </div>
    <div class="comment-body">${md}</div>
    <div class="comment-actions">${replyBtn}</div>
    ${replyForm}
    ${repliesHtml}
  </div>`
}

function renderPanel() {
  const pluginAuthor = findPluginAuthor()
  if (comments.value.length === 0) {
    listHtml.value = '<div class="comments-empty">' + t('comments.no_comments') + '</div>'
  } else {
    listHtml.value = comments.value
      .map((c: any) => renderCommentItemHtml(c, false, pluginAuthor))
      .join('')
  }
  if (auth.userAuth) {
    formHtml.value = `<div class="comment-form">
      <div class="comment-form-row">
        <span style="font-size:0.83rem;color:var(--text-dim)">${t('comments.post_comment')}</span>
        <select id="commentTag">
          <option value="general">${t('comments.tag.general_label')}</option>
          <option value="bug">${t('comments.tag.bug_label')}</option>
          <option value="suggestion">${t('comments.tag.suggestion_label')}</option>
        </select>
      </div>
      <textarea id="commentContent" rows="3" placeholder="${t('comments.content_placeholder')}"></textarea>
      <div class="comment-form-row" style="margin-top:6px;justify-content:flex-end">
        <span id="commentStatus" style="font-size:0.8rem;flex:1"></span>
        <button class="btn btn-primary" style="padding:4px 14px;font-size:0.83rem" onclick="window.${winFn('postComment')}('${props.entry}')">${t('comments.publish')}</button>
      </div>
    </div>`
    nextTick(() => {
      const ta = document.getElementById('commentContent') as HTMLTextAreaElement
      if (ta) bindImageUpload(ta, () => ta.value, (v) => { ta.value = v })
    })
  } else {
    formHtml.value = `<div class="comment-form">
      <p style="color:var(--text-dim);font-size:0.86rem;text-align:center">
        <a href="javascript:void(0)" onclick="window.${winFn('commentsNeedLogin')}()" style="color:var(--accent2)">${t('comments.login_required.before')}</a>${t('comments.login_required.after')}
      </p>
    </div>`
  }
}

async function load() {
  if ((!props.modelValue && !props.inline) || !props.entry) return
  request?.abort()
  const pending = new AbortController()
  request = pending
  const entry = props.entry
  loading.value = true
  listHtml.value = '<div style="text-align:center;padding:20px;color:var(--text-dim)">' + t('common.loading') + '</div>'
  formHtml.value = ''
  try {
    const resp = await fetch(base.value + '/' + encodeURIComponent(entry) + '/comments', { signal: pending.signal })
    if (pending.signal.aborted) return
    if (resp.ok) {
      const data = await resp.json()
      if (pending.signal.aborted) return
      comments.value = data
      renderPanel()
      if (props.inline) {
        const count = comments.value.reduce((total, comment) => total + 1 + (comment.replies?.length || 0), 0)
        emit('count-change', entry, count)
      }
    } else {
      listHtml.value = '<div style="text-align:center;padding:30px;color:var(--danger)">' + t('common.load_failed') + '</div>'
    }
  } catch {
    if (pending.signal.aborted) return
    listHtml.value = '<div style="text-align:center;padding:30px;color:var(--danger)">' + t('common.network_error') + '</div>'
  } finally {
    if (request === pending) loading.value = false
  }
}

watch(() => [props.modelValue, props.entry] as const, ([show, entry], previous) => {
  if (show && (!props.inline || !formHtml.value || entry !== previous?.[1])) load()
}, { immediate: true })

function findComment(anchor: string) {
  const selector = '.comment#' + CSS.escape(anchor)
  return commentList.value?.querySelector<HTMLElement>(
    `:scope > ${selector}, :scope > .comment > .comment-replies > ${selector}`,
  )
}

function replyForm(id: number) {
  return findComment('comment-' + id)?.querySelector<HTMLElement>(':scope > .reply-form')
}

// 一次消息跳转只打开一次，提交后刷新列表或切换标签时不再弹出。
let openedReplyAnchor: string | undefined
watch([
  () => props.modelValue, () => props.commentAnchor, loading, listHtml, () => props.replyOnArrival, () => auth.isLoggedIn,
], ([open, anchor, busy], [wasOpen, oldAnchor, wasBusy]) => {
  if (!props.replyOnArrival || anchor !== oldAnchor) openedReplyAnchor = undefined
  const list = commentList.value
  missingComment.value = false
  if (!list) return
  list.querySelector('.comment-highlight')?.classList.remove('comment-highlight')
  if (!open || !anchor || busy) return

  const comment = findComment(anchor)
  missingComment.value = !comment && !!formHtml.value
  comment?.classList.add('comment-highlight')
  if (comment && props.replyOnArrival && auth.isLoggedIn && openedReplyAnchor !== anchor) {
    openedReplyAnchor = anchor
    openReply(Number(anchor.slice('comment-'.length)), true)
    return
  }
  if (open === wasOpen && anchor === oldAnchor && busy === wasBusy && document.activeElement !== document.body) return
  const target = comment ?? list
  target.focus({ preventScroll: true })
  target.scrollIntoView({ block: 'start' })
}, { flush: 'post' })

watch(() => auth.userAuth?.token, () => {
  if (props.inline && formHtml.value) renderPanel()
})

function openReply(id: number, force = false) {
  if (!auth.userAuth) {
    ;(window as any)[winFn('commentsNeedLogin')]()
    return
  }
  const form = replyForm(id)
  if (!form) return
  commentList.value?.querySelectorAll<HTMLElement>('.reply-form:not([hidden])').forEach(el => {
    if (el !== form) el.hidden = true
  })
  form.hidden = !force && !form.hidden
  if (!form.hidden) {
    const ta = form.querySelector('textarea')
    if (ta) {
      form.scrollIntoView({ block: force ? 'center' : 'nearest' })
      ta.focus({ preventScroll: true })
      bindImageUpload(ta, () => ta.value, (v) => { ta.value = v })
    }
  }
}

function closeReply(id: number) {
  const form = replyForm(id)
  if (form) form.hidden = true
}

async function postComment(entry: string) {
  const ta = document.getElementById('commentContent') as HTMLTextAreaElement
  const sel = document.getElementById('commentTag') as HTMLSelectElement
  const statusEl = document.getElementById('commentStatus') as HTMLElement
  const content = ta?.value || ''
  const tag = sel?.value || 'general'
  if (!content.trim()) {
    if (statusEl) statusEl.textContent = t('comments.empty_content')
    return
  }
  if (statusEl) statusEl.textContent = t('comments.posting')
  try {
    const resp = await fetch(base.value + '/' + encodeURIComponent(entry) + '/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth.bearerHeaders() } as Record<string, string>,
      body: JSON.stringify({ tag, content, parent_id: null }),
    })
    if (resp.ok) {
      if (statusEl) statusEl.textContent = ''
      await load()
      if (!props.inline) emit('count-change', entry, comments.value.length)
    } else if (resp.status === 401) {
      auth.clearUserAuth()
      if (statusEl) statusEl.textContent = t('comments.login_expired')
    } else {
      if (statusEl) statusEl.textContent = '❌ ' + (await resp.text())
    }
  } catch (e: any) {
    if (statusEl) statusEl.textContent = t('comments.network_error_detail', { error: e.message })
  }
}

async function submitReply(id: number, parentId: number) {
  if (!auth.userAuth) {
    ;(window as any)[winFn('commentsNeedLogin')]()
    return
  }
  const entry = props.entry
  const ta = replyForm(id)?.querySelector('textarea')
  const content = ta?.value.trim() || ''
  if (!content) return
  try {
    const resp = await fetch(base.value + '/' + encodeURIComponent(entry) + '/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth.bearerHeaders() } as Record<string, string>,
      body: JSON.stringify({ tag: 'general', content, parent_id: parentId, reply_to_id: id === parentId ? undefined : id }),
    })
    if (resp.ok) {
      closeReply(id)
      await load()
      if (!props.inline) emit('count-change', entry, comments.value.length)
    } else if (resp.status === 401) {
      auth.clearUserAuth()
      alert(t('comments.login_expired_plain'))
    } else {
      alert('❌ ' + (await resp.text()))
    }
  } catch (e: any) {
    alert(t('comments.network_error_detail', { error: e.message }))
  }
}

async function deleteCmt(entry: string, id: number) {
  if (!confirm(t('comments.delete_confirm'))) return
  const headers = auth.bearerHeaders()
  try {
    const resp = await fetch(base.value + `/${encodeURIComponent(entry)}/comments/${id}`, {
      method: 'DELETE',
      headers: headers as Record<string, string>,
    })
    if (resp.ok) {
      await load()
      if (!props.inline) emit('count-change', entry, comments.value.length)
    } else if (resp.status === 401) {
      auth.clearUserAuth()
      alert(t('comments.auth_expired'))
    } else {
      alert('❌ ' + (await resp.text()))
    }
  } catch (e: any) {
    alert(t('comments.network_error_detail', { error: e.message }))
  }
}

async function toggleResolve(entry: string, id: number, resolved: boolean) {
  if (!auth.userAuth) return
  try {
    const resp = await fetch(base.value + `/${encodeURIComponent(entry)}/comments/${id}/resolve`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...auth.bearerHeaders() } as Record<string, string>,
      body: JSON.stringify({ resolved }),
    })
    if (resp.ok) await load()
    else alert('❌ ' + (await resp.text()))
  } catch (e: any) {
    alert(t('comments.network_error_detail', { error: e.message }))
  }
}

function bindImageUpload(ta: HTMLTextAreaElement, getVal: () => string, setVal: (v: string) => void) {
  if ((ta as any)._imgBound) return
  ;(ta as any)._imgBound = true
  async function upload(file: File) {
    if (!auth.userAuth || !file.type.startsWith('image/')) return
    const ph = t('comments.upload_placeholder')
    setVal(getVal() + ph)
    try {
      // 通用图片上传/访问接口（插件与整合包评论共用，路径不变）
      const resp = await fetch('/plugins/comments/upload_image', {
        method: 'POST',
        headers: auth.bearerHeaders() as Record<string, string>,
        body: file,
      })
      if (resp.ok) {
        const { url } = await resp.json()
        const name = file.name.replace(/\.[^.]+$/, '') || 'image'
        setVal(getVal().replace(ph, `![${name}](${url})`))
      } else {
        setVal(getVal().replace(ph, ''))
        alert(t('comments.upload_failed', { error: await resp.text() }))
      }
    } catch (_) {
      setVal(getVal().replace(ph, ''))
    }
  }
  ta.addEventListener('dragover', (e) => { e.preventDefault() })
  ta.addEventListener('drop', (e) => {
    e.preventDefault()
    const file = e.dataTransfer?.files?.[0]
    if (file) upload(file)
  })
  ta.addEventListener('paste', (e) => {
    const item = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/'))
    const file = item?.getAsFile()
    if (file) upload(file)
  })
}

// Expose to inline HTML handlers（按 kind 加前缀注册，避免实例间互相覆盖）
;(window as any)[winFn('commentsNeedLogin')] = () => { emit('need-login') }
;(window as any)[winFn('postComment')] = (entry: string) => postComment(entry)
;(window as any)[winFn('submitReply')] = submitReply
;(window as any)[winFn('openReply')] = openReply
;(window as any)[winFn('closeReply')] = closeReply
;(window as any)[winFn('deleteCmt')] = (entry: string, id: number) => deleteCmt(entry, id)
;(window as any)[winFn('toggleResolve')] = (entry: string, id: number, resolved: boolean) => toggleResolve(entry, id, resolved)

onUnmounted(() => {
  request?.abort()
  for (const name of ['commentsNeedLogin', 'postComment', 'submitReply', 'openReply', 'closeReply', 'deleteCmt', 'toggleResolve']) {
    delete (window as any)[winFn(name)]
  }
})

defineExpose({ reload: load })
</script>

<template>
  <component :is="inline ? 'div' : SiteDialog"
    v-bind="inline
      ? { class: 'inline-comments', hidden: !modelValue }
      : { open: modelValue, size: 'wide', title: t('comments.title', { name: pluginName || entry }) }"
    @close="close">
    <div :class="{ 'inline-comments-content': inline }">
      <p v-if="missingComment" class="comment-unavailable" role="status">{{ t('comments.unavailable') }}</p>
      <div ref="commentList" class="comments-scroll" tabindex="0" :aria-busy="loading" :aria-label="t('common.comments')" v-html="listHtml"></div>
      <div id="commentFormArea" style="margin-top:12px" v-html="formHtml"></div>
    </div>
  </component>
</template>

<style>
.inline-comments-content {
  display: flex;
  flex-direction: column;
  height: min(68dvh, 760px);
  overflow: auto;
  padding-top: 6px;
  padding-inline-end: var(--scrollbar-overlay-inset);
}
.inline-comments .comments-scroll { flex: 1 0 5rem; max-height: none; overscroll-behavior: contain; }
.inline-comments #commentFormArea { flex: none; }
.inline-comments .comments-scroll:has(.reply-form:not([hidden])) + #commentFormArea,
.comment-actions:has(+ .reply-form:not([hidden])) { display: none; }
/* ── Comments ──────────────────────────────────── */
.comments-scroll {
  max-height: 55vh;
  overflow-y: auto;
  padding: 0 2px;
  padding-inline-end: max(2px, var(--scrollbar-overlay-inset));
}
.inline-comments .comments-scroll, .inline-comments .comment { scroll-margin-block-start: 4.5rem; }
.comment-highlight { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 4px; }
.comment-unavailable { margin: 0 0 8px; color: var(--text-dim); }
.comment {
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}
.comment:last-child {
  border-bottom: none;
}
.comment-reply {
  padding: 8px 0 8px 18px;
  border-bottom: none;
  border-left: 2px solid var(--border);
  margin: 6px 0 0 10px;
}
.comment-header {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 5px;
  font-size: 0.8rem;
}
.comment-author {
  color: var(--accent2);
  font-weight: 600;
}
.comment-time {
  color: var(--text-dim);
}
.comment-body {
  font-size: 0.86rem;
  line-height: 1.7;
}
.comment-body p {
  margin: 0 0 0.5em;
}
.comment-body p:last-child {
  margin-bottom: 0;
}
.comment-body pre {
  background: var(--surface-inset);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 12px;
  padding-block-end: max(8px, var(--scrollbar-overlay-inset));
  overflow-x: auto;
  font-size: 0.8rem;
}
.comment-body code {
  background: var(--surface-inset);
  padding: 1px 5px;
  border-radius: 3px;
  font-size: 0.8rem;
}
.comment-body pre code {
  background: none;
  padding: 0;
}
.comment-body img {
  max-width: 100%;
  border-radius: 6px;
  margin: 4px 0;
}
.comment-actions {
  margin-top: 5px;
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
}
.comment-replies {
  margin-top: 2px;
}
.tag-badge {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 10px;
  font-size: 0.72rem;
  font-weight: 600;
}
.tag-general {
  background: var(--surface-hover);
  color: var(--text-dim);
  border: 1px solid var(--border);
}
.tag-bug {
  background: var(--danger-tint);
  color: var(--danger);
  border: 1px solid var(--danger);
}
.tag-suggestion {
  background: color-mix(in srgb, #4dabf7 16%, var(--field-deep));
  color: color-mix(in srgb, #4dabf7 70%, var(--text-strong));
  border: 1px solid color-mix(in srgb, #4dabf7 55%, var(--border));
}
.resolved-badge {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 10px;
  font-size: 0.72rem;
  font-weight: 600;
  background: var(--success-tint);
  color: var(--accent2);
  border: 1px solid var(--accent2);
}
.btn-cmt-sm {
  padding: 2px 7px;
  font-size: 0.75rem;
  border-radius: 4px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-dim);
  cursor: pointer;
  font-family: inherit;
  transition: all 0.15s;
}
.btn-cmt-sm:hover {
  background: var(--surface-hover);
  color: var(--text);
}
.btn-cmt-danger {
  border-color: var(--danger);
  color: var(--danger);
}
.btn-cmt-danger:hover {
  background: var(--danger-tint);
}
.btn-cmt-resolve {
  border-color: var(--accent2);
  color: var(--accent2);
}
.btn-cmt-resolve:hover {
  background: var(--success-tint);
}
.reply-form {
  margin: 6px 0 4px 24px;
  padding: 10px;
  background: var(--surface-inset);
  border-radius: 6px;
  border: 1px solid var(--border);
}
.reply-form label {
  display: block;
  margin-bottom: 6px;
  font-size: 0.83rem;
  color: var(--accent2);
  overflow-wrap: anywhere;
}
.comment-reply .reply-form { margin-inline-start: 0; }
.reply-form textarea,
.comment-form textarea {
  width: 100%;
  box-sizing: border-box;
  background: var(--field-deep);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text);
  padding: 8px 10px;
  font-family: inherit;
  font-size: 0.86rem;
  resize: vertical;
  outline: none;
}
.reply-form textarea:focus,
.comment-form textarea:focus {
  border-color: var(--accent);
}
.reply-form textarea.dragover,
.comment-form textarea.dragover {
  border-color: var(--accent2);
  background: var(--success-tint);
}
.comment-form {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}
.comment-form select {
  background: var(--field-deep);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text);
  padding: 5px 8px;
  font-family: inherit;
  font-size: 0.83rem;
  cursor: pointer;
}
.comment-form-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.comments-empty {
  text-align: center;
  color: var(--text-dim);
  padding: 24px 0;
  font-size: 0.86rem;
}

</style>
