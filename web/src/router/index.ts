import { createRouter, createWebHistory } from 'vue-router'
import { fetchInstallStatus } from '@/api/install'
import { fetchSiteInfo } from '@/api/auth'
import { getAccessToken } from '@/utils/auth-storage'
import { useAuth } from '@/composables/useAuth'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/install',
      name: 'install',
      component: () => import('@/views/install/InstallView.vue'),
      meta: { titleKey: 'install.title', public: true, installOnly: true },
    },
    {
      path: '/login',
      component: () => import('@/layouts/AuthLayout.vue'),
      meta: { public: true },
      children: [
        {
          path: '',
          name: 'login',
          component: () => import('@/views/auth/LoginView.vue'),
          meta: { titleKey: 'auth.login.title', guestOnly: true },
        },
      ],
    },
    {
      path: '/register',
      component: () => import('@/layouts/AuthLayout.vue'),
      meta: { public: true },
      children: [
        {
          path: '',
          name: 'register',
          component: () => import('@/views/auth/RegisterView.vue'),
          meta: { titleKey: 'auth.register.title', guestOnly: true },
        },
      ],
    },
    {
      path: '/invite',
      component: () => import('@/layouts/AuthLayout.vue'),
      meta: { public: true },
      children: [
        {
          path: '',
          name: 'invite',
          component: () => import('@/views/auth/InviteAcceptView.vue'),
          meta: { titleKey: 'invite.title' },
        },
      ],
    },
    {
      path: '/share',
      component: () => import('@/layouts/ShareLayout.vue'),
      meta: { public: true },
      children: [
        {
          path: '',
          name: 'share',
          component: () => import('@/views/share/ShareView.vue'),
          meta: { titleKey: 'share.title' },
        },
      ],
    },
    {
      path: '/',
      component: () => import('@/layouts/AppLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          redirect: '/home',
        },
        {
          path: 'home',
          name: 'home',
          component: () => import('@/views/workspace/WorkspaceView.vue'),
          meta: { titleKey: 'workspace.workspace' },
        },
        {
          path: 'admin/settings',
          name: 'admin-settings',
          components: {
            default: () => import('@/views/workspace/WorkspaceView.vue'),
            overlay: () => import('@/views/admin/SettingsView.vue'),
          },
          meta: { titleKey: 'admin.title', requiresAdmin: true, overlay: true },
        },
      ],
    },
  ],
})

let installChecked = false
let installed = false

async function loadInstallStatus() {
  try {
    const status = await fetchInstallStatus()
    installed = status.installed
  } catch {
    try {
      const site = await fetchSiteInfo()
      installed = site.installed
    } catch {
      installed = false
    }
  }
  installChecked = true
  return installed
}

export function markAppInstalled() {
  installed = true
  installChecked = true
}

router.beforeEach(async (to, _from, next) => {
  if (!installChecked) {
    await loadInstallStatus()
  }

  if (!installed) {
    if (to.path === '/install') {
      next()
      return
    }
    next('/install')
    return
  }

  if (to.path === '/install') {
    next('/login')
    return
  }

  const { bootstrap, user } = useAuth()
  if (getAccessToken()) {
    await bootstrap()
  }

  // Re-read after bootstrap — failed /me may clearAuth() and drop the token.
  const token = getAccessToken()

  if (to.meta.guestOnly && token && user.value) {
    next('/home')
    return
  }

  if (to.meta.requiresAuth && (!token || !user.value)) {
    next({ path: '/login', query: { redirect: to.fullPath } })
    return
  }

  if (to.meta.requiresAdmin && !user.value?.is_admin) {
    next('/home')
    return
  }

  next()
})

export default router
