<template>
    <div class="share-button-content">
        <el-button class="share-button" v-if="roundFlag" :size="size" round @click="shareFile">
            安全共享
            <el-icon class="el-icon--right">
                <Share />
            </el-icon>
        </el-button>
        <el-button class="share-button" v-if="circleFlag" aria-label="分享" title="分享" icon="Share" :size="size" circle @click="shareFile">
        </el-button>
        <el-dialog title="安全共享" v-model="shareDialogVisible" @closed="resetForm" width="820px" append-to-body class="policy-share-dialog" :close-on-click-modal="!loading" :close-on-press-escape="!loading" :show-close="!loading">
            <p class="policy-share-file">{{ shareTitle }}</p>
            <FriendlyState v-if="loading" variant="encrypt" :title="shareStage.title" :description="shareStage.description">
                <p v-if="shareFileCount" class="share-wait-count">{{ sharePhase === 'create' ? `正在汇总 ${shareFileCount} 份资料` : `正在处理第 ${shareFileIndex + 1} / ${shareFileCount} 份资料` }}</p>
                <ol class="share-wait-steps" aria-label="共享处理阶段"><li v-for="phase in sharePhases" :key="phase.key" :class="{ current: sharePhase === phase.key }" :aria-current="sharePhase === phase.key ? 'step' : undefined"><i aria-hidden="true"/>{{ phase.label }}</li></ol>
            </FriendlyState>
            <div v-else-if="step === 1" v-loading="attributesLoading" element-loading-text="正在加载属性…">
                <el-form label-position="top" :rules="shareFileRules" ref="shareFormRef" :model="shareFileForm" @submit.prevent>
                    <div class="policy-input-tabs" aria-label="策略输入方式"><button type="button" :class="{ active: strategyInputType === 'visual' }" @click="strategyInputType = 'visual'">条件构建</button><button type="button" :class="{ active: strategyInputType === 'text' }" @click="strategyInputType = 'text'">高级文本</button></div>
                    <el-form-item label="设置接收范围" prop="shareStrategy" :error="strategyError">
                        <policy-builder v-if="strategyInputType === 'visual'" v-model="policyModel" :attributes="allAttributes"/>
                        <div v-else class="policy-text-input"><el-input v-model="strategyText" :validate-event="false" @input="strategyError = ''" type="textarea" :rows="4" placeholder="例如：( 科室:心血管内科 and 职称:主任医师 )" aria-label="文本访问策略"/><p>支持中英文冒号、空格和括号，AND 优先于 OR；无需外层括号。属性名称和值须与字典一致。</p></div>
                    </el-form-item>
                    <div class="policy-form-bottom"><el-form-item label="共享有效期"><el-select v-model="shareFileForm.shareDayType" aria-label="共享有效期"><el-option label="永久有效" value="0"/><el-option label="7 天有效" value="1"/><el-option label="30 天有效" value="2"/></el-select></el-form-item><el-button @click="previewStrategy" :loading="viewStrategyLoading" :disabled="attributesLoading"><el-icon><Connection /></el-icon>预览访问树</el-button></div>
                </el-form>
            </div>
            <div v-else-if="step === 2" class="policy-preview"><p>请核对接收范围，再返回编辑或创建共享。</p><AccessPolicyPreview :nodes="nodes" :links="links" :visible="step === 2"/></div>
            <template #footer><span v-if="step === 1" class="dialog-footer"><el-button :disabled="loading" @click="shareDialogVisible = false">取消</el-button><el-button type="primary" @click="doShareFile" :loading="loading" :disabled="attributesLoading">加密并共享</el-button></span><el-button v-else-if="step === 2" type="primary" @click="returnShareFileForm">返回编辑</el-button></template>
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

import { reactive, ref, onMounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useFileStore } from '@/stores/file'
import { useUserStore } from '@/stores/user'
import { storeToRefs } from 'pinia'
import shareService from '@/api/share'
import panUtil from '@/utils/common'
import PolicyBuilder from '@/components/policy-builder/index.vue'
import AccessPolicyPreview from '@/components/view-strategy/index.vue'
import { createGroup, policyToDirectory, directoryToStrategy } from '@/utils/cpabe/policy'
import { parsePolicyText } from '@/utils/cpabe/text-policy'
import userService from '../../../api/user'
import { computed } from 'vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import '@/assets/quiet-states.css'
import { getToken } from '@/utils/cookie'
import { initUploader, setUploadCallbacks, addFiles } from "./update"
import { directoryToCryptoTree, toCryptoTree } from '@/utils/cpabe/tree'
import axios from 'axios';
import { Share } from '@element-plus/icons-vue'

const fileStore = useFileStore()
const userStore = useUserStore()
const { multipleSelection } = storeToRefs(fileStore)

const shareTitle = ref('')
const shareDialogVisible = ref(false)
const shareFormRef = ref(null)
const step = ref(1)
const allAttributes = ref([])
const attributesLoading = ref(false)
const viewStrategyLoading = ref(false)
const loading = ref(false)
const sharePhase = ref('prepare'), shareFileIndex = ref(0), shareFileCount = ref(0)
const sharePhases = [{ key: 'prepare', label: '准备' }, { key: 'encrypt', label: '加密' }, { key: 'upload', label: '上传' }, { key: 'create', label: '共享' }]
const shareStage = computed(() => ({
    prepare: { title: '正在准备这份协作', description: '读取资料与接收范围，为加密做好准备。请保持窗口开启。' },
    encrypt: { title: '正在为资料加上保护', description: '正在本地加密这份资料。稍等片刻，请保持窗口开启。' },
    upload: { title: '加密好的资料，正在出发', description: '正在上传本份资料的密文。完成后会继续创建共享，请保持窗口开启。' },
    create: { title: '就差最后一份连接', description: '正在提交共享信息，等待服务确认。请保持窗口开启。' },
}[sharePhase.value]))
const serializeObject = panUtil.serializeObject
const strategyInputType = ref('visual') // 默认使用可视化策略
const strategyText = ref('') // 策略文本输入

const policyModel = ref(createGroup())
const policyState = computed(() => {
    try { return { directory: policyToDirectory(policyModel.value, allAttributes.value), error: '' } }
    catch (error) { return { directory: [], error: error.message } }
})
const treeDirectory = computed(() => policyState.value.directory)
const strategyError = ref('')
watch([policyModel, strategyText, strategyInputType], () => { strategyError.value = ''; shareFormRef.value?.clearValidate('shareStrategy') }, { deep: true })
const currentStrategy = () => directoryToStrategy(strategyInputType.value === 'visual'
    ? policyToDirectory(policyModel.value, allAttributes.value)
    : parsePolicyText(strategyText.value, allAttributes.value))

// 定义 nodes 和 links
const nodes = ref([]);
const links = ref([]);
const treeData = ref({});

const shareFileForm = reactive({
    shareName: '',
    shareType: '0',
    shareDayType: '0',
    shareStrategy: '' // 添加此字段用于验证
})

const handleFilename = (filename) => {
    if (filename.length > 90) filename = filename.substring(0, 90) + '…'
    return filename
}

const shareFile = () => {
    if (!props.item && (!multipleSelection.value || multipleSelection.value.length === 0)) {
        ElMessage.error('请选择要分享的文件')
        return
    }
    if (props.item) {
        shareTitle.value = '共享资料（' + handleFilename(props.item.filename) + ')'
    } else {
        if (multipleSelection.value.length === 1) {
            shareTitle.value = '共享资料（' + handleFilename(multipleSelection.value[0].filename) + ')'
        } else {
            shareTitle.value = '共享资料（' + handleFilename(multipleSelection.value[0].filename) + '等)'
        }
    }
    shareDialogVisible.value = true
    loadAttributes()
}

const doShareFile = async () => {
    if (!window.CPABEAPI || !window.fileAPI || !window.configAPI) {
        ElMessage.warning('加密共享需要本地密钥，请在医联桌面客户端完成此操作。')
        return
    }
    try {
        await shareFormRef.value.validate(async (valid, fields) => {
            if (valid) {
                sharePhase.value = 'prepare'
                shareFileIndex.value = 0
                shareFileCount.value = 0
                loading.value = true
                let shareFileIdArr = new Array()
                let shareFileNameArr = new Array()
                if (props.item) {
                    shareFileIdArr.push(props.item.fileId)
                    shareFileNameArr.push(props.item.filename)
                } else {
                    multipleSelection.value.forEach(item => {
                        shareFileIdArr.push(item.fileId)
                        shareFileNameArr.push(item.filename)
                    })
                }

                shareFileCount.value = shareFileIdArr.length
                try {
                    let tree
                    if (strategyInputType.value === 'visual') {
                        tree = await directoryToTree(treeDirectory.value)
                    } else {
                        // 使用策略文本直接获取树结构
                        const response = await new Promise((resolve, reject) => {
                            shareService.strategy2tree({
                                strategyString: currentStrategy()
                            }, res => {
                                if (!res || !res.data || !res.data.tree) {
                                    reject(new Error('获取策略树失败'))
                                    return
                                }
                                resolve(res)
                            }, err => {
                                reject(err || new Error('获取策略树失败'))
                            })
                        })
                        
                        if (!response.data.tree) {
                            throw new Error('服务器未返回有效的策略树数据')
                        }
                        
                        tree = toCryptoTree(response.data.tree)
                    }

                    const username = userStore.username
                    const uploadedIds = []
                    // The Java bridge uses temporary paths per user. Finish one file
                    // before encrypting the next so those paths cannot be overwritten.
                    for (let i = 0; i < shareFileIdArr.length; i++) {
                        shareFileIndex.value = i
                        sharePhase.value = 'prepare'
                        const downloadPath = await doDownloads([shareFileIdArr[i]], [shareFileNameArr[i]])
                        sharePhase.value = 'encrypt'
                        const encryptResults = await encryptFiles(downloadPath, username, tree)
                        sharePhase.value = 'upload'
                        uploadedIds.push(...await uploadEncryptedFiles([shareFileNameArr[i]], encryptResults))
                        await deleteExtraFiles(downloadPath)
                        await deleteExtraFiles(encryptResults.flatMap(obj => Object.values(obj)))
                    }
                    sharePhase.value = 'create'
                    await doShare(uploadedIds)
                } catch (error) {
                    console.error('分享处理过程中出错：', error)
                    loading.value = false
                    ElMessage.error('分享处理过程中出错：' + (error.message || String(error)))
                }
            }
        })
    } catch (error) {
        console.error('分享过程出错：', error)
        loading.value = false
        ElMessage.error('分享过程出错：' + (error.message || String(error)))
    }
}

const doShare = async (shareFileIds) => {
    let strategyString = ''
    if (strategyInputType.value === 'visual') {
        strategyString = treeToString(treeDirectory.value)
    } else {
        strategyString = currentStrategy()
    }

    await new Promise((resolve, reject) => shareService.createShare({
        shareStrategy: strategyString,
        shareDayType: parseInt(shareFileForm.shareDayType),
        shareFileIds: shareFileIds.join(panUtil.COMMON_SEPARATOR)
    }, res => {
        try {
            ElMessage.success('分享成功！')
            loading.value = false
            shareDialogVisible.value = false
            resolve(res)
        } catch (error) {
            loading.value = false
            ElMessage.error('处理过程中出错：' + error.message)
            reject(error)
        }
    }, res => {
        reject(new Error(res.message || '创建分享失败'))
    }))
}

const directoryToTree = directoryToCryptoTree

const encryptFiles = async (filenames, username, tree) => {
    let encryptResult = new Array()

    for (const filename of filenames) {
        try {
            const res = await panUtil.encryptFile(filename, username, tree)
            encryptResult.push(res)
        } catch (error) {
            console.error(`加密文件 ${filename} 失败:`, error)
            throw error
        }
    }
    return encryptResult
}

const doDownloads = async (fileIds, filenames) => {
    let downloadPath = new Array()
    if (fileIds && fileIds.length > 0) {
        const fileIdArray = fileIds;
        const filenameArray = filenames;

        for (let i = 0; i < fileIdArray.length; i++) {
            try {
                let path = await doDownload(fileIdArray[i], filenameArray[i])
                if (path) downloadPath.push(path)
            } catch (error) {
                console.error(`下载文件 ${filenameArray[i]} 失败:`, error)
                throw error
            }
        }
    }
    return downloadPath
}

const doDownload = async (fileId, filename) => {
    try {
        let url = panUtil.getUrlPrefix() + '/file/download?fileId=' + panUtil.handleId(fileId) + '&authorization=' + getToken()
        return await window.fileAPI.downloadFile(url, filename);
    } catch (error) {
        console.error(`下载文件 ${filename} 失败:`, error)
        ElMessage.error(error.message || String(error));
        throw error
    }
}

const uploadEncryptedFiles = async (filenames, encryptResults) => {
    let shareFileIds = new Array()
    for (const [index, encryptResult] of encryptResults.entries()) {
        const filename = filenames[index];
        const encryptedFileName = encryptResult.encryptedFileName,
            ctFileName = encryptResult.ctFileName;
        const encryptedFile = await panUtil.getFileByName(encryptedFileName),
            ctFile = await panUtil.getFileByName(ctFileName);

        if (!ctFile || !encryptedFile) {
            throw new Error('缺少加密文件或 CT，分享已停止');
        }

        const formData = new FormData();
        formData.append('filename', filename);
        formData.append('totalSize', ctFile.size);
        formData.append('file', ctFile);

        const res = await addFiles(new File([encryptedFile], filename, {
            type: encryptedFile.type,
            lastModified: encryptedFile.lastModified
        }), "-10", true)

        if (res && res.code === 0 && res.data?.fileId) {
            formData.append('originalFileId', res.data.fileId)
            await updateCTFile(formData)
            shareFileIds.push(res.data.fileId)
        } else {
            throw new Error(res?.message || '上传结果缺少文件 ID')
        }
    }
    return shareFileIds
}

const updateCTFile = async (ctFileData) => {
    const response = await axios.post(panUtil.getUrlPrefix() + '/cpabe/saveCipher?authorization=' + getToken(), ctFileData, {
        headers: {
            'Content-Type': 'multipart/form-data'
        }
    });
    if (response.data?.code !== 0) throw new Error(response.data?.message || '保存 CT 失败');
}

const deleteExtraFiles = async (downloadPath) => {
    console.log(downloadPath)
    for (const path of downloadPath) {
        try {
            await window.fileAPI.deleteFile(path);
        } catch (error) {
            console.error(`删除文件 ${path} 失败:`, error)
            throw error
        }
    }
}

const resetForm = () => {
    if (shareFormRef.value) {
        shareFormRef.value.resetFields()
    }
    step.value = 1
    shareTitle.value = ''
    policyModel.value = createGroup()
    nodes.value = []
    links.value = []
    treeData.value = {}
    strategyText.value = ''  // 重置策略文本
    strategyInputType.value = 'visual'  // 重置为可视化策略
    strategyError.value = ''
}

const strategyToTree = strategyString => new Promise((resolve, reject) => {
    shareService.strategy2tree({ strategyString }, res => {
        if (!res?.data?.tree || !res.data.pointsInfo?.length) {
            reject(new Error('服务器未返回有效的访问树，请稍后重试'))
            return
        }
        nodes.value = res.data.pointsInfo
        links.value = res.data.linksInfo || []
        treeData.value = res.data.tree
        resolve(res.data)
    }, error => reject(new Error(error?.message || '访问树加载失败，请检查服务连接')))
})

const previewStrategy = async () => {
    if (viewStrategyLoading.value) return
    strategyError.value = ''
    shareFormRef.value?.clearValidate('shareStrategy')
    viewStrategyLoading.value = true
    try {
        await strategyToTree(currentStrategy())
        step.value = 2
    } catch (error) {
        strategyError.value = error.message || '策略预览失败'
    } finally { viewStrategyLoading.value = false }
}

const checkStrategy = (rule, value, callback) => {
    try { currentStrategy(); callback() }
    catch (error) { callback(error) }
}
const shareFileRules = { shareStrategy: [{ validator: checkStrategy, trigger: [] }] }

const returnShareFileForm = () => {
    step.value = 1
}

const treeToString = directoryToStrategy
const loadAttributes = async () => {
    attributesLoading.value = true
    try {
        const response = await userService.attributesList({ page: 1, pageSize: 1000 })
        allAttributes.value = response.data || []
    } catch (error) { ElMessage.error(error.message || '属性字典加载失败，请重新打开共享窗口') }
    finally { attributesLoading.value = false }
}

onMounted(async () => {
    setUploadCallbacks({
        onFileAdded: (taskItem) => {
            // console.log('文件已添加到上传队列', taskItem)
        },
        onProgress: (progressData) => {
            // console.log('上传进度更新', progressData)
        },
        onFileSuccess: (file, response) => {
            // console.log('文件上传成功', file.name, response)
        },
        onComplete: () => {
            // console.log('所有文件上传完成')
        },
        onError: (file, error) => {
            // console.error('上传出错', file?.name, error)

            ElMessage.error(`上传出错: ${typeof error === 'object' ?
                    (error.message || JSON.stringify(error)) :
                    error
                }`)
        }
    })

    // 初始化上传器
    initUploader()


});

</script>

<style>
.share-button-content{display:inline-flex;align-items:center}.share-button-content .share-button{background:#f4f8f5}.policy-share-dialog .el-dialog__header{padding-bottom:6px}.policy-share-dialog .el-dialog__body{padding-top:5px}.policy-share-file{font-size:12px;color:#606e64;line-height:1.7;margin:0 0 20px;overflow-wrap:anywhere}.policy-share-dialog .el-form-item{margin-bottom:18px}.policy-share-dialog .el-form-item__label{font-size:13px;color:#506d5c;margin-bottom:10px!important}.policy-share-dialog .el-form-item__content{display:block;line-height:normal;min-width:0}.policy-input-tabs{display:flex;gap:5px;border-bottom:1px solid #e3eae5;margin:0 0 22px}.policy-input-tabs button{background:none;border:0;border-bottom:2px solid transparent;padding:8px 16px 12px;font-size:13px;color:#606962}.policy-input-tabs button.active{color:#22745d;border-bottom-color:#247b63}.policy-form-bottom{display:flex;align-items:flex-end;justify-content:space-between;gap:20px}.policy-form-bottom .el-form-item{width:220px;margin:0}.policy-form-bottom>.el-button{height:36px}.policy-form-bottom>.el-button .el-icon{margin-right:7px}.policy-text-input{width:100%}.policy-text-input p{font-size:11px;line-height:1.8;color:#5f6960;margin-top:9px}.policy-text-input textarea{font-family:Consolas,'Microsoft YaHei',sans-serif}.policy-preview>p{font-size:12px;color:#626f64;margin-bottom:14px}.policy-share-dialog .el-dialog__footer{border-top:1px solid #e7eee8;margin-top:22px;padding-top:18px}.policy-share-dialog .el-dialog__body{max-height:calc(85vh - 160px);overflow-y:auto}.policy-share-dialog .el-button{height:36px}
@media(max-width:680px){.policy-share-dialog{padding:18px;margin:16px auto;max-height:calc(100dvh - 32px);display:flex;flex-direction:column}.policy-share-dialog .el-dialog__header,.policy-share-dialog .el-dialog__footer{flex-shrink:0}.policy-form-bottom{gap:12px}.policy-form-bottom .el-form-item{width:150px}.policy-form-bottom>.el-button{padding:0 10px;font-size:12px}.policy-share-dialog .el-dialog__body{min-height:0;max-height:none;overflow-y:auto}}
</style>

