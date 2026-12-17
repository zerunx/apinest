<template>
  <div class="install-page">
    <div class="install-bg">
      <div class="install-bg__orb install-bg__orb--1" />
      <div class="install-bg__orb install-bg__orb--2" />
    </div>

    <header class="install-topbar">
      <div class="install-topbar__inner">
        <img class="install-logo app-logo" src="/nest.png" alt="ApiNest" />
        <div class="install-topbar__text">
          <h1>{{ t('install.title') }}</h1>
          <p>{{ t('install.subtitle') }}</p>
        </div>
        <LocaleSwitcher />
      </div>
    </header>

    <main class="install-main">
      <el-card v-if="alreadyInstalled" class="install-card" shadow="never">
        <el-result
          icon="success"
          :title="t('install.alreadyInstalledTitle')"
          :sub-title="t('install.alreadyInstalledDesc')"
        >
          <template #extra>
            <el-button type="primary" @click="goLogin">{{ t('install.goLogin') }}</el-button>
          </template>
        </el-result>
      </el-card>

      <el-card v-else-if="installCredentials" class="install-card install-success" shadow="never">
        <el-result
          icon="success"
          :title="t('install.successTitle')"
          :sub-title="t('install.successDesc')"
        >
          <template #extra>
            <div class="install-credentials">
              <section class="install-credentials__section">
                <h3>{{ t('install.adminSection') }}</h3>
                <p class="install-credentials__hint">{{ t('install.adminHint') }}</p>

                <div
                  class="install-credentials__row install-credentials__row--clickable"
                  @click="copyText(installCredentials.admin.username)"
                >
                  <span class="install-credentials__label">{{ t('install.username') }}</span>
                  <code>{{ installCredentials.admin.username }}</code>
                  <el-button text type="primary" @click.stop="copyText(installCredentials.admin.username)">
                    {{ t('install.copy') }}
                  </el-button>
                </div>

                <div
                  class="install-credentials__row install-credentials__row--clickable"
                  @click="copyText(installCredentials.admin.password)"
                >
                  <span class="install-credentials__label">{{ t('install.password') }}</span>
                  <code>{{ installCredentials.admin.password }}</code>
                  <el-button text type="primary" @click.stop="copyText(installCredentials.admin.password)">
                    {{ t('install.copy') }}
                  </el-button>
                </div>
              </section>

              <section class="install-credentials__section">
                <h3>{{ t('install.dbSection') }}</h3>
                <p class="install-credentials__hint">{{ t('install.dbHint') }}</p>

                <div
                  class="install-credentials__row install-credentials__row--clickable"
                  @click="copyText(installCredentials.database.username)"
                >
                  <span class="install-credentials__label">{{ t('install.username') }}</span>
                  <code>{{ installCredentials.database.username }}</code>
                  <el-button text type="primary" @click.stop="copyText(installCredentials.database.username)">
                    {{ t('install.copy') }}
                  </el-button>
                </div>

                <div
                  class="install-credentials__row install-credentials__row--clickable"
                  @click="copyText(installCredentials.database.password)"
                >
                  <span class="install-credentials__label">{{ t('install.password') }}</span>
                  <code>{{ installCredentials.database.password }}</code>
                  <el-button text type="primary" @click.stop="copyText(installCredentials.database.password)">
                    {{ t('install.copy') }}
                  </el-button>
                </div>
              </section>
            </div>

            <el-button type="primary" size="large" @click="goLogin">{{ t('install.goLogin') }}</el-button>
          </template>
        </el-result>
      </el-card>

      <el-form
        v-else
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
        class="install-form"
        @submit.prevent
      >
        <el-card class="install-block" shadow="never">
          <div class="install-block__head">
            <span class="install-block__index">01</span>
            <div>
              <h2>{{ t('install.stepDbTitle') }}</h2>
              <p>{{ t('install.stepDbDesc') }}</p>
            </div>
          </div>

          <div class="form-section">
            <h3 class="form-section__title">{{ t('install.serviceInfo') }}</h3>
            <div class="form-grid">
              <el-form-item :label="t('install.dbDriver')" prop="database.driver" class="form-grid__full">
                <el-select v-model="form.database.driver" popper-class="install-popper">
                  <el-option label="PostgreSQL" value="postgres" />
                  <el-option :label="t('install.mysqlSoon')" value="mysql" disabled />
                </el-select>
              </el-form-item>

              <el-form-item :label="t('install.host')" prop="database.host">
                <el-input v-model="form.database.host" :placeholder="t('install.hostPlaceholder')" />
              </el-form-item>

              <el-form-item :label="t('install.port')" prop="database.port">
                <el-input-number
                  v-model="form.database.port"
                  :min="1"
                  :max="65535"
                  :controls="false"
                  style="width: 100%"
                />
              </el-form-item>

              <el-form-item :label="t('install.dbName')" prop="database.name" class="form-grid__full">
                <el-input v-model="form.database.name" :placeholder="t('install.dbNamePlaceholder')" />
              </el-form-item>

              <el-form-item :label="t('install.sslMode')" prop="database.ssl_mode" class="form-grid__full">
                <el-select v-model="form.database.ssl_mode" popper-class="install-popper">
                  <el-option :label="t('install.sslDisable')" value="disable" />
                  <el-option :label="t('install.sslRequire')" value="require" />
                  <el-option :label="t('install.sslVerifyCa')" value="verify-ca" />
                  <el-option :label="t('install.sslVerifyFull')" value="verify-full" />
                </el-select>
              </el-form-item>
            </div>
          </div>

          <div class="form-section">
            <h3 class="form-section__title">{{ t('install.superuserTitle') }}</h3>
            <p class="form-section__desc">{{ t('install.superuserDesc') }}</p>
            <div class="form-grid">
              <el-form-item :label="t('install.superuserName')" prop="database.user">
                <el-input v-model="form.database.user" :placeholder="t('install.superuserNamePlaceholder')" />
              </el-form-item>

              <el-form-item :label="t('install.superuserPassword')" prop="database.password">
                <div class="password-field">
                  <el-input
                    v-model="form.database.password"
                    type="password"
                    show-password
                    :placeholder="t('install.superuserPasswordPlaceholder')"
                  />
                  <el-button class="install-action-btn" :loading="testing" @click="handleTestConnection">
                    {{ t('install.testConnection') }}
                  </el-button>
                </div>
              </el-form-item>
            </div>
          </div>

          <div class="form-section">
            <h3 class="form-section__title">{{ t('install.appDbTitle') }}</h3>
            <p class="form-section__desc">{{ t('install.appDbDesc') }}</p>
            <div class="form-grid">
              <el-form-item :label="t('install.appUsername')" prop="app_database.username">
                <el-input v-model="form.app_database.username" :placeholder="t('install.appUsernamePlaceholder')" />
              </el-form-item>

              <el-form-item :label="t('install.appPassword')" prop="app_database.password">
                <div class="password-field">
                  <el-input
                    v-model="form.app_database.password"
                    type="password"
                    show-password
                    :placeholder="t('install.appPasswordPlaceholder')"
                  />
                  <el-button class="install-action-btn" @click="regenerateAppPassword">
                    {{ t('install.regenerate') }}
                  </el-button>
                </div>
              </el-form-item>
            </div>
          </div>
        </el-card>

        <el-card class="install-block" shadow="never">
          <div class="install-block__head">
            <span class="install-block__index">02</span>
            <div>
              <h2>{{ t('install.stepAdminTitle') }}</h2>
              <p>{{ t('install.stepAdminDesc') }}</p>
            </div>
          </div>

          <div class="form-grid">
            <el-form-item :label="t('install.adminUsername')" prop="admin.username" class="form-grid__full">
              <el-input v-model="form.admin.username" :placeholder="t('install.adminUsernamePlaceholder')" />
            </el-form-item>

            <el-form-item :label="t('install.adminPassword')" prop="admin.password">
              <el-input
                v-model="form.admin.password"
                type="password"
                show-password
                :placeholder="t('install.adminPasswordPlaceholder')"
              />
            </el-form-item>

            <el-form-item :label="t('install.adminConfirmPassword')" prop="admin.confirm_password">
              <el-input
                v-model="form.admin.confirm_password"
                type="password"
                show-password
                :placeholder="t('install.adminConfirmPasswordPlaceholder')"
              />
            </el-form-item>
          </div>
        </el-card>

        <el-card class="install-block" shadow="never">
          <div class="install-block__head">
            <span class="install-block__index">03</span>
            <div>
              <h2>{{ t('install.stepConfirmTitle') }}</h2>
              <p>{{ t('install.stepConfirmDesc') }}</p>
            </div>
          </div>

          <div class="form-grid">
            <el-form-item :label="t('install.siteUrl')" prop="site_url" class="form-grid__full">
              <el-input v-model="form.site_url" :placeholder="t('install.siteUrlPlaceholder')" />
            </el-form-item>
          </div>

          <el-descriptions :column="2" border class="install-summary">
            <el-descriptions-item :label="t('install.summarySiteUrl')">{{ form.site_url }}</el-descriptions-item>
            <el-descriptions-item :label="t('install.summaryAdmin')">{{ form.admin.username }}</el-descriptions-item>
            <el-descriptions-item :label="t('install.summaryDbDriver')">
              {{ form.database.driver === 'postgres' ? 'PostgreSQL' : form.database.driver }}
            </el-descriptions-item>
            <el-descriptions-item :label="t('install.summarySsl')">{{ form.database.ssl_mode }}</el-descriptions-item>
            <el-descriptions-item :label="t('install.summaryHost')">
              {{ form.database.host }}:{{ form.database.port }}
            </el-descriptions-item>
            <el-descriptions-item :label="t('install.summaryDbName')">{{ form.database.name }}</el-descriptions-item>
            <el-descriptions-item :label="t('install.summaryAppUser')">{{ form.app_database.username }}</el-descriptions-item>
            <el-descriptions-item :label="t('install.summaryAppPassword')">
              {{ t('install.summaryAppPasswordSet') }}
            </el-descriptions-item>
            <el-descriptions-item :label="t('install.summarySuperuser')">{{ form.database.user }}</el-descriptions-item>
          </el-descriptions>

          <el-alert
            :title="t('install.alertNote')"
            type="info"
            show-icon
            :closable="false"
            class="install-alert"
          />

          <div class="install-submit">
            <el-button type="primary" size="large" :loading="submitting" @click="handleSubmit">
              {{ t('install.startInstall') }}
            </el-button>
          </div>
        </el-card>
      </el-form>

      <footer class="install-footer">
        <span>ApiNest · Open Source API Collaboration Platform</span>
      </footer>
    </main>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { markAppInstalled } from '@/router'
import { fetchInstallStatus, submitInstall, testDatabaseConnection } from '@/api/install'
import type { InstallCredentials, InstallPayload } from '@/types/install'
import { useLocale } from '@/composables/useLocale'
import LocaleSwitcher from '@/components/LocaleSwitcher.vue'

const { t } = useLocale()

function generateRandomPassword(length = 24): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

const validateAppDBUsername = (_rule: unknown, value: string, callback: (error?: Error) => void) => {
  if (!/^[a-z][a-z0-9_]*$/.test(value)) {
    callback(new Error(t('install.appUsernameInvalid')))
    return
  }
  if (value === form.database.user) {
    callback(new Error(t('install.appUsernameSameAsSuper')))
    return
  }
  callback()
}

const router = useRouter()

const formRef = ref<FormInstance>()
const alreadyInstalled = ref(false)
const testing = ref(false)
const submitting = ref(false)
const installCredentials = ref<InstallCredentials | null>(null)

const form = reactive<InstallPayload>({
  site_url: typeof window !== 'undefined' ? window.location.origin : 'http://localhost',
  database: {
    driver: 'postgres',
    host: 'postgres',
    port: 5432,
    name: 'nest',
    user: 'postgres',
    password: '',
    ssl_mode: 'disable',
  },
  app_database: {
    username: 'nest',
    password: generateRandomPassword(),
  },
  admin: {
    username: 'admin',
    password: '',
    confirm_password: '',
  },
})

function regenerateAppPassword() {
  form.app_database.password = generateRandomPassword()
}

const validateConfirmPassword = (_rule: unknown, value: string, callback: (error?: Error) => void) => {
  if (value !== form.admin.password) {
    callback(new Error(t('install.passwordMismatch')))
    return
  }
  callback()
}

const rules: FormRules = {
  site_url: [{ required: true, message: () => t('install.siteUrlRequired'), trigger: 'blur' }],
  'database.driver': [{ required: true, message: () => t('install.driverRequired'), trigger: 'change' }],
  'database.host': [{ required: true, message: () => t('install.hostRequired'), trigger: 'blur' }],
  'database.port': [{ required: true, message: () => t('install.portRequired'), trigger: 'change' }],
  'database.name': [{ required: true, message: () => t('install.dbNameRequired'), trigger: 'blur' }],
  'database.user': [{ required: true, message: () => t('install.superuserRequired'), trigger: 'blur' }],
  'database.password': [{ required: true, message: () => t('install.superuserPasswordRequired'), trigger: 'blur' }],
  'database.ssl_mode': [{ required: true, message: () => t('install.sslRequired'), trigger: 'change' }],
  'app_database.username': [
    { required: true, message: () => t('install.appUsernameRequired'), trigger: 'blur' },
    { min: 1, max: 63, message: () => t('install.appUsernameLength'), trigger: 'blur' },
    { validator: validateAppDBUsername, trigger: 'blur' },
  ],
  'app_database.password': [
    { required: true, message: () => t('install.appPasswordRequired'), trigger: 'blur' },
    { min: 6, message: () => t('install.passwordMin'), trigger: 'blur' },
  ],
  'admin.username': [
    { required: true, message: () => t('install.adminUsernameRequired'), trigger: 'blur' },
    { min: 3, max: 50, message: () => t('install.adminUsernameLength'), trigger: 'blur' },
  ],
  'admin.password': [
    { required: true, message: () => t('install.adminPasswordRequired'), trigger: 'blur' },
    { min: 6, message: () => t('install.passwordMin'), trigger: 'blur' },
  ],
  'admin.confirm_password': [
    { required: true, message: () => t('install.confirmPasswordRequired'), trigger: 'blur' },
    { validator: validateConfirmPassword, trigger: 'blur' },
  ],
}

const allFields = [
  'site_url',
  'database.driver',
  'database.host',
  'database.port',
  'database.name',
  'database.user',
  'database.password',
  'database.ssl_mode',
  'app_database.username',
  'app_database.password',
  'admin.username',
  'admin.password',
  'admin.confirm_password',
] as const

const databaseFields = [
  'database.driver',
  'database.host',
  'database.port',
  'database.name',
  'database.user',
  'database.password',
  'database.ssl_mode',
] as const

async function validateFields(fields: readonly string[]) {
  if (!formRef.value) return false

  try {
    await formRef.value.validateField(fields as string[])
    return true
  } catch {
    return false
  }
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success(t('install.copied'))
  } catch {
    ElMessage.error(t('install.copyFailed'))
  }
}

async function handleTestConnection() {
  const valid = await validateFields(databaseFields)
  if (!valid) return

  testing.value = true
  try {
    const result = await testDatabaseConnection(form.database)
    ElMessage.success(result.message || t('install.connectionSuccess'))
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('install.connectionFailed'))
  } finally {
    testing.value = false
  }
}

async function handleSubmit() {
  const valid = await validateFields(allFields)
  if (!valid) {
    ElMessage.warning(t('install.formIncomplete'))
    return
  }

  submitting.value = true
  try {
    await submitInstall(form)
    installCredentials.value = {
      admin: {
        username: form.admin.username,
        password: form.admin.password,
      },
      database: {
        username: form.app_database.username,
        password: form.app_database.password,
      },
    }
    markAppInstalled()
    ElMessage.success(t('install.installSuccess'))
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('install.installFailed'))
  } finally {
    submitting.value = false
  }
}

function goLogin() {
  markAppInstalled()
  router.push('/login')
}

onMounted(async () => {
  try {
    const status = await fetchInstallStatus()
    alreadyInstalled.value = status.installed
    if (status.installed) {
      markAppInstalled()
    }
  } catch {
    // Show install form when backend is unavailable
  }
})
</script>

<style scoped>
.install-page {
  position: relative;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  color-scheme: light;
  --color-primary: #2563eb;
  --color-primary-light: #3b82f6;
  --color-hover: #f1f5f9;
  --color-text: #1e293b;
  --color-text-secondary: #64748b;
  --color-border: #e2e8f0;
  --color-surface: #ffffff;
  --shadow-card: 0 12px 32px rgba(15, 23, 42, 0.08);
  /* Keep Element Plus on light tokens even if html data-theme is dark */
  --el-text-color-primary: #0f172a;
  --el-text-color-regular: #475569;
  --el-text-color-secondary: #64748b;
  --el-fill-color-blank: #ffffff;
  --el-fill-color-light: #f1f5f9;
  --el-fill-color-lighter: #f8fafc;
  --el-color-primary-light-9: #eff6ff;
  --el-button-hover-bg-color: #eff6ff;
  --el-button-hover-text-color: #2563eb;
  color: var(--color-text);
  background: #f8fafc;
}

.install-page :deep(.el-card) {
  background-color: #ffffff;
  color: var(--color-text);
}

.install-form :deep(.el-input .el-input__wrapper) {
  background-color: #ffffff !important;
  box-shadow: 0 0 0 1px var(--color-border) inset !important;
}

.install-form :deep(.el-input .el-input__inner) {
  color: var(--color-text) !important;
  -webkit-text-fill-color: var(--color-text) !important;
}

.install-form :deep(.el-input .el-input__inner::placeholder) {
  color: var(--color-text-secondary) !important;
  -webkit-text-fill-color: var(--color-text-secondary) !important;
}

.install-form :deep(.el-select .el-select__placeholder.is-transparent) {
  color: var(--color-text-secondary);
}

.install-form :deep(.el-select .el-select__selected-item.el-select__placeholder:not(.is-transparent)) {
  color: var(--color-text) !important;
  -webkit-text-fill-color: var(--color-text) !important;
}

.install-form :deep(.el-input-number .el-input__wrapper) {
  background-color: #ffffff !important;
}

.install-page :deep(.el-descriptions__cell) {
  background: #ffffff;
  color: var(--color-text);
}

.install-page :deep(.el-descriptions__label) {
  background: #f8fafc;
  color: var(--color-text-secondary);
}

.install-page :deep(.el-result__title),
.install-page :deep(.el-result__title p) {
  color: var(--el-text-color-primary) !important;
}

.install-page :deep(.el-result__subtitle),
.install-page :deep(.el-result__subtitle p) {
  color: var(--el-text-color-regular) !important;
}

.install-bg {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  background: #f8fafc;
}

.install-bg__orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.4;
}

.install-bg__orb--1 {
  width: 480px;
  height: 480px;
  background: #93c5fd;
  top: -160px;
  right: -100px;
}

.install-bg__orb--2 {
  width: 400px;
  height: 400px;
  background: #c4b5fd;
  bottom: -120px;
  left: -80px;
}

.install-topbar {
  position: sticky;
  top: 0;
  z-index: 100;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--color-border);
}

.install-topbar__inner {
  max-width: 880px;
  margin: 0 auto;
  padding: 20px 24px;
  display: flex;
  align-items: center;
  gap: 16px;
}

.install-logo {
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  object-fit: contain;
  display: block;
}

.install-topbar__text {
  flex: 1;
}

.install-topbar__text h1 {
  margin: 0 0 4px;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
}

.install-topbar__text p {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: 13px;
  line-height: 1.45;
  text-wrap: pretty;
}

.install-main {
  position: relative;
  z-index: 1;
  flex: 1;
  max-width: 880px;
  width: 100%;
  margin: 0 auto;
  padding: 32px 24px 40px;
}

.install-card,
.install-block {
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  box-shadow: var(--shadow-card);
  background: #ffffff;
}

.install-block {
  margin-bottom: 20px;
}

.install-block :deep(.el-card__body) {
  padding: 28px 32px;
}

.install-block__head {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 24px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--color-border);
}

.install-block__index {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: #eff6ff;
  color: var(--color-primary);
  font-size: 14px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.install-block__head h2 {
  margin: 0 0 6px;
  font-size: 18px;
  font-weight: 600;
}

.install-block__head p {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: 13px;
  line-height: 1.5;
  text-wrap: pretty;
}

.form-section {
  margin-bottom: 24px;
}

.form-section__title {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text);
}

.form-section__desc {
  margin: -4px 0 12px;
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.5;
  text-wrap: pretty;
}

.form-section__desc code {
  padding: 1px 6px;
  border-radius: 4px;
  background: #f1f5f9;
  font-size: 12px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0 20px;
}

.form-grid__full {
  grid-column: 1 / -1;
}

.password-field {
  display: flex;
  gap: 8px;
  width: 100%;
}

.password-field :deep(.el-input) {
  flex: 1;
}

.password-field :deep(.install-action-btn.el-button) {
  --el-button-bg-color: #ffffff;
  --el-button-border-color: #e2e8f0;
  --el-button-text-color: #1e293b;
  --el-button-hover-bg-color: #f8fafc;
  --el-button-hover-border-color: #cbd5e1;
  --el-button-hover-text-color: #1e293b;
  --el-button-active-bg-color: #f1f5f9;
  --el-button-active-border-color: #cbd5e1;
  --el-button-active-text-color: #1e293b;
  background-color: #ffffff !important;
  border-color: #e2e8f0 !important;
  color: #1e293b !important;
  white-space: nowrap;
}

.password-field :deep(.install-action-btn.el-button:hover),
.password-field :deep(.install-action-btn.el-button:focus) {
  background-color: #f8fafc !important;
  border-color: #cbd5e1 !important;
  color: #1e293b !important;
}

.install-form :deep(.el-form-item) {
  margin-bottom: 20px;
}

.install-form :deep(.el-form-item__label) {
  font-weight: 500;
  color: var(--color-text);
  padding-bottom: 6px;
  line-height: 1.4;
  white-space: nowrap;
}

.install-form :deep(.el-select),
.install-form :deep(.el-input) {
  width: 100%;
}

.install-block__action {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
}

.install-summary {
  margin-bottom: 20px;
}

.install-alert {
  margin-bottom: 24px;
}

.install-alert :deep(.el-alert__title) {
  line-height: 1.5;
  text-wrap: pretty;
}

.install-submit {
  display: flex;
  justify-content: center;
  padding-top: 4px;
}

.install-submit .el-button {
  min-width: 200px;
}

.install-success :deep(.el-result__extra) {
  width: 100%;
  max-width: 560px;
}

.install-credentials {
  width: 100%;
  text-align: left;
  margin-bottom: 24px;
}

.install-credentials__section {
  margin-bottom: 24px;
}

.install-credentials__section:last-child {
  margin-bottom: 0;
}

.install-credentials h3 {
  margin: 0 0 6px;
  font-size: 16px;
}

.install-credentials__hint {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.5;
  text-wrap: pretty;
}

.install-credentials__hint code {
  padding: 1px 6px;
  border-radius: 4px;
  background: #f1f5f9;
  font-size: 12px;
}

.install-credentials__row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  margin-bottom: 8px;
}

.install-credentials__row--clickable {
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.install-credentials__row--clickable:hover {
  background: #f8fafc;
}

.install-credentials :deep(.el-button.is-text) {
  --el-button-hover-bg-color: #eff6ff;
  --el-button-hover-text-color: #2563eb;
  --el-fill-color-light: #eff6ff;
}

.install-credentials :deep(.el-button.is-text:hover),
.install-credentials :deep(.el-button.is-text:focus) {
  background-color: #eff6ff !important;
  color: #2563eb !important;
}

.install-credentials__label {
  flex-shrink: 0;
  min-width: 72px;
  font-size: 13px;
  color: var(--color-text-secondary);
  white-space: nowrap;
}

.install-credentials__row code {
  flex: 1;
  min-width: 0;
  padding: 0;
  background: transparent;
  font-size: 13px;
  word-break: break-all;
}

.install-footer {
  margin-top: 8px;
  text-align: center;
  color: var(--color-text-secondary);
  font-size: 13px;
  white-space: nowrap;
}

@media (max-width: 640px) {
  .install-topbar__inner {
    padding: 16px;
  }

  .install-topbar__text h1 {
    font-size: 18px;
    white-space: normal;
  }

  .install-main {
    padding: 20px 16px 32px;
  }

  .install-block :deep(.el-card__body) {
    padding: 20px;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  .form-grid__full {
    grid-column: auto;
  }

  .install-summary :deep(.el-descriptions) {
    --el-descriptions-item-bordered-label-width: 100px;
  }

  .install-credentials__row {
    flex-wrap: wrap;
  }

  .install-credentials__row code {
    width: 100%;
  }

  .install-footer {
    white-space: normal;
  }
}
</style>

<style>
.install-popper.el-select__popper {
  border: none !important;
  box-shadow: none !important;
}

.install-popper.el-select-dropdown {
  background: #ffffff;
  border: none;
  box-shadow: none;
}

.install-popper .el-select-dropdown__item {
  color: #1e293b;
}

.install-popper .el-select-dropdown__item.is-hovering,
.install-popper .el-select-dropdown__item:hover {
  background: #f1f5f9;
}
</style>
