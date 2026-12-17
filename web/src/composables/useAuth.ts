import { computed, ref } from 'vue'
import { fetchCurrentUser, login as loginApi, register as registerApi } from '@/api/auth'
import type { LoginPayload, RegisterPayload, UserProfile } from '@/types/auth'
import { clearAuth, getAccessToken, getRefreshToken, getStoredUser, saveAuth } from '@/utils/auth-storage'
import { clearWorkspaceLayoutSession } from '@/utils/workspace-layout-storage'

const user = ref<UserProfile | null>(getStoredUser())
let bootstrapTask: { token: string; promise: Promise<void> } | null = null

export function useAuth() {
  const isLoggedIn = computed(() => !!user.value)

  async function bootstrap() {
    const token = getAccessToken()
    if (!token) {
      user.value = null
      return
    }

    if (bootstrapTask?.token === token) return bootstrapTask.promise
    const promise = fetchCurrentUser()
      .then((profile) => {
        if (token !== getAccessToken()) return
        user.value = profile
        saveAuth(token, getRefreshToken(), profile)
      })
      .catch(() => {
        // Only a matching 401 should remove stored credentials.
        if (!getAccessToken() || getAccessToken() === token) user.value = null
      })
      .finally(() => {
        if (bootstrapTask?.promise === promise) bootstrapTask = null
      })
    bootstrapTask = { token, promise }
    return promise
  }

  async function login(payload: LoginPayload) {
    const result = await loginApi(payload)
    saveAuth(result.access_token, result.refresh_token, result.user)
    user.value = result.user
    return result
  }

  async function register(payload: RegisterPayload) {
    const result = await registerApi(payload)
    saveAuth(result.access_token, result.refresh_token, result.user)
    user.value = result.user
    return result
  }

  function logout() {
    clearAuth()
    user.value = null
    bootstrapTask = null
    clearWorkspaceLayoutSession()
  }

  return {
    user,
    isLoggedIn,
    bootstrap,
    login,
    register,
    logout,
  }
}
