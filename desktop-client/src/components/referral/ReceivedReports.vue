<template>
  <CollectionToolbar>
    <el-input v-model.trim="input" aria-label="病历编号或调阅链接" placeholder="输入病历编号或调阅链接" clearable @keyup.enter="open(input)"/>
    <el-button type="primary" :loading="opening" @click="open(input)">调阅病历</el-button>
    <template #tools><el-input v-model.trim="query" placeholder="搜索调阅记录" :prefix-icon="Search" clearable @keyup.enter="load(false)" @clear="load(false)"/><el-button :icon="Refresh" circle aria-label="刷新历史" :loading="loading" @click="load(false)"/></template>
  </CollectionToolbar>
  <FriendlyState v-if="opening && !visible" variant="loading" title="正在调阅病历" description="正在核对调阅条件，通过后将在本机打开附件。"/>
  <FriendlyState v-else-if="historyError" variant="error" :description="historyError" action-label="重新加载" @action="load(false)"/>
  <FriendlyState v-else-if="!rows.length && loading" variant="loading"/>
  <FriendlyState v-else-if="!rows.length && lastQuery" variant="search" title="没有找到调阅记录" action-label="清空搜索" @action="query=''; load(false)"/>
  <FriendlyState v-else-if="!rows.length" variant="incoming" title="还没有成功调阅的病历" description="输入患者出示的编号或调阅链接，成功打开的病历会显示在这里。"/>
  <el-table v-else :data="rows" v-loading="loading">
    <el-table-column prop="shareCode" label="病历编号" min-width="230"/>
    <el-table-column label="版本" width="75"><template #default="{row}">v{{ row.versionNo }}</template></el-table-column>
    <el-table-column label="最近调阅" min-width="155"><template #default="{row}">{{ dateText(row.lastOpenedAt) }}</template></el-table-column>
    <el-table-column label="操作" width="100"><template #default="{row}"><el-button link type="primary" :disabled="opening" @click="open(row.shareCode)">查看病历</el-button></template></el-table-column>
  </el-table>
  <el-button v-if="more && !historyError && !opening" link @click="load(true)" :loading="loading">加载更多</el-button>
  <el-dialog v-model="visible" title="查看病历" width="min(800px, 94vw)" @closed="release">
    <template v-if="report">
      <el-alert v-if="receiptError" title="病历已打开，调阅历史待同步" type="warning" :closable="false"><el-button link @click="acknowledge">重试记录</el-button></el-alert>
      <p>患者号 {{ report.record.patientNo }}　·　报告号 {{ report.record.sourceRecordNo }}　·　v{{ report.record.versionNo }}</p>
      <el-select v-model="index" aria-label="选择附件" @change="preview"><el-option v-for="(f,i) in report.files" :key="i" :value="i" :label="f.name"/></el-select>
      <pre v-if="textContent !== null" class="text-preview">{{ textContent }}</pre>
      <img v-else-if="previewType==='image'" :src="url" class="image-preview" alt="病历附件">
      <iframe v-else-if="previewType==='pdf'" :src="url" title="报告 PDF" class="pdf-preview"/>
      <p v-else>可下载此附件，在本机查看原件。</p>
    </template>
    <template #footer><el-button @click="save" :disabled="!report">下载附件</el-button><el-button type="primary" @click="visible=false">完成</el-button></template>
  </el-dialog>
</template>
<script setup>
import { ref, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import { desktop, openReport, openedHistory, dateText, message } from '@/api/privacy/referral'

const route = useRoute()
const input = ref(''), rows = ref([]), query = ref(''), more = ref(false)
const loading = ref(false), opening = ref(false), historyError = ref(''), receiptError = ref(false)
const visible = ref(false), report = ref(null), index = ref(0)
const textContent = ref(null), previewType = ref(''), url = ref('')
const lastQuery = ref('')
let mounted = true, previewNo = 0, requestNo = 0

watch(() => route.query.code, code => {
    if (typeof code === 'string') input.value = code
}, { immediate: true })

function clearPreview() {
    previewNo++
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

async function load(append = false) {
    if (append && loading.value) return
    const current = ++requestNo
    loading.value = true
    historyError.value = ''
    try {
        if (!append) lastQuery.value = query.value
        const last = append && rows.value.at(-1)
        const cursor = last ? { beforeTime: last.lastOpenedAt, beforeId: last.id } : {}
        const page = await openedHistory({ query: lastQuery.value, ...cursor })
        if (current !== requestNo) return
        rows.value = append ? rows.value.concat(page) : page
        more.value = page.length === 30
    } catch (e) {
        if (current === requestNo) historyError.value = message(e)
    } finally {
        if (current === requestNo) loading.value = false
    }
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
        if (mounted) await load(false)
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
    try {
        const data = await desktop().previewSchemeOneAttachment(report.value.id, index.value)
        if (seq !== previewNo) return
        if (ext === 'txt') textContent.value = new TextDecoder().decode(data)
        else {
            url.value = URL.createObjectURL(new Blob([data], { type: mime }))
            previewType.value = ext === 'pdf' ? 'pdf' : 'image'
        }
    } catch (e) {
        ElMessage.error(message(e))
    }
}

async function save() {
    try {
        if (await desktop().saveSchemeOneAttachment(report.value.id, index.value)) ElMessage.success('附件已保存')
    } catch (e) {
        ElMessage.error(message(e))
    }
}

onMounted(() => load(false))
onBeforeUnmount(() => {
    mounted = false
    release()
})
</script>
<style scoped>
.text-preview{white-space:pre-wrap;overflow-wrap:anywhere;max-height:50vh;overflow:auto;background:#f5f8f5;padding:16px}
.image-preview,.pdf-preview{display:block;max-width:100%;margin:12px auto}.pdf-preview{width:100%;height:52vh;border:0}.image-preview{max-height:52vh}
</style>
