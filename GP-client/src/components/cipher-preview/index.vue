<template>
  <el-button link type="primary" @click="open">查看密文</el-button>
  <el-dialog v-model="visible" title="共享文件 · 原始字节" width="820px" append-to-body class="cipher-dialog" @closed="cancelRead">
    <p class="cipher-filename">{{ item.fileName }}</p>
    <el-alert title="这里直接读取服务器文件，没有进行解密，也不是模拟数据。" type="info" :closable="false" show-icon/>
    <div class="cipher-content">
      <FriendlyState v-if="loading" variant="loading" title="正在读取文件内容" description="正在获取文件的原始字节，请稍等片刻。" compact />
      <el-alert v-else-if="error" :title="error" type="error" :closable="false"/>
      <template v-else-if="bytes.length">
        <div class="cipher-summary"><span>显示前 {{ bytes.length }} 字节<span v-if="total"> / 共 {{ total.toLocaleString() }} 字节</span></span><el-radio-group v-model="format" size="small" aria-label="密文显示格式"><el-radio-button value="hex">十六进制</el-radio-button><el-radio-button value="base64">Base64</el-radio-button></el-radio-group></div>
        <pre class="cipher-bytes" tabindex="0" :aria-label="format === 'hex' ? '文件十六进制内容' : '文件 Base64 内容'">{{ formatted }}</pre>
        <p class="cipher-help">加密共享的文件由 16 字节随机 IV 和 AES 密文组成；CP-ABE 密文另行封装文件密钥。历史上直接共享的未加密文件不适用这一格式。这里不显示个人私钥。</p>
      </template>
    </div>
    <template #footer><span class="cipher-download-hint">完整密文可在桌面端保存为 .encrypted 文件</span><el-button @click="visible = false">关闭</el-button><el-button type="primary" :loading="saving" :disabled="loading || !!error || !desktop" @click="saveCipher">保存密文</el-button></template>
  </el-dialog>
</template>
<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import { ElMessage } from 'element-plus'
import panUtil from '@/utils/common'
import { getToken } from '@/utils/cookie'
import { formatHex, readCipherPrefix } from '@/utils/cpabe/cipher-preview'
const props = defineProps({ item: { type: Object, required: true } })
const visible = ref(false), loading = ref(false), saving = ref(false), error = ref(''), bytes = ref(new Uint8Array()), total = ref(null), format = ref('hex')
const desktop = !!window.fileAPI
let controller
const url = () => `${panUtil.getUrlPrefix()}/share/file/download?fileId=${panUtil.handleId(props.item.fileId)}&shareId=${panUtil.handleId(props.item.shareId)}`
const formatted = computed(() => format.value === 'hex' ? formatHex(bytes.value) : btoa(String.fromCharCode(...bytes.value)))
const cancelRead = () => controller?.abort()
async function open() {
  cancelRead()
  controller = new AbortController()
  const request = controller
  visible.value = true; loading.value = true; error.value = ''; bytes.value = new Uint8Array(); total.value = null
  const timeout = setTimeout(() => request.abort(), 20000)
  try {
    const result = await readCipherPrefix(url(), getToken(), { signal: request.signal })
    if (controller === request) { bytes.value = result.bytes; total.value = result.total }
  } catch (e) { if (controller === request && visible.value) error.value = e.name === 'AbortError' ? '读取超时，请重新打开后重试' : e.message }
  finally { clearTimeout(timeout); if (controller === request) loading.value = false }
}
async function saveCipher() {
  saving.value = true
  try {
    const path = await window.fileAPI.downloadFile(`${url()}&authorization=${encodeURIComponent(getToken())}`, `${props.item.fileName}.encrypted`)
    ElMessage.success({ message: `密文已保存：${path}`, duration: 8000 })
  } catch (e) { ElMessage.error(e.message || '密文保存失败') }
  finally { saving.value = false }
}
onBeforeUnmount(cancelRead)
</script>
<style>
.cipher-dialog{margin-top:5vh;max-height:90vh;display:flex;flex-direction:column}.cipher-dialog .el-dialog__body{min-height:0;overflow:auto}.cipher-dialog .el-dialog__header,.cipher-dialog .el-dialog__footer{flex-shrink:0}.cipher-filename{overflow-wrap:anywhere;color:#34493f;font-size:14px;margin-bottom:16px}.cipher-content{min-height:180px}.cipher-summary{display:flex;justify-content:space-between;gap:12px;align-items:center;margin:18px 0 12px;color:#465a50;font-size:13px}.cipher-bytes{background:#f5f7f8;border:1px solid #d8e0dc;color:#23382d;border-radius:7px;padding:16px;max-height:min(350px,36vh);overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.9 Consolas,monospace}.cipher-help{font-size:12px;color:#52645a;line-height:1.8;margin-top:12px}.cipher-download-hint{font-size:12px;color:#52645a;margin-right:16px}@media(max-width:680px){.cipher-dialog{margin-top:20px}.cipher-summary{align-items:flex-start;flex-direction:column}.cipher-download-hint{display:block;margin:0 0 12px}}
</style>
