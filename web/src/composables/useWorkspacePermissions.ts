import { computed } from 'vue'
import { useWorkspaceContext } from '@/composables/useWorkspaceContext'
import type { WorkspaceRole } from '@/types/workspace'

/** Mirrors Go `app/workspace/permission.go` role checks for UI gating. */
export function useWorkspacePermissions() {
  const { activeWorkspace } = useWorkspaceContext()

  const role = computed<WorkspaceRole | null>(() => activeWorkspace.value?.role ?? null)

  const isOwner = computed(() => role.value === 1)
  const isAdmin = computed(() => role.value === 1 || role.value === 2)
  /** Owner / Admin / Editor — can mutate project content. */
  const canWriteProject = computed(() => {
    const r = role.value
    return r === 1 || r === 2 || r === 3
  })
  const canCreateProject = canWriteProject
  const canInviteMember = isAdmin
  const canUpdateMemberRole = isAdmin
  /** API `ActionMemberRemove` is Owner-only. */
  const canRemoveMember = isOwner

  return {
    role,
    isOwner,
    isAdmin,
    canWriteProject,
    canCreateProject,
    canInviteMember,
    canUpdateMemberRole,
    canRemoveMember,
  }
}
