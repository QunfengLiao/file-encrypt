<template>
    <div class="pan-main-file-list-content">
        <FriendlyState v-if="!fileList.length || loadError" :variant="emptyVariant" :description="emptyDescription"
            :class="{ 'library-empty': !tableLoading && !loadError && !searchFlag }"
            :action-label="tableLoading ? '' : loadError ? '重新加载' : searchFlag ? '清空搜索' : ''" @action="handleEmptyAction" />
        <el-table v-else v-loading="tableLoading" ref="fileTableRef" :data="fileList" row-key="fileId" :max-height="560"
            empty-text="暂无会诊资料，点击「上传资料」添加文件" tooltip-effect="dark" style="width: 100%" @selection-change="handleSelectionChange">
            <el-table-column type="selection" width="55">
            </el-table-column>
            <el-table-column label="文件名" prop="filename" sortable show-overflow-tooltip min-width="280">
                <template #default="scope">
                    <div class="file-name-content" :title="scope.row.filename">
                        <button v-if="openByFileType[scope.row.fileType]" type="button" class="file-name-button"
                            @click="openByFileType[scope.row.fileType](scope.row)">
                            <i :class="getFileFontElement(scope.row.fileType)" aria-hidden="true" />
                            <span>{{ scope.row.filename }}</span>
                        </button>
                        <template v-else>
                            <i :class="getFileFontElement(scope.row.fileType)" aria-hidden="true" />
                            <span>{{ scope.row.filename }}</span>
                        </template>
                    </div>
                </template>
            </el-table-column>
            <el-table-column v-if="searchFlag" prop="parentFilename" label="位置" min-width="120" align="center">
                <template #default="scope">
                    <el-link @click="goInFolder(scope.row.parentId)" type="primary">{{ scope.row.parentFilename }}
                    </el-link>
                </template>
            </el-table-column>
            <el-table-column prop="fileSizeDesc" sortable label="大小" min-width="120" align="center">
            </el-table-column>
            <el-table-column prop="updateTime" sortable align="center" label="修改日期" min-width="175">
            </el-table-column>
            <el-table-column label="操作" width="224" align="center">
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
        </el-table>
    </div>
</template>

<script setup>

import DownloadButton from '@/components/buttons/download-button/index.vue'
import DeleteButton from '@/components/buttons/delete-button/index.vue'
import RenameButton from '@/components/buttons/rename-button/index.vue'
import CopyButton from '@/components/buttons/copy-button/index.vue'
import TransferButton from '@/components/buttons/transfer-button/index.vue'
import ShareButton from '@/components/buttons/share-button/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import fileService from '@/api/file'
import panUtil from '@/utils/common'
import { computed, onMounted, ref } from 'vue'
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
const emptyDescription = computed(() => {
    if (tableLoading.value) return ''
    if (loadError.value) return loadError.value
    if (searchFlag.value) return `没有找到与「${fileStore.searchKey}」匹配的资料。试试更短的关键词，或清空搜索看看。`
    return ''
})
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

const tableHeight = ref(window.innerHeight - 200)

const handleSelectionChange = (multipleSelection) => {
    console.log(multipleSelection)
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

const getFileFontElement = (type) => {
    return panUtil.getFileFontElement(type)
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
.pan-main-file-list-content {
    width: 100%;
    height: 100%;
    margin-top: 20px;
    container-type: inline-size;
}

.pan-main-file-list-content .library-empty {
    margin: 6px auto 18px;
    min-height: 270px;
    padding: 26px 20px;
    border-block-start: 1px solid #e4ebe6;
}

@media (max-width: 680px) {
    .pan-main-file-list-content .library-empty { border-block-start: 0; }
}

@container (min-width: 600px) {
    .pan-main-file-list-content .library-empty {
        display: grid;
        grid-template-columns: minmax(180px, 245px) minmax(0, 295px);
        grid-template-areas: "art copy" "art hint";
        align-content: center;
        justify-content: center;
        column-gap: clamp(14px, 4cqw, 52px);
        text-align: left;
    }
    .library-empty .friendly-state__art { grid-area: art; width: 100%; margin: 0; }
    .library-empty .friendly-state__copy { grid-area: copy; align-self: end; }
    .library-empty .friendly-state__whisper { grid-area: hint; align-self: start; margin-top: 12px; }
}

.file-row-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
}

.file-row-actions > div {
    margin: 0;
}

.file-name-button {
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
