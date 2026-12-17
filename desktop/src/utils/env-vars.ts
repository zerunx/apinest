/** `{{VAR}}` / `{{ VAR }}` — one variable, not part of the surrounding string. */
const ENV_VAR_RE = /\{\{\s*([^{}]+?)\s*\}\}/g

export type EnvVarSpan = {
  start: number
  end: number
  key: string
  raw: string
}

export function findEnvVarSpans(text: string): EnvVarSpan[] {
  const spans: EnvVarSpan[] = []
  const re = new RegExp(ENV_VAR_RE.source, 'g')
  let match: RegExpExecArray | null
  while ((match = re.exec(text))) {
    spans.push({
      start: match.index,
      end: match.index + match[0].length,
      key: match[1].trim(),
      raw: match[0],
    })
  }
  return spans
}

/** Replace `{{VAR}}` / `{{ VAR }}` with environment values; unknown keys kept as-is. */
export function applyEnvVars(
  input: string,
  vars: Record<string, string> | null | undefined,
): string {
  if (!input || !vars || !Object.keys(vars).length) return input
  return input.replace(new RegExp(ENV_VAR_RE.source, 'g'), (match, key: string) => {
    const k = key.trim()
    return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : match
  })
}
