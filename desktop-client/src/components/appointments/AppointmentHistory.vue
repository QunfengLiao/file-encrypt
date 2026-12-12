<template>
    <section class="content-panel legacy-panel appointment-history">
        <CollectionToolbar :class="{ 'doctor-toolbar': !admin }">
            <el-radio-group v-if="!admin" v-model="tab" aria-label="任职信息" @change="refresh">
                <el-radio-button value="current">我的任职</el-radio-button>
                <el-radio-button value="history">变更记录</el-radio-button>
            </el-radio-group>
            <template #tools>
                <el-radio-group v-if="admin" v-model="queue" aria-label="审批记录" @change="firstPage">
                    <el-radio-button value="PENDING">待处理<span v-if="counts">（{{ counts.pending }}）</span></el-radio-button>
                    <el-radio-button value="HANDLED">已办理<span v-if="counts">（{{ counts.handled }}）</span></el-radio-button>
                </el-radio-group>
                <el-button v-else type="primary" @click="formOpen = true">申请任职变更</el-button>
                <el-button :icon="Refresh" circle :aria-label="showJobs ? '刷新当前任职' : '刷新任职记录'"
                    :loading="!showJobs && loading" @click="refresh" />
            </template>
        </CollectionToolbar>
        <slot v-if="showJobs" />
        <FriendlyState v-else-if="error" compact variant="error" :description="error" action-label="重新加载" @action="load" />
        <FriendlyState v-else-if="!rows.length && loading" compact variant="loading" />
        <FriendlyState v-else-if="!rows.length" compact variant="incoming"
            :title="!admin ? '暂无变更记录' : handled ? '暂无已办理记录' : '暂无待处理申请'" />
        <CollectionTable v-else :data="rows" row-key="requestId" :loading="loading || working"
            :page="page" :total="admin ? total : undefined" :remote-page-size="pageSize" :has-next="hasNext"
            label="任职记录分页" @update:page="move">
            <el-table-column :label="admin ? '医生' : '医院'" min-width="151" class-name="applicant-cell">
                <template #default="{ row }">
                    <strong class="row-primary" :class="{ account: admin }" :title="admin ? row.doctorName : undefined">{{ admin ? row.doctorName : row.hospital }}</strong>
                    <small v-if="admin">{{ row.hospital }}</small>
                </template>
            </el-table-column>
            <el-table-column label="任职变更" min-width="172" class-name="job-cell">
                <template #default="{ row }">
                    <span>{{ changeText(row.fromDepartment, row.toDepartment) }}</span>
                    <small>{{ [appointmentKinds[row.kind], changeText(row.fromTitle, row.toTitle)].filter(Boolean).join(' · ') }}</small>
                </template>
            </el-table-column>
            <el-table-column label="办理状态" :min-width="admin && !handled ? 84 : 145" class-name="status-cell">
                <template #default="{ row }">
                    <el-tag :type="statusColor(row)" size="small" effect="light" round>{{ appointmentStatus(row) }}</el-tag>
                    <small v-if="row.reason">{{ row.reason }}</small>
                    <small v-else-if="row.resultKeyNo">密钥 K{{ row.resultKeyNo }}</small>
                    <el-button v-if="handled && row.issuance === 'WAITING'" link type="primary" :disabled="working" @click="decide(row, true)">重新签发</el-button>
                </template>
            </el-table-column>
            <el-table-column :label="handled ? '办理人 / 时间' : '申请时间'" min-width="155" class-name="time-cell">
                <template #default="{ row }">
                    <span v-if="handled" class="reviewer account" :title="row.reviewerName"><span class="mobile-label">办理人 </span>{{ row.reviewerName || '—' }}</span>
                    <time :class="{ secondary: handled }"><span v-if="!handled" class="mobile-label">申请于 </span>{{ formatDateTime(handled ? row.decidedAt : row.createdAt) }}</time>
                </template>
            </el-table-column>
            <el-table-column v-if="admin && !handled" label="操作" width="120" class-name="actions-cell">
                <template #default="{ row }">
                    <el-button link type="primary" :disabled="working" @click="decide(row, true)">批准</el-button>
                    <el-button link type="danger" :disabled="working" @click="decide(row, false)">驳回</el-button>
                </template>
            </el-table-column>
        </CollectionTable>
        <AppointmentDialog v-if="formOpen" @close="formOpen=false" @saved="showSubmitted" />
    </section>
</template>

<script setup>
import { formatDateTime } from '@/utils/workspace'
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { appointmentKinds, appointmentRequest, appointmentStatus } from '@/api/privacy/appointments'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import CollectionTable from '@/components/collection-table/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import AppointmentDialog from './AppointmentDialog.vue'

const props = defineProps({ admin: Boolean })
const emit = defineEmits(['refresh'])
const pageSize = 20
const tab = ref('current')
const showJobs = computed(() => !props.admin && tab.value === 'current')
const rows = ref([]), page = ref(1), queue = ref('PENDING'), counts = ref(null), formOpen = ref(false)
const handled = computed(() => props.admin && queue.value === 'HANDLED')
const total = computed(() => counts.value?.[queue.value === 'PENDING' ? 'pending' : 'handled'] || 0)
const hasNext = ref(false)
const working = ref(false), loading = ref(false), error = ref('')
let revision = 0
let timer

function changeText(from, to) {
    return from && to && from !== to ? from + ' → ' + to : to || from
}
function statusColor(row) {
    if (row.status === 'REJECTED') return 'danger'
    if (row.status === 'PENDING' || row.issuance === 'WAITING') return 'warning'
    return row.issuance === 'ISSUED' ? 'success' : 'info'
}
async function load() {
    const seq = ++revision
    loading.value = true
    error.value = ''
    try {
        const result = await appointmentRequest(props.admin
            ? { op: 'INBOX', queue: queue.value, page: page.value }
            : { op: 'LIST', page: page.value })
        if (seq !== revision) return
        if (props.admin) {
            counts.value = { pending: result.pending, handled: result.handled }
            const last = Math.max(1, Math.ceil(total.value / pageSize))
            if (page.value > last) { page.value = last; return load() }
            rows.value = result.rows
        } else {
            hasNext.value = result.length > pageSize
            rows.value = result.slice(0, pageSize)
        }
    } catch (e) { if (seq === revision) error.value = e.message }
    finally { if (seq === revision) loading.value = false }
}
function refresh() {
    if (showJobs.value) return emit('refresh')
    return load()
}
function showSubmitted() {
    tab.value = 'history'
    return firstPage()
}
function firstPage() { page.value = 1; rows.value = []; return load() }
function move(target) { page.value = target; return load() }
async function decide(row, approve) {
    let reason
    try {
        if (!approve) {
            const result = await ElMessageBox.prompt('驳回原因', '驳回任职申请', {
                inputValidator: value => Boolean(value?.trim() && value.trim().length <= 255) || '请填写 1 至 255 字的原因',
                confirmButtonText: '确认驳回', cancelButtonText: '取消'
            })
            reason = result.value.trim()
        }
        working.value = true
        const result = await appointmentRequest({ op: approve ? 'APPROVE' : 'REJECT', requestId: row.requestId, reason })
        ElMessage.success(appointmentStatus(result))
        await load()
    } catch (e) { if (e !== 'cancel' && e !== 'close') ElMessage.error(e.message) }
    finally { working.value = false }
}
function refreshIssuance() {
    if (!showJobs.value && rows.value.some(row => row.issuance === 'WAITING')) return load()
}
defineExpose({ refreshIssuance })
function refreshVisibleInbox() {
    if (!document.hidden && !working.value && !loading.value) load()
}
onMounted(() => {
    if (props.admin) {
        load()
        window.addEventListener('focus', refreshVisibleInbox)
        timer = window.setInterval(refreshVisibleInbox, 30000)
    }
})
onBeforeUnmount(() => {
    window.removeEventListener('focus', refreshVisibleInbox)
    window.clearInterval(timer)
})
</script>

<style scoped>
.appointment-history { min-width: 0; container-type: inline-size; }
.collection-toolbar { align-items: center; }
.doctor-toolbar :deep(.collection-actions), .doctor-toolbar :deep(.collection-tools) { flex: none; }
.appointment-history :deep(.cell) { color: var(--ink); word-break: normal; overflow-wrap: anywhere; line-height: 1.5; }
.appointment-history :deep(th .cell) { color: var(--muted); }
.row-primary { font-weight: 550; }
.account { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.appointment-history small, time.secondary { display: block; margin-top: 3px; color: var(--muted); font-size: 12px; }
time { white-space: nowrap; font-variant-numeric: tabular-nums; }
.status-cell .el-button { display: block; }
.el-tag--warning { --el-tag-text-color: #826021; }
.mobile-label { display: none; }
@container (max-width: 664px) {
    .appointment-history :deep(.el-table__header-wrapper) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .appointment-history :deep(.el-scrollbar__view) { width: 100% !important; }
    .appointment-history :deep(.el-table__body), .appointment-history :deep(tbody) { display: block; width: 100% !important; }
    .appointment-history :deep(colgroup) { display: none; }
    .appointment-history :deep(.el-table__row) { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: start; gap: 8px 12px; padding: 14px 4px; border-top: 1px solid var(--line); }
    .appointment-history :deep(td.el-table__cell) { height: auto; padding: 0; border: 0; min-width: 0; }
    .appointment-history :deep(.cell) { padding: 0; }
    .appointment-history :deep(.applicant-cell) { grid-area: 1 / 1; }
    .appointment-history :deep(.status-cell) { grid-area: 1 / 2; max-width: 132px; text-align: right; }
    .appointment-history :deep(.job-cell) { grid-column: 1 / -1; }
    .appointment-history :deep(.time-cell) { color: var(--muted); font-size: 12px; align-self: center; }
    .appointment-history :deep(.actions-cell) { text-align: right; }
    .mobile-label { display: inline; color: var(--muted); }
}
</style>
