<template>
    <el-dialog :model-value="true" title="管理任职" width="min(720px, 94vw)" @close="emit('close')">
        <p>{{ member.username }}<span v-if="version?.keyNo"> · K{{ version.keyNo }}</span></p>
        <p v-if="error" role="alert">{{ error }}</p>
        <section v-if="version" aria-label="本院任职">
            <div v-for="(job, index) in jobs" :key="index" class="appointment">
                <el-select v-for="(label, column) in labels" :key="label" v-model="job[column]" :placeholder="label" :aria-label="label">
                    <el-option v-for="value in choices(column)" :key="value" :label="value" :value="value" />
                </el-select>
                <el-button text type="danger" @click="jobs.splice(index, 1)">移除</el-button>
            </div>
            <p v-if="!jobs.length">{{ version.appointments.length ? '保存后将撤销本院的全部任职。' : '当前没有本院任职。' }}</p>
            <el-button @click="jobs.push([version.hospitals.length === 1 ? version.hospitals[0] : '', '', ''])">添加任职</el-button>
        </section>
        <template #footer>
            <el-button v-if="error" :disabled="busy" @click="load">重新加载</el-button>
            <el-button @click="emit('close')">取消</el-button>
            <el-button type="primary" :loading="busy" :disabled="!version || jobs.some(job => job.some(v => !v))" @click="save">保存岗位变更</el-button>
        </template>
    </el-dialog>
</template>
<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { keyRequest } from '@/api/privacy/keys'

const props = defineProps({ member: Object, attributes: Array })
const emit = defineEmits(['close'])
const labels = ['医院', '科室', '职称']
const version = ref(null), jobs = ref([]), busy = ref(false), error = ref('')
const choices = column => column === 0 ? version.value.hospitals :
    [...new Set(props.attributes.filter(a => a.attributeName === labels[column]).map(a => a.attributeValue))]

async function load() {
    busy.value = true; error.value = ''
    try {
        version.value = await keyRequest({ op: 'VIEW', userId: props.member.userId })
        jobs.value = version.value.appointments.map(job => [...job])
    } catch (e) { error.value = e.message }
    finally { busy.value = false }
}
async function save() {
    busy.value = true; error.value = ''
    try {
        const updated = await keyRequest({ op: 'CHANGE', userId: props.member.userId, appointments: jobs.value,
            expectedKeyNo: version.value.keyNo, expectedStatus: version.value.status })
        ElMessage.success(updated.ready ? '任职已保存，当前私钥 K' + updated.keyNo : '任职已保存')
        emit('close')
    } catch (e) { error.value = e.message }
    finally { busy.value = false }
}
onMounted(load)
</script>
<style scoped>
.appointment { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)) auto; gap:8px; margin:12px 0 }
@media(max-width:600px) { .appointment { grid-template-columns:1fr 1fr } }
</style>
