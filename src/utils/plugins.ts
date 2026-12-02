import { t } from '../i18n'

export type PluginBranch = 'master' | 'dev'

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

export function downloadPluginUrl(plugin: Plugin) {
  return `/plugins/download/${encodeURIComponent(plugin.filename)}?branch=${plugin.branch}`
}
