<template>
    <div>
        <collection-toolbar><file-button-group :button-array="buttonArray"/><template #tools><search/></template></collection-toolbar>
        <file-categories/>

        <file-table/>
    </div>
</template>

<script setup>
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import FileCategories from '@/components/file-categories/index.vue'

import FileButtonGroup from '@/components/file-button-group/index.vue'
import Search from '@/components/search/index.vue'
import FileTable from '@/components/file-table/index.vue'
import {onMounted, ref} from 'vue'
import {useFileStore} from '@/stores/file'

const fileStore = useFileStore()

const buttonArray = ref(['upload', 'download', 'delete', 'rename', 'share', 'copy', 'transfer'])

onMounted(() => {
    fileStore.setSearchFlag(false)
    fileStore.setParentId('-1')
    fileStore.setFileTypes('3__,__4__,__5__,__6__,__10__,__11')
    fileStore.loadFileList()
})

</script>

<style scoped>

.button-search-content {
    display: flex;
    width: 100%;
}

</style>