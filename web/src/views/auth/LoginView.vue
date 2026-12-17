<script setup lang="ts">
import { loginDestination } from '@/utils/auth-storage'
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { useAuth } from '@/composables/useAuth'
import { useLocale } from '@/composables/useLocale'

const router = useRouter()
const route = useRoute()
const { login } = useAuth()
const { t } = useLocale()

const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive({
  account: '',
  password: '',
})

const rules: FormRules = {
  account: [{ required: true, message: () => t('auth.login.accountRequired'), trigger: 'blur' }],
  password: [{ required: true, message: () => t('auth.login.passwordRequired'), trigger: 'blur' }],
}

async function handleSubmit() {
  if (!formRef.value) return

  try {
    await formRef.value.validate()
  } catch {
    return
  }

  loading.value = true
  try {
    await login(form)
    ElMessage.success(t('auth.login.success'))
    router.replace(loginDestination(route.query.redirect))
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('auth.login.failed'))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login-view">
    <h2>{{ t('auth.login.title') }}</h2>
    <p class="login-view__desc">{{ t('auth.login.desc') }}</p>

    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent>
      <el-form-item :label="t('auth.login.account')" prop="account">
        <el-input
          v-model="form.account"
          :placeholder="t('auth.login.accountPlaceholder')"
          autocomplete="username"
        />
      </el-form-item>

      <el-form-item :label="t('auth.login.password')" prop="password">
        <el-input
          v-model="form.password"
          type="password"
          show-password
          :placeholder="t('auth.login.passwordPlaceholder')"
          autocomplete="current-password"
          @keyup.enter="handleSubmit"
        />
      </el-form-item>

      <el-button type="primary" class="login-view__submit" :loading="loading" @click="handleSubmit">
        {{ t('auth.login.submit') }}
      </el-button>
    </el-form>

    <p class="login-view__footer">
      {{ t('auth.login.noAccount') }}
      <router-link to="/register">{{ t('auth.login.registerNow') }}</router-link>
    </p>
  </div>
</template>

<style scoped>
.login-view h2 {
  margin: 0 0 8px;
  font-size: 28px;
  font-weight: 700;
  color: #0f172a;
}

.login-view__desc {
  margin: 0 0 24px;
  color: #64748b;
  font-size: 14px;
  line-height: 1.5;
  text-wrap: pretty;
}

.login-view__submit {
  width: 100%;
  margin-top: 4px;
}

.login-view__footer {
  margin: 20px 0 0;
  text-align: center;
  color: #64748b;
  font-size: 14px;
  white-space: nowrap;
}
</style>
