<template>
  <AnimatePresence>
    <motion.div v-if="count" key="batch" class="selection-actions" role="group" aria-label="批量操作"
      :initial="{ opacity: 0, y: 16, scale: .94 }" :animate="{ opacity: 1, y: 0, scale: 1 }"
      :exit="{ opacity: 0, y: 8, scale: .98, transition: { duration: .12 } }"
      :transition="slide" @keydown.esc.stop="emit('clear')">
      <span class="selection-count" aria-live="polite">已选 {{ count }} 项</span>
      <slot />
      <button type="button" class="icon-button cancel" aria-label="取消选择" title="取消选择" @click="emit('clear')">
        <X :size="16" />
      </button>
    </motion.div>
  </AnimatePresence>
</template>

<script setup>
import { AnimatePresence, motion } from 'motion-v'
import { X } from '@lucide/vue'
import { slide } from '@/utils/workspace/motion'

defineProps({ count: Number })
const emit = defineEmits(['clear'])
</script>

<style scoped>
.selection-actions {
  position: absolute;
  inset: auto 0 5px;
  width: max-content;
  max-width: 100%;
  margin-inline: auto;
  display: flex;
  align-items: center;
  padding: 6px;
  gap: 2px;
  border-radius: 40px;
  background: color-mix(in srgb, var(--surface) 87%, transparent);
  backdrop-filter: blur(18px) saturate(140%);
  box-shadow: inset 0 0 0 1px var(--surface), 0 0 0 1px #20493812, 0 2px 6px #1a493d12, 0 10px 32px #163f3426;
}
.selection-count {
  margin-inline: 1px 5px;
  border-radius: 20px;
  padding: 7px 13px;
  font-size: 13px;
  font-weight: 550;
  white-space: nowrap;
  background: var(--accent);
  color: white;
  font-variant-numeric: tabular-nums;
}
.selection-actions :deep([class$="-button-content"]) { margin: 0; }
.selection-actions :deep(.el-button.is-round), :deep(.icon-button) {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 34px;
  padding: 0 10px;
  border: 0;
  border-radius: 20px;
  background: transparent;
  color: var(--ink);
  font-size: 13px;
}
.selection-actions :deep(.el-button.is-round:hover), :deep(.icon-button:hover) { background: var(--soft-green); color: var(--green-strong); }
.selection-actions :deep(.el-button.is-round.el-button--danger) { color: var(--danger); }
.selection-actions :deep(.el-button.is-round.el-button--danger:hover) { background: color-mix(in srgb, var(--danger) 12%, var(--surface)); }
:deep(.icon-button) { width: 32px; padding: 0; }
.cancel { margin-left: 4px; background: var(--hover); }
.selection-actions :deep(.el-button.is-round + .el-button.is-round) { margin-left: 0; }
@container (max-width: 430px) {
  .selection-count { font-size: 12px; margin: 0; padding: 7px 9px; }
  .selection-actions :deep(.el-button.is-round) { font-size: 12px; padding-inline: 7px; }
  .selection-actions :deep(.el-button.is-round .el-icon + span) { margin-left: 4px; }
  .cancel { margin-left: 0; }
}
@container (max-width: 310px) {
  .selection-actions :deep(.el-button.is-round .el-icon) { display: none; }
}
</style>
