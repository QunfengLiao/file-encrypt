<template>
    <div>
        <input type="file" aria-label="选择测试文件" @change="get" />
        <!-- Loading dialog for long operations -->
        <loading-dialog v-model="loading" />
    </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import loadingDialog from '@/components/buttons/share-button/loading-dialog.vue'
import {
    initUploader,
    setUploadCallbacks,
    addFiles,
} from '@/components/buttons/share-button/update' // 确保这个路径是正确的

const loading = ref(false)
const get = async (event) => {
    const file = event.target.files[0]
    if (!file) return

    const res = await addFiles(file, "-10", true)
    console.log(res)
}

onMounted(() => {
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
})
</script>