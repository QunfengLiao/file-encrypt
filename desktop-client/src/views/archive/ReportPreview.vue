<template>
  <el-dialog v-model="visible" :title="file?.name || '调阅病历'" width="min(860px, 94vw)" top="6vh"
             append-to-body destroy-on-close @closed="clear">
    <div v-if="file" class="verified-file">
      <div class="verified"><ShieldCheck :size="17" />医院签名与病历内容已核验</div>
      <pre v-if="file.mime === 'text/plain'">{{ text }}</pre>
      <img v-else-if="file.mime?.startsWith('image/')" :src="url" alt="病历影像" />
      <iframe v-else-if="file.mime === 'application/pdf'" :src="url" title="病历预览" />
      <p v-else>此格式无法在线预览，可将原件另存到本机查看。</p>
    </div>
    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button type="primary" :icon="Download" @click="save">另存原件</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import { Download, ShieldCheck } from '@lucide/vue'
import { archiveDesktop } from '@/api/privacy/archive'

const visible = ref(false), file = shallowRef(null), text = ref(''), url = ref('')
let timer
function show(data) {
  file.value = data
  if (data.mime === 'text/plain') text.value = new TextDecoder().decode(data.preview)
  else if (data.preview) url.value = URL.createObjectURL(new Blob([data.preview], { type: data.mime }))
  visible.value = true
  timer = setTimeout(() => { visible.value = false }, 300000)
}
async function save() {
  try {
    if (await archiveDesktop('save', file.value.id)) ElMessage.success('已保存病历原件')
  } catch (error) { ElMessage.error(error.message) }
}
function clear() {
  clearTimeout(timer)
  if (url.value) URL.revokeObjectURL(url.value)
  if (file.value) archiveDesktop('close', file.value.id).catch(() => {})
  file.value = null
  url.value = text.value = ''
}
onBeforeUnmount(clear)
defineExpose({ show })
</script>

<style scoped>
.verified-file { display: grid; gap: 16px; }
.verified { display: flex; align-items: center; gap: 6px; color: var(--green-strong); }
pre, img, iframe { max-width: 100%; max-height: 60vh; border: 0; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; overflow-y: auto; line-height: 1.8; }
iframe { width: 100%; height: 60vh; }
img { object-fit: contain; margin: auto; }
</style>
