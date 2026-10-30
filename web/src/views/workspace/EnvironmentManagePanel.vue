<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { Delete, Edit } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  createEnvironment,
  deleteEnvironment,
  updateEnvironment,
} from '@/api/environment'
import { useLocale } from '@/composables/useLocale'
import { useWorkspaceContext } from '@/composables/useWorkspaceContext'
import { useWorkspacePermissions } from '@/composables/useWorkspacePermissions'
import type { EnvironmentItem } from '@/types/workspace'

const { t } = useLocale()
const { canWriteProject } = useWorkspacePermissions()
const {
  activeProject,
  activeWorkspaceId,
  activeProjectId,
  environments,
  loadingEnvironments,
  refreshEnvironments,
} = useWorkspaceContext()

const editingId = ref<number | null>(null)
const deletingId = ref<number | null>(null)
const submitting = ref(false)
const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const editingEnvironmentId = ref<number | null>(null)

const form = reactive({
  name: '',
  remark: '',
})

watch(dialogVisible, (visible) => {
  if (!visible) {
    form.name = ''
    form.remark = ''
    editingEnvironmentId.value = null
  }
})

function openCreateDialog() {
  dialogMode.value = 'create'
  form.name = ''
  form.remark = ''
  dialogVisible.value = true
}

function openEditDialog(row: EnvironmentItem) {
  dialogMode.value = 'edit'
  editingEnvironmentId.value = row.id
  form.name = row.name
  form.remark = row.remark ?? ''
  dialogVisible.value = true
}

async function handleSubmit() {
  if (!activeWorkspaceId.value || !activeProjectId.value) return

  const name = form.name.trim()
  if (!name) {
    ElMessage.warning(t('workspace.nameRequired'))
    return
  }

  submitting.value = true
  try {
    if (dialogMode.value === 'create') {
      await createEnvironment(activeWorkspaceId.value, activeProjectId.value, {
        name,
        remark: form.remark.trim(),
      })
      ElMessage.success(t('environment.createSuccess'))
    } else if (editingEnvironmentId.value) {
      editingId.value = editingEnvironmentId.value
      const current = environments.value.find((item) => item.id === editingEnvironmentId.value)
      await updateEnvironment(
        activeWorkspaceId.value,
        activeProjectId.value,
        editingEnvironmentId.value,
        {
          name,
          remark: form.remark.trim(),
          is_default: current?.is_default ?? false,
        },
      )
      ElMessage.success(t('environment.updateSuccess'))
    }
    dialogVisible.value = false
    await refreshEnvironments()
  } catch (error) {
    ElMessage.error(
      error instanceof Error
        ? error.message
        : dialogMode.value === 'create'
          ? t('environment.createFailed')
          : t('environment.updateFailed'),
    )
  } finally {
    submitting.value = false
    editingId.value = null
  }
}

async function handleDelete(environmentId: number, name: string) {
  if (!activeWorkspaceId.value || !activeProjectId.value) return

  try {
    await ElMessageBox.confirm(
      t('environment.deleteConfirm', { name }),
      t('environment.delete'),
      { type: 'warning' },
    )
  } catch {
    return
  }

  deletingId.value = environmentId
  try {
    await deleteEnvironment(activeWorkspaceId.value, activeProjectId.value, environmentId)
    ElMessage.success(t('environment.deleteSuccess'))
    await refreshEnvironments()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('environment.deleteFailed'))
  } finally {
    deletingId.value = null
  }
}

async function handleSetDefault(row: EnvironmentItem) {
  if (!activeWorkspaceId.value || !activeProjectId.value) return

  try {
    await updateEnvironment(activeWorkspaceId.value, activeProjectId.value, row.id, {
      name: row.name,
      remark: row.remark ?? '',
      is_default: true,
    })
    ElMessage.success(t('environment.setDefaultSuccess'))
    await refreshEnvironments()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('environment.updateFailed'))
  }
}

watch(activeProjectId, () => {
  refreshEnvironments()
})
</script>

<template>
  <div class="environment-manage workspace-panel">
    <div class="environment-manage__toolbar workspace-panel__toolbar">
      <el-button
        v-if="canWriteProject"
        type="primary"
        class="workspace-action-btn"
        @click="openCreateDialog"
      >
        <span>{{ t('environment.create') }}</span>
      </el-button>
      <p v-if="activeProject" class="workspace-panel__toolbar-desc">
        {{ t('environment.manageDesc', { name: activeProject.name }) }}
      </p>
    </div>

    <el-table v-loading="loadingEnvironments" :data="environments" class="workspace-data-table">
      <el-table-column prop="id" label="ID" width="80" />
      <el-table-column prop="name" :label="t('workspace.columns.name')" min-width="140" />
      <el-table-column prop="remark" :label="t('environment.remark')" min-width="200" show-overflow-tooltip />
      <el-table-column :label="t('environment.default')" min-width="120" width="130">
        <template #default="{ row }">
          <span v-if="row.is_default" class="environment-manage__default">{{ t('environment.yes') }}</span>
          <el-button
            v-else-if="canWriteProject"
            size="small"
            @click="handleSetDefault(row)"
          >
            {{ t('environment.setDefault') }}
          </el-button>
          <span v-else>—</span>
        </template>
      </el-table-column>
      <el-table-column prop="created_at" :label="t('workspace.columns.createdAt')" min-width="180" />
      <el-table-column
        v-if="canWriteProject"
        :label="t('member.columns.actions')"
        width="108"
        class-name="workspace-table-actions-col"
        label-class-name="workspace-table-actions-col"
      >
        <template #default="{ row }">
          <div class="workspace-table-actions">
            <button
              type="button"
              class="workspace-table-action-btn"
              :title="t('common.edit')"
              @click="openEditDialog(row)"
            >
              <el-icon :size="14"><Edit /></el-icon>
            </button>
            <button
              type="button"
              class="workspace-table-action-btn workspace-table-action-btn--danger"
              :title="t('common.delete')"
              :disabled="deletingId === row.id"
              @click="handleDelete(row.id, row.name)"
            >
              <el-icon :size="14"><Delete /></el-icon>
            </button>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog
      v-model="dialogVisible"
      :title="dialogMode === 'create' ? t('environment.create') : t('environment.rename')"
      width="420px"
      class="environment-dialog"
      destroy-on-close
    >
      <el-form label-position="top" @submit.prevent="handleSubmit">
        <el-form-item :label="t('workspace.columns.name')" required>
          <el-input
            v-model="form.name"
            :placeholder="t('environment.namePlaceholder')"
            maxlength="100"
            show-word-limit
          />
        </el-form-item>
        <el-form-item :label="t('environment.remark')">
          <el-input
            v-model="form.remark"
            :placeholder="t('environment.remarkPlaceholder')"
            maxlength="500"
            show-word-limit
            type="textarea"
            :rows="3"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ t('common.confirm') }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.environment-manage__default {
  color: #49cc90;
  font-size: 14px;
}

.environment-manage :deep(.el-dialog .el-input__inner),
.environment-manage :deep(.el-dialog .el-textarea__inner) {
  color: var(--color-text) !important;
  -webkit-text-fill-color: var(--color-text);
  caret-color: var(--color-text);
  font-size: 14px;
}

.environment-manage :deep(.el-dialog .el-input__inner::placeholder),
.environment-manage :deep(.el-dialog .el-textarea__inner::placeholder) {
  color: var(--color-text-secondary) !important;
  -webkit-text-fill-color: var(--color-text-secondary);
}

.environment-manage :deep(.el-dialog .el-form-item__label) {
  color: var(--color-text);
  font-weight: 500;
}
</style>

<style>
.environment-dialog.el-dialog {
  --el-dialog-padding-primary: 0;
  padding: 0;
}

.environment-dialog .el-dialog__header {
  position: relative;
  display: flex;
  align-items: center;
  margin-right: 0;
  padding: 16px 52px 16px 24px;
  border-bottom: 1px solid var(--color-border);
}

.environment-dialog .el-dialog__title {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--color-text);
}

.environment-dialog .el-dialog__body {
  padding: 20px 24px;
}

.environment-dialog .el-dialog__footer {
  padding: 16px 24px;
  border-top: 1px solid var(--color-border);
}

.environment-dialog .el-dialog__headerbtn {
  top: 50%;
  right: 16px;
  width: 28px;
  height: 28px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  transform: translateY(-50%);
}

.environment-dialog .el-dialog__headerbtn:hover {
  background-color: var(--color-workspace-menu-hover);
}

.environment-dialog .el-dialog__headerbtn .el-dialog__close {
  font-size: 18px;
  color: var(--color-text);
  opacity: 0.85;
}

.environment-dialog .el-dialog__headerbtn:hover .el-dialog__close {
  color: var(--color-text);
  opacity: 1;
}

.environment-dialog .el-button:not(.el-button--primary) {
  --el-button-hover-bg-color: color-mix(in srgb, var(--color-text) 18%, var(--color-surface));
  --el-button-hover-border-color: var(--color-border);
  --el-button-hover-text-color: var(--color-text);
}

.environment-dialog .el-button--primary {
  --el-button-hover-bg-color: color-mix(in srgb, var(--color-primary) 72%, #000);
  --el-button-hover-border-color: color-mix(in srgb, var(--color-primary) 72%, #000);
  --el-button-hover-text-color: #fff;
}
</style>
