<template>
    <section class="content-panel appointment-history">
        <header class="panel-heading">
            <h2>{{ admin ? '任职审批' : '我的任职申请' }}</h2>
            <div>
                <el-switch v-if="admin" v-model="pendingOnly" active-text="仅待审批" @change="firstPage" />
                <el-button v-else type="primary" @click="formOpen = true">申请任职变更</el-button>
                <el-button :icon="Refresh" circle aria-label="刷新任职记录" :loading="loading" @click="load" />
            </div>
        </header>
        <p v-if="error" class="appointment-error" role="alert">{{ error }}</p>
        <el-table v-else v-loading="loading" :data="rows" row-key="requestId" empty-text="暂无任职记录">
            <el-table-column v-if="admin" prop="doctorName" label="医生" min-width="110" />
            <el-table-column label="业务" width="84"><template #default="{ row }">{{ appointmentKinds[row.kind] }}</template></el-table-column>
            <el-table-column prop="hospital" label="医院" min-width="125" />
            <el-table-column label="任职" min-width="180"><template #default="{ row }">{{ jobChange(row) }}</template></el-table-column>
            <el-table-column label="状态" min-width="145"><template #default="{ row }">{{ appointmentStatus(row) }}</template></el-table-column>
            <el-table-column label="办理结果" min-width="110"><template #default="{ row }">{{ row.reason || (row.resultKeyNo ? 'K' + row.resultKeyNo : '—') }}</template></el-table-column>
            <el-table-column label="申请时间" min-width="150"><template #default="{ row }">{{ dateText(row.createdAt) }}</template></el-table-column>
            <el-table-column v-if="admin" label="操作" min-width="135">
                <template #default="{ row }">
                    <template v-if="row.status === 'PENDING'">
                        <el-button link type="primary" :disabled="working" @click="decide(row, true)">批准</el-button>
                        <el-button link type="danger" :disabled="working" @click="decide(row, false)">驳回</el-button>
                    </template>
                    <el-button v-else-if="row.issuance === 'WAITING'" link :disabled="working" @click="decide(row, true)">重新签发</el-button>
                </template>
            </el-table-column>
        </el-table>
        <div v-if="page > 1 || rows.length === 20" class="appointment-pages">
            <el-button :disabled="page === 1 || loading" @click="move(-1)">上一页</el-button>
            <el-button :disabled="rows.length < 20 || loading" @click="move(1)">下一页</el-button>
        </div>
        <AppointmentDialog v-if="formOpen" @close="formOpen=false" @saved="firstPage" />
    </section>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { appointmentKinds, appointmentRequest, appointmentStatus } from '@/api/privacy/appointments'
import { dateText } from '@/api/privacy/referral'
import AppointmentDialog from './AppointmentDialog.vue'

const props = defineProps({ admin: Boolean })
const rows = ref([]), page = ref(1), pendingOnly = ref(props.admin), formOpen = ref(false)
const working = ref(false), loading = ref(false), error = ref('')
let revision = 0

function jobChange(row) {
    const from = [row.fromDepartment, row.fromTitle].filter(Boolean).join(' · ')
    const to = [row.toDepartment, row.toTitle].filter(Boolean).join(' · ')
    return from === to ? from : [from, to].filter(Boolean).join(' → ')
}
async function load() {
    const seq = ++revision
    loading.value = true
    error.value = ''
    try {
        const result = await appointmentRequest({ op: 'LIST', page: page.value, pendingOnly: pendingOnly.value })
        if (seq === revision) rows.value = result
    } catch (e) { if (seq === revision) error.value = e.message }
    finally { if (seq === revision) loading.value = false }
}
function firstPage() { page.value = 1; return load() }
function move(by) { page.value += by; return load() }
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
    if (rows.value.some(row => row.issuance === 'WAITING')) return load()
}
defineExpose({ refreshIssuance })
onMounted(load)
</script>

<style scoped>
.appointment-history { min-width:0 }
.panel-heading > div { display:flex; align-items:center; gap:12px; flex-wrap:wrap }
.appointment-pages, .appointment-error { margin:14px 20px }
</style>
