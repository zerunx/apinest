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

function charAtMouse(view: EditorView, event: MouseEvent) {
  const hit = view.posAndSideAtCoords({ x: event.clientX, y: event.clientY }, false)
  // A click on the right half of a character returns the caret after it.
  return Math.max(0, hit.assoc < 0 ? hit.pos - 1 : hit.pos)
}

function tokenAt(view: EditorView, pos: number) {
  const spans = view.plugin(envVarHighlighter)?.decorations.iter(pos)
  if (spans?.value && spans.to === pos) spans.next()
  if (spans?.value && spans.from <= pos && pos < spans.to) {
    return EditorSelection.range(spans.from, spans.to)
  }
  // CodeMirror otherwise groups a closing quote and comma together.
  return view.state.sliceDoc(pos, pos + 1) === ',' ? EditorSelection.range(pos, pos + 1) : null
}

/** CodeMirror-style grouping for drag selection and the WebView2 fallback. */
function groupAt(view: EditorView, pos: number) {
  const line = view.state.doc.lineAt(pos)
  if (line.length === 0) return EditorSelection.cursor(pos)
  const categorize = view.state.charCategorizer(pos)
  let linePos = pos - line.from
  if (linePos <= 0) linePos = 0
  else if (linePos >= line.length) linePos = line.length
  let from = linePos
  let to = linePos
  if (linePos >= line.length) from = findClusterBreak(line.text, linePos, false)
  else to = findClusterBreak(line.text, linePos)
  if (from === to) return EditorSelection.cursor(pos)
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
  return EditorSelection.range(line.from + from, line.from + to)
}

// Override the second press, before CodeMirror paints its default punctuation group.
const tokenSelection = EditorView.mouseSelectionStyle.of((view, event) => {
  if (event.button !== 0 || event.detail !== 2 || event.shiftKey) return null
  const token = tokenAt(view, charAtMouse(view, event))
  if (!token) return null
  let start = token
  return {
    update(update) {
      if (update.docChanged) start = start.map(update.changes)
    },
    get(current) {
      const pos = charAtMouse(view, current)
      if (pos >= start.from && pos < start.to) return EditorSelection.create([start])
      const end = tokenAt(view, pos) ?? groupAt(view, pos)
      return pos < start.from
        ? EditorSelection.single(start.to, end.from)
        : EditorSelection.single(start.from, end.to)
    },
  }
})

/** `{{VAR}}` is its own token: not string-colored, and double-click selects only that block. */
export function envVarExtension(): Extension {
  return Prec.highest([
    envVarHighlighter,
    tokenSelection,
    EditorView.domEventHandlers({
      dblclick(event, view) {
        const pos = charAtMouse(view, event)
        const main = view.state.selection.main
        // WebView2 can drop the second mousedown. Avoid reselecting a correct range.
        const token = tokenAt(view, pos)
        if (token ? !main.eq(token) : pos < main.from || pos >= main.to) {
          view.dispatch({ selection: token ?? groupAt(view, pos), userEvent: 'select' })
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
