<template>
  <CollectionToolbar class="report-toolbar">
    <el-input v-model.trim="input" aria-label="病历编号或调阅链接" placeholder="输入病历编号或调阅链接" clearable @keyup.enter="open(input)"/>
    <el-button type="primary" :loading="opening" @click="open(input)">调阅病历</el-button>
    <template #tools><el-input v-model.trim="query" aria-label="搜索调阅记录" placeholder="搜索调阅记录" :prefix-icon="Search" clearable @keyup.enter="load()" @clear="load()"/><el-button :icon="Refresh" circle aria-label="刷新历史" :loading="loading" @click="load()"/></template>
  </CollectionToolbar>
  <FriendlyState v-if="opening && !visible" variant="loading" title="正在调阅病历"/>
  <FriendlyState v-else-if="historyError" variant="error" :description="historyError" action-label="重新加载" @action="load()"/>
  <FriendlyState v-else-if="!rows.length && loading" variant="loading"/>
  <FriendlyState v-else-if="!rows.length && lastQuery" variant="search" title="没有找到调阅记录" action-label="清空搜索" @action="query=''; load()"/>
  <FriendlyState v-else-if="!rows.length" variant="incoming" title="还没有成功调阅的病历"/>
  <CollectionTable v-else :data="rows" :loading="loading" :page="page" :has-next="hasNext" label="调阅记录分页" @update:page="goTo">
    <el-table-column prop="shareCode" label="病历编号" min-width="230"/>
    <el-table-column label="版本" width="75"><template #default="{row}">v{{ row.versionNo }}</template></el-table-column>
    <el-table-column label="最近调阅" min-width="155"><template #default="{row}">{{ formatDateTime(row.lastOpenedAt) }}</template></el-table-column>
    <el-table-column label="操作" width="100"><template #default="{row}"><el-button link type="primary" :disabled="opening" @click="open(row.shareCode)">查看病历</el-button></template></el-table-column>
  </CollectionTable>
  <el-dialog v-model="visible" title="查看病历" width="min(800px, 94vw)" append-to-body align-center @closed="release">
    <template v-if="report">
      <el-alert v-if="receiptError" title="病历已打开，调阅历史待同步" type="warning" :closable="false"><el-button link @click="acknowledge">重试记录</el-button></el-alert>
      <p class="report-meta">患者号 {{ report.record.patientNo }}　·　报告号 {{ report.record.sourceRecordNo }}　·　v{{ report.record.versionNo }}</p>
      <el-select v-model="index" aria-label="选择附件" @change="preview"><el-option v-for="(f,i) in report.files" :key="i" :value="i" :label="f.name"/></el-select>
      <el-skeleton v-if="previewing" animated :rows="4" class="preview-loading" />
      <pre v-else-if="textContent !== null" class="text-preview">{{ textContent }}</pre>
      <img v-else-if="previewType==='image'" :src="url" class="image-preview" alt="病历附件">
      <iframe v-else-if="previewType==='pdf'" :src="url" title="报告 PDF" class="pdf-preview"/>
      <p v-else class="no-preview">{{ previewError || '此格式暂不支持预览' }}</p>
    </template>
    <template #footer><el-button @click="save" :icon="Download" :loading="saving" :disabled="!report">下载附件</el-button><el-button type="primary" @click="visible=false">完成</el-button></template>
  </el-dialog>
</template>
<script setup>
import { Download, RefreshCw as Refresh, Search } from '@lucide/vue'
import { formatDateTime } from '@/utils/workspace'
import { ref, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import FriendlyState from '@/components/friendly-state/index.vue'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import CollectionTable from '@/components/collection-table/index.vue'
import { useReportPages } from './useReportPages'
import { desktop, openReport, openedHistory, message } from '@/api/privacy/referral'

const route = useRoute()
const { query, lastQuery, rows, page, hasNext, loading, error: historyError, load, goTo } = useReportPages(
    openedHistory,
    row => ({ beforeTime: row.lastOpenedAt, beforeId: row.id })
)
const input = ref(''), opening = ref(false), receiptError = ref(false)
const visible = ref(false), report = ref(null), index = ref(0)
const textContent = ref(null), previewType = ref(''), url = ref('')
const saving = ref(false), previewing = ref(false), previewError = ref('')
let mounted = true, previewNo = 0

watch(() => route.query.code, code => {
    if (typeof code === 'string') input.value = code
}, { immediate: true })

function clearPreview() {
    previewNo++
    previewing.value = false
    previewError.value = ''
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = ''
    textContent.value = null
    previewType.value = ''
}

function release() {
    clearPreview()
    if (report.value) desktop().closeSchemeOneReport(report.value.id)
    report.value = null
}

async function open(code) {
    if (opening.value || !code) return
    opening.value = true
    try {
        const value = await openReport(code)
        if (!mounted) {
            await desktop().closeSchemeOneReport(value.id)
            return
        }
        report.value = value
        index.value = 0
        visible.value = true
        receiptError.value = false
        await nextTick()
        await preview()
        if (mounted && visible.value) await acknowledge()
    } catch (e) {
        opening.value = false
        if (mounted) await ElMessageBox.alert(message(e), '无法调阅病历', { confirmButtonText: '知道了' }).catch(() => {})
    } finally {
        opening.value = false
    }
}

async function acknowledge() {
    const id = report.value?.id
    if (!id) return
    try {
        await desktop().acknowledgeSchemeOneReport(id)
        if (report.value?.id === id) receiptError.value = false
        if (mounted) await load()
    } catch {
        if (report.value?.id === id) receiptError.value = true
    }
}

async function preview() {
    clearPreview()
    const seq = previewNo
    const file = report.value.files[index.value]
    const ext = file.name.split('.').pop().toLowerCase()
    const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', pdf: 'application/pdf', txt: 'text/plain' }[ext]
    if (!mime) return
    previewing.value = true
    try {
        const data = await desktop().previewSchemeOneAttachment(report.value.id, index.value)
        if (seq !== previewNo) return
        if (ext === 'txt') textContent.value = new TextDecoder().decode(data)
        else {
            url.value = URL.createObjectURL(new Blob([data], { type: mime }))
            previewType.value = ext === 'pdf' ? 'pdf' : 'image'
        }
    } catch (e) {
        if (seq === previewNo) previewError.value = message(e)
    } finally {
        if (seq === previewNo) previewing.value = false
    }
}

async function save() {
    saving.value = true
    try {
        if (await desktop().saveSchemeOneAttachment(report.value.id, index.value)) ElMessage.success('附件已保存')
    } catch (e) {
        ElMessage.error(message(e))
    } finally {
        saving.value = false
    }
}

onMounted(load)
onBeforeUnmount(() => {
    mounted = false
    release()
})
</script>
<style scoped>
.report-toolbar :deep(.collection-actions) { flex: 1 1 310px; max-width: 460px; flex-wrap: nowrap; }
.report-toolbar :deep(.collection-actions .el-input) { flex: 1; min-width: 0; }
.report-meta { margin-bottom: 14px; color: var(--muted); line-height: 1.7; overflow-wrap: anywhere; }
.text-preview, .preview-loading, .no-preview {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  overflow: auto;
  margin: 14px 0 0;
  padding: 18px;
  border-radius: var(--radius-control);
  background: var(--hover);
  color: var(--ink);
  font: inherit;
  line-height: 1.75;
  max-height: 48vh;
}
.no-preview { color: var(--muted); text-align: center; }
.image-preview, .pdf-preview { display: block; max-width: 100%; margin: 14px auto 0; border-radius: var(--radius-control); }
.pdf-preview { width: 100%; height: 50vh; border: 0; }
.image-preview { max-height: 50vh; }
</style>
