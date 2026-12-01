<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '../i18n'
import { parseCommitDiff } from './commitDiff'

const props = defineProps<{ patch: string }>()
const files = computed(() => parseCommitDiff(props.patch))
const selected = ref(0)
const file = computed(() => files.value[selected.value])
const codeRegion = ref<HTMLElement | null>(null)
const ROW_BATCH = 1500
const visibleRows = ref(ROW_BATCH)

function selectFile(index: number) {
  selected.value = index
  visibleRows.value = ROW_BATCH
  codeRegion.value?.scrollTo(0, 0)
}

function showMoreLines() {
  codeRegion.value?.focus({ preventScroll: true })
  visibleRows.value += ROW_BATCH
}
</script>

<template>
  <div v-if="file" class="diff-preview">
    <nav class="file-list" :aria-label="t('history.diff_files')">
      <button v-for="(entry, index) in files" :key="index" type="button" class="file-button"
        :aria-current="selected === index ? 'true' : undefined" :title="entry.path" @click="selectFile(index)">
        <bdi>{{ entry.path }}</bdi>
        <span class="counts">
          <span v-if="entry.added" class="inserted">+{{ entry.added }}</span>
          <span v-if="entry.removed" class="deleted">−{{ entry.removed }}</span>
        </span>
      </button>
    </nav>

    <label class="file-picker">
      {{ t('history.diff_files') }}
      <select :value="selected" @change="selectFile(Number(($event.target as HTMLSelectElement).value))">
        <option v-for="(entry, index) in files" :key="index" :value="index">{{ entry.path }}</option>
      </select>
    </label>

    <section class="file-panel" :aria-label="file.path">
      <div class="file-heading">
        <h3>
          <template v-if="file.previousPath"><bdi>{{ file.previousPath }}</bdi> → </template>
          <bdi>{{ file.path }}</bdi>
        </h3>
        <span class="counts">
          <span v-if="file.added" class="inserted">+{{ file.added }}</span>
          <span v-if="file.removed" class="deleted">−{{ file.removed }}</span>
        </span>
      </div>

      <div ref="codeRegion" class="diff-scroll" role="region" tabindex="0" :aria-label="t('history.diff')">
        <div class="diff-lines">
          <div v-for="(line, index) in file.lines.slice(0, visibleRows)" :key="index" class="diff-row" :class="line.kind">
            <code v-if="line.kind === 'hunk' || line.kind === 'meta'" class="annotation">{{ line.text }}</code>
            <template v-else>
              <span class="line-number" aria-hidden="true">{{ line.oldLine }}</span>
              <span class="line-number" aria-hidden="true">{{ line.newLine }}</span>
              <span class="line-sign">{{ line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : '' }}</span>
              <code class="line-text">{{ line.text }}</code>
            </template>
          </div>
        </div>
        <button v-if="file.lines.length > visibleRows" type="button" class="btn more-lines" @click="showMoreLines">
          {{ t('history.diff_more_lines') }}
        </button>
      </div>
    </section>
  </div>
  <pre v-else class="raw-diff" tabindex="0"><code>{{ patch }}</code></pre>
</template>

<style scoped>
.diff-preview {
  --diff-mono: "Fira Code", Consolas, monospace;
  display: grid;
  grid-template-columns: clamp(170px, 24%, 310px) minmax(0, 1fr);
  gap: 12px;
  min-height: 0;
}
.file-list, .file-panel {
  min-height: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--diff-bg);
}
.file-list { overflow: auto; overscroll-behavior: contain; padding: 4px; padding-inline-end: max(4px, var(--scrollbar-overlay-inset)); }
.file-button {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 8px;
  width: 100%;
  padding: 8px;
  border: 0;
  border-inline-start: 2px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: var(--text);
  cursor: pointer;
  text-align: start;
  font: .78rem/1.5 var(--diff-mono);
}
.file-button bdi { overflow-wrap: anywhere; }
.file-button:hover { background: var(--surface); }
.file-button[aria-current] { background: var(--diff-hunk-bg); color: var(--diff-text); border-inline-start-color: var(--accent); }
.file-picker { display: none; }
.file-panel { display: grid; grid-template-rows: auto minmax(0, 1fr); min-width: 0; overflow: hidden; }
.file-heading {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  padding: 9px 12px;
  background: var(--diff-header-bg);
  border-bottom: 1px solid var(--border);
  font: .8rem/1.5 var(--diff-mono);
}
.file-heading h3 { margin: 0; color: var(--diff-text); font: inherit; overflow-wrap: anywhere; }
.counts { display: flex; gap: 8px; font-variant-numeric: tabular-nums; }
.inserted, .added .line-sign { color: var(--diff-add-text); }
.deleted, .removed .line-sign { color: var(--diff-del-text); }
.diff-scroll, .raw-diff { overflow: auto; overscroll-behavior: contain; }
.diff-scroll {
  overflow-anchor: none;
  padding-inline-end: var(--scrollbar-overlay-inset);
  padding-block-end: var(--scrollbar-overlay-inset);
}
.diff-lines { width: max-content; min-width: 100%; font: .81rem/1.6 var(--diff-mono); }
.diff-row { display: grid; grid-template-columns: 5.5ch 5.5ch 2.5ch 1fr; color: var(--diff-text); }
.diff-row code { border: 0; border-radius: 0; font: inherit; white-space: pre; tab-size: 4; }
.line-number, .line-sign { user-select: none; }
.line-number { padding-inline-end: .75ch; text-align: end; color: var(--diff-muted); background: var(--diff-line-number-bg); }
.line-sign { text-align: center; }
.line-text { padding: 0 12px 0 0; background: transparent; color: inherit; }
.added { background: var(--diff-add-bg); }
.removed { background: var(--diff-del-bg); }
.annotation { grid-column: 1 / -1; padding: 4px 12px; color: var(--diff-muted); background: var(--diff-annotation-bg); }
.hunk .annotation { color: var(--diff-add-text); background: var(--diff-hunk-bg); }
.more-lines { margin: 8px 12px; }
.raw-diff {
  min-height: 0;
  margin: 0;
  padding: 12px;
  padding-inline-end: max(12px, var(--scrollbar-overlay-inset));
  padding-block-end: max(12px, var(--scrollbar-overlay-inset));
  background: var(--code-bg);
  border: 1px solid var(--border);
  border-radius: 8px;
}
.file-button:focus-visible, .diff-scroll:focus-visible, .raw-diff:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }

@media (max-width: 650px) {
  .diff-preview { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); gap: 8px; }
  .file-list { display: none; }
  .file-picker { display: flex; gap: 8px; align-items: center; font-size: .85rem; }
  .file-picker select {
    min-width: 0;
    flex: 1;
    padding: 6px;
    border: 1px solid var(--border);
    border-radius: 6px;
    font: inherit;
    color: var(--text);
    background: var(--code-bg);
  }
  .diff-row { grid-template-columns: 4.5ch 4.5ch 2ch 1fr; }
}
</style>
