<template>
  <el-dialog v-model="dialog" :title="titles[mode]" width="min(570px, 94vw)" top="6vh"
             append-to-body destroy-on-close :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy">
    <el-form v-if="dialog" label-position="top" :disabled="busy" @submit.prevent="submit">
      <el-alert v-if="locked" type="warning" :title="locked" :closable="false" />
      <template v-else>
        <el-form-item v-if="!patient" label="患者账号" required>
          <el-input v-model.trim="form.patient" maxlength="16" placeholder="输入患者提供的医联账号" />
        </el-form-item>
        <template v-if="mode === 'store'">
          <el-form-item label="来源医院" required>
            <el-select v-model="form.hospital"><el-option v-for="h in data.hospitals" :key="h.id" :label="h.name" :value="h.id" /></el-select>
          </el-form-item>
          <div class="pair">
            <el-form-item label="院内报告号" required><el-input v-model.trim="form.reportNo" maxlength="64" placeholder="填写原报告编号" /></el-form-item>
            <el-form-item label="版本" required><el-input-number v-model="form.version" :min="1" :precision="0" controls-position="right" /></el-form-item>
          </div>
        </template>
        <template v-if="patient">
          <el-form-item v-if="mode === 'give'" label="接诊医生账号" required>
            <el-input v-model.trim="form.recipient" maxlength="16" placeholder="输入接诊医生的医联账号" />
          </el-form-item>
          <div v-else class="request-info">
            <strong>{{ target.recipient }} 申请调阅</strong>
            <p>{{ target.policy.map(group => group.join(' 或 ')).join('，且 ') }}</p><p>有效期至 {{ formatDateTime(target.expires) }}</p>
          </div>
          <el-form-item label="授权范围" required>
            <el-radio-group v-model="range">
              <el-radio-button :value="false">单份报告</el-radio-button>
              <el-radio-button :value="true">按条件筛选多份报告</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="range" label="归档截止时间（含该时刻）" required>
            <el-date-picker v-model="cutoff" type="datetime" :clearable="false" :disabled-date="future"
                            placeholder="选择归档截止时间" format="YYYY-MM-DD HH:mm:ss" />
          </el-form-item>
          <el-form-item v-else label="选择病历版本" required>
            <el-select v-model="form.rid" filterable placeholder="选择一份已归档的病历" @change="selectRecord">
              <el-option v-for="r in data.records" :key="r.rid" :label="r.hospital + ' / ' + r.reportNo + ' / 第 ' + r.version + ' 版'" :value="r.rid" />
            </el-select>
          </el-form-item>
          <p v-if="record && !range" class="detail">{{ record.labels.join('，') }}</p>
        </template>
        <template v-if="mode !== 'approve'">
          <el-form-item :label="mode === 'store' ? '医学属性' : '调阅条件'" required>
            <el-select v-model="form.labels" multiple filterable placeholder="从 TA 医学属性字典中选择">
              <el-option v-for="label in data.dictionary" :key="label" :label="label.replace('=', ' · ')" :value="label" />
            </el-select>
          </el-form-item>
          <p class="detail" v-if="mode === 'store'">下一步选择一份不超过 8 MB 的原件。归档后无法覆盖，更正报告请使用新版本。</p>
          <template v-else>
            <p class="detail">同类条件满足任意一项即可，不同类别需同时满足。</p>
            <el-form-item label="有效期限" required>
              <el-radio-group v-model="form.days"><el-radio-button v-for="d in [1,7,30,90]" :key="d" :value="d">{{ d }} 天</el-radio-button></el-radio-group>
            </el-form-item>
          </template>
        </template>
        <template v-if="patient && range">
          <el-alert v-if="!validTime" type="warning" title="请选择不晚于当前时间的归档截止时间。" :closable="false" />
          <section v-else class="scope-summary">
            <strong>当前符合条件的报告共 {{ hits.length }} 份</strong>
            <div v-for="r in hits" :key="r.rid">{{ r.reportNo }} · 第 {{ r.version }} 版 · {{ r.hospital }}</div>
            <small>仅包括截止时刻前（含）已归档且仍有效的报告。旧格式病历请单独授权。</small>
          </section>
        </template>
        <el-alert v-else-if="patient && record && !satisfies" title="这份报告不满足所选条件，请重新选择。" type="warning" :closable="false" />
        <p v-if="patient" class="signature-note">首次签署会将患者签名密钥保存在本机，请妥善保管。</p>
      </template>
      <div class="buttons">
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :disabled="!!locked || (patient && !satisfies)" :loading="busy" native-type="submit">
          {{ mode === 'store' ? '选择原件并加密归档' : mode === 'request' ? '发送申请' : '确认并签署授权' }}
        </el-button>
      </div>
    </el-form>
  </el-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'
import { archiveDesktop, archiveRequest } from '@/api/privacy/archive'
import { formatDateTime } from '@/utils/workspace'

const props = defineProps({ data: { type: Object, required: true } })
const emit = defineEmits(['saved'])
const patient = useUserStore().isPatient
const dialog = ref(false), busy = ref(false), mode = ref(''), form = ref({}), target = ref(null)
const titles = { store: '加密归档病历', request: '申请调阅病历', give: '主动授权', approve: '审核调阅申请' }
const locked = computed(() => {
  if (!patient && !props.data.hospitals.length) return '请联系医院管理员办理入岗或续签后再操作。'
  if (patient && !props.data.records.length) return '医院尚未为你归档病历。'
  return props.data.dictionary.length ? '' : '请联系 TA 先维护医学属性字典。'
})
const record = computed(() => props.data.records.find(r => r.rid === form.value.rid))
const range = ref(false), cutoff = ref(null)
const future = day => day.getTime() > Date.now()
const validTime = computed(() => cutoff.value && !future(cutoff.value))
const groups = computed(() => {
  if (mode.value === 'approve') return target.value.policy
  const names = new Map()
  for (const label of form.value.labels || []) {
    const key = label.split('=')[0]
    if (!names.has(key)) names.set(key, [])
    names.get(key).push(label)
  }
  return [...names.values()]
})
const matches = row => groups.value.length > 0 && groups.value.every(g => g.some(item => row.labels.includes(item)))
const hits = computed(() => props.data.records.filter(r => r.archived && r.archived <= cutoff.value?.getTime()
    && !r.superseded && matches(r)))
const satisfies = computed(() => range.value ? validTime.value && hits.value.length > 0 : record.value && matches(record.value))
function selectRecord() {
  if (mode.value === 'give') form.value.labels = [...(record.value?.labels || [])]
}
function start(action, row) {
  range.value = false
  cutoff.value = new Date()
  mode.value = action
  target.value = row
  form.value = { patient: '', hospital: props.data.hospitals[0]?.id, reportNo: '', version: 1, labels: [], days: 7 }
  if (action === 'give' && row) {
    form.value.rid = row.rid
    selectRecord()
  }
  if (action === 'approve') form.value.ref = row.ref
  dialog.value = true
}
async function submit() {
  const f = form.value
  if (busy.value || locked.value || patient && !satisfies.value) return
  if ((!patient && !f.patient) || (mode.value === 'store' && (!f.reportNo || !f.hospital || !f.version))
      || (mode.value === 'give' && !f.recipient) || (mode.value !== 'approve' && !f.labels.length))
    return ElMessage.warning('请填写完整信息并选择医学属性')
  busy.value = true
  try {
    if (mode.value === 'store') {
      if (!await archiveDesktop('store', f)) return
      ElMessage.success('已加密归档，患者可在「我的病历」中查看')
    } else if (mode.value === 'request') {
      await archiveRequest('REQUEST', f)
      ElMessage.success('申请已发送，等待患者确认')
    } else {
      const authorization = { ...f }
      if (range.value) {
        delete authorization.rid
        authorization.cutoff = cutoff.value.getTime()
      }
      await archiveDesktop('authorize', authorization)
      ElMessage.success('已签署授权')
    }
    dialog.value = false
    emit('saved')
  } catch (e) { ElMessage.error((e.message || '操作失败').replace(/^Error invoking remote method .*?: Error: /, '')) }
  finally { busy.value = false }
}
defineExpose({ start })
</script>

<style scoped>
.scope-summary { max-height: 126px; overflow-y: auto; padding: 12px 16px; border-radius: 8px;
  background: var(--el-color-success-light-9); color: var(--ink); font-size: 13px; line-height: 1.7; }
.scope-summary strong { color: var(--green-strong); }
.scope-summary small { color: var(--muted); font-size: 12px; }
.signature-note, .detail { font-size: 13px; line-height: 1.65; color: var(--muted); }
.pair { display: grid; grid-template-columns: minmax(0, 1fr) 140px; gap: 14px; }
.pair .el-input-number { width: 100%; }
.detail { margin: -8px 0 18px; }
.buttons { margin-top: 22px; display: flex; justify-content: flex-end; }
.request-info { border-left: 3px solid var(--green); padding: 5px 14px; margin-bottom: 18px; }
.request-info p { line-height: 1.6; margin: 4px 0; color: var(--muted); }
@media (max-width: 640px) { .pair { grid-template-columns: 1fr; gap: 0; } }
</style>
