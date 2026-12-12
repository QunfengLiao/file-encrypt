<template>
  <div>
    <collection-toolbar>
      <template #tools>
        <el-input v-model="filter" clearable placeholder="搜索收到的资料…" aria-label="搜索收到的资料" :prefix-icon="SearchIcon" />
        <el-button v-if="!loadError" @click="loadTableData" :loading="tableLoading" :icon="Refresh" aria-label="刷新接收共享" circle />
      </template>
    </collection-toolbar>
    <FriendlyState v-if="!filteredData.length || loadError" :variant="tableLoading ? 'loading' : loadError ? 'error' : filter.trim() ? 'search' : 'incoming'" :description="!tableLoading && loadError ? loadError : ''" :action-label="tableLoading ? '' : loadError ? '重新加载' : filter.trim() ? '清空搜索' : ''" @action="loadError ? loadTableData() : filter = ''" />
    <CollectionTable v-else :loading="tableLoading" :data="filteredData" :filter-key="filter" label="接收的文件共享分页" @selection-change="handleSelectionChange">
      <template #selection><download-share-button size="default" round-flag /></template>
      <el-table-column type="selection" width="45" />
      <el-table-column label="会诊资料" prop="fileName" min-width="240" show-overflow-tooltip><template #default="{ row }"><span class="share-name-content"><el-icon><Document /></el-icon>{{ row.fileName }}</span></template></el-table-column>
      <el-table-column label="共享发起人" prop="createUser" min-width="130" />
      <el-table-column label="共享时间" prop="createTime" :formatter="formatTimeColumn" min-width="170" sortable="custom" />
      <el-table-column label="有效期限" min-width="160"><template #default="{ row }"><StatusBadge v-if="row.shareStatus === 1" type="warning">{{ shareValidity(row) }}</StatusBadge><span v-else>{{ shareValidity(row) }}</span></template></el-table-column>
      <el-table-column label="操作" width="100"><template #default="{ row }"><download-share-button size="default" circle-flag :item="row" /></template></el-table-column>
    </CollectionTable>
  </div>
</template>
<script setup>
import { Search as SearchIcon, RefreshCw as Refresh, FileText as Document } from '@lucide/vue'
import StatusBadge from '@/components/status-badge/index.vue'
import CollectionTable from '@/components/collection-table/index.vue'
import { formatTimeColumn, shareValidity } from '@/utils/workspace'
import FriendlyState from '@/components/friendly-state/index.vue'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useFileStore } from '@/stores/file'
import shareService from '@/api/share'
import DownloadShareButton from '@/components/buttons/download-share-button/index.vue'
const fileStore = useFileStore()
const tableData = ref([]), tableLoading = ref(true), filter = ref(''), loadError = ref('')
const filteredData = computed(() => tableData.value.filter(row => (row.fileName || '').toLowerCase().includes(filter.value.trim().toLowerCase())))
const loadTableData = () => {
  if (tableLoading.value && requested) return
  requested = true
  tableLoading.value = true
  loadError.value = ''
  fileStore.setMultipleSelection([])
  const failed = error => { tableLoading.value = false; tableData.value = []; loadError.value = error?.message || '共享资料暂时未能加载，请检查网络后重试。' }
  shareService.getShareToMe(res => {
    if (!Array.isArray(res?.data)) return failed()
    tableData.value = res.data; tableLoading.value = false
  }, failed)
}
let requested = false
const handleSelectionChange = rows => fileStore.setMultipleSelection(rows)
onMounted(() => { fileStore.setSearchFlag(false); loadTableData() })
onUnmounted(() => fileStore.setMultipleSelection([]))
</script>
