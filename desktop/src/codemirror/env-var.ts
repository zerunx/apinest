import {
  EditorSelection,
  Prec,
  RangeSetBuilder,
  findClusterBreak,
  type Extension,
} from '@codemirror/state'
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view'
import { findEnvVarSpans } from '../utils/env-vars'

const envVarMark = Decoration.mark({ class: 'cm-envVar' })

function buildEnvVarDecorations(text: string): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  for (const span of findEnvVarSpans(text)) {
    if (span.end > span.start) builder.add(span.start, span.end, envVarMark)
  }
  return builder.finish()
}

const envVarHighlighter = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet

    constructor(view: EditorView) {
      this.decorations = buildEnvVarDecorations(view.state.doc.toString())
    }

    update(update: ViewUpdate) {
      if (update.docChanged) {
        this.decorations = buildEnvVarDecorations(update.state.doc.toString())
      }
    }
  },
  { decorations: (v) => v.decorations },
)

function selectEnvVarAt(view: EditorView, pos: number): boolean {
  const hit = findEnvVarSpans(view.state.doc.toString()).find(
    (span) => pos >= span.start && pos < span.end,
  )
  if (!hit) return false
  view.dispatch({
    selection: EditorSelection.range(hit.start, hit.end),
    userEvent: 'select',
  })
  return true
}

/** Same grouping as a CodeMirror double-click, used when that gesture left a caret. */
function selectGroupAt(view: EditorView, pos: number) {
  const line = view.state.doc.lineAt(pos)
  if (line.length === 0) return
  const categorize = view.state.charCategorizer(pos)
  let linePos = pos - line.from
  if (linePos <= 0) linePos = 0
  else if (linePos >= line.length) linePos = line.length
  let from = linePos
  let to = linePos
  if (linePos >= line.length) from = findClusterBreak(line.text, linePos, false)
  else to = findClusterBreak(line.text, linePos)
  if (from === to) return
  const cat = categorize(line.text.slice(from, to))
  while (from > 0) {
    const prev = findClusterBreak(line.text, from, false)
    if (categorize(line.text.slice(prev, from)) !== cat) break
    from = prev
  }
  while (to < line.length) {
    const next = findClusterBreak(line.text, to)
    if (categorize(line.text.slice(to, next)) !== cat) break
    to = next
  }
  if (from >= to) return
  view.dispatch({
    selection: EditorSelection.range(line.from + from, line.from + to),
    userEvent: 'select',
  })
}

/** `{{VAR}}` is its own token: not string-colored, and double-click selects only that block. */
export function envVarExtension(): Extension {
  return Prec.highest([
    envVarHighlighter,
    EditorView.domEventHandlers({
      dblclick(event, view) {
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
        if (pos == null) return false
        if (!selectEnvVarAt(view, pos)) {
          const main = view.state.selection.main
          // The second mousedown should already be a word. If it is still a
          // caret, WebView2 dropped that gesture — select the group here.
          if (main.empty || pos < main.from || pos >= main.to) selectGroupAt(view, pos)
        }
        event.preventDefault()
        return true
      },
    }),
    EditorView.theme({
      '.cm-envVar, .cm-envVar span': {
        color: 'var(--url-var-ok) !important',
        background: 'transparent !important',
        borderRadius: '3px',
      },
      '.cm-envVar': {
        backgroundColor: 'var(--url-var-ok-fill) !important',
        border: '1px solid var(--url-var-ok-line)',
        padding: '0 3px',
        margin: '0 4px',
        boxDecorationBreak: 'clone',
      },
    }),
  ])
}
