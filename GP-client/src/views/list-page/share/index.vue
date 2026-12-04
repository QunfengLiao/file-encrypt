<template>
    <div>
        <collection-toolbar><el-button v-if="multipleSelection.length" type="danger" plain :disabled="tableLoading" @click="cancelShares">撤销所选共享<el-icon class="el-icon--right"><SwitchButton/></el-icon></el-button><template #tools><span class="collection-count">共 {{ tableLoading || loadError ? '—' : tableData.length }} 项共享</span><el-button v-if="!loadError" @click="loadTableData" :loading="tableLoading" icon="Refresh" aria-label="刷新发起共享" circle/></template></collection-toolbar>
        <div class="share-list-content">
            <FriendlyState v-if="!tableData.length || loadError" :variant="tableLoading ? 'loading' : loadError ? 'error' : 'outgoing'" :description="!tableLoading && loadError ? loadError : ''" :action-label="tableLoading ? '' : loadError ? '重新加载' : '去选择资料'" @action="loadError ? loadTableData() : $router.push({ name: 'Files' })" />
            <el-table v-else ref="shareTable" v-loading="tableLoading" :data="tableData" :max-height="560"
                tooltip-effect="dark" style="width: 100%" @selection-change="handleSelectionChange"
                :default-sort="{ prop: 'createTime', order: 'descending' }">
                <el-table-column type="selection" width="55">
                </el-table-column>
                <el-table-column label="共享资料" prop="fileName" sortable show-overflow-tooltip min-width="280">
                    <template #default="scope">
                        <div class="share-name-content">
                            <i class="fa fa-share-alt" style="margin-right: 15px; font-size: 20px; cursor: pointer;" />
                            <span style="cursor:pointer;">{{ scope.row.fileName }}</span>
                        </div>
                    </template>
                </el-table-column>
                <!-- <el-table-column prop="shareUrl" sortable align="center" label="分享链接" min-width="130">
                    <template #default="scope">
                        <el-link type="primary" :href="scope.row.shareUrl" target="_blank">
                            {{ scope.row.shareUrl.substring(0, 30) + '...' }}
                        </el-link>
                    </template>
                </el-table-column> -->
                <el-table-column prop="createTime" sortable align="center" label="共享时间" min-width="175">
                </el-table-column>
                <el-table-column prop="shareStatus" sortable label="有效期限" min-width="175" align="center"
                    :formatter="formatShareStatus">
                </el-table-column>
                <el-table-column label="操作" width="220"><template #default="{ row }"><el-button link type="primary" @click="ToViewStrategy(row.shareId)">查看策略</el-button><CipherPreview :item="row"/><el-button link type="danger" @click="cancelShare(row)">撤销</el-button></template></el-table-column>
            </el-table>
        </div>

        <el-dialog title="查看访问策略" v-model="viewStrategyDialogVisible" width="820px" center>
            <AccessPolicyPreview :nodes="nodes" :links="links" :visible="viewStrategyDialogVisible" />
        </el-dialog>
    </div>
</template>

<script setup>
import CipherPreview from '@/components/cipher-preview/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'

import shareService from '@/api/share'
import { onMounted, ref } from 'vue'
import { useFileStore } from '@/stores/file'
import { ElMessage, ElMessageBox } from 'element-plus'
import useClipboard from 'vue-clipboard3'
import AccessPolicyPreview from '@/components/view-strategy/index.vue'

const { toClipboard } = useClipboard()

const fileStore = useFileStore()

const tableData = ref([])
const tableHeight = ref(window.innerHeight - 200)
const multipleSelection = ref([])
const tableLoading = ref(true)
const loadError = ref('')
const viewStrategyDialogVisible = ref(false)
const nodes = ref([])
const links = ref([])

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

const cancelShares = () => {
    if (multipleSelection.value && multipleSelection.value.length > 0) {
        let shareIdArr = new Array()
        multipleSelection.value.forEach(item => {
            shareIdArr.push(item.shareId)
        })
        doCancelShares(shareIdArr.join('__,__'))
        return
    }
    ElMessage.error('请选择要取消的分享')
}


const cancelShare = (row) => {
    doCancelShares(row.shareId)
}

const handleSelectionChange = (newMultipleSelection) => {
    multipleSelection.value = newMultipleSelection
}

const formatShareStatus = (row, column, cellValue, index) => {
    if (row.shareStatus === 1) {
        return '有分享文件被删除'
    } else if (row.shareDayType === 0) {
        return '永久有效'
    } else {
        return row.shareEndTime + '到期'
    }
}

const getTreemap = async (shareId) => {
    return new Promise((resolve, reject) => {
        shareService.getTreemap({
            shareId: shareId
        }, res => {
            nodes.value = res.data.pointsInfo
            links.value = res.data.linksInfo

            resolve(true) 
        }, res => {
            ElMessage.error(res)
            resolve(false) 
        })
    })
}


const ToViewStrategy = async (shareId) => {
    let successGetTreemap = await getTreemap(shareId)

    if (successGetTreemap) {
        viewStrategyDialogVisible.value = true
    }
}


</script>

<style scoped>.share-list-content{width:100%;margin-top:0!important}</style>
