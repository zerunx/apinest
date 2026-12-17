<script setup lang="ts">
import { watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { useLocale } from '@/composables/useLocale'

const route = useRoute()
const { elementLocale, t } = useLocale()

watchEffect(() => {
  const key = route.meta.titleKey
  const title = typeof key === 'string' ? t(key) : ''
  document.title = !title || title.startsWith('ApiNest') ? title || 'ApiNest' : `${title} - ApiNest`
})
</script>

<template>
  <el-config-provider :locale="elementLocale">
    <router-view />
  </el-config-provider>
</template>
