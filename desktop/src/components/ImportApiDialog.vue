<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import RequestBodyRawEditor from './RequestBodyRawEditor.vue'
import { shortMethodLabel } from '../utils/http-method'
import { useI18n } from '../i18n'
import { useOverlayDismiss } from '../composables/useOverlayDismiss'
import { useToast } from '../composables/useToast'
import { IMPORT_SOURCES } from '../utils/import-sources'

const { t } = useI18n()
const { showToast } = useToast()

const props = defineProps<{ intoFolder: boolean }>()
const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{
  submit: [payload: { source: string; document: unknown; count: number }]
}>()

const step = ref<1 | 2>(1)
const sourceId = ref('apinest')
const file = ref<File | null>(null)
const mode = ref<'file' | 'paste'>('file')
const pasted = ref('')
const fileText = ref('')
const raw = computed(() => mode.value === 'file' ? fileText.value : pasted.value)
type PreviewApi = { name: string; method: string; url: string }
const preview = ref<PreviewApi[]>([])
const count = computed(() => preview.value.length)
const rawEditor = ref<InstanceType<typeof RequestBodyRawEditor> | null>(null)
const checking = ref(false)
let readId = 0
let revision = 0

const parsed = computed(() => {
  try {
    const document = JSON.parse(raw.value.trim())
    return document && typeof document === 'object' ? document : null
  } catch {
    return null
  }
})

watch([raw, mode, sourceId, open], () => {
  revision++
  checking.value = false
  preview.value = []
  step.value = 1
})
const dragging = ref(false)
const submitting = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)

const selectedSource = computed(() => IMPORT_SOURCES.find((item) => item.id === sourceId.value))
const canNext = computed(() => !!selectedSource.value?.enabled && parsed.value != null && !checking.value)

const { onOverlayMouseDown, onOverlayMouseUp } = useOverlayDismiss(open, () => {
  if (!submitting.value) open.value = false
}, { escape: true })

watch(open, () => {
  step.value = 1
  sourceId.value = 'apinest'
  file.value = null
  readId++
  fileText.value = ''
  pasted.value = ''
  dragging.value = false
  mode.value = 'file'
  if (open.value) submitting.value = false
})

function pickSource(id: string, enabled: boolean) {
  if (!enabled) {
    showToast(t('importExport.comingSoon'), 1500, 'info')
    return
  }
  sourceId.value = id
}

function openFilePicker() {
  fileInputRef.value?.click()
}

async function readFile(next: File) {
  const id = ++readId
  file.value = next
  fileText.value = ''
  try {
    const text = await next.text()
    if (id !== readId) return
    fileText.value = text
    if (mode.value === 'file' && !parsed.value) {
      showToast(t(text.trim() ? 'importExport.invalidJson' : 'importExport.readFailed'), 2200, 'error')
    }
  } catch {
    if (id === readId) showToast(t('importExport.readFailed'), 2200, 'error')
  }
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const next = input.files?.[0]
  input.value = ''
  if (next) await readFile(next)
}

async function onDrop(event: DragEvent) {
  dragging.value = false
  const next = event.dataTransfer?.files?.[0]
  if (next) await readFile(next)
}

async function goNext() {
  if (!canNext.value) return
  const current = revision
  checking.value = true
  try {
    const items = await invoke<PreviewApi[]>('preview_import', {
      source: sourceId.value,
      document: parsed.value,
    })
    if (revision !== current) return
    preview.value = items
    step.value = 2
  } catch {
    if (revision === current) {
      showToast(t('importExport.unsupported', { name: selectedSource.value?.name ?? '' }), 2600, 'error')
    }
  } finally {
    if (revision === current) checking.value = false
  }
}

function startImport() {
  if (!canNext.value || submitting.value) return
  emit('submit', {
    source: sourceId.value,
    document: parsed.value,
    count: count.value,
  })
}

function setSubmitting(value: boolean) {
  submitting.value = value
}

defineExpose({ setSubmitting })
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="overlay"
      @mousedown="onOverlayMouseDown"
      @mouseup="onOverlayMouseUp"
    >
      <div class="dialog" role="dialog" aria-modal="true" @click.stop>
        <div class="dialog-head">
          <h3>{{ t('importExport.title') }}</h3>
          <span class="import-note">{{ t(props.intoFolder ? 'importExport.flatten' : 'importExport.hint') }}</span>
          <button type="button" class="close-btn" :title="t('common.close')" :disabled="submitting" @click="open = false">
            ×
          </button>
        </div>

        <div class="import-steps">
          <span class="step" :class="{ active: step === 1 }">
            <i>1</i>
            {{ t('importExport.stepSource') }}
          </span>
          <span class="step-arrow">›</span>
          <span class="step" :class="{ active: step === 2 }">
            <i>2</i>
            {{ t('importExport.stepRules') }}
          </span>
        </div>

        <template v-if="step === 1">
          <div class="import-grid">
            <button
              v-for="item in IMPORT_SOURCES"
              :key="item.id"
              type="button"
              class="import-card"
              :class="{ active: sourceId === item.id, disabled: !item.enabled }"
              @click="pickSource(item.id, item.enabled)"
            >
              <img v-if="item.icon" class="icon" :src="item.icon" :alt="item.name" />
              <span v-else class="letter">{{ item.letter }}</span>
              <span>{{ item.name }}</span>
            </button>
          </div>

          <div class="input-modes">
            <button type="button" class="input-tab" :aria-pressed="mode === 'file'" @click="mode = 'file'">
              {{ t('importExport.upload') }}
            </button>
            <button type="button" class="input-tab" :aria-pressed="mode === 'paste'" @click="mode = 'paste'">
              {{ t('importExport.paste') }}
            </button>
            <button v-if="mode === 'paste'" type="button" class="format"
              :disabled="!parsed" @click="rawEditor?.formatContent()">
              {{ t('request.rawFormat') }}
            </button>
          </div>
          <RequestBodyRawEditor
            v-if="mode === 'paste'"
            ref="rawEditor"
            v-model="pasted"
            class="json-input"
            content-type="JSON"
            :placeholder="t('importExport.placeholder')"
          />
          <div
            v-else
            class="drop"
            :class="{ dragging }"
            @click="openFilePicker"
            @dragenter.prevent="dragging = true"
            @dragover.prevent="dragging = true"
            @dragleave.prevent="dragging = false"
            @drop.prevent="onDrop"
          >
            <input
              ref="fileInputRef"
              type="file"
              accept=".json,application/json"
              class="file-input"
              @change="onFileChange"
            />
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7">
              <path d="M12 16V4M12 4l-4 4M12 4l4 4" />
              <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </svg>
            <p v-if="file">{{ t('importExport.selectedFile', { name: file.name }) }}</p>
            <p v-else>{{ t('importExport.drop') }}</p>
          </div>
        </template>

        <div v-else class="rules">
          <div class="preview-heading">
            <span>{{ t('importExport.count', { count }) }}</span>
            <span v-if="mode === 'file'" class="filename" :title="file?.name">{{ file?.name }}</span>
          </div>
          <ul v-if="count" class="api-list" tabindex="0" :aria-label="t('importExport.stepRules')">
            <li v-for="(api, index) in preview" :key="index">
              <span class="method" :class="api.method.toLowerCase()">{{ shortMethodLabel(api.method) }}</span>
              <span :title="api.name">{{ api.name || t('importExport.unnamed') }}</span>
              <span class="api-url" :title="api.url">{{ api.url }}</span>
            </li>
          </ul>
        </div>

        <div class="actions">
          <button type="button" class="btn" :disabled="submitting" @click="open = false">{{ t('common.cancel') }}</button>
          <button v-if="step === 2" type="button" class="btn" :disabled="submitting" @click="step = 1">
            {{ t('importExport.prev') }}
          </button>
          <button v-if="step === 1" type="button" class="btn btn-primary" :disabled="!canNext" :title="raw.trim() && !parsed ? t('importExport.invalidJson') : undefined" @click="goNext">
            {{ t('importExport.next') }}
          </button>
          <button v-else type="button" class="btn btn-primary" :disabled="submitting || (!count && props.intoFolder)" @click="startImport">
            {{ t('importExport.start') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(0, 0, 0, 0.5);
  display: grid;
  --dialog-top: max(5vh, 50vh - 300px);
  place-items: start center;
  padding: var(--dialog-top) 24px 5vh;
}

.dialog {
  width: min(760px, 96vw);
  max-height: min(720px, 95vh - var(--dialog-top));
  overflow: auto;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 12px;
  box-shadow: var(--shadow-dialog);
  padding: 18px 20px 16px;
}

.dialog-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.dialog-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.import-note {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-text-secondary);
  font-size: 12px;
}

.close-btn {
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 22px;
  line-height: 1;
}

.close-btn:hover {
  background: var(--color-hover);
}

.import-steps {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-bottom: 18px;
  color: var(--color-text-secondary);
  font-size: 13px;
}

.step {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.step i {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-style: normal;
  font-size: 12px;
  background: var(--color-hover);
}

.step.active {
  color: var(--color-primary);
}

.step.active i {
  background: var(--color-primary);
  color: #fff;
}

.step-arrow {
  opacity: 0.45;
}

.import-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.import-card {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  text-align: left;
}

.import-card.active {
  border-color: var(--color-primary);
  box-shadow: inset 0 0 0 1px var(--color-primary);
}

.import-card.disabled {
  opacity: 0.55;
}

.icon {
  width: 22px;
  height: 22px;
  object-fit: contain;
  flex-shrink: 0;
}

.letter {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--color-hover);
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;
}

.drop,
.json-input {
  height: clamp(170px, 26vh, 260px);
}

.drop {
  overflow-wrap: anywhere;
  overflow: auto;
  border: 1px dashed var(--color-border);
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.drop.dragging,
.drop:hover {
  border-color: var(--color-primary);
  color: var(--color-text);
}

.input-modes {
  display: flex;
  margin-top: 14px;
  align-items: center;
  gap: 20px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--color-border);
}

.input-tab, .format {
  padding: 6px 2px 8px;
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 13px;
  cursor: pointer;
}

.input-tab {
  margin-bottom: -1px;
  border-bottom: 2px solid transparent;
}

.input-tab[aria-pressed="true"] {
  border-color: var(--color-primary);
  color: var(--color-text);
  font-weight: 600;
}

.input-tab:hover, .format:hover:enabled {
  color: var(--color-text);
}

.format {
  margin-left: auto;
}

.format:disabled {
  opacity: 0.55;
  cursor: default;
}

.json-input {
  border: 1px solid var(--color-border);
  border-radius: 6px;
}

.file-input {
  display: none;
}

.preview-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
  font-weight: 600;
}

.filename, .api-url {
  color: var(--color-text-secondary);
  font-weight: 400;
}

.filename {
  max-width: 55%;
}

.api-list {
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: min(38vh, 340px);
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--color-border);
  border-radius: 8px;
}

.api-list li {
  display: grid;
  grid-template-columns: 56px minmax(0, 2fr) minmax(0, 3fr);
  align-items: center;
  gap: 10px;
  padding: 11px 12px;
}

.api-list li + li {
  border-top: 1px solid var(--color-border);
}

.api-list li:hover {
  background: var(--color-hover);
}

.api-list span, .filename {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.api-url {
  font: 12px var(--font-mono);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}
</style>
