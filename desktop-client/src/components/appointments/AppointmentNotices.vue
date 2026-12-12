<template>
    <FriendlyState v-if="error" compact variant="error" :description="error" action-label="重新加载" @action="load(page)" />
    <FriendlyState v-else-if="!rows.length && !loading" compact variant="incoming" title="暂无本院任职变更公告" />
    <CollectionTable v-else compact :data="rows" :loading="loading" :page="page" :remote-page-size="pageSize"
        :has-next="hasNext" label="本院公告分页" @update:page="load">
        <el-table-column label="已生效的任职变更">
            <template #default="{ row }">
                <div class="notice">
                    <strong>{{ row.doctorName }}</strong>
                    <el-tag round size="small">{{ appointmentKinds[row.kind] }}</el-tag>
                    <time>{{ formatDateTime(row.decidedAt) }}</time>
                </div>
                <div class="post">{{ row.hospital }} · {{ changeText(row) }}</div>
            </template>
        </el-table-column>
    </CollectionTable>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { appointmentKinds, appointmentNotices } from '@/api/privacy/appointments'
import { formatDateTime } from '@/utils/workspace'
import CollectionTable from '@/components/collection-table/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'

const pageSize = 20
const rows = ref([]), page = ref(1), hasNext = ref(false)
const loading = ref(true), error = ref('')

function changeText(row) {
    const from = [row.fromDepartment, row.fromTitle].filter(Boolean).join(' ')
    const to = [row.toDepartment, row.toTitle].filter(Boolean).join(' ')
    return [from, to].filter(Boolean).join(' → ')
}

async function load(target) {
    loading.value = true
    error.value = ''
    try {
        const result = await appointmentNotices(target)
        page.value = target
        hasNext.value = result.length > pageSize
        rows.value = result.slice(0, pageSize)
    } catch {
        page.value = target
        error.value = '暂时无法获取任职公告'
    } finally {
        loading.value = false
    }
}

onMounted(() => load(1))
</script>

<style scoped>
.notice { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; padding-top: 5px; }
.notice strong { font-weight: 600; overflow-wrap: anywhere; }
.notice time { margin-left: auto; color: var(--muted); font-size: 12px; }
.post { margin: 5px 0; font-size: 13px; color: var(--muted); }
</style>
