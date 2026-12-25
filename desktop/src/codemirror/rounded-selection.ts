import { foldedRanges } from '@codemirror/language'
import { EditorSelection, type EditorState } from '@codemirror/state'
import { EditorView, layer, RectangleMarker, type LayerMarker } from '@codemirror/view'

type SelRect = {
  left: number
  top: number
  width: number
  height: number
}

const ALIGN_EPS = 1

function readRadius(view: EditorView): number {
  const raw = getComputedStyle(view.dom).getPropertyValue('--raw-editor-selection-radius')
  const value = parseFloat(raw)
  return Number.isFinite(value) ? value : 4
}

function aligned(a: number, b: number): boolean {
  return Math.abs(a - b) < ALIGN_EPS
}

function markerTop(view: EditorView, documentY: number): number {
  const scrollRect = view.scrollDOM.getBoundingClientRect()
  const baseTop = scrollRect.top - view.scrollDOM.scrollTop * view.scaleY
  return view.documentTop + documentY * view.scaleY - baseTop
}

function withLineHeight(view: EditorView, pos: number, rect: SelRect): SelRect {
  const block = view.lineBlockAt(pos)
  const fullHeight = block.height * view.scaleY
  const rowHeight = view.defaultLineHeight * view.scaleY
  if (fullHeight > rowHeight * 1.4) {
    return rect
  }
  return {
    ...rect,
    top: markerTop(view, block.top),
    height: fullHeight,
  }
}

/** Map a wrap-row rect onto the editor's line-height grid so wrapped and
 *  unwrapped rows share the same height. Do not stretch to the line block —
 *  that block can be a few pixels taller than N rows and shows up as extra
 *  height under the last wrap while dragging. */
function snapToVisualRow(rect: SelRect, lineTop: number, rowHeight: number): SelRect {
  // The midpoint belongs to the row containing it, even in the row's lower half.
  const idx = Math.max(0, Math.floor((rect.top + rect.height / 2 - lineTop) / rowHeight))
  return { ...rect, top: lineTop + idx * rowHeight, height: rowHeight }
}

function layerLeft(view: EditorView): number {
  const rect = view.scrollDOM.getBoundingClientRect()
  return rect.left - view.scrollDOM.scrollLeft * view.scaleX
}

function posLeft(view: EditorView, pos: number): number | null {
  const coords = view.coordsAtPos(pos, 1)
  if (!coords) return null
  return coords.left - layerLeft(view)
}

/**
 * A fold widget is measured from the placeholder glyph, so it is shorter than
 * the line and sits in the middle. Give it the row's full height before merging,
 * otherwise the newline cap stays short and the overlap draws a lighter stripe.
 */
function unifyRowBoxes(pieces: SelRect[]) {
  if (pieces.length < 2) return
  for (const piece of pieces) {
    const mid = piece.top + piece.height / 2
    let top = piece.top
    let bottom = piece.top + piece.height
    let grew = false
    for (const other of pieces) {
      if (other === piece) continue
      if (mid < other.top - 2 || mid > other.top + other.height + 2) continue
      top = Math.min(top, other.top)
      bottom = Math.max(bottom, other.top + other.height)
      grew = true
    }
    if (!grew) continue
    piece.top = top
    piece.height = bottom - top
  }
}

/** One rect per visual row. A single rect is copied so it cannot be cleared with the source array. */
function mergeVisualRows(pieces: SelRect[]): SelRect[] {
  if (pieces.length === 0) return []
  if (pieces.length === 1) return [{ ...pieces[0] }]
  const rows: SelRect[] = []
  const sorted = [...pieces].sort((a, b) => a.top - b.top || a.left - b.left)
  for (const piece of sorted) {
    const row = rows[rows.length - 1]
    if (row && Math.abs(row.top - piece.top) <= 2) {
      const right = Math.max(rectRight(row), rectRight(piece))
      const top = Math.min(row.top, piece.top)
      const bottom = Math.max(row.top + row.height, piece.top + piece.height)
      row.left = Math.min(row.left, piece.left)
      row.width = right - row.left
      row.top = top
      row.height = bottom - top
    } else {
      rows.push({ ...piece })
    }
  }
  return rows
}

/**
 * Fill hanging wrap-row gaps so a partial drag through later lines keeps a
 * straight left edge. Do not stretch to the content right — that paints an
 * extra full-width slab on the following lines (图一).
 */
function completeLineSelection(
  view: EditorView,
  pieces: SelRect[],
  lineFrom: number,
  rangeStart: number,
): SelRect[] {
  if (!pieces.length) return pieces
  unifyRowBoxes(pieces)
  const rows = mergeVisualRows(pieces)
  const lineLeft = posLeft(view, lineFrom)
  if (lineLeft == null) return rows
  const fromLineStart = rangeStart === lineFrom
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]
    const fillLeft = fromLineStart || i > 0
    if (fillLeft && lineLeft < row.left - ALIGN_EPS) {
      const rowRight = rectRight(row)
      row.width = rowRight - lineLeft
      row.left = lineLeft
    }
  }
  return rows
}

/** End of the visual wrap row that contains `pos` (exclusive). */
function wrapRowEnd(view: EditorView, pos: number, lineTo: number): number {
  const next = view.moveToLineBoundary(EditorSelection.cursor(pos, 1), true, true).head
  if (next > pos) return Math.min(lineTo, next)
  return Math.min(lineTo, pos + 1)
}

function emptyLineRect(view: EditorView, pos: number): SelRect | null {
  const pieces = RectangleMarker.forRange(
    view,
    'cm-roundedSelection',
    EditorSelection.cursor(pos),
  )
  const piece = pieces[0]
  if (!piece) return null
  return withLineHeight(view, pos, {
    left: piece.left,
    top: piece.top,
    width: Math.max(view.defaultCharacterWidth, 6),
    height: piece.height,
  })
}

function newlineAtLineEnd(view: EditorView, lineFrom: number, lineTo: number): SelRect | null {
  const origin = layerOrigin(view)
  const boundary = view.coordsAtPos(lineTo, -1)
  const prev = lineTo > lineFrom ? view.coordsAtPos(lineTo - 1, 1) : null
  const rowLimit = view.defaultLineHeight * 0.6
  const anchor = prev ?? boundary
  if (!anchor) return emptyLineRect(view, lineFrom)
  // The line-end caret is often measured inside the last glyph. Start the
  // newline cap at the glyph's right edge so the block does not cover it.
  let left = anchor === prev ? prev.right : boundary!.left
  if (prev && boundary && Math.abs(boundary.top - prev.top) <= rowLimit) {
    left = Math.max(boundary.left, prev.right)
  } else if (prev) {
    left = prev.right
  }
  return withLineHeight(view, lineFrom, {
    left: left - origin.left,
    top: anchor.top - origin.top,
    width: Math.max(view.defaultCharacterWidth, 6),
    height: Math.max(anchor.bottom - anchor.top, 1),
  })
}

type FoldSpan = { from: number; to: number }

/** Fold that strictly contains `pos` (not the widget sitting at its start). */
function foldHiding(state: EditorState, pos: number): FoldSpan | null {
  const cursor = foldedRanges(state).iter(pos)
  if (cursor.value != null && cursor.from < pos && pos < cursor.to) {
    return { from: cursor.from, to: cursor.to }
  }
  return null
}

/** Fold widget drawn on this line. The hidden body starts at `from`. */
function foldWidgetOnLine(state: EditorState, lineFrom: number, lineTo: number): FoldSpan | null {
  const cursor = foldedRanges(state).iter(lineFrom)
  if (
    cursor.value != null &&
    cursor.from >= lineFrom &&
    cursor.from <= lineTo &&
    cursor.to > cursor.from
  ) {
    return { from: cursor.from, to: cursor.to }
  }
  return null
}

function layerOrigin(view: EditorView): { left: number; top: number } {
  const rect = view.scrollDOM.getBoundingClientRect()
  return {
    left: rect.left - view.scrollDOM.scrollLeft * view.scaleX,
    top: rect.top - view.scrollDOM.scrollTop * view.scaleY,
  }
}

/** Visual box of a fold placeholder. Hidden lines are not measured. */
function foldWidgetRect(view: EditorView, fold: FoldSpan, lineFrom: number): SelRect | null {
  const leftPt = view.coordsAtPos(fold.from, 1)
  const rightPt = view.coordsAtPos(fold.to, -1)
  if (!leftPt) return null
  const origin = layerOrigin(view)
  const sameRow =
    rightPt != null && Math.abs(rightPt.top - leftPt.top) < view.defaultLineHeight * 0.75
  let left = leftPt.left
  let right = sameRow && rightPt ? rightPt.left : leftPt.left
  let top = leftPt.top
  let height = Math.max(leftPt.bottom - leftPt.top, 1)
  if (right - left < 0.5) {
    const mark = foldPlaceholderElement(view, fold.from)
    if (!mark) return null
    const box = mark.getBoundingClientRect()
    if (box.width < 0.5) return null
    left = box.left
    right = box.right
    top = box.top
    height = Math.max(box.height, 1)
  }
  // Overlap the braces by a couple of pixels so the placeholder's margin
  // and the widget buffer are not a hole in the selection.
  const slack = 2
  return withLineHeight(view, lineFrom, {
    left: left - origin.left - slack,
    top: top - origin.top,
    width: right - left + slack * 2,
    height,
  })
}

function foldPlaceholderElement(view: EditorView, pos: number): HTMLElement | null {
  const dom = view.domAtPos(pos)
  let node: Node | null = dom.node
  if (node.nodeType === Node.TEXT_NODE) node = node.parentElement
  const line = (node as Element | null)?.closest?.('.cm-line')
  if (!line) return null
  const marks = line.querySelectorAll<HTMLElement>('.cm-foldPlaceholder')
  let best: HTMLElement | null = null
  let bestDist = Number.POSITIVE_INFINITY
  marks.forEach((mark) => {
    const dist = Math.abs(view.posAtDOM(mark) - pos)
    if (dist < bestDist) {
      bestDist = dist
      best = mark
    }
  })
  return best
}

/**
 * Horizontal span of [start, end) on one visual row.
 * `RectangleMarker` asks for the line break with side -2, and that box lands
 * on the next line. A same-line range (double-click, drag toward the start)
 * then has no overlap with this line and disappears.
 */
function spanOnRow(view: EditorView, start: number, end: number): { left: number; width: number } | null {
  if (start >= end) return null
  const origin = layerOrigin(view)
  const from = view.coordsAtPos(start, 1)
  if (!from) return null
  const rowLimit = view.defaultLineHeight * 0.6
  const boundary = view.coordsAtPos(end, -1)
  let right: number | null = null
  if (boundary && Math.abs(boundary.top - from.top) <= rowLimit) {
    right = boundary.left
  } else {
    const prevPos = end - 1
    const prev = prevPos >= start ? view.coordsAtPos(prevPos, 1) : null
    if (prev && Math.abs(prev.top - from.top) <= rowLimit) right = prev.right
  }
  if (right == null) right = from.left + view.defaultCharacterWidth
  const x0 = from.left - origin.left
  const x1 = right - origin.left
  return { left: Math.min(x0, x1), width: Math.max(Math.abs(x1 - x0), 1) }
}

function pushLinePieces(
  view: EditorView,
  linePieces: SelRect[],
  start: number,
  end: number,
  lineTo: number,
  wrapped: boolean,
  lineTop: number,
  lineBottom: number,
  rowHeight: number,
) {
  if (start >= end) return
  if (!wrapped) {
    const span = spanOnRow(view, start, end)
    if (!span) return
    linePieces.push(
      withLineHeight(view, start, {
        left: span.left,
        top: lineTop,
        width: span.width,
        height: Math.max(1, lineBottom - lineTop),
      }),
    )
    return
  }
  let pos = start
  let guard = 0
  while (pos < end && guard < 10000) {
    guard += 1
    const rowTo = wrapRowEnd(view, pos, lineTo)
    const sliceTo = Math.min(end, rowTo)
    if (sliceTo > pos) {
      const span = spanOnRow(view, pos, sliceTo)
      const anchor = view.coordsAtPos(pos, 1)
      if (span && anchor) {
        const top = anchor.top - layerOrigin(view).top
        linePieces.push(
          snapToVisualRow(
            { left: span.left, top, width: span.width, height: rowHeight },
            lineTop,
            rowHeight,
          ),
        )
      }
    }
    pos = rowTo > pos ? rowTo : pos + 1
  }
}

function lineRects(view: EditorView, from: number, to: number): SelRect[] {
  const rects: SelRect[] = []
  let pos = from
  while (pos < to) {
    const hidden = foldHiding(view.state, pos)
    if (hidden) {
      // Selection started inside a fold: the placeholder is the only visible part.
      if (from > hidden.from) {
        const host = view.state.doc.lineAt(hidden.from)
        const box = foldWidgetRect(view, hidden, host.from)
        if (box) rects.push(box)
      }
      pos = Math.min(to, hidden.to)
      continue
    }

    const line = view.state.doc.lineAt(pos)
    const start = Math.max(line.from, from)
    const end = Math.min(line.to, to)
    const widget = foldWidgetOnLine(view.state, line.from, line.to)
    const widgetOnSelection = widget != null && to > widget.from && from < widget.to
    const newlineHidden = widgetOnSelection && widget.from <= line.to && widget.to > line.to
    const includesNewline = to > line.to && !newlineHidden
    const textEnd = widgetOnSelection && widget.from < end ? widget.from : end

    if (start < textEnd || widgetOnSelection) {
      const block = view.lineBlockAt(line.from)
      const lineTop = markerTop(view, block.top)
      const lineBottom = lineTop + block.height * view.scaleY
      const rowHeight = view.defaultLineHeight * view.scaleY
      const wrapped = lineBottom - lineTop > rowHeight * 1.4
      const linePieces: SelRect[] = []
      pushLinePieces(view, linePieces, start, textEnd, line.to, wrapped, lineTop, lineBottom, rowHeight)
      if (widgetOnSelection && widget) {
        const box = foldWidgetRect(view, widget, line.from)
        if (box) linePieces.push(wrapped ? snapToVisualRow(box, lineTop, rowHeight) : box)
        if (widget.to < line.to && widget.to < to) {
          const trail = Math.max(widget.to, start)
          pushLinePieces(
            view,
            linePieces,
            trail,
            end,
            line.to,
            wrapped,
            lineTop,
            lineBottom,
            rowHeight,
          )
        }
      }
      stretchToLineRow(view, line.from, linePieces)
      if (includesNewline) {
        const host = tallestPiece(linePieces)
        if (host) {
          const right = linePieces.reduce((edge, piece) => Math.max(edge, rectRight(piece)), 0)
          if (rectRight(host) >= right - 1) host.width += view.defaultCharacterWidth
          else {
            linePieces.push({
              left: right,
              top: host.top,
              width: view.defaultCharacterWidth,
              height: host.height,
            })
          }
        } else {
          const extra = newlineAtLineEnd(view, line.from, line.to)
          if (extra) linePieces.push(extra)
        }
      }
      if (linePieces.length) {
        rects.push(...completeLineSelection(view, linePieces, line.from, start))
      }
    } else if (includesNewline) {
      // Selection is only this line's newline (caret sits at the start of the next line).
      const extra = newlineAtLineEnd(view, line.from, line.to)
      if (extra) rects.push(extra)
    }
    pos = line.to + 1
  }
  return rects
}

function rectRight(rect: SelRect): number {
  return rect.left + rect.width
}

function tallestPiece(pieces: SelRect[]): SelRect | null {
  let best: SelRect | null = null
  for (const piece of pieces) {
    if (!best || piece.height > best.height) best = piece
  }
  return best
}

/** Single-row line box. Wrapped lines are left alone. */
function lineRow(view: EditorView, lineFrom: number): { top: number; height: number } | null {
  const block = view.lineBlockAt(lineFrom)
  const rowHeight = view.defaultLineHeight * view.scaleY
  const fullHeight = block.height * view.scaleY
  if (fullHeight > rowHeight * 1.4) return null
  return { top: markerTop(view, block.top), height: fullHeight }
}

function stretchToLineRow(view: EditorView, lineFrom: number, pieces: SelRect[]) {
  const row = lineRow(view, lineFrom)
  if (!row) return
  for (const piece of pieces) {
    const mid = piece.top + piece.height / 2
    if (mid < row.top - 2 || mid > row.top + row.height + 2) continue
    piece.top = row.top
    piece.height = row.height
  }
}

function overlapWidth(a: SelRect, b: SelRect): number {
  return Math.min(rectRight(a), rectRight(b)) - Math.max(a.left, b.left)
}

function stronglyOverlaps(a: SelRect, b: SelRect, charWidth: number): boolean {
  return overlapWidth(a, b) >= charWidth - ALIGN_EPS
}

function filletSize(_radius: number, gap: number, a: SelRect, b: SelRect): number {
  const size = 2
  if (gap < size || a.height < size || b.height < size) return 0
  return size
}

/** Which quadrant of a circle to show. Inner join sits at the opposite corner. */
type FilletCorner = 'br' | 'tr' | 'bl' | 'tl'

const FILLET_SOLID = 'var(--raw-editor-selection)'
const FILLET_SOFT = 'color-mix(in srgb, var(--raw-editor-selection) 40%, transparent)'

/** 2x2 cells in row-major order: TL, TR, BL, BR. 1=transparent, 2=soft, 3=selection. */
function filletCells(corner: FilletCorner): [string, string, string, string] {
  switch (corner) {
    case 'br':
      return [FILLET_SOLID, FILLET_SOFT, FILLET_SOFT, 'transparent']
    case 'tr':
      return [FILLET_SOFT, 'transparent', FILLET_SOLID, FILLET_SOFT]
    case 'bl':
      return [FILLET_SOFT, FILLET_SOLID, 'transparent', FILLET_SOFT]
    case 'tl':
      return ['transparent', FILLET_SOFT, FILLET_SOFT, FILLET_SOLID]
  }
}

function radiiFor(rects: SelRect[], index: number, radius: number, charWidth: number): string {
  const cur = rects[index]
  const prev = rects[index - 1]
  const next = rects[index + 1]
  const right = rectRight(cur)
  let tl = radius
  let tr = radius
  let br = radius
  let bl = radius

  if (prev) {
    const prevRight = rectRight(prev)
    const leftDocked = aligned(prev.left, cur.left)
    const rightDocked = aligned(prevRight, right)
    const overlap = stronglyOverlaps(prev, cur, charWidth)
    if (leftDocked || ((rightDocked || overlap) && prev.left < cur.left)) tl = 0
    if (rightDocked || ((leftDocked || overlap) && prevRight > right)) tr = 0
  }
  if (next) {
    const nextRight = rectRight(next)
    const leftDocked = aligned(next.left, cur.left)
    const rightDocked = aligned(nextRight, right)
    const overlap = stronglyOverlaps(next, cur, charWidth)
    if (leftDocked || ((rightDocked || overlap) && next.left < cur.left)) bl = 0
    if (rightDocked || ((leftDocked || overlap) && nextRight > right)) br = 0
  }

  return `${tl}px ${tr}px ${br}px ${bl}px`
}

function rightFillets(rects: SelRect[], radius: number, charWidth: number): SelectionRectMarker[] {
  const fillets: SelectionRectMarker[] = []
  for (let i = 0; i < rects.length - 1; i += 1) {
    const a = rects[i]
    const b = rects[i + 1]
    const aRight = rectRight(a)
    const bRight = rectRight(b)
    const gap = Math.abs(aRight - bRight)
    if (gap <= ALIGN_EPS) continue
    if (!aligned(a.left, b.left) && !stronglyOverlaps(a, b, charWidth)) continue
    const size = filletSize(radius, gap, a, b)
    if (size <= 0) continue
    if (aRight > bRight) {
      fillets.push(new SelectionRectMarker(bRight, b.top, size, size, '0', 'br'))
    } else {
      fillets.push(new SelectionRectMarker(aRight, b.top - size, size, size, '0', 'tr'))
    }
  }
  return fillets
}

function leftFillets(rects: SelRect[], radius: number, charWidth: number): SelectionRectMarker[] {
  const fillets: SelectionRectMarker[] = []
  for (let i = 0; i < rects.length - 1; i += 1) {
    const a = rects[i]
    const b = rects[i + 1]
    const gap = Math.abs(a.left - b.left)
    if (gap <= ALIGN_EPS) continue
    if (!aligned(rectRight(a), rectRight(b)) && !stronglyOverlaps(a, b, charWidth)) continue
    const size = filletSize(radius, gap, a, b)
    if (size <= 0) continue
    if (a.left < b.left) {
      fillets.push(new SelectionRectMarker(b.left - size, b.top, size, size, '0', 'bl'))
    } else {
      fillets.push(new SelectionRectMarker(a.left - size, b.top - size, size, size, '0', 'tl'))
    }
  }
  return fillets
}

class SelectionRectMarker implements LayerMarker {
  constructor(
    readonly left: number,
    readonly top: number,
    readonly width: number,
    readonly height: number,
    readonly radii: string,
    readonly fillet?: FilletCorner,
  ) {}

  eq(other: LayerMarker): boolean {
    return (
      other instanceof SelectionRectMarker &&
      this.left === other.left &&
      this.top === other.top &&
      this.width === other.width &&
      this.height === other.height &&
      this.radii === other.radii &&
      this.fillet === other.fillet
    )
  }

  draw(): HTMLElement {
    const elt = document.createElement('div')
    if (this.fillet) {
      elt.className = 'cm-roundedSelectionFillet'
      for (let i = 0; i < 4; i += 1) elt.appendChild(document.createElement('div'))
    } else {
      elt.className = 'cm-roundedSelection'
    }
    this.adjust(elt)
    return elt
  }

  update(elt: HTMLElement): boolean {
    const isFillet = Boolean(this.fillet)
    if (isFillet !== elt.classList.contains('cm-roundedSelectionFillet')) return false
    if (isFillet && elt.childElementCount !== 4) return false
    this.adjust(elt)
    return true
  }

  private adjust(elt: HTMLElement) {
    elt.style.left = `${this.left}px`
    elt.style.top = `${this.top}px`
    elt.style.width = `${this.width}px`
    elt.style.height = `${this.height}px`
    elt.style.borderRadius = this.radii
    elt.style.clipPath = 'none'
    elt.style.removeProperty('background-image')
    elt.style.removeProperty('transform')
    elt.style.removeProperty('transform-origin')
    if (this.fillet) {
      elt.style.display = 'grid'
      elt.style.gridTemplateColumns = '1px 1px'
      elt.style.gridTemplateRows = '1px 1px'
      elt.style.overflow = 'hidden'
      elt.style.backgroundColor = 'transparent'
      const colors = filletCells(this.fillet)
      for (let i = 0; i < 4; i += 1) {
        const cell = elt.children[i] as HTMLElement | undefined
        if (cell) cell.style.backgroundColor = colors[i]
      }
    } else {
      elt.style.removeProperty('display')
      elt.style.removeProperty('grid-template-columns')
      elt.style.removeProperty('grid-template-rows')
      elt.style.overflow = 'visible'
      elt.style.removeProperty('background-color')
    }
  }
}

/** Close 1–2px gaps where rounded line boxes don't quite meet. */
function sealSeams(rects: SelRect[]) {
  for (const rect of rects) {
    rect.top = Math.round(rect.top)
    rect.left = Math.round(rect.left)
    rect.width = Math.max(1, Math.round(rect.width))
    rect.height = Math.max(1, Math.round(rect.height))
  }
  const sorted = [...rects].sort((a, b) => a.top - b.top || a.left - b.left)
  for (let i = 0; i < sorted.length; i += 1) {
    const above = sorted[i]
    for (let j = i + 1; j < sorted.length; j += 1) {
      const below = sorted[j]
      if (below.top > above.top + above.height + 3) break
      if (below.top + below.height <= above.top + 3) continue
      const shared = Math.min(rectRight(above), rectRight(below)) - Math.max(above.left, below.left)
      if (shared < 6) continue
      const gap = below.top - (above.top + above.height)
      if (gap > 0 && gap <= 3) above.height += gap
      if (Math.abs(above.left - below.left) <= 3) {
        const edge = Math.min(above.left, below.left)
        above.width += above.left - edge
        above.left = edge
        below.width += below.left - edge
        below.left = edge
      }
      const aboveRight = rectRight(above)
      const belowRight = rectRight(below)
      if (Math.abs(aboveRight - belowRight) <= 3) {
        const edge = Math.max(aboveRight, belowRight)
        above.width = edge - above.left
        below.width = edge - below.left
      }
    }
  }
}

function lineSelectionMarkers(view: EditorView): LayerMarker[] {
  const radius = readRadius(view)
  const charWidth = view.defaultCharacterWidth
  const markers: LayerMarker[] = []
  for (const range of view.state.selection.ranges) {
    if (range.empty) continue
    const from = Math.max(range.from, view.viewport.from)
    const to = Math.min(range.to, view.viewport.to)
    if (from >= to) continue

    const built = lineRects(view, from, to)
    // A fold draws `{` and `}` as different document lines on one visual row.
    // Unite that row so the newline and the widget buffer are not a hole.
    unifyRowBoxes(built)
    const rects = mergeVisualRows(built)
    sealSeams(rects)
    for (let i = 0; i < rects.length; i += 1) {
      const rect = rects[i]
      markers.push(
        new SelectionRectMarker(
          rect.left,
          rect.top,
          rect.width,
          rect.height,
          radiiFor(rects, i, radius, charWidth),
        ),
      )
    }
    markers.push(...rightFillets(rects, radius, charWidth), ...leftFillets(rects, radius, charWidth))
  }
  return markers
}

/** Per-line rounded selection. Does not fill to the end of the line. */
export const roundedSelectionLayer = layer({
  above: false,
  class: 'cm-roundedSelectionLayer',
  markers: lineSelectionMarkers,
  update(update) {
    return (
      update.docChanged ||
      update.selectionSet ||
      update.viewportChanged ||
      update.geometryChanged
    )
  },
})
