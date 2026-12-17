import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view'

/** 1×1 transparent gif. An img without src is a broken image, and WebView2 paints that as a white block when the fold placeholder is selected. */
const TRANSPARENT_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

function silenceWidgetBuffers(view: EditorView) {
  const imgs = view.contentDOM.querySelectorAll<HTMLImageElement>('img.cm-widgetBuffer:not([src])')
  imgs.forEach((img) => {
    img.src = TRANSPARENT_PIXEL
    img.alt = ''
    img.draggable = false
    img.width = 0
    img.height = 0
    img.style.width = '0'
    img.style.height = '0'
    img.style.opacity = '0'
  })
}

/** Fold widgets are wrapped in zero-width images. Give them a real src so selection does not draw a broken-image bar. */
export const widgetBufferFix = ViewPlugin.fromClass(
  class {
    constructor(readonly view: EditorView) {
      silenceWidgetBuffers(view)
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged || update.geometryChanged || update.focusChanged) {
        silenceWidgetBuffers(update.view)
      }
    }
  },
)
