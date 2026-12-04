<template>
  <div>
    <collection-toolbar :class="{ 'incoming-unselected': !fileStore.multipleSelection.length }"><download-share-button size="default" round-flag/><template #tools><span class="collection-count">共 {{ tableLoading || loadError ? '—' : tableData.length }} 项共享</span><el-input v-model="filter" clearable placeholder="搜索收到的资料…" aria-label="搜索收到的资料" style="width:220px"><template #prefix><el-icon><SearchIcon/></el-icon></template></el-input><el-button v-if="!loadError" @click="loadTableData" :loading="tableLoading" icon="Refresh" aria-label="刷新接收共享" circle/></template></collection-toolbar>
    <FriendlyState v-if="!filteredData.length || loadError" :variant="tableLoading ? 'loading' : loadError ? 'error' : filter.trim() ? 'search' : 'incoming'" :description="!tableLoading && loadError ? loadError : ''" :action-label="tableLoading ? '' : loadError ? '重新加载' : filter.trim() ? '清空搜索' : ''" @action="loadError ? loadTableData() : filter = ''" />
    <el-table v-else ref="shareTable" v-loading="tableLoading" :data="filteredData" :max-height="560" @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="45" />
      <el-table-column label="会诊资料" prop="fileName" min-width="240" show-overflow-tooltip><template #default="{ row }"><span class="incoming-file"><el-icon><Document /></el-icon>{{ row.fileName }}</span></template></el-table-column>
      <el-table-column label="共享发起人" prop="createUser" min-width="130" />
      <el-table-column label="共享时间" prop="createTime" min-width="170" sortable />
      <el-table-column label="有效期限" min-width="160"><template #default="{ row }"><span class="share-status" :class="{ expired: row.shareStatus === 1 }">{{ formatStatus(row) }}</span></template></el-table-column>
      <el-table-column label="操作" width="160"><template #default="{ row }"><download-share-button size="small" circle-flag :item="row" /><CipherPreview :item="row"/></template></el-table-column>
    </el-table>
    <div class="panel-footer"><el-icon><Lock /></el-icon>接收列表不展示访问策略；请在桌面端使用个人属性密钥解密下载。</div>
  </div>
</template>
<script setup>
import CipherPreview from '@/components/cipher-preview/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import { Search as SearchIcon } from '@element-plus/icons-vue'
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
const formatStatus = row => row.shareStatus === 1 ? '包含已删除文件' : row.shareDayType === 0 ? '长期有效' : (row.shareEndTime || '—') + ' 到期'
onMounted(() => { fileStore.setSearchFlag(false); loadTableData() })
onUnmounted(() => fileStore.setMultipleSelection([]))
</script>
<style scoped>
.incoming-unselected :deep(.collection-actions) { display: none; }
.incoming-toolbar { display:flex; align-items:center; flex-wrap:wrap; gap:12px; padding:17px 0; }.incoming-toolbar .el-input { width:220px; margin-left:auto; font-size:11px; }.incoming-count { color:#636b60; font-size:10px; }.incoming-file { display:flex; align-items:center; gap:12px; }.incoming-file>.el-icon { font-size:20px; color:#587160; }.share-status { font-size:10px; color:#5b6d54; }.share-status.expired { color:#85654a; }@media(max-width:680px){.incoming-toolbar .el-input{width:100%;order:3}}
</style>
