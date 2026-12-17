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
const { register } = useAuth()
const { t } = useLocale()

const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive({
  name: '',
  account: '',
  email: '',
  password: '',
  confirm_password: '',
})

const validateConfirmPassword = (_rule: unknown, value: string, callback: (error?: Error) => void) => {
  if (value !== form.password) {
    callback(new Error(t('auth.register.passwordMismatch')))
    return
  }
  callback()
}

const rules: FormRules = {
  name: [{ required: true, message: () => t('auth.register.nameRequired'), trigger: 'blur' }],
  account: [
    { required: true, message: () => t('auth.register.accountRequired'), trigger: 'blur' },
    { min: 3, max: 50, message: () => t('auth.register.accountLength'), trigger: 'blur' },
  ],
  email: [
    { required: true, message: () => t('auth.register.emailRequired'), trigger: 'blur' },
    { type: 'email', message: () => t('auth.register.emailInvalid'), trigger: 'blur' },
  ],
  password: [
    { required: true, message: () => t('auth.register.passwordRequired'), trigger: 'blur' },
    { min: 6, message: () => t('auth.register.passwordMin'), trigger: 'blur' },
  ],
  confirm_password: [
    { required: true, message: () => t('auth.register.confirmPasswordRequired'), trigger: 'blur' },
    { validator: validateConfirmPassword, trigger: 'blur' },
  ],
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
    await register(form)
    ElMessage.success(t('auth.register.success'))
    router.replace(loginDestination(route.query.redirect))
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('auth.register.failed'))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="register-view">
    <h2>{{ t('auth.register.title') }}</h2>
    <p class="register-view__desc">{{ t('auth.register.desc') }}</p>

    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent>
      <el-form-item :label="t('auth.register.name')" prop="name">
        <el-input v-model="form.name" :placeholder="t('auth.register.namePlaceholder')" />
      </el-form-item>

      <el-form-item :label="t('auth.register.account')" prop="account">
        <el-input v-model="form.account" :placeholder="t('auth.register.accountPlaceholder')" />
      </el-form-item>

      <el-form-item :label="t('auth.register.email')" prop="email">
        <el-input v-model="form.email" :placeholder="t('auth.register.emailPlaceholder')" />
      </el-form-item>

      <el-form-item :label="t('auth.register.password')" prop="password">
        <el-input
          v-model="form.password"
          type="password"
          show-password
          :placeholder="t('auth.register.passwordPlaceholder')"
        />
      </el-form-item>

      <el-form-item :label="t('auth.register.confirmPassword')" prop="confirm_password">
        <el-input
          v-model="form.confirm_password"
          type="password"
          show-password
          :placeholder="t('auth.register.confirmPasswordPlaceholder')"
          @keyup.enter="handleSubmit"
        />
      </el-form-item>

      <el-button type="primary" class="register-view__submit" :loading="loading" @click="handleSubmit">
        {{ t('auth.register.submit') }}
      </el-button>
    </el-form>

    <p class="register-view__footer">
      {{ t('auth.register.hasAccount') }}
      <router-link to="/login">{{ t('auth.register.backToLogin') }}</router-link>
    </p>
  </div>
</template>

<style scoped>
.register-view h2 {
  margin: 0 0 8px;
  font-size: 28px;
  font-weight: 700;
  color: #0f172a;
}

.register-view__desc {
  margin: 0 0 24px;
  color: #64748b;
  font-size: 14px;
  line-height: 1.5;
  text-wrap: pretty;
}

.register-view__submit {
  width: 100%;
  margin-top: 4px;
}

.register-view__footer {
  margin: 20px 0 0;
  text-align: center;
  color: #64748b;
  font-size: 14px;
  white-space: nowrap;
}
</style>
