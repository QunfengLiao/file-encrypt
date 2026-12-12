<template>
  <span class="file-drop-prompt">
    <el-icon aria-hidden="true"><UploadFilled /></el-icon>
    <span>将文件拖到这里，或<span class="file-drop-prompt__action">{{ action }}</span></span>
  </span>
</template>
<script setup>
import { CloudUpload as UploadFilled } from '@lucide/vue'
defineProps({ action: { type: String, default: '选择文件' } })
</script>
<style scoped>
.file-drop-prompt { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; min-height: 100px; padding: 12px; box-sizing: border-box; border: 1px dashed var(--line); border-radius: 8px; background: var(--hover); color: var(--muted); line-height: 1.5; font-size: 14px; cursor: pointer; }
.file-drop-prompt .el-icon { font-size: 30px; color: var(--green); }
.file-drop-prompt__action { color: var(--green-strong); font-weight: 600; }
.file-drop-prompt:hover, :focus-visible > .file-drop-prompt, .is-dragover .file-drop-prompt { border-color: var(--green); background: var(--hover); }
</style>
