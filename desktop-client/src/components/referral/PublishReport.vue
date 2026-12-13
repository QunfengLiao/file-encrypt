<template>
  <el-button :type="secondary ? 'default' : 'primary'" :icon="Share" @click="show">共享转诊病历</el-button>
  <el-dialog v-model="visible" class="referral-publish" append-to-body destroy-on-close
             title="共享转诊病历" width="min(680px, 94vw)" top="5vh"
             :close-on-click-modal="!busy" :show-close="!busy" :close-on-press-escape="!busy">
    <DialogLoad v-if="loading || loadError" :error="loadError" @retry="retry" />
    <div v-else-if="published" class="published" role="status">
      <el-icon aria-hidden="true"><CircleCheckFilled /></el-icon>
      <h3>{{ published.outcome === 'REUSED' ? '已按相同条件共享过' : '病历已共享' }}</h3>
      <p class="share-code">{{ published.shareCode }}</p>
      <p>有效期　{{ formatDateTime(published.expiresAt, '永久有效') }}</p>
    </div>
    <ShareProgress v-else-if="busy" :phase="phase" />
    <el-alert v-else-if="!sources.length" title="当前无有效任职，请联系医院管理员办理入岗或续签后再共享。" type="warning" :closable="false" />
    <el-form v-else label-position="top" @submit.prevent="submit">
      <el-alert v-if="pending" title="上次共享尚未完成。可继续发布已加密的附件，或重新选择原附件。" type="info" :closable="false" />
      <section class="form-section">
        <h3>{{ pending ? '报告附件' : '报告信息' }}</h3>
        <div v-if="!pending" class="field-pair" :class="{ 'report-identifiers': sources.length <= 1 }">
          <el-form-item label="患者号"><el-input v-model.trim="form.patientNo" maxlength="64" placeholder="输入院内患者号" /></el-form-item>
          <el-form-item label="来源报告号"><el-input v-model.trim="form.sourceRecordNo" maxlength="64" placeholder="输入原报告编号" /></el-form-item>
          <el-form-item label="报告版本"><el-input-number v-model="form.versionNo" :min="1" :precision="0" controls-position="right" /></el-form-item>
          <el-form-item v-if="sources.length > 1" label="来源医院">
            <el-select v-model="form.source" placeholder="选择来源医院"><el-option v-for="h in sources" :key="h.attributeId" :label="h.attributeValue" :value="h.attributeId" /></el-select>
          </el-form-item>
        </div>
        <el-form-item :label="pending ? undefined : '报告附件'" class="attachments">
          <el-upload v-model:file-list="files" class="report-picker" drag multiple action="#" :auto-upload="false" aria-label="选择报告附件">
            <FileDropPrompt action="选择附件" />
          </el-upload>
          <el-alert v-if="largeReport" title="附件合计超过 256 MiB，打包和加密会占用较多内存，建议分批共享。" type="warning" :closable="false" />
        </el-form-item>
      </section>
      <section v-if="!pending" class="form-section">
        <h3>调阅条件</h3>
        <div class="field-pair">
          <el-form-item label="接诊医院">
            <el-select v-model="form.hospitalId" filterable placeholder="选择医院"><el-option v-for="h in options('医院')" :key="h.attributeId" :label="h.attributeValue" :value="h.attributeId" /></el-select>
          </el-form-item>
          <el-form-item label="接诊科室">
            <el-select v-model="form.departmentId" filterable placeholder="选择科室"><el-option v-for="d in options('科室')" :key="d.attributeId" :label="d.attributeValue" :value="d.attributeId" /></el-select>
          </el-form-item>
        </div>
        <el-form-item label="允许调阅的职称">
          <el-checkbox-group v-model="form.titleIds"><el-checkbox v-for="t in options('职称')" :key="t.attributeId" :label="t.attributeId">{{ t.attributeValue }}</el-checkbox></el-checkbox-group>
        </el-form-item>
        <el-form-item label="共享期限">
          <el-radio-group v-model="form.days"><el-radio :label="7">7 天</el-radio><el-radio :label="30">30 天</el-radio><el-radio :label="0">永久有效</el-radio></el-radio-group>
        </el-form-item>
      </section>
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
    </el-form>
    <template #footer>
      <template v-if="published">
        <el-button @click="copy(published.shareCode)">复制编号</el-button>
        <el-button @click="copy(shareLink(published.shareCode))">复制链接</el-button>
        <el-button type="primary" @click="visible = false">完成</el-button>
      </template>
      <template v-else>
        <el-button v-if="pending && !busy && !loading && !loadError" @click="resetDraft">重新填写</el-button>
        <el-button :disabled="busy" @click="visible = false">关闭</el-button>
        <el-button type="primary" :loading="busy" :disabled="loading || !sources.length" @click="submit">{{ busy ? '正在共享' : pending ? '继续发布' : '确认共享' }}</el-button>
      </template>
    </template>
  </el-dialog>
</template>

<script setup>
defineProps({ secondary: Boolean })
import { CircleCheck as CircleCheckFilled, Share2 as Share } from '@lucide/vue'
import { formatDateTime } from '@/utils/workspace'
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import DialogLoad from '@/components/dialog-load/index.vue'
import { useDialogLoad } from '@/components/dialog-load/useDialogLoad'
import FileDropPrompt from '@/components/file-drop-prompt/index.vue'
import ShareProgress from '@/components/share-progress/index.vue'
import userService from '@/api/user'
import { useUserStore } from '@/stores/user'
import { publishReport } from '@/api/privacy/grants'
import { appointmentRequest } from '@/api/privacy/appointments'
import { desktop, recordRequest, shareLink, message } from '@/api/privacy/referral'

const user = useUserStore(), form = reactive({})
const busy = ref(false), files = shallowRef([]), error = ref(''), pending = ref(null), published = ref(null)
const phase = ref('prepare')
const setPhase = value => { phase.value = value }
const storageKey = computed(() => 'medilink.s1.publish.' + user.username)
const { visible, loading, loadError, data, open, retry } = useDialogLoad(async () => {
    const [dictionary, { version, appointments }] = await Promise.all([
        userService.attributesList({ pageSize: 1000 }), appointmentRequest({ op: 'CONTEXT' })
    ])
    if (!dictionary) throw new Error('属性字典暂不可用')
    return { dictionary: dictionary.data, appointments: version.status === 'VALID' ? appointments : [] }
})
const options = name => data.value?.dictionary.filter(a => a.attributeName === name) || []
const sources = computed(() => options('医院').filter(h => data.value.appointments.some(job => job[0] === h.attributeValue)))
watch(sources, list => { form.source = list.length === 1 ? list[0].attributeId : '' })
const largeReport = computed(() => files.value.reduce((sum, file) => sum + file.size, 0) > 256 * 1024 * 1024)
function remember(value) {
    pending.value = value
    if (value) localStorage.setItem(storageKey.value, JSON.stringify(value))
    else localStorage.removeItem(storageKey.value)
}
function show() {
    try {
        desktop()
        files.value = []; error.value = ''; published.value = null
        pending.value = JSON.parse(localStorage.getItem(storageKey.value) || 'null')
        Object.assign(form, { patientNo: '', sourceRecordNo: '', versionNo: 1, hospitalId: '', departmentId: '', source: '', titleIds: [], days: 7 })
        open()
    } catch (e) { ElMessage.error(message(e)) }
}
async function resetDraft() {
    busy.value = true
    try {
        await desktop().discardSchemeOneReport(pending.value.requestRef)
        remember(null)
        files.value = []
        error.value = ''
    } catch (e) { ElMessage.error(message(e)) }
    finally { busy.value = false }
}
async function copy(value) { try { await navigator.clipboard.writeText(value); ElMessage.success('已复制') } catch { ElMessage.error('复制失败，请手动复制编号') } }
async function submit() {
    if (busy.value || !sources.value.length) return
    busy.value = true; error.value = ''; setPhase('prepare')
    try {
        const paths = files.value.map(file => desktop().reportFilePath(file.raw))
        let request = pending.value
        if (!request) {
            if (!form.patientNo || !form.sourceRecordNo || !paths.length || !form.hospitalId || !form.departmentId || !form.titleIds.length || (sources.value.length > 1 && !form.source))
                throw new Error('请填写报告信息、选择附件，并勾选完整的调阅条件')
            const contentHash = await desktop().schemeOneReportHash(paths)
            const recordId = await recordRequest({ op: 'IMPORT', patientNo: form.patientNo, sourceRecordNo: form.sourceRecordNo, versionNo: form.versionNo, contentHash, hospitalId: form.source || null })
            request = { recordId, hospitalId: form.hospitalId, departmentId: form.departmentId, titleIds: [...form.titleIds], days: form.days, requestRef: crypto.randomUUID() }
            remember(request)
        }
        let result = await publishReport(request, paths, setPhase)
        if (result.outcome === 'NEEDS_REISSUE') {
            await ElMessageBox.confirm('上次共享已失效。重新加密并生成新的病历编号？', '重新共享', { confirmButtonText: '重新共享', cancelButtonText: '取消' })
            request = { ...request, previousCode: result.shareCode }
            remember(request)
            result = await publishReport(request, paths, setPhase)
        }
        if (['PUBLISHED','REUSED'].includes(result.outcome)) { published.value = result; remember(null) }
        else { remember(null); throw new Error(result.outcome === 'IN_PROGRESS' ? '同条件的共享正在上传，请在发起的共享中查看' : '原共享已失效，请重新发起') }
    } catch (e) {
        if (e === 'cancel' || e === 'close') remember(null)
        else error.value = message(e)
    } finally { busy.value = false }
}
</script>

<style scoped>
.form-section + .form-section { padding-top: 10px; }
.form-section h3 { display: flex; align-items: center; gap: 9px; }
.form-section h3::before { content: ''; width: 4px; height: 15px; background: var(--green); border-radius: 3px; }
.form-section :deep(.el-input__wrapper), .form-section :deep(.el-select__wrapper) { min-height: 36px; }
.form-section :deep(.el-input-number) { line-height: 34px; }
.form-section :deep(.el-input-number__increase), .form-section :deep(.el-input-number__decrease) { height: 17px; line-height: 17px; }
.form-section:last-of-type :deep(.el-form-item:last-child) { margin-bottom: 0; }
.form-section h3, .published h3 { margin: 0 0 14px; font-size: 16px; color: var(--ink); font-weight: 600; }
.field-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 18px; }
@media (min-width: 681px) {
  .report-identifiers { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 94px; }
  .report-identifiers :deep(.el-input-number) { width: 100%; }
}
:global(.el-dialog.referral-publish) { display: flex; flex-direction: column; max-height: 90dvh; }
:global(.referral-publish .el-dialog__body) { min-height: 0; overflow-y: auto; padding: 3px 6px; margin-inline: -6px; }
:global(.referral-publish .el-dialog__header), :global(.referral-publish .el-dialog__footer) { flex-shrink: 0; }
.form-section :deep(.el-form-item) { margin-bottom: 14px; }
.form-section :deep(.el-form-item__label) { color: var(--muted); font-size: 13px; margin-bottom: 5px; line-height: 1.45; }
.form-section :deep(.el-checkbox-group) { display: flex; flex-wrap: wrap; column-gap: 18px; }
.form-section :deep(.el-checkbox) { margin-right: 0; }
.report-picker, .report-picker :deep(.el-upload), .field-pair :deep(.el-select) { width: 100%; }
.report-picker :deep(.el-upload-dragger) { border: 0; padding: 0; background: transparent; }
.report-picker :deep(.el-upload-list) { margin-bottom: 0; }
.published { padding: 10px 0; text-align: center; }
.published > .el-icon { color: var(--el-color-primary); font-size: 38px; margin-bottom: 9px; }
.published p { margin: 8px 0; color: var(--muted); }
.published .share-code { background: var(--hover); color: var(--green-strong); padding: 14px; margin: 18px 0 12px; border-radius: 7px; font-size: 18px; font-weight: 600; overflow-wrap: anywhere; user-select: all; }
@media (max-width: 680px) {
  :global(.el-dialog.referral-publish) { margin-block: 16px; max-height: calc(100dvh - 32px); }
  .field-pair { column-gap: 12px; }
  .report-identifiers { grid-template-columns: minmax(0, 1fr) 90px; }
  .report-identifiers > :first-child { grid-column: 1 / -1; }
  .field-pair :deep(.el-input-number) { width: 100%; }
  .form-section :deep(.el-checkbox-group) { display: grid; grid-template-columns: repeat(2, 1fr); }
  .form-section :deep(.el-form-item) { margin-bottom: 11px; }
  .form-section :deep(.el-radio:not(:last-child)) { margin-right: 16px; }
  .form-section + .form-section { padding-top: 4px; }
}
</style>
