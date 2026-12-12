<template>
    <div>
        <collection-toolbar>
            <template #tools>
                <el-input v-model="filter" :prefix-icon="Search" clearable placeholder="搜索发起的资料…" aria-label="搜索发起的资料" />
                <el-button v-if="!loadError" @click="loadTableData" :loading="tableLoading" :icon="Refresh" aria-label="刷新发起共享" circle />
            </template>
        </collection-toolbar>
        <div class="share-list-content">
            <FriendlyState v-if="!tableData.length || loadError" :variant="tableLoading ? 'loading' : loadError ? 'error' : 'outgoing'" :description="!tableLoading && loadError ? loadError : ''" :action-label="tableLoading ? '' : loadError ? '重新加载' : '去选择资料'" @action="loadError ? loadTableData() : $router.push({ name: 'Files' })" />
            <FriendlyState v-else-if="!filteredData.length" variant="search" action-label="清空搜索" @action="filter = ''" />
            <CollectionTable v-else :loading="tableLoading" :data="filteredData" :filter-key="filter" label="发起的文件共享分页"
                tooltip-effect="dark" style="width: 100%" @selection-change="handleSelectionChange"
                :default-sort="{ prop: 'createTime', order: 'descending' }">
                <template #selection>
                    <el-button round type="danger" :icon="SwitchButton" :disabled="tableLoading" @click="cancelShares">撤销所选共享</el-button>
                </template>
                <el-table-column type="selection" width="55">
                </el-table-column>
                <el-table-column label="共享资料" prop="fileName" sortable="custom" show-overflow-tooltip min-width="280">
                    <template #default="scope">
                        <div class="share-name-content">
                            <el-icon :size="20" aria-hidden="true"><Share /></el-icon>
                            <span>{{ scope.row.fileName }}</span>
                        </div>
                    </template>
                </el-table-column>
                <el-table-column prop="createTime" :formatter="formatTimeColumn" sortable="custom" align="center" label="共享时间" min-width="175">
                </el-table-column>
                <el-table-column prop="shareStatus" sortable="custom" label="有效期限" min-width="175" align="center">
                    <template #default="{ row }">
                        <StatusBadge v-if="row.shareStatus === 1" type="warning">{{ shareValidity(row) }}</StatusBadge>
                        <span v-else>{{ shareValidity(row) }}</span>
                    </template>
                </el-table-column>
                <el-table-column label="操作" width="160"><template #default="{ row }"><el-button link type="primary" @click="ToViewStrategy(row.shareId)">查看策略</el-button><el-button link type="danger" @click="cancelShare(row)">撤销</el-button></template></el-table-column>
            </CollectionTable>
        </div>

        <el-dialog title="查看访问策略" v-model="showTree" width="min(820px, 94vw)" append-to-body center>
            <DialogLoad v-if="treeLoading || treeError" :error="treeError" @retry="retry" />
            <AccessPolicyPreview v-else-if="tree" :nodes="tree.pointsInfo" :links="tree.linksInfo" :visible="showTree" />
        </el-dialog>
    </div>
</template>

<script setup>
import StatusBadge from '@/components/status-badge/index.vue'
import { Search, Power as SwitchButton, RefreshCw as Refresh, Share2 as Share } from '@lucide/vue'
import CollectionTable from '@/components/collection-table/index.vue'
import { formatTimeColumn, shareValidity } from '@/utils/workspace'
import FriendlyState from '@/components/friendly-state/index.vue'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'

import shareService from '@/api/share'
import { computed, onMounted, ref } from 'vue'
import { useFileStore } from '@/stores/file'
import { ElMessage, ElMessageBox } from 'element-plus'
import DialogLoad from '@/components/dialog-load/index.vue'
import { useDialogLoad } from '@/components/dialog-load/useDialogLoad'
import AccessPolicyPreview from '@/components/view-strategy/index.vue'

const fileStore = useFileStore()

const tableData = ref([])
const filter = ref('')
const filteredData = computed(() => tableData.value.filter(row => (row.fileName || '').toLowerCase().includes(filter.value.trim().toLowerCase())))
const multipleSelection = ref([])
const tableLoading = ref(true)
const loadError = ref('')

const loadTableData = () => {
    tableLoading.value = true
    loadError.value = ''
    multipleSelection.value = []
    const failed = error => {
        tableLoading.value = false
        tableData.value = []
        loadError.value = error?.message || '共享记录暂时未能加载，请检查网络后重试。'
    }
    shareService.getShares(res => {
        if (!Array.isArray(res?.data)) return failed()
        tableLoading.value = false
        tableData.value = res.data
    }, failed)
}

onMounted(() => {
    fileStore.setSearchFlag(false)
    loadTableData()
})

const doCancelShares = (shareIds) => {
    ElMessageBox.confirm('分享取消后将不可恢复，您确定这样做吗？', '取消分享', {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        type: 'warning'
    }).then(() => {
        shareService.cancelShare({
            shareIds: shareIds
        }, () => {
            ElMessage.success('取消分享成功')
            loadTableData()
        }, res => {
            ElMessage.error(res.message)
        })
    }, () => {})
}

const cancelShares = () => doCancelShares(multipleSelection.value.map(row => row.shareId).join('__,__'))

const cancelShare = (row) => {
    doCancelShares(row.shareId)
}

const handleSelectionChange = (newMultipleSelection) => {
    multipleSelection.value = newMultipleSelection
}

const { visible: showTree, data: tree, loading: treeLoading, loadError: treeError, open: ToViewStrategy, retry } =
    useDialogLoad(shareId => new Promise((resolve, reject) => {
        shareService.getTreemap({ shareId }, res => res ? resolve(res.data) : reject(), reject)
    }))

</script>
