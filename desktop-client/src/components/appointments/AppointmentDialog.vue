<template>
    <el-dialog v-model="visible" class="form-dialog" align-center append-to-body :title="member ? '办理任职' : '申请任职变更'" width="min(520px, 94vw)" @closed="emit('close')">
        <DialogLoad v-if="loading || loadError" :error="loadError" @retry="load" />
        <el-form v-else-if="context" label-position="top">
            <el-form-item v-if="member" label="成员">{{ member.username }}</el-form-item>
            <el-form-item label="业务">
                <el-radio-group v-model="kind">
                    <el-radio-button v-for="option in kinds" :key="option" :value="option">{{ appointmentKinds[option] }}</el-radio-button>
                </el-radio-group>
            </el-form-item>
            <el-form-item v-if="kind !== 'ENTRY'" label="原任职">
                <el-select v-model="selected" aria-label="原任职" placeholder="选择任职">
                    <el-option v-for="(job, index) in context.appointments" :key="index" :value="index" :label="job.join(' · ')" />
                </el-select>
            </el-form-item>
            <el-form-item v-if="kind === 'ENTRY'" label="医院">
                <el-select v-model="hospital" aria-label="医院"><el-option v-for="h in context.hospitals" :key="h" :value="h" /></el-select>
            </el-form-item>
            <template v-if="kind === 'ENTRY' || kind === 'TRANSFER'">
                <el-form-item label="新科室">
                    <el-select v-model="department" filterable aria-label="新科室"><el-option v-for="d in context.departments" :key="d" :value="d" /></el-select>
                </el-form-item>
                <el-form-item label="新职称">
                    <el-select v-model="title" aria-label="新职称"><el-option v-for="t in context.titles" :key="t" :value="t" /></el-select>
                </el-form-item>
            </template>
        </el-form>
        <p v-if="error" role="alert">{{ error }}</p>
        <template #footer>
            <el-button v-if="error" :disabled="busy" @click="load">重新加载</el-button>
            <el-button @click="visible = false">取消</el-button>
            <el-button type="primary" :loading="busy" :disabled="loading || !canSave" @click="save">{{ member ? '确认办理' : '提交申请' }}</el-button>
        </template>
    </el-dialog>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import DialogLoad from '@/components/dialog-load/index.vue'
import { useDialogLoad } from '@/components/dialog-load/useDialogLoad'
import { ElMessage } from 'element-plus'
import { appointmentKinds, appointmentRequest, appointmentStatus } from '@/api/privacy/appointments'

const props = defineProps({ member: Object })
const emit = defineEmits(['close', 'saved'])
const busy = ref(false), error = ref('')
const { visible, loading, loadError, data: context, open } = useDialogLoad(() =>
    appointmentRequest({ op: 'CONTEXT', userId: props.member?.userId }))
const kind = ref(props.member ? 'ENTRY' : 'TRANSFER')
const selected = ref(null), hospital = ref(''), department = ref(''), title = ref('')
let requestRef
const fromJob = computed(() => kind.value === 'ENTRY' ? null : context.value?.appointments[selected.value])
const toJob = computed(() => {
    if (kind.value === 'LEAVE') return null
    if (kind.value === 'RENEW') return fromJob.value
    return [kind.value === 'ENTRY' ? hospital.value : fromJob.value?.[0], department.value, title.value]
})
const kinds = computed(() => {
    if (!props.member) return ['TRANSFER', 'LEAVE']
    const options = ['ENTRY']
    if (context.value?.appointments.length) options.push('LEAVE')
    if (context.value?.appointments.length && context.value.version.status === 'EXPIRED') options.push('RENEW')
    return options
})
const canSave = computed(() => context.value && (kind.value === 'ENTRY' || fromJob.value)
    && (kind.value === 'LEAVE' || toJob.value?.every(Boolean))
    && (kind.value !== 'TRANSFER' || fromJob.value[1] !== department.value || fromJob.value[2] !== title.value))

watch([kind, selected], () => {
    department.value = fromJob.value?.[1] || ''
    title.value = fromJob.value?.[2] || ''
})
watch([kind, selected, hospital, department, title], () => { requestRef = null })

async function load() {
    error.value = ''
    await open()
    if (!context.value) return
    hospital.value = context.value.hospitals[0] || ''
    selected.value = context.value.appointments.length ? 0 : null
    if (!props.member && !context.value.appointments.length) error.value = '当前没有可变更的任职'
    requestRef = null
}
async function save() {
    busy.value = true
    error.value = ''
    try {
        requestRef ||= crypto.randomUUID()
        const row = await appointmentRequest({ op: props.member ? 'PROCESS' : 'SUBMIT', userId: props.member?.userId,
            kind: kind.value, fromJob: fromJob.value, toJob: toJob.value, requestRef,
            expectedKeyNo: context.value.version.keyNo, expectedStatus: context.value.version.status })
        ElMessage.success(props.member ? appointmentStatus(row) : '任职申请已提交')
        emit('saved')
        visible.value = false
    } catch (e) { error.value = e.message }
    finally { busy.value = false }
}
onMounted(load)
</script>
