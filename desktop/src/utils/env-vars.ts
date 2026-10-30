/** Replace `{{VAR}}` / `{{ VAR }}` with environment values; unknown keys kept as-is. */
export function applyEnvVars(
  input: string,
  vars: Record<string, string> | null | undefined,
): string {
  if (!input || !vars || !Object.keys(vars).length) return input
  return input.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, key: string) => {
    const k = key.trim()
    return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : match
  })
}
