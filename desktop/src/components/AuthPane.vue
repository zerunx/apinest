<template>
  <div class="auth-pane">
    <div class="auth-pane__layout">
      <div class="auth-pane__left">
        <span class="auth-pane__label">{{ t('request.authType') }}</span>
        <MenuSelect
          :model-value="model.type"
          compact
          class="auth-pane__type"
          :menu-width="200"
          :options="authTypeOptions"
          @update:model-value="onAuthTypeChange"
        />
        <p
          v-if="model.type !== 'none' && model.type !== 'inherit'"
          class="auth-pane__hint muted"
        >
          {{ authTypeHint }}
        </p>
        <p v-else-if="showingInheritedFields" class="auth-pane__hint muted">
          {{ t('request.authInheritFrom', { type: inheritedTypeLabel }) }}
        </p>
      </div>
      <div class="auth-pane__divider" />
      <div class="auth-pane__right">
        <template v-if="model.type === 'none' || (model.type === 'inherit' && !showingInheritedFields)">
          <span class="auth-pane__label auth-pane__label--spacer" aria-hidden="true">&nbsp;</span>
          <p class="auth-pane__hint auth-pane__hint--none muted">{{ emptyRightHint }}</p>
        </template>
        <template v-else>
          <div class="auth-pane__fields" :class="{ 'auth-pane__fields--readonly': fieldsReadonly }">
            <template v-for="field in displayFields" :key="String(field.key)">
              <label v-if="field.kind === 'checkbox'" class="auth-pane__check">
                <input
                  :checked="displayBool(field.key)"
                  type="checkbox"
                  :disabled="fieldsReadonly"
                  @change="
                    !fieldsReadonly &&
                      setAuthBool(field.key, ($event.target as HTMLInputElement).checked)
                  "
                />
                <span>{{ t(field.labelKey) }}</span>
              </label>
              <template v-else>
                <span class="auth-pane__label">{{ t(field.labelKey) }}</span>
                <MenuSelect
                  v-if="field.kind === 'select'"
                  :model-value="displayString(field.key)"
                  compact
                  class="auth-pane__input"
                  :menu-width="200"
                  :options="authFieldSelectOptions(field)"
                  :disabled="fieldsReadonly"
                  @update:model-value="(v) => setAuthField(field.key, v)"
                />
                <textarea
                  v-else-if="field.kind === 'textarea'"
                  class="native-input auth-pane__textarea"
                  :rows="field.rows ?? 4"
                  :value="displayString(field.key)"
                  :placeholder="field.placeholderKey ? t(field.placeholderKey) : ''"
                  :readonly="fieldsReadonly"
                  @input="
                    !fieldsReadonly &&
                      setAuthField(field.key, ($event.target as HTMLTextAreaElement).value)
                  "
                />
                <input
                  v-else
                  class="native-input auth-pane__input"
                  :type="field.kind === 'password' ? 'password' : 'text'"
                  :value="displayString(field.key)"
                  :placeholder="field.placeholderKey ? t(field.placeholderKey) : ''"
                  :readonly="fieldsReadonly"
                  @input="
                    !fieldsReadonly &&
                      setAuthField(field.key, ($event.target as HTMLInputElement).value)
                  "
                />
              </template>
            </template>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '../i18n'
import MenuSelect from './MenuSelect.vue'
import {
  AUTH_FIELDS,
  AUTH_TYPE_HINT_KEYS,
  AUTH_TYPE_LABEL_KEYS,
  AUTH_TYPE_PRIMARY,
  AUTH_TYPE_PRIMARY_FOLDER,
  AUTH_TYPE_SECONDARY,
  type AuthConfig,
  type AuthFieldDef,
  type AuthType,
} from '../utils/auth'

const props = withDefaults(
  defineProps<{
    /** When false, hide Inherited (folder settings). */
    allowInherit?: boolean
    /** Folder auth shown read-only when interface type is Inherited. */
    inheritedConfig?: AuthConfig | null
  }>(),
  { allowInherit: true, inheritedConfig: null },
)

const model = defineModel<AuthConfig>({ required: true })
const { t } = useI18n()

const authTypeOptions = computed(() => {
  const primaryTypes = props.allowInherit ? AUTH_TYPE_PRIMARY : AUTH_TYPE_PRIMARY_FOLDER
  const primary = primaryTypes.map((value) => ({
    value,
    label: t(AUTH_TYPE_LABEL_KEYS[value]),
  }))
  const secondary = AUTH_TYPE_SECONDARY.map((value) => ({
    value,
    label: t(AUTH_TYPE_LABEL_KEYS[value]),
  }))
  return [...primary, { separator: true }, ...secondary]
})

const inheritedEffective = computed(() => {
  const cfg = props.inheritedConfig
  if (!cfg) return null
  if (cfg.type === 'none' || cfg.type === 'inherit') return null
  return cfg
})

const showingInheritedFields = computed(
  () => model.value.type === 'inherit' && inheritedEffective.value != null,
)

const fieldsReadonly = computed(() => showingInheritedFields.value)

const displayConfig = computed(() =>
  showingInheritedFields.value ? inheritedEffective.value! : model.value,
)

const displayFields = computed(() => AUTH_FIELDS[displayConfig.value.type] ?? [])

const authTypeHint = computed(() => t(AUTH_TYPE_HINT_KEYS[model.value.type]))

const inheritedTypeLabel = computed(() => {
  const type = inheritedEffective.value?.type
  if (!type) return ''
  return t(AUTH_TYPE_LABEL_KEYS[type])
})

const emptyRightHint = computed(() => {
  if (model.value.type === 'inherit') {
    return inheritedEffective.value
      ? authTypeHint.value
      : t('request.authInheritEmptyHint')
  }
  return authTypeHint.value
})

function onAuthTypeChange(value: string | number | null) {
  const fallback: AuthType = props.allowInherit ? 'inherit' : 'none'
  const next = String(value ?? fallback) as AuthType
  if (next === model.value.type) return
  model.value.type = next
}

function authFieldSelectOptions(field: AuthFieldDef) {
  return (field.options ?? []).map((o) => ({
    value: o.value,
    label: t(o.labelKey),
  }))
}

function displayString(key: keyof AuthConfig): string {
  const v = displayConfig.value[key]
  return typeof v === 'string' ? v : ''
}

function displayBool(key: keyof AuthConfig): boolean {
  return Boolean(displayConfig.value[key])
}

function setAuthField(key: keyof AuthConfig, value: string | number | null) {
  ;(model.value as Record<string, unknown>)[key as string] = value == null ? '' : String(value)
}

function setAuthBool(key: keyof AuthConfig, value: boolean) {
  ;(model.value as Record<string, unknown>)[key as string] = value
}
</script>

<style scoped>
.auth-pane {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.auth-pane__layout {
  flex: 1;
  display: flex;
  align-items: stretch;
  min-height: 0;
}

.auth-pane__left {
  width: 280px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 20px;
}

.auth-pane__type {
  width: 200px;
  max-width: 100%;
  flex-shrink: 0;
}

.auth-pane__type :deep(.menu-select) {
  width: 100%;
}

.auth-pane__divider {
  width: 1px;
  flex-shrink: 0;
  align-self: stretch;
  margin: 10px 0;
  background: var(--color-interface-bar-border, var(--color-border));
}

.auth-pane__right {
  flex: 1;
  min-width: 0;
  max-width: 520px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-left: 20px;
  overflow: auto;
}

.auth-pane__fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 12px;
}

.auth-pane__fields--readonly .native-input,
.auth-pane__fields--readonly :deep(.menu-select__trigger) {
  opacity: 0.78;
  cursor: default;
}

.auth-pane__fields--readonly .auth-pane__check {
  cursor: default;
}

.auth-pane__label {
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
  color: var(--color-interface-field-text, var(--color-text));
}

.auth-pane__label--spacer {
  visibility: hidden;
  user-select: none;
}

.auth-pane__hint {
  margin: 2px 0 0;
  font-size: 12px;
  line-height: 1.55;
}

.auth-pane__hint--none {
  margin: 0;
  line-height: 34px;
}

.auth-pane__input {
  width: 100%;
  max-width: 520px;
  box-sizing: border-box;
}

.auth-pane__input::placeholder {
  color: var(--color-interface-placeholder, var(--color-text-secondary));
  opacity: 1;
}

.auth-pane__textarea {
  width: 100%;
  max-width: 520px;
  min-height: 72px;
  resize: vertical;
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px;
  line-height: 1.45;
  padding: 8px 10px;
  box-sizing: border-box;
}

.auth-pane__check {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  font-size: 13px;
  color: var(--color-interface-field-text, var(--color-text));
  cursor: pointer;
  user-select: none;
}
</style>
