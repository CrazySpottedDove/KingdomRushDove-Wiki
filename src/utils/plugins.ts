import { computed, reactive } from 'vue'
import { locale, t } from '../i18n'
import { formatBytes } from './format'

// Match the server's request limit before the cover is resized and encoded.
export const PLUGIN_COVER_MAX_BYTES = 100 * 1024 * 1024
export const PLUGIN_COVER_MAX_LABEL = formatBytes(PLUGIN_COVER_MAX_BYTES)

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

export async function uploadPluginCover(entry: string, file: File, headers: Record<string, string>) {
  const resp = await fetch(`/plugins/${encodeURIComponent(entry)}/cover`, {
    method: 'POST', headers, body: file,
  })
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
