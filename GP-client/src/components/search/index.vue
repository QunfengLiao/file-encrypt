<template>
  <div class="pan-main-search-content"><el-input v-model="searchKey" class="pan-main-search" placeholder="搜索会诊资料…" aria-label="搜索会诊资料" @keyup.enter="doSearch" @clear="clearSearch" clearable><template #prefix><el-icon><SearchIcon /></el-icon></template><template #suffix><button type="button" class="search-submit" aria-label="执行搜索" @click="doSearch"><el-icon><Right /></el-icon></button></template></el-input></div>
</template>
<script setup>
import { Search as SearchIcon } from '@element-plus/icons-vue'
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useFileStore } from '@/stores/file'
import { useBreadcrumbStore } from '@/stores/breadcrumb'
const fileStore = useFileStore(), breadcrumbStore = useBreadcrumbStore(), router = useRouter()
const searchKey = ref(fileStore.searchKey)
watch(() => fileStore.searchKey, value => { searchKey.value = value })
const clearSearch = async () => {
  fileStore.setSearchFlag(false)
  fileStore.refreshParentId()
  fileStore.setFileTypes('-1')
  breadcrumbStore.reset([{ id: fileStore.defaultParentId, name: '会诊资料库' }])
  await router.push({ name: 'Files' })
  fileStore.loadFileList()
}
const doSearch = async () => {
  if (!searchKey.value.trim()) return clearSearch()
  fileStore.setSearchFlag(true)
  fileStore.setSearchKey(searchKey.value.trim())
  fileStore.setFileTypes('-1')
  fileStore.setMultipleSelection([])
  breadcrumbStore.reset([{ id: fileStore.defaultParentId, name: '会诊资料库' }, { id: '-1', name: '搜索：' + searchKey.value.trim() }])
  await router.push({ name: 'Files' })
  fileStore.loadFileList()
}
</script>
<style scoped>.search-submit { background: none; border: 0; color: #90a68e; display: flex; padding: 2px; }.pan-main-search { font-size: 11px; }</style>
