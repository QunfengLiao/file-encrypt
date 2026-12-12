<template>
  <section>
    <h3>默认下载目录</h3>
    <p class="download-location"><FolderOpen :size="18" />{{ path || (busy ? '正在读取目录' : '未选择目录') }}</p>
    <el-button type="primary" :loading="busy" @click="choose">选择目录</el-button>
  </section>
</template>
<script setup>
import { onMounted, ref } from 'vue'
import { FolderOpen } from '@lucide/vue'
import { ElMessage } from 'element-plus'

const path = ref('')
const busy = ref(true)

onMounted(async () => {
  try {
    path.value = await window.configAPI.getConfig('defaultDownloadPath')
  } catch {
    ElMessage.error('无法读取下载目录')
  } finally {
    busy.value = false
  }
})

async function choose() {
  busy.value = true
  try {
    const folder = await window.fileAPI.selectFolder()
    if (!folder) return
    await window.configAPI.updateConfig('defaultDownloadPath', folder)
    path.value = folder
  } catch {
    ElMessage.error('无法更改下载目录')
  } finally {
    busy.value = false
  }
}
</script>
<style scoped>
.download-location {
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--canvas);
  padding: 14px;
  margin-bottom: 20px;
  border-radius: var(--radius-control);
  overflow-wrap: anywhere;
}
.download-location svg { color: var(--green); }
</style>
