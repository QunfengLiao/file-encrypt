<template>
    <div class="download-button-content">
        <el-button v-if="roundFlag" type="primary" :size="size" round @click="downloadFile" :loading="loading" :disabled="!item && !multipleSelection.length">
            解密下载所选资料
            <el-icon class="el-icon--right">
                <Download />
            </el-icon>
        </el-button>
        <el-button v-if="circleFlag" :aria-label="item?.fileName ? `解密下载 ${item.fileName}` : '解密下载'" title="解密下载" icon="Download" type="info" :size="size" circle @click="downloadFile"
            :loading="loading"></el-button>
        <el-dialog v-model="waitVisible" title="解密下载" width="520px" append-to-body :close-on-click-modal="false">
            <FriendlyState v-if="waitVisible && loading" variant="loading" title="正在下载并解密资料" description="下载完成后会在本地解密，完成时会提示保存位置。你也可以收起窗口，稍后查看结果。" compact />
        </el-dialog>
    </div>
</template>

<script setup>
const props = defineProps({
    roundFlag: Boolean,
    circleFlag: Boolean,
    size: String,
    item: Object
})

import { ref, watch } from 'vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import { ElMessage } from 'element-plus'
import { useFileStore } from '@/stores/file'
import { storeToRefs } from 'pinia'
import panUtil from '@/utils/common'
import { getToken } from '@/utils/cookie'
import cpabeService from '@/api/cpabe/index'
import { useUserStore } from '@/stores/user'
import { toCryptoTree } from '@/utils/cpabe/tree'

const fileStore = useFileStore()
const { multipleSelection } = storeToRefs(fileStore)
const loading = ref(false)
const waitVisible = ref(false)
watch(loading, value => { waitVisible.value = value })
const userStore = useUserStore()

const getStrategy =  async (shareId) => {
    return new Promise((resolve, reject) => {
        cpabeService.getStrategy(
            { shareId },
            res => resolve(res.data),
            res => {
                console.log(res.message);
                reject(res.message);
            }
        );
    });
}

const doDownload = async (item) => {
    let url = panUtil.getUrlPrefix() + '/share/file/download?fileId=' + panUtil.handleId(item.fileId) + '&shareId=' + panUtil.handleId(item.shareId) + '&authorization=' + getToken(),
        filename = item.fileName,
        ctUrl = panUtil.getUrlPrefix() + '/cpabe/getCipher?fileId=' + panUtil.handleId(item.fileId) + '&authorization=' + getToken()

    const strategy = await getStrategy(item.shareId)

    const username = userStore.username;
    const attributes = userStore.attributes;

    const ctFileName = await window.CPABEAPI.getCTFileName(username);

    const tree = toCryptoTree(strategy)
    await window.fileAPI.downloadFile(ctUrl, ctFileName)
    const downloadPath = await window.fileAPI.downloadFile(url, filename + '.encrypted');
    try {
        const outputPath = await window.fileAPI.getDownloadPath(filename)
        await panUtil.decryptFile(ctFileName, downloadPath, attributes.map(item => encodeURIComponent(item.attributeId)), username, tree, outputPath)
        ElMessage.success({ message: '解密成功，明文保存至：' + outputPath + '\n原始密文保留在：' + downloadPath, duration: 8000 })
    } catch (error) {
        throw new Error((error.message || String(error)) + '\n未生成可用明文，原始密文保留在：' + downloadPath)
    }
}

const downloadFile = async () => {
    if (!window.CPABEAPI || !window.fileAPI) {
        ElMessage.warning('解密下载需要本地密钥，请在医联桌面客户端完成此操作。')
        return
    }
    if (loading.value) return
    if (!props.item && (!multipleSelection.value || multipleSelection.value.length === 0)) {
        ElMessage.error('请选择要下载的文件')
        return
    }
    const items = props.item ? [props.item] : multipleSelection.value
    if (items.some(item => item.folderFlag === 1)) {
        ElMessage.error('文件夹暂不支持下载')
        return
    }
    loading.value = true
    try {
        // CT uses a per-user path, so batch downloads must finish sequentially.
        for (const item of items) await doDownload(item)
    } catch (error) {
        ElMessage.error({ message: error.message || String(error), duration: 10000, showClose: true })
    } finally {
        loading.value = false
    }
}

</script>

<style>
.download-button-content {
    display: inline-block;
    margin-right: 10px;
}
</style>
