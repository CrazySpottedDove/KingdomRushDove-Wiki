import { computed, reactive } from 'vue'
import { locale, t } from '../i18n'

export const PLUGIN_UPLOAD_MAX_BYTES = 2 * 1024 ** 3
export const PLUGIN_UPLOAD_MAX_LABEL = '2 GiB'
const CHUNK_SIZE = 8 * 1024 ** 2
export const CHUNK_THRESHOLD = 48 * 1024 ** 2

// Covers are shared by both branches and can change without a new plugin version.
const coverRevisions = reactive(new Map<string, number>())

export function pluginCoverRevision(entry: string) {
  const revision = coverRevisions.get(entry)
  if (revision) return revision
  try {
    return Number(sessionStorage.getItem('krdove_cover_' + entry)) || undefined
  } catch {
    return undefined
  }
}

type UploadProgress = (percent: number) => void

async function putChunk(url: string, body: Blob, headers: Record<string, string>) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { method: 'PUT', headers, body, signal: AbortSignal.timeout(180_000) })
      if (attempt === 2 || (response.status < 500 && ![408, 409, 429].includes(response.status))) return response
    } catch (error) {
      if (attempt === 2) throw error
    }
    await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt))
  }
}

export async function uploadPluginFile(
  file: File, headers: Record<string, string>, progress?: UploadProgress, coverEntry?: string,
) {
  if (file.size > PLUGIN_UPLOAD_MAX_BYTES) {
    throw new Error(t(coverEntry ? 'store.cover_too_large' : 'store.zip_too_large', { limit: PLUGIN_UPLOAD_MAX_LABEL }))
  }
  if (file.size < CHUNK_THRESHOLD) {
    const url = coverEntry ? '/plugins/' + encodeURIComponent(coverEntry) + '/cover' : '/plugins/upload'
    return fetch(url, { method: 'POST', headers, body: file })
  }

  const base = '/plugins/upload/chunked/'
  const count = Math.ceil(file.size / CHUNK_SIZE)
  const start = await fetch(base + 'start', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: coverEntry ? 'cover' : 'full', entry: coverEntry, async_upload: headers['X-Upload-Async'] === '1',
      total_size: file.size, total_chunks: count,
    }),
  })
  if (!start.ok) return start
  const { upload_id } = await start.json()
  const session = base + encodeURIComponent(upload_id)
  let completed = false
  try {
    for (let i = 0; i < count; i++) {
      const end = Math.min(file.size, (i + 1) * CHUNK_SIZE)
      const response = await putChunk(session + '/' + i, file.slice(i * CHUNK_SIZE, end), headers)
      if (!response.ok) return response
      progress?.(Math.floor(end / file.size * 100))
    }
    // Only retry a busy assembler. A lost acknowledgement may already have queued the job.
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(session + '/complete', { method: 'POST', headers })
      if (response.status !== 429 || attempt === 4) {
        completed = response.ok
        return response
      }
      await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** attempt))
    }
  } finally {
    if (!completed) void fetch(session, { method: 'DELETE', headers }).catch(() => {})
  }
}

export async function uploadPluginCover(
  entry: string, file: File, headers: Record<string, string>, progress?: UploadProgress,
) {
  const resp = await uploadPluginFile(file, headers, progress, entry)
  if (resp.ok && resp.status !== 202) refreshPluginCover(entry)
  return resp
}

export function refreshPluginCover(entry: string) {
  const revision = Date.now()
  coverRevisions.set(entry, revision)
  try {
    sessionStorage.setItem('krdove_cover_' + entry, String(revision))
  } catch { /* In-memory revisions still work when storage is blocked. */ }
}

const DOWNLOAD_PLATFORMS = [
  ['windows', 'Windows'],
  ['android', 'Android'],
] as const

type DownloadPlatform = typeof DOWNLOAD_PLATFORMS[number][0] | 'full'

const PLATFORM_LABELS = { windows: 'Windows', android: 'Android', linux: 'Linux', macos: 'macOS' } as const
type PluginPlatform = keyof typeof PLATFORM_LABELS
export type PluginSortPlatform = PluginPlatform | 'full'

export interface PluginPackageSizes {
  full: number | null
  platforms: Partial<Record<PluginPlatform, number>>
}

export function pluginSortPlatform(platform: unknown): PluginSortPlatform {
  if (typeof platform !== 'string') return 'windows'
  const name = platform.toLowerCase()
  return (Object.keys(PLATFORM_LABELS) as PluginPlatform[]).find(key => key === name) ?? 'full'
}

export function pluginSortPackage(sizes: PluginPackageSizes | undefined, platform: PluginSortPlatform) {
  if (!sizes) return
  if (platform !== 'full' && sizes.platforms[platform] != null) {
    return { bytes: sizes.platforms[platform], label: PLATFORM_LABELS[platform] }
  }
  if (sizes.full != null) return { bytes: sizes.full, label: t('store.package.full') }
}

export function pluginPackages(sizes?: PluginPackageSizes) {
  const packages: { platform: DownloadPlatform; label: string; bytes: number }[] = []
  if (!sizes) return packages
  for (const [platform, label] of DOWNLOAD_PLATFORMS) {
    const bytes = sizes.platforms[platform]
    if (bytes != null) packages.push({ platform, label, bytes })
  }
  if (sizes.full != null) packages.push({ platform: 'full', label: t('store.package.full'), bytes: sizes.full })
  return packages
}

export type PluginBranch = 'master' | 'dev'
export const PLUGIN_SIZE_SORTS = ['size_asc', 'size_desc'] as const

export interface Plugin {
  entry: string
  name: string
  by: string
  category: string
  branch: PluginBranch
  version: string
  release_version?: string
  desc: string
  filename: string
  downloads: number
  comment_count: number
  like_count: number
  favorite_count: number
  has_cover: boolean
  deprecated: boolean
  deprecated_reason?: string
  published_at: string
  package_sizes?: PluginPackageSizes
}

export const CATEGORIES = [
  { slug: '', icon: '🔍', get name() { return t('category.all') } },
  { slug: 'gameplay', icon: '🎮', get name() { return t('category.gameplay') } },
  { slug: 'cosmetic', icon: '🎨', get name() { return t('category.cosmetic') } },
  { slug: 'display', icon: '🖥️', get name() { return t('category.display') } },
  { slug: 'tower', icon: '🏰', get name() { return t('category.tower') } },
  { slug: 'hero', icon: '🦸', get name() { return t('category.hero') } },
  { slug: 'enemy', icon: '👾', get name() { return t('category.enemy') } },
  { slug: 'level', icon: '🗺️', get name() { return t('category.level') } },
  { slug: 'upgrade', icon: '⚙️', get name() { return t('category.upgrade') } },
  { slug: 'generation', icon: '🧬', get name() { return t('category.generation') } },
  { slug: 'spell', icon: '✨', get name() { return t('category.spell') } },
  { slug: 'other', icon: '📦', get name() { return t('category.other') } },
]
export function getCategory(slug: string) {
  return CATEGORIES.find(category => category.slug === slug) ?? CATEGORIES[CATEGORIES.length - 1]!
}

export function downloadPluginUrl(plugin: Plugin, platform: DownloadPlatform) {
  const params = new URLSearchParams({ branch: plugin.branch })
  if (platform !== 'full') params.set('platform', platform)
  return `/plugins/download/${encodeURIComponent(plugin.filename)}?${params}`
}

const compactCount = computed(() => new Intl.NumberFormat(locale.value, { notation: 'compact', maximumFractionDigits: 1 }))
const exactCount = computed(() => new Intl.NumberFormat(locale.value))

export function formatActivityCount(count: number) {
  return count < 10_000 ? String(count) : compactCount.value.format(count)
}

export function formatExactCount(count: number) {
  return exactCount.value.format(count)
}

export function pluginCommentHash(id: number) {
  return `#comment-${id}`
}

export function pluginCommentAnchor(hash: string) {
  return /^#comment-[1-9]\d*$/.test(hash) ? hash.slice(1) : undefined
}
