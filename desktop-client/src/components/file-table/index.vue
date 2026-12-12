<template>
    <div class="pan-main-file-list-content">
        <FriendlyState v-if="!fileList.length || loadError" :variant="emptyVariant" :description="loadError"
            :action-label="tableLoading ? '' : loadError ? '重新加载' : searchFlag ? '清空搜索' : ''" @action="handleEmptyAction" />
        <CollectionTable v-else :loading="tableLoading" :data="fileList" row-key="fileId" label="资料分页"
            :filter-key="`${fileStore.parentId}/${fileStore.fileTypes}/${fileStore.searchKey}`"
            tooltip-effect="dark" style="width: 100%" @selection-change="handleSelectionChange">
            <template #selection>
                <SelectionActions />
            </template>
            <el-table-column type="selection" width="46">
            </el-table-column>
            <el-table-column label="文件名" prop="filename" sortable="custom" show-overflow-tooltip min-width="206">
                <template #default="scope">
                    <div class="file-name-content" :title="scope.row.filename">
                        <button v-if="openByFileType[scope.row.fileType]" type="button" class="file-name-button"
                            @click="openByFileType[scope.row.fileType](scope.row)">
                            <FileTypeIcon :file-type="scope.row.fileType" />
                            <span>{{ scope.row.filename }}</span>
                        </button>
                        <template v-else>
                            <FileTypeIcon :file-type="scope.row.fileType" />
                            <span>{{ scope.row.filename }}</span>
                        </template>
                    </div>
                </template>
            </el-table-column>
            <el-table-column v-if="searchFlag" prop="parentFilename" label="位置" min-width="94" align="center">
                <template #default="scope">
                    <el-link @click="goInFolder(scope.row.parentId)" type="primary">{{ scope.row.parentFilename }}
                    </el-link>
                </template>
            </el-table-column>
            <el-table-column prop="fileSizeDesc" sortable="custom" :sort-method="compareFileSizes" label="大小" min-width="120" align="center">
            </el-table-column>
            <el-table-column prop="updateTime" :formatter="formatTimeColumn" sortable="custom" align="center" label="修改日期" min-width="169">
            </el-table-column>
            <el-table-column label="操作" width="210" align="center">
                <template #default="scope">
                    <div class="file-row-actions" role="group" :aria-label="scope.row.filename">
                        <download-button size="small" circle-flag :item="scope.row" />
                        <rename-button size="small" circle-flag :item="scope.row" />
                        <delete-button size="small" circle-flag :item="scope.row" />
                        <share-button size="small" circle-flag :item="scope.row" />
                        <copy-button size="small" circle-flag :item="scope.row" />
                        <transfer-button size="small" circle-flag :item="scope.row" />
                    </div>
                </template>
            </el-table-column>
        </CollectionTable>
    </div>
</template>

<script setup>
import SelectionActions from './SelectionActions.vue'
import FileTypeIcon from '@/components/file-type-icon/index.vue'
import CollectionTable from '@/components/collection-table/index.vue'
import { compareFileSizes, formatTimeColumn } from '@/utils/workspace'

import DownloadButton from '@/components/buttons/download-button/index.vue'
import DeleteButton from '@/components/buttons/delete-button/index.vue'
import RenameButton from '@/components/buttons/rename-button/index.vue'
import CopyButton from '@/components/buttons/copy-button/index.vue'
import TransferButton from '@/components/buttons/transfer-button/index.vue'
import ShareButton from '@/components/buttons/share-button/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import fileService from '@/api/file'
import panUtil from '@/utils/common'
import { computed, onMounted } from 'vue'
import { useFileStore } from '@/stores/file'
import { useBreadcrumbStore } from '@/stores/breadcrumb'
import { storeToRefs } from 'pinia'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import ImageViewer from '@luohc92/vue3-image-viewer'
import '@luohc92/vue3-image-viewer/dist/style.css'

const router = useRouter()
const route = useRoute()

const fileStore = useFileStore()
const breadcrumbStore = useBreadcrumbStore()

const { fileList, tableLoading, searchFlag, loadError } = storeToRefs(fileStore)
const inFolder = computed(() => fileStore.parentId !== '-1' && fileStore.parentId !== fileStore.defaultParentId)
const categoryScenes = { Docs: 'documents', Imgs: 'images', Videos: 'video', Musics: 'audio' }
const emptyVariant = computed(() => tableLoading.value ? 'loading' : loadError.value ? 'error' : searchFlag.value ? 'search' : inFolder.value ? 'folder' : categoryScenes[route.name] || 'files')
const handleEmptyAction = () => {
    if (loadError.value) return fileStore.loadFileList()
    if (searchFlag.value) {
        fileStore.setSearchFlag(false)
        fileStore.refreshParentId()
        fileStore.setFileTypes('-1')
        breadcrumbStore.reset([{ id: fileStore.defaultParentId, name: '会诊资料库' }])
        return fileStore.loadFileList()
    }
}

const handleSelectionChange = (multipleSelection) => {
    fileStore.setMultipleSelection(multipleSelection)
}

const goInFolder = (fileId) => {
    fileService.getBreadcrumbs({
        fileId: fileId
    }, res => {
        fileStore.setSearchFlag(false)
        breadcrumbStore.clear()
        breadcrumbStore.reset(res.data)
        fileStore.setParentId(fileId)
        fileStore.loadFileList()
    }, res => {
        ElMessage.error(res.message)
    })
}

const openNewPage = (path, name, params, query) => {
    const { href } = router.resolve({
        path: path,
        name: name,
        params: params,
        query: query
    })
    window.open(href, '_blank')
}

const showOffice = (row) => {
    openNewPage('/preview/office', 'PreviewOffice', {
        fileId: panUtil.handleId(row.fileId)
    })
}

const showIframe = (row) => {
    openNewPage('/preview/iframe', 'PreviewIframe', {
        fileId: panUtil.handleId(row.fileId)
    })
}

const showImg = (row) => {
    let imgs = new Array()
    let imgIndex = 0
    for (let i = 0, iLength = fileList.value.length; i < iLength; ++i) {
        if (fileList.value[i].fileType === 7) {
            imgs.push(panUtil.getPreviewUrl(fileList.value[i].fileId))
            if (fileList.value[i].fileId === row.fileId) {
                imgIndex = imgs.length - 1
            }
        }
    }

    ImageViewer({
        images: imgs,
        curIndex: imgIndex,
        zIndex: 2000,
        showDownload: false,
        showThumbnail: true,
        handlePosition: "bottom",
        maskBgColor: "rgba(0,0,0,0.7)",
        onClose: () => {

        },
    })
}

const showMusic = (row) => {
    openNewPage('/preview/music', 'PreviewMusic', {
        fileId: panUtil.handleId(row.fileId),
        parentId: panUtil.handleId(row.parentId)
    })
}

const showVideo = (row) => {
    openNewPage('/preview/video', 'PreviewVideo', {
        fileId: panUtil.handleId(row.fileId),
        parentId: panUtil.handleId(row.parentId)
    })
}

const showCode = (row) => {
    openNewPage('/preview/code', 'PreviewCode', {
        fileId: panUtil.handleId(row.fileId),
    }, {
        filename: row.filename
    })
}

const openByFileType = {
    0: row => goInFolder(row.fileId),
    3: showOffice,
    4: showOffice,
    5: showIframe,
    6: showIframe,
    7: showImg,
    8: showMusic,
    9: showVideo,
    10: showOffice,
    11: showCode
}

onMounted(() => {
    fileStore.setMultipleSelection(new Array())
})

</script>

<style>
.file-row-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
}

.file-row-actions > div[class] {
    margin: 0;
}

.file-name-button:hover { color: var(--green); }
.file-name-button {
    gap: 11px;
    display: flex;
    align-items: center;
    max-width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    font: inherit;
    color: inherit;
    cursor: pointer;
}
</style>
