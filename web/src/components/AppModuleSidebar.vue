<script setup lang="ts">
import { computed } from 'vue'
import { Connection, FolderOpened, Lightning, Operation } from '@element-plus/icons-vue'
import { useLocale } from '@/composables/useLocale'
import { useWorkspaceContext } from '@/composables/useWorkspaceContext'
import type { AppModule } from '@/types/workspace'

const { t } = useLocale()
const { activeModule, activeWorkspace, setModule } = useWorkspaceContext()

const allModules: { key: AppModule; icon: typeof Connection; labelKey: string }[] = [
  { key: 'api', icon: Connection, labelKey: 'workspace.modules.api' },
  { key: 'quick-test', icon: Lightning, labelKey: 'workspace.modules.quickTest' },
  { key: 'environment', icon: Operation, labelKey: 'workspace.modules.environment' },
  { key: 'project', icon: FolderOpened, labelKey: 'workspace.modules.project' },
]

const modules = computed(() => {
  const role = activeWorkspace.value?.role
  // Viewers do not see workspace/space management module.
  if (role === 4) {
    return allModules.filter((item) => item.key !== 'project')
  }
  return allModules
})
</script>

<template>
  <aside class="module-sidebar">
    <nav class="module-sidebar__nav">
      <button
        v-for="item in modules"
        :key="item.key"
        type="button"
        class="module-sidebar__item"
        :class="{ 'module-sidebar__item--active': activeModule === item.key }"
        :title="t(item.labelKey)"
        @click="setModule(item.key)"
      >
        <el-icon :size="20">
          <component :is="item.icon" />
        </el-icon>
        <span class="module-sidebar__label">{{ t(item.labelKey) }}</span>
      </button>
    </nav>
  </aside>
</template>

<style scoped>
.module-sidebar {
  width: 104px;
  height: 100%;
  min-height: 0;
  flex-shrink: 0;
  border-right: 1px solid var(--color-border);
  background: var(--color-sidebar);
  display: flex;
  flex-direction: column;
}

.module-sidebar__nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 10px;
}

.module-sidebar__item {
  width: 100%;
  min-height: 58px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 4px;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.module-sidebar__item:hover {
  background: var(--color-workspace-item-hover);
  color: var(--color-text);
}

.module-sidebar__item--active {
  background: var(--color-active);
  color: var(--color-primary-light);
}

.module-sidebar__label {
  width: 100%;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
