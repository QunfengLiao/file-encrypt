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
          <el-form-item label="选择病历版本" required>
            <el-select v-model="form.rid" filterable placeholder="选择一份已归档的病历" @change="selectRecord">
              <el-option v-for="r in data.records" :key="r.rid" :label="r.hospital + ' / ' + r.reportNo + ' / 第 ' + r.version + ' 版'" :value="r.rid" />
            </el-select>
          </el-form-item>
          <p v-if="record" class="detail">{{ record.labels.join('，') }}</p>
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
        <el-alert v-if="patient && record && !satisfies" title="这份报告不满足所选条件，请重新选择。" type="warning" :closable="false" />
        <p v-if="patient" class="signature-note">签署后只对所选版本生效。首次签署会将患者签名密钥保存在本机，请妥善保管。</p>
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
const satisfies = computed(() => {
  if (!record.value) return false
  const groups = mode.value === 'approve' ? target.value.policy : Object.values(form.value.labels.reduce((map, label) => {
    const key = label.split('=')[0]
    if (!map[key]) map[key] = []
    map[key].push(label)
    return map
  }, {}))
  return groups.length > 0 && groups.every(group => group.some(label => record.value.labels.includes(label)))
})
function selectRecord() {
  if (mode.value === 'give') form.value.labels = [...(record.value?.labels || [])]
}
function start(action, row) {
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
      await archiveDesktop('authorize', f)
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
.signature-note, .detail { font-size: 13px; line-height: 1.65; color: var(--muted); }
.pair { display: grid; grid-template-columns: minmax(0, 1fr) 140px; gap: 14px; }
.pair .el-input-number { width: 100%; }
.detail { margin: -8px 0 18px; }
.buttons { margin-top: 22px; display: flex; justify-content: flex-end; }
.request-info { border-left: 3px solid var(--green); padding: 5px 14px; margin-bottom: 18px; }
.request-info p { line-height: 1.6; margin: 4px 0; color: var(--muted); }
@media (max-width: 640px) { .pair { grid-template-columns: 1fr; gap: 0; } }
</style>
