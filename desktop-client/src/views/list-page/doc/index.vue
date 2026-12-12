<template>
    <div>
        <collection-toolbar><file-button-group /><template #tools><search/></template></collection-toolbar>

        <file-table/>
    </div>
</template>

<script setup>
import CollectionToolbar from '@/components/collection-toolbar/index.vue'

import FileButtonGroup from '@/components/file-button-group/index.vue'
import Search from '@/components/search/index.vue'
import FileTable from '@/components/file-table/index.vue'
import {onMounted} from 'vue'
import {useFileStore} from '@/stores/file'

const fileStore = useFileStore()

onMounted(() => {
    fileStore.setSearchFlag(false)
    fileStore.setParentId('-1')
    fileStore.setFileTypes('3__,__4__,__5__,__6__,__10__,__11')
    fileStore.loadFileList()
})

</script>
