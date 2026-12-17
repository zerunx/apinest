import axios, { type AxiosInstance, type AxiosResponse } from 'axios'
import { useLocale } from '@/composables/useLocale'
import type { ApiResponse } from '@/types/install'
import { clearAuth, getAccessToken } from '@/utils/auth-storage'

const { locale, t } = useLocale()

const statusErrors: Record<number, string> = {
  400: 'invalidRequest',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'notFound',
  405: 'methodNotAllowed',
  408: 'timeout',
  504: 'timeout',
}

function apiError(payload: Partial<ApiResponse> | undefined, status?: number, language?: unknown) {
  const key = payload?.error_key
  // Field validation is translated by the API using the request language.
  const detail = payload?.message
  if (key === 'validation' && language === locale.value && typeof detail === 'string' && detail) {
    return new Error(detail)
  }
  if (key && /^[a-zA-Z]+$/.test(key)) {
    const path = `errors.${key}`
    const message = t(path)
    if (message !== path) return new Error(message)
  }
  const code = status ?? payload?.code ?? 0
  const fallback = statusErrors[code] ?? (code >= 500 ? 'serverError' : 'requestFailed')
  return new Error(t(`errors.${fallback}`))
}

const http: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

http.interceptors.request.use((config) => {
  // This client is reserved for the same-origin Nest API.
  if (config.baseURL !== '/api' || !/^\/(?![/\\])/.test(config.url ?? '')) {
    throw new Error(t('errors.invalidApiUrl'))
  }
  config.headers.set('Accept-Language', locale.value)
  const token = getAccessToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

const AUTH_PUBLIC_PREFIXES = ['/login', '/register', '/install', '/share', '/invite']

let redirectingToLogin = false

function redirectToLogin() {
  if (typeof window === 'undefined') return
  const { pathname, search, hash } = window.location
  if (AUTH_PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return
  }
  if (redirectingToLogin) return
  redirectingToLogin = true

  const redirect = `${pathname}${search}${hash}`
  const loginUrl =
    redirect && redirect !== '/'
      ? `/login?redirect=${encodeURIComponent(redirect)}`
      : '/login'

  // Full navigation resets in-memory auth state and avoids circular imports with the router.
  window.location.assign(loginUrl)
}

function expireSession(authorization: unknown) {
  const token = getAccessToken()
  if (!token || authorization !== `Bearer ${token}`) return
  clearAuth()
  redirectToLogin()
}

http.interceptors.response.use(
  (response: AxiosResponse<ApiResponse>) => {
    const payload = response.data

    if (payload.code !== 0) {
      if (payload.code === 401) {
        expireSession(response.config.headers.Authorization)
      }
      return Promise.reject(apiError(payload))
    }

    return response
  },
  (error) => {
    if (error.response?.status === 401) {
      expireSession(error.config?.headers?.Authorization)
    }

    if (!axios.isAxiosError(error) || axios.isCancel(error)) return Promise.reject(error)
    if (error.response) {
      const { data, status, config } = error.response
      return Promise.reject(apiError(data, status, config.headers.get('Accept-Language')))
    }
    const timeout = error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT'
    return Promise.reject(new Error(t(timeout ? 'errors.timeout' : 'errors.network')))
  },
)

export default http

export async function getData<T>(promise: Promise<AxiosResponse<ApiResponse<T>>>): Promise<T> {
  const response = await promise
  return response.data.data
}
