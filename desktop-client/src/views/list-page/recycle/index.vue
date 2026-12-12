<template>
    <div>
        <collection-toolbar v-if="tableData.length && !loadError" class="recycle-toolbar">
            <el-button type="success" @click="restoreRecycle" :disabled="tableLoading || !multipleSelection.length">
                还原所选<el-icon class="el-icon--right"><RefreshLeft/></el-icon>
            </el-button>
            <el-button type="danger" @click="cleanRecycle" :disabled="tableLoading || !tableData.length">
                清空回收站<el-icon class="el-icon--right"><Delete/></el-icon>
            </el-button>
        </collection-toolbar>
        <div class="recycle-file-list-content">
            <FriendlyState v-if="!tableData.length || loadError" :variant="tableLoading ? 'loading' : loadError ? 'error' : 'recycle'" :description="!tableLoading && loadError ? loadError : ''" :action-label="tableLoading ? '' : loadError ? '重新加载' : '返回资料库'" @action="loadError ? loadTableData() : $router.push({ name: 'Files' })" />
            <el-table
                v-else
                ref="recycleTable"
                v-loading="tableLoading"
                :data="tableData"
                :max-height="560"
                tooltip-effect="dark"
                style="width: 100%"
                @selection-change="handleSelectionChange"
                row-key="fileId"
            >
                <el-table-column
                    type="selection"
                    width="55">
                </el-table-column>
                <el-table-column
                    label="文件名"
                    prop="filename"
                    sortable
                    show-overflow-tooltip
                    min-width="280">
                    <template #default="scope">
                        <div class="file-name-content" :title="scope.row.filename">
                            <i :class="panUtil.getFileFontElement(scope.row.fileType)" aria-hidden="true"/>
                            <span>{{ scope.row.filename }}</span>
                        </div>
                    </template>
                </el-table-column>
                <el-table-column
                    prop="fileSizeDesc"
                    sortable
                    label="大小"
                    min-width="120"
                    align="center">
                </el-table-column>
                <el-table-column
                    prop="updateTime" :formatter="formatTimeColumn"
                    sortable
                    align="center"
                    label="删除日期"
                    min-width="175">
                </el-table-column>
                <el-table-column label="操作" width="154" align="center">
                    <template #default="{ row }">
                        <el-button link type="primary" @click="restoreOneRecycleFile(row)">还原</el-button>
                        <el-button link type="danger" @click="deleteOneRecycleFile(row)">彻底删除</el-button>
                    </template>
                </el-table-column>
            </el-table>
        </div>
    </div>
</template>

<script setup>
import { formatTimeColumn } from '@/utils/workspace'

import recycleService from '@/api/recycle'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import panUtil from '@/utils/common'
import {onMounted, ref} from 'vue'
import {useFileStore} from '@/stores/file'
import {ElMessage, ElMessageBox} from 'element-plus'

const fileStore = useFileStore()

const tableData = ref([])
const tableHeight = ref(window.innerHeight - 200)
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
        loadError.value = error?.message || '回收站暂时未能加载，请检查网络后重试。'
    }
    recycleService.recycles(res => {
        if (!Array.isArray(res?.data)) return failed()
        tableLoading.value = false
        tableData.value = res.data
    }, failed)
}

onMounted(() => {
    fileStore.setSearchFlag(false)
    loadTableData()
})

const doDeleteRecycle = (fileIds) => {
    ElMessageBox.confirm('文件删除后将不可恢复，您确定这样做吗？', '删除文件', {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
    }).then(() => {
        recycleService.deleteRecycle({
            fileIds: fileIds
        }, res => {
            ElMessage.success('删除成功')
            loadTableData()
        }, res => {
            ElMessage.error(res.message)
        })
    }, () => {})
}

const cleanRecycle = () => {
    if (tableData.value && tableData.value.length > 0) {
        let fileIdArr = new Array()
        tableData.value.forEach(item => {
            fileIdArr.push(item.fileId)
        })
        doDeleteRecycle(fileIdArr.join('__,__'))
    }
}

const handleSelectionChange = (newMultipleSelection) => {
    multipleSelection.value = newMultipleSelection
}

const doRestoreRecycle = (fileIds) => {
    recycleService.restoreRecycle({
        fileIds: fileIds
    }, res => {
        ElMessage.success('文件还原成功')
        tableData.value = res.data
    }, res => {
        ElMessage.error(res.message)
    })
}

const restoreRecycle = () => {
    if (multipleSelection.value && multipleSelection.value.length > 0) {
        let fileIdArr = new Array()
        multipleSelection.value.forEach(item => {
            fileIdArr.push(item.fileId)
        })
        doRestoreRecycle(fileIdArr.join('__,__'))
        return
    }
    ElMessage.error('请选择要还原的文件')
}

const restoreOneRecycleFile = (row) => {
    doRestoreRecycle(row.fileId)
}

const deleteOneRecycleFile = (row) => {
    doDeleteRecycle(row.fileId)
}

</script>

<style scoped>

.recycle-toolbar :deep(.collection-actions) {
    flex-wrap: wrap;
    justify-content: space-between;
}

.recycle-file-list-content {
    width: 100%;
    height: 100%;
    margin-top: 20px;
}

</style>
