import { stripJsonComments } from './raw-json-utils'
import { applyEnvVars } from './env-vars'
import {
  appendQueryToUrl,
  authConfigFromPersisted,
  previewAuthSync,
  substituteAuthConfig,
} from './auth'

export type CurlHeader = {
  key: string
  value: string
}

export type CurlFormField = {
  name: string
  value: string
  type?: 'string' | 'file'
}

export type BuildCurlInput = {
  method: string
  url: string
  headers?: CurlHeader[]
  body?: string | null
  formData?: CurlFormField[] | null
}

export { applyEnvVars } from './env-vars'

/** Bash-safe single-quoted string. */
export function shellSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

function escapeHeaderValue(value: string): string {
  return value.replace(/\r?\n/g, ' ')
}

/**
 * Build a Postman-style curl command from the current request.
 */
export function buildCurl(input: BuildCurlInput): string {
  const method = (input.method || 'GET').toUpperCase()
  const url = (input.url || '').trim() || '/'
  const headers = (input.headers ?? []).filter((h) => h.key.trim())
  const formData = (input.formData ?? []).filter((f) => f.name.trim())
  const body = input.body ?? null

  const lines: string[] = []
  const hasBody = body != null && body !== ''
  const hasForm = formData.length > 0

  if (method === 'GET' && !hasBody && !hasForm) {
    lines.push(`curl --location ${shellSingleQuote(url)}`)
  } else if (method === 'POST' && (hasBody || hasForm)) {
    lines.push(`curl --location ${shellSingleQuote(url)} \\`)
  } else {
    lines.push(`curl --location --request ${method} ${shellSingleQuote(url)} \\`)
  }

  const continuation = method === 'GET' && !hasBody && !hasForm ? false : true

  // If we started without trailing \, and will add more, fix first line.
  if (!continuation && (headers.length || hasBody || hasForm)) {
    lines[0] = `${lines[0]} \\`
  }

  for (const h of headers) {
    const line = `--header ${shellSingleQuote(`${h.key.trim()}: ${escapeHeaderValue(h.value)}`)}`
    lines.push(line)
  }

  if (hasForm) {
    for (const field of formData) {
      const value =
        field.type === 'file' ? `@${field.value || 'file'}` : field.value
      lines.push(`--form ${shellSingleQuote(`${field.name}=${value}`)}`)
    }
  } else if (hasBody) {
    lines.push(`--data ${shellSingleQuote(body!)}`)
  }

  // Join with ` \` newlines except last line
  if (lines.length === 1) return lines[0]

  return lines
    .map((line, idx) => {
      const bare = line.replace(/\s\\$/, '')
      return idx < lines.length - 1 ? `${bare} \\` : bare
    })
    .join('\n')
}

type TabDetail = {
  request_headers?: Array<{ name?: string; example?: string; enabled?: boolean }>
  request_body?: {
    format?: string
    raw?: string
    fields?: Array<{
      name?: string
      example?: string
      type?: string
      enabled?: boolean
    }>
  }
  authorization?: Record<string, unknown>
}

export type CurlTabState = {
  method?: string
  url?: string
  detail?: TabDetail | null
}

/** Build curl from InterfaceEditor.exportTabState()-shaped data. */
export function buildCurlFromTabState(
  state: CurlTabState | null | undefined,
  variables?: Record<string, string> | null,
): string {
  if (!state || state.method === 'TCP' || state.method === 'UDP') return ''

  const vars = variables ?? {}
  const detail = state.detail ?? {}
  const headers: CurlHeader[] = []

  for (const h of detail.request_headers ?? []) {
    if (h.enabled === false) continue
    const key = applyEnvVars(String(h.name ?? '').trim(), vars)
    if (!key) continue
    headers.push({ key, value: applyEnvVars(String(h.example ?? ''), vars) })
  }

  const authCfg = substituteAuthConfig(
    authConfigFromPersisted(detail.authorization, { defaultType: 'inherit' }),
    vars,
  )
  // inherit / none → no auth headers in curl (folder auth is not in tab state).
  const authArts =
    authCfg.type === 'none' || authCfg.type === 'inherit'
      ? { headers: [], query: [] }
      : previewAuthSync(authCfg)
  for (const h of authArts.headers) {
    if (headers.some((x) => x.key.toLowerCase() === h.key.toLowerCase())) continue
    headers.push({ key: h.key, value: h.value })
  }

  const body = detail.request_body
  const format = body?.format ?? 'none'
  if (
    format === 'raw' &&
    !headers.some((h) => h.key.toLowerCase() === 'content-type')
  ) {
    headers.push({ key: 'Content-Type', value: 'application/json' })
  }
  let raw: string | null = null
  let formData: CurlFormField[] | null = null

  if (format === 'raw' && body?.raw != null && String(body.raw) !== '') {
    raw = stripJsonComments(applyEnvVars(String(body.raw), vars))
  } else if (format === 'form-data' && Array.isArray(body?.fields)) {
    formData = body!.fields!
      .filter((f) => f.enabled !== false && String(f.name ?? '').trim())
      .map((f) => ({
        name: applyEnvVars(String(f.name ?? '').trim(), vars),
        value: applyEnvVars(String(f.example ?? ''), vars),
        type: f.type === 'file' ? 'file' : 'string',
      }))
  }

  return buildCurl({
    method: state.method || 'GET',
    url: appendQueryToUrl(applyEnvVars(state.url || '', vars), authArts.query),
    headers,
    body: raw,
    formData,
  })
}
