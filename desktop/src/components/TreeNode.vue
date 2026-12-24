<template>
  <li class="node">
    <template v-if="item.type === 'folder'">
      <div
        class="row folder"
        :class="{
          'menu-open': menuOpen,
          'drag-over': dragOverKey === `folder-${item.id}`,
        }"
        :data-folder-id="item.id"
        @click="toggleOpen"
        @contextmenu.prevent.stop="onRowContextMenu"
      >
        <span class="expand-zone" :style="expandZoneStyle" @click.stop="toggleOpen">
          <svg
            class="expand-icon"
            :class="{ open }"
            viewBox="0 0 24 24"
            width="12"
            height="12"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z"
            />
          </svg>
        </span>
        <svg
          class="folder-icon"
          viewBox="0 0 24 24"
          width="14"
          height="14"
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"
          />
        </svg>
        <span class="name">{{ item.name }}</span>
        <div class="row-menu" ref="menuRef" @click.stop>
          <button
            ref="menuBtnRef"
            type="button"
            class="row-menu-btn"
            :class="{ active: menuOpen }"
            :title="t('tree.more')"
            @click="toggleMenu"
          >
            <span class="row-menu-icon" aria-hidden="true" />
          </button>
          <Teleport to="body">
            <div
              v-if="menuOpen"
              ref="menuPopRef"
              class="row-menu-pop"
              :style="menuStyle"
              @click.stop
            >
              <button type="button" @click="emitAction('add-api')">{{ t('tree.addApi') }}</button>
              <button type="button" @click="emitAction('add-subfolder')">
                {{ t('tree.addSubFolder') }}
              </button>
              <span class="row-menu-sep" aria-hidden="true" />
              <button type="button" @click="emitAction('import')">{{ t('tree.importFolder') }}</button>
              <button type="button" @click="emitAction('export')">{{ t('tree.exportFolder') }}</button>
              <span class="row-menu-sep" aria-hidden="true" />
              <button type="button" @click="emitAction('settings')">{{ t('tree.folderSettings') }}</button>
              <button type="button" class="danger" @click="emitAction('delete')">
                {{ t('tree.delete') }}
              </button>
            </div>
          </Teleport>
        </div>
      </div>
      <!-- CSS grid rows + keep-alive mount: avoids JS height reflow jank. -->
      <div class="folder-body" :class="{ open }" :aria-hidden="!open">
        <div class="folder-body-inner">
          <ul v-if="childrenMounted" class="children">
            <TreeNode
              v-for="child in item.children"
              :key="`${child.type}-${child.id}`"
              :item="child"
              :active-id="activeId"
              :expanded-folder-ids="expandedFolderIds"
              :depth="depth + 1"
              :parent-folder-id="item.id"
              :can-drag="canDrag"
              :dragging-api-id="draggingApiId"
              :drag-over-key="dragOverKey"
              :reordering="reordering"
              @select="$emit('select', $event)"
              @action="$emit('action', $event)"
              @toggle-expand="$emit('toggle-expand', $event)"
              @api-drag-start="$emit('api-drag-start', $event)"
              @api-drag-over="$emit('api-drag-over', $event)"
              @api-drag-leave="$emit('api-drag-leave')"
              @api-drop="$emit('api-drop', $event)"
              @api-drag-end="$emit('api-drag-end')"
            />
          </ul>
        </div>
      </div>
    </template>
    <div
      v-else
      class="row api"
      :class="{
        active: activeId === item.id,
        'menu-open': menuOpen,
        dragging: draggingApiId === item.id,
        'drag-over': dragOverKey === `api-${item.id}`,
        'can-drag': canDrag && !reordering,
      }"
      :data-api-id="item.id"
      :data-folder-id="parentFolderId"
      @click="onApiClick"
      @pointerdown="onApiPointerDown"
      @contextmenu.prevent.stop="onRowContextMenu"
    >
      <span class="expand-zone leaf" :style="expandZoneStyle" />
      <span class="method-wrap">
        <span class="method" :class="item.method.toLowerCase()">{{
          shortMethodLabel(item.method)
        }}</span>
      </span>
      <span class="name">{{ item.name }}</span>
      <div class="row-menu" ref="menuRef" @click.stop @pointerdown.stop>
        <button
          ref="menuBtnRef"
          type="button"
          class="row-menu-btn"
          :class="{ active: menuOpen }"
          :title="t('tree.more')"
          @click="toggleMenu"
        >
          <span class="row-menu-icon" aria-hidden="true" />
        </button>
        <Teleport to="body">
          <div
            v-if="menuOpen"
            ref="menuPopRef"
            class="row-menu-pop"
            :style="menuStyle"
            @click.stop
          >
            <button type="button" @click="emitAction('edit')">{{ t('tree.edit') }}</button>
            <button type="button" @click="emitAction('clone')">{{ t('tree.clone') }}</button>
            <button type="button" class="danger" @click="emitAction('delete')">
              {{ t('tree.delete') }}
            </button>
          </div>
        </Teleport>
      </div>
    </div>
  </li>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import type { TreeItem } from '../types'
import type { DialogAnchor } from '../composables/useDialogAnchor'
import { bindOutsidePointerDismiss } from '../composables/useOverlayDismiss'
import { useI18n } from '../i18n'
import { shortMethodLabel } from '../utils/http-method'

export type TreeAction =
  | {
      type: 'folder'
      id: number
      name: string
      action: 'add-api' | 'add-subfolder' | 'import' | 'export' | 'settings' | 'rename' | 'delete'
      anchor?: DialogAnchor | null
    }
  | {
      type: 'api'
      id: number
      name: string
      action: 'edit' | 'clone' | 'delete'
      anchor?: DialogAnchor | null
    }

export type TreeApiDragPayload = {
  event: PointerEvent | MouseEvent
  /** Dragged API id (start) or ignored for over/drop. */
  apiId: number
  /** Source folder on start; target folder on over/drop. */
  folderId: number
  /** Hovered API: insert after this id; null means append to folder end. */
  targetApiId?: number | null
  /** Drop/over target kind. */
  targetKind?: 'api' | 'folder' | 'root'
  /** Stable key for leave tracking. */
  targetKey?: string
}

const props = withDefaults(
  defineProps<{
    item: TreeItem
    activeId: number | null
    expandedFolderIds?: number[]
    depth?: number
    parentFolderId?: number
    canDrag?: boolean
    draggingApiId?: number | null
    dragOverKey?: string | null
    reordering?: boolean
  }>(),
  {
    expandedFolderIds: () => [],
    depth: 0,
    parentFolderId: 0,
    canDrag: false,
    draggingApiId: null,
    dragOverKey: null,
    reordering: false,
  },
)

const emit = defineEmits<{
  select: [id: number]
  action: [TreeAction]
  'toggle-expand': [folderId: number]
  'api-drag-start': [payload: TreeApiDragPayload]
  'api-drag-over': [payload: TreeApiDragPayload]
  'api-drag-leave': []
  'api-drop': [payload: TreeApiDragPayload]
  'api-drag-end': []
}>()

const { t } = useI18n()
const open = computed(
  () =>
    props.item.type === 'folder' &&
    props.expandedFolderIds.some((id) => Number(id) === Number(props.item.id)),
)

/** Mount children once opened so later toggles only animate CSS (no remount jank). */
const childrenMounted = ref(open.value)
watch(open, (isOpen) => {
  if (isOpen) childrenMounted.value = true
})

function toggleOpen() {
  if (props.item.type !== 'folder') return
  emit('toggle-expand', props.item.id)
}

const menuOpen = ref(false)
const menuRef = ref<HTMLElement | null>(null)
const menuBtnRef = ref<HTMLButtonElement | null>(null)
const menuPopRef = ref<HTMLElement | null>(null)
const menuStyle = reactive({
  top: '0px',
  left: '0px',
})

/** Keep in sync with web AppContextPanel: 12 + depth*16 + 16 */
const INDENT_STEP = 16
const EXPAND_BASE = 28
const DRAG_THRESHOLD = 5

const expandZoneStyle = computed(() => ({
  width: `${EXPAND_BASE + props.depth * INDENT_STEP}px`,
}))

let press:
  | {
      pointerId: number
      startX: number
      startY: number
      apiId: number
      folderId: number
      dragging: boolean
      suppressClick: boolean
      lastOverKey: string | null
    }
  | null = null

function onApiClick() {
  if (press?.suppressClick) return
  if (props.item.type !== 'api') return
  emit('select', props.item.id)
}

function onApiPointerDown(event: PointerEvent) {
  if (props.item.type !== 'api') return
  if (!props.canDrag || props.reordering) return
  if (event.button !== 0) return

  press = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    apiId: props.item.id,
    folderId: props.parentFolderId,
    dragging: false,
    suppressClick: false,
    lastOverKey: null,
  }

  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
  window.addEventListener('pointercancel', onWindowPointerUp)
}

function getTreeWrapAt(clientX: number, clientY: number): HTMLElement | null {
  const el = document.elementFromPoint(clientX, clientY)
  return (el?.closest('.tree-wrap') as HTMLElement | null) ?? null
}

/** Bottommost row in the sidebar tree (for root-drop zone). */
function getLastTreeRowBounds(treeWrap: HTMLElement) {
  const rows = treeWrap.querySelectorAll('.row')
  let best: { top: number; bottom: number; midY: number } | null = null
  for (const row of rows) {
    const r = row.getBoundingClientRect()
    if (!best || r.bottom > best.bottom) {
      best = { top: r.top, bottom: r.bottom, midY: r.top + r.height / 2 }
    }
  }
  return best
}

/**
 * Drop to project root when the pointer is in the lower half of the last row
 * or in the blank area below the tree (so the last API in the last folder can
 * be moved out to the outermost level).
 */
function resolveRootDropTarget(clientX: number, clientY: number) {
  const treeWrap = getTreeWrapAt(clientX, clientY)
  if (!treeWrap) return null
  const wrapRect = treeWrap.getBoundingClientRect()
  if (
    clientX < wrapRect.left ||
    clientX > wrapRect.right ||
    clientY < wrapRect.top ||
    clientY > wrapRect.bottom
  ) {
    return null
  }
  const last = getLastTreeRowBounds(treeWrap)
  if (!last) {
    return {
      folderId: 0,
      targetApiId: null,
      targetKind: 'root' as const,
      targetKey: 'root',
    }
  }
  if (clientY < last.midY) return null
  return {
    folderId: 0,
    targetApiId: null,
    targetKind: 'root' as const,
    targetKey: 'root',
  }
}

function resolveDropTarget(clientX: number, clientY: number, dragApiId: number) {
  // Prefer root when dragging past the midpoint of the bottommost row / into blank.
  const rootTarget = resolveRootDropTarget(clientX, clientY)
  if (rootTarget) return rootTarget

  const el = document.elementFromPoint(clientX, clientY)
  const apiRow = el?.closest('.row.api') as HTMLElement | null
  if (apiRow) {
    const overId = Number(apiRow.dataset.apiId)
    const overFolderId = Number(apiRow.dataset.folderId)
    if (
      Number.isFinite(overId) &&
      Number.isFinite(overFolderId) &&
      overId !== dragApiId
    ) {
      return {
        folderId: overFolderId,
        targetApiId: overId,
        targetKind: 'api' as const,
        targetKey: `api-${overId}`,
      }
    }
  }

  const folderRow = el?.closest('.row.folder') as HTMLElement | null
  if (folderRow) {
    const overFolderId = Number(folderRow.dataset.folderId)
    if (Number.isFinite(overFolderId)) {
      return {
        folderId: overFolderId,
        targetApiId: null,
        targetKind: 'folder' as const,
        targetKey: `folder-${overFolderId}`,
      }
    }
  }

  return null
}

function onWindowPointerMove(event: PointerEvent) {
  if (!press || event.pointerId !== press.pointerId) return

  const dx = event.clientX - press.startX
  const dy = event.clientY - press.startY
  if (!press.dragging) {
    if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return
    press.dragging = true
    press.suppressClick = true
    emit('api-drag-start', {
      event,
      apiId: press.apiId,
      folderId: press.folderId,
    })
  }

  event.preventDefault()
  const target = resolveDropTarget(event.clientX, event.clientY, press.apiId)
  if (!target) {
    if (press.lastOverKey != null) {
      emit('api-drag-leave')
      press.lastOverKey = null
    }
    return
  }

  if (press.lastOverKey != null && press.lastOverKey !== target.targetKey) {
    emit('api-drag-leave')
  }
  press.lastOverKey = target.targetKey
  emit('api-drag-over', {
    event,
    apiId: target.targetApiId ?? 0,
    folderId: target.folderId,
    targetApiId: target.targetApiId,
    targetKind: target.targetKind,
    targetKey: target.targetKey,
  })
}

function onWindowPointerUp(event: PointerEvent) {
  if (!press || event.pointerId !== press.pointerId) return

  const current = press
  cleanupPressListeners()

  if (current.dragging) {
    const target = resolveDropTarget(event.clientX, event.clientY, current.apiId)
    if (target) {
      emit('api-drop', {
        event,
        apiId: target.targetApiId ?? 0,
        folderId: target.folderId,
        targetApiId: target.targetApiId,
        targetKind: target.targetKind,
        targetKey: target.targetKey,
      })
    } else {
      emit('api-drag-end')
    }
  }

  // Keep suppressClick through the synthetic click that follows pointerup.
  if (current.suppressClick) {
    press = { ...current, dragging: false }
    window.setTimeout(() => {
      press = null
    }, 0)
  } else {
    press = null
  }
}

function cleanupPressListeners() {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
  window.removeEventListener('pointercancel', onWindowPointerUp)
}

/** Where the open menu should appear: ··· button or right-click cursor. */
let menuOrigin: { kind: 'btn' } | { kind: 'cursor'; x: number; y: number } | null = null

function placeMenu() {
  const menuEl = menuPopRef.value
  const menuWidth = menuEl?.offsetWidth ?? 132
  const menuHeight = menuEl?.offsetHeight ?? 120
  const padding = 8

  let left: number
  let top: number
  let flipAboveFrom = 0

  if (menuOrigin?.kind === 'cursor') {
    left = menuOrigin.x
    top = menuOrigin.y
    flipAboveFrom = menuOrigin.y
  } else {
    const btn = menuBtnRef.value
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    left = rect.right - menuWidth
    top = rect.bottom + 4
    flipAboveFrom = rect.top
  }

  if (left < padding) left = padding
  if (left + menuWidth > window.innerWidth - padding) {
    left = window.innerWidth - menuWidth - padding
  }
  if (top + menuHeight > window.innerHeight - padding) {
    top = Math.max(padding, flipAboveFrom - menuHeight - 4)
  }

  menuStyle.top = `${top}px`
  menuStyle.left = `${left}px`
}

async function openMenu(origin: typeof menuOrigin) {
  menuOrigin = origin
  menuOpen.value = true
  await nextTick()
  placeMenu()
  await nextTick()
  placeMenu()
}

async function toggleMenu() {
  if (menuOpen.value) {
    menuOpen.value = false
    menuOrigin = null
    return
  }
  await openMenu({ kind: 'btn' })
}

function onRowContextMenu(event: MouseEvent) {
  void openMenu({ kind: 'cursor', x: event.clientX, y: event.clientY })
}

function actionAnchor(): DialogAnchor | null {
  if (menuOrigin?.kind === 'cursor') {
    return { x: menuOrigin.x, y: menuOrigin.y }
  }
  const btn = menuBtnRef.value
  if (!btn) return null
  const rect = btn.getBoundingClientRect()
  return { x: rect.left, y: rect.bottom + 4 }
}

function emitAction(action: TreeAction['action']) {
  const anchor = actionAnchor()
  menuOpen.value = false
  menuOrigin = null
  if (props.item.type === 'folder') {
    emit('action', {
      type: 'folder',
      id: props.item.id,
      name: props.item.name,
      action: action as
        | 'add-api'
        | 'add-subfolder'
        | 'import'
        | 'export'
        | 'settings'
        | 'rename'
        | 'delete',
      anchor,
    })
  } else {
    emit('action', {
      type: 'api',
      id: props.item.id,
      name: props.item.name,
      action: action as 'edit' | 'clone' | 'delete',
      anchor,
    })
  }
}

function onReposition() {
  if (menuOpen.value) placeMenu()
}

let unbindOutside: (() => void) | null = null

onMounted(() => {
  unbindOutside = bindOutsidePointerDismiss(
    () => menuOpen.value,
    () => [menuRef.value, menuPopRef.value],
    () => {
      menuOpen.value = false
      menuOrigin = null
    },
  )
  window.addEventListener('resize', onReposition)
  window.addEventListener('scroll', onReposition, true)
})
onUnmounted(() => {
  cleanupPressListeners()
  press = null
  unbindOutside?.()
  window.removeEventListener('resize', onReposition)
  window.removeEventListener('scroll', onReposition, true)
})
</script>

<script lang="ts">
export default {
  name: 'TreeNode',
}
</script>

<style scoped>
.node {
  list-style: none;
}

.children {
  list-style: none;
  margin: 0;
  padding: 0;
}

/*
 * Smooth expand/collapse via grid-template-rows (no per-frame height writes).
 * Duration: change FOLDER_MOTION_MS in script + --folder-motion here together.
 */
.folder-body {
  --folder-motion: 150ms;
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition:
    grid-template-rows var(--folder-motion) cubic-bezier(0.22, 1, 0.36, 1),
    opacity var(--folder-motion) cubic-bezier(0.22, 1, 0.36, 1);
}

.folder-body.open {
  grid-template-rows: 1fr;
  opacity: 1;
}

.folder-body-inner {
  overflow: hidden;
  min-height: 0;
}

.row.api.reveal-flash {
  animation: tree-reveal-flash 0.85s ease;
}

@keyframes tree-reveal-flash {
  0% {
    background: var(--color-active);
  }
  30% {
    background: color-mix(in srgb, var(--color-primary) 32%, var(--color-active));
  }
  100% {
    background: var(--color-active);
  }
}

.row {
  width: 100%;
  height: 30px;
  display: flex;
  align-items: center;
  gap: 6px;
  border: 0;
  background: transparent;
  text-align: left;
  padding: 0 4px 0 0;
  border-radius: var(--radius);
  cursor: pointer;
  user-select: none;
  position: relative;
}

.row.folder {
  gap: 4px;
}

.row.api {
  gap: 2px;
}

.row.api.can-drag {
  touch-action: none;
}

.row.api.dragging {
  opacity: 0.45;
  pointer-events: none;
}

.row.api.drag-over,
.row.folder.drag-over {
  background: var(--color-active);
}

/* Straight drop line — avoid inset box-shadow which follows border-radius. */
.row.api.drag-over::after,
.row.folder.drag-over::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--color-primary);
  border-radius: 0;
  pointer-events: none;
  z-index: 1;
}

.method-wrap {
  box-sizing: border-box;
  width: 40px;
  min-width: 40px;
  max-width: 40px;
  height: 100%;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  overflow: hidden;
}

.row.api .method {
  display: block;
  width: 100%;
  min-width: 0;
  overflow: hidden;
  text-align: left;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
}

.row:hover,
.row.menu-open {
  background: var(--color-hover);
}

.row.active {
  background: var(--color-active);
}

.row.api.drag-over:hover,
.row.api.drag-over.active,
.row.folder.drag-over:hover {
  background: var(--color-active);
}

.expand-zone {
  flex-shrink: 0;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  color: var(--color-text-secondary);
  padding-right: 2px;
  box-sizing: border-box;
}

.expand-zone.leaf {
  pointer-events: none;
}

.expand-icon {
  display: block;
  transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
  transform: rotate(-90deg);
}

.expand-icon.open {
  transform: rotate(0deg);
}

.folder-icon {
  flex-shrink: 0;
  color: var(--color-text-secondary);
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  min-width: 0;
  flex: 1;
}

.row-menu {
  margin-left: auto;
  flex-shrink: 0;
  opacity: 0;
  position: relative;
  transition: opacity 0.15s ease;
}

.row:hover .row-menu,
.row.menu-open .row-menu,
.row.active .row-menu {
  opacity: 1;
}

.row-menu-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.row-menu-btn:hover,
.row-menu-btn.active {
  background: color-mix(in srgb, var(--color-text) 10%, transparent);
}

.row-menu-icon {
  position: relative;
  display: block;
  width: 14px;
  height: 12px;
}

.row-menu-icon::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 2px;
  border-radius: 1px;
  background: currentColor;
  box-shadow:
    0 5px 0 currentColor,
    0 10px 0 currentColor;
}

.row-menu-pop {
  position: fixed;
  z-index: 4000;
  min-width: 132px;
  padding: 6px;
  border-radius: 8px;
  background: var(--color-menu);
  border: 1px solid var(--color-border);
  box-shadow: var(--shadow-menu);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.row-menu-pop button {
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  padding: 7px 10px;
  border-radius: 5px;
  font-size: 13px;
  cursor: pointer;
}

.row-menu-pop button:hover {
  background: var(--color-menu-hover);
}

.row-menu-pop button.danger {
  color: var(--color-danger);
}

.row-menu-sep {
  display: block;
  height: 1px;
  margin: 4px 6px;
  background: var(--color-border);
}
</style>
