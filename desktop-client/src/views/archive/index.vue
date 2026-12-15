<template>
  <div class="archive">
    <CollectionToolbar>
      <template v-if="library">
        <el-button type="primary" :icon="FileUp" @click="start('store')">上传病历</el-button>
        <PublishReport secondary />
      </template>
      <el-button v-else-if="!patient" type="primary" :icon="FileSearch" @click="start('request')">申请调阅</el-button>
      <template v-else>
        <el-button type="primary" :icon="UserRoundPlus" :disabled="!data.records.length" @click="start('give')">主动授权</el-button>
        <el-button v-if="records" :icon="Inbox" @click="router.push({ name: 'PatientGrants' })">
          待处理申请{{ pending ? '（' + pending + '）' : '' }}
        </el-button>
      </template>
      <template #tools>
        <el-input v-model="search" :prefix-icon="Search" :placeholder="records ? '搜索报告号、医院或医学属性' : '搜索账号或授权条件'"
                  aria-label="筛选病历或授权" clearable />
        <el-button :icon="RefreshCw" aria-label="刷新" :loading="loading" @click="refresh" />
      </template>
    </CollectionToolbar>
    <div v-if="!loading && !error" class="archive-info">
      <ShieldCheck :size="16" aria-hidden="true" />
      <span v-if="library">日常病历在本机加密，由患者指定调阅人。已明确接诊条件时可选择「共享转诊病历」。</span>
      <span v-else-if="records">这里汇集医院为你归档的病历。你可以授权单份报告，也可以按医学条件和归档时间授权多份报告。</span>
      <span v-else-if="patient">你可以按报告或医学条件签署授权。撤销可停止后续在线调阅，已保存的副本无法收回。</span>
      <span v-else>范围授权可先筛选符合条件的报告，再逐份核验并打开。</span>
    </div>
    <div v-if="!records && !error" class="filters">
      <SegmentedTabs v-model="filter" :options="filters" aria-label="授权状态" />
    </div>
    <FriendlyState v-if="loading || error" :variant="loading ? 'loading' : 'error'" :description="error"
                   :action-label="error ? '重新加载' : ''" @action="refresh" />
    <FriendlyState v-else-if="!rows.length" :variant="search ? 'search' : records ? 'documents' : 'incoming'"
                   :title="search ? '没有匹配结果' : records ? '暂无归档病历' : '暂无相关授权或申请'"
                   :action-label="search ? '清空搜索' : ''" @action="search = ''" />
    <CollectionTable v-else-if="records" :data="rows" row-key="rid" :filter-key="search" label="归档病历分页">
      <el-table-column label="报告号 / 版本" min-width="124">
        <template #default="{ row }"><strong>{{ row.reportNo }}</strong><small>第 {{ row.version }} 版{{ row.superseded ? ' · 已更正' : '' }}</small></template>
      </el-table-column>
      <el-table-column v-if="library" prop="patient" label="患者账号" min-width="142" show-overflow-tooltip />
      <el-table-column label="来源医院 / 归档时间" min-width="161">
        <template #default="{ row }">{{ row.hospital }}<small>{{ date(row.archived || row.created) }}</small></template>
      </el-table-column>
      <el-table-column label="医学属性" min-width="156" show-overflow-tooltip>
        <template #default="{ row }">{{ row.labels.join('，') }}</template>
      </el-table-column>
      <el-table-column v-if="patient" label="操作" fixed="right" width="140">
        <template #default="{ row }">
          <el-button link type="primary" :disabled="busy" @click="readOwn(row)">本人调阅</el-button>
          <el-button link type="primary" @click="start('give', row)">授权</el-button>
        </template>
      </el-table-column>
    </CollectionTable>
    <CollectionTable v-else :data="rows" :filter-key="filter + search" row-key="ref" label="调阅授权分页">
      <el-table-column :label="patient ? '调阅人' : '患者账号'" min-width="156">
        <template #default="{ row }">
          <strong class="username">{{ row.self ? '本人' : patient ? row.recipient : row.patient }}</strong>
          <small>{{ date(row.created) }}</small>
        </template>
      </el-table-column>
      <el-table-column label="医学条件 / 授权范围" min-width="165" show-overflow-tooltip>
        <template #default="{ row }">{{ conditions(row.policy) }}<small v-if="row.cutoff">归档截至 {{ formatDateTime(row.cutoff) }}</small>
          <small v-else-if="row.rid">{{ versionLabel(row) }}</small></template>
      </el-table-column>
      <el-table-column label="有效期至" min-width="143">
        <template #default="{ row }">
          <el-tooltip v-if="row.lastOpened" :content="'最近交付 ' + date(row.lastOpened + 'Z')" placement="top">
            <span class="delivered">{{ date(row.expires).slice(0, 10) }}<small>{{ date(row.expires).slice(11) }} · 已交付</small></span>
          </el-tooltip>
          <span v-else>{{ date(row.expires).slice(0, 10) }}<small>{{ date(row.expires).slice(11) }}</small></span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="89">
        <template #default="{ row }">
          <el-tag round :type="row.status === 'ACTIVE' ? 'success' : row.status === 'PENDING' ? 'warning' : 'info'">{{ states[row.status] }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" fixed="right" width="140">
        <template #default="{ row }">
          <template v-if="patient && row.status === 'PENDING'">
            <el-button link type="primary" :disabled="busy" @click="start('approve', row)">审核申请</el-button>
            <el-button link type="danger" :disabled="busy" @click="change(row, 'REJECT')">拒绝</el-button>
          </template>
          <template v-else-if="row.status === 'ACTIVE'">
            <el-button v-if="!patient || row.self" link type="primary" :disabled="busy" @click="read(row)">{{ row.cutoff ? '筛选报告' : '解密查看' }}</el-button>
            <el-button v-if="patient" link type="danger" :disabled="busy" @click="change(row, 'REVOKE')">撤销</el-button>
          </template>
          <span v-else>—</span>
        </template>
      </el-table-column>
    </CollectionTable>
    <ArchiveDialog ref="editor" :data="data" @saved="saved" />
    <el-dialog v-model="showMatches" title="符合授权条件的报告" width="min(790px, 94vw)" append-to-body destroy-on-close
               @closed="matches = []">
      <p class="archive-info">{{ selectedGrant.patient }} · 归档截至 {{ formatDateTime(selectedGrant.cutoff) }}</p>
      <el-table :data="matches" row-key="rid" max-height="360" empty-text="没有符合本次授权的有效报告">
        <el-table-column label="报告号 / 版本" min-width="145">
          <template #default="{ row }">{{ row.reportNo }} · 第 {{ row.version }} 版</template>
        </el-table-column>
        <el-table-column label="来源医院" prop="hospital" min-width="160" />
        <el-table-column label="归档时间" min-width="168">
          <template #default="{ row }">{{ formatDateTime(row.archived) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="106">
          <template #default="{ row }">
            <el-button type="primary" link :disabled="busy || row.used" @click="readSelected(row)">{{ row.used ? '已使用' : '解密查看' }}</el-button>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button :disabled="busy" @click="read(selectedGrant)">重新筛选</el-button>
        <el-button type="primary" @click="showMatches = false">关闭清单</el-button>
      </template>
    </el-dialog>
    <ReportPreview ref="preview" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { FileUp, FileSearch, UserRoundPlus, Search, Inbox, RefreshCw, ShieldCheck } from '@lucide/vue'
import { useUserStore } from '@/stores/user'
import { archiveRequest, archiveDesktop } from '@/api/privacy/archive'
import { formatDateTime } from '@/utils/workspace'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import CollectionTable from '@/components/collection-table/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import SegmentedTabs from '@/components/segmented-tabs/index.vue'
import PublishReport from '@/components/referral/PublishReport.vue'
import ReportPreview from './ReportPreview.vue'
import ArchiveDialog from './ArchiveDialog.vue'

const route = useRoute(), router = useRouter(), patient = useUserStore().isPatient
const library = route.name === 'Records'
const records = library || route.name === 'PatientRecords'
const data = ref({ records: [], grants: [], hospitals: [], dictionary: [] })
const loading = ref(true), error = ref(''), busy = ref(false), editor = ref(), preview = ref()
const search = ref(''), filter = ref('all')
const showMatches = ref(false), matches = ref([]), selectedGrant = ref({})
const states = { PENDING: '待确认', ACTIVE: '已授权', REVOKED: '已撤销', REJECTED: '已拒绝', EXPIRED: '已过期' }
const pending = computed(() => data.value.grants.filter(g => g.status === 'PENDING').length)
const filters = computed(() => [
  { value: 'all', label: '全部' }, { value: 'PENDING', label: '待确认', count: pending.value },
  { value: 'ACTIVE', label: '已授权' }, { value: 'ended', label: '已结束' },
])
const date = value => formatDateTime(value).slice(0, 16)
const conditions = policy => policy.map(group => group.join(' 或 ')).join('，且 ')
function versionLabel(grant) {
  const r = data.value.records.find(row => row.rid === grant.rid)
  return r ? r.reportNo + ' / 第 ' + r.version + ' 版' : grant.rid ? grant.rid.slice(0, 8).toUpperCase() : '—'
}
const rows = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (records) return data.value.records.filter(r => [r.reportNo, r.hospital, r.patient, ...r.labels].join(' ').toLowerCase().includes(term))
  return data.value.grants.filter(g => {
    const hit = filter.value === 'all' || (filter.value === 'ended' ? !['PENDING','ACTIVE'].includes(g.status) : g.status === filter.value)
    return hit && [g.patient, g.recipient, conditions(g.policy)].join(' ').toLowerCase().includes(term)
  })
})
async function refresh() {
  loading.value = true
  error.value = ''
  try { data.value = await archiveRequest('LIST') }
  catch (e) { error.value = e.message || '加载失败' }
  finally { loading.value = false }
}
function start(action, row) { editor.value.start(action, row) }
function saved() { filter.value = 'all'; search.value = ''; refresh() }
async function perform(task) {
  if (busy.value) return
  busy.value = true
  try { await task() }
  catch (e) {
    if (!['cancel', 'close'].includes(e)) ElMessage.error((e.message || '未完成操作').replace(/^Error invoking remote method .*?: Error: /, ''))
  } finally { busy.value = false }
}
function change(row, op) {
  perform(async () => {
    const revoke = op === 'REVOKE'
    await ElMessageBox.confirm(revoke ? '撤销后不能继续在线调阅，已保存的副本仍会保留。' : '拒绝后，医生需要重新申请。',
      (revoke ? '撤销授权' : '拒绝申请') + ' · ' + row.recipient, { confirmButtonText: revoke ? '确认撤销' : '确认拒绝', cancelButtonText: '取消' })
    await archiveRequest(op, { ref: row.ref })
    await refresh()
  })
}
async function openRecord(row) {
  const wait = ElMessage({ message: '正在核验授权并解密病历…', duration: 0, type: 'info' })
  try {
    const report = await archiveDesktop('read', { cid: row.cid, rid: row.rid, ticket: row.ticket })
    if (preview.value) preview.value.show(report)
  } finally { wait.close() }
}
function read(row) {
  perform(async () => {
    if (!row.cutoff) return openRecord(row)
    matches.value = []
    selectedGrant.value = row
    matches.value = await archiveDesktop('screen', { cid: row.cid })
    showMatches.value = true
  })
}
function readSelected(row) {
  perform(async () => {
    row.used = true
    await openRecord(row)
  })
}
function readOwn(row) {
  perform(async () => {
    let grant = data.value.grants.find(g => g.self && g.rid === row.rid && g.status === 'ACTIVE' && g.expires > Date.now())
    if (!grant) {
      await ElMessageBox.confirm('仅本人可在 1 天内调阅此版本。首次签署后，请保管好本机的签名密钥。',
        row.hospital + ' / ' + row.reportNo + ' / 第 ' + row.version + ' 版', { confirmButtonText: '签署并调阅', cancelButtonText: '取消' })
      grant = await archiveDesktop('authorize', { self: true, days: 1, rid: row.rid, labels: row.labels })
      await refresh()
    }
    await openRecord(grant)
  })
}
onMounted(refresh)
</script>

<style scoped>
.archive { color: var(--ink); min-width: 0; }
.archive-info { font-size: 13px; line-height: 1.65; color: var(--muted); display: flex; align-items: flex-start; gap: 7px; padding-bottom: 16px; }
.archive-info svg { color: var(--green-strong); flex: none; margin-top: 2px; }
.filters { padding-bottom: 16px; overflow-x: auto; }
small { display: block; color: var(--muted); font-size: 12px; }
strong { color: var(--ink); font-weight: 550; overflow-wrap: anywhere; }
.username { font-size: 13px; }
.delivered { cursor: help; }
.archive :deep(.collection-tools .el-input) { width: min(248px, 65vw); }
.archive :deep(.collection-tools .el-button) { padding: 0 10px; }
@media (max-width: 640px) {
  .archive :deep(.collection-tools) { width: 100%; margin: 0; }
  .archive :deep(.collection-tools .el-input) { width: auto; flex: 1; }
}
</style>
