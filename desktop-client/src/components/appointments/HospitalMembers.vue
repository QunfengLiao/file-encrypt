<template>
    <section class="hospital-members">
        <CollectionToolbar>
            <el-button type="primary" @click="enroll">新增或关联医生</el-button>
            <template #tools><el-input v-model="keyword" clearable maxlength="16" :prefix-icon="Search"
                placeholder="搜索医生账号" aria-label="搜索协作成员" /></template>
        </CollectionToolbar>
        <FriendlyState v-if="error" variant="error" :description="error" action-label="重新加载" @action="load" />
        <FriendlyState v-else-if="!rows.length" :variant="busy ? 'loading' : keyword ? 'search' : 'members'" />
        <el-table v-else :data="rows.slice(0, pageSize)" row-key="userId" v-loading="busy">
            <el-table-column prop="username" label="医生账号" min-width="160" show-overflow-tooltip />
            <el-table-column label="操作" width="112">
                <template #default="{ row }"><el-button link type="primary" :aria-label="`办理任职 ${row.username}`" @click="member = row">办理任职</el-button></template>
            </el-table-column>
        </el-table>
        <MemberPagination v-model="page" :has-next="!error && rows.length > pageSize" :disabled="busy" />
        <AppointmentDialog v-if="member" :member="member" @close="member = null" @saved="load" />
    </section>
</template>

<script setup>
import { ref, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { appointmentRequest } from '@/api/privacy/appointments'
import FriendlyState from '@/components/friendly-state/index.vue'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import MemberPagination from '@/components/member-pagination/index.vue'
import AppointmentDialog from './AppointmentDialog.vue'

const pageSize = 20
const keyword = ref(''), page = ref(1), rows = ref([]), member = ref(null)
const busy = ref(false), error = ref('')
let latest = 0

async function load() {
    const request = ++latest
    busy.value = true
    error.value = ''
    try {
        const result = await appointmentRequest({ op: 'MEMBERS', keyword: keyword.value.trim(), page: page.value })
        if (request !== latest) return
        rows.value = result
        if (!result.length && page.value > 1) page.value--
    } catch (e) {
        if (request === latest) error.value = e.message
    } finally {
        if (request === latest) busy.value = false
    }
}

async function enroll() {
    try {
        const { value } = await ElMessageBox.prompt('输入医生账号。新账号将按本院成员创建。', '新增或关联医生', {
            inputPattern: /^[0-9A-Za-z]{6,16}$/, inputErrorMessage: '请输入 6 至 16 位字母或数字',
            confirmButtonText: '继续办理入岗', cancelButtonText: '取消'
        })
        member.value = await appointmentRequest({ op: 'ENROLL', username: value })
        await load()
    } catch (e) { if (e !== 'cancel' && e !== 'close') ElMessage.error(e.message) }
}

watch(keyword, () => { page.value = 1 })
watch([keyword, page], load, { immediate: true })
</script>

<style scoped>
.hospital-members { padding-bottom: 12px; }
.collection-toolbar .el-input { width: 220px; }
</style>
