<template>
    <div>
        <pan-simple-header/>
        <div class="pan-video-content">
            <div class="video-name-content">
                <p class="video-name">{{ videoName }}</p>
            </div>
            <el-divider></el-divider>
            <el-row>
                <el-col :span="18" :xs="24">
                    <!--视频播放容器-->
                    <div class="video-content">
                        <video id="medilink_video_player" :src="videoShowPath" autoplay="true" controls="true"/>
                    </div>
                </el-col>
                <el-col :span="6" :xs="24">
                    <div class="video-list-content">
                        <el-menu class="video-list"
                                 :default-active="activeIndex"
                                 @select="selectVideo">
                            <el-menu-item v-for="item in videoList" :key="item.fileId" :index="item.fileId" :title="item.filename">
                                <el-icon aria-hidden="true"><VideoCamera /></el-icon>
                                <span class="playlist-name">{{ item.filename }}</span>
                            </el-menu-item>
                        </el-menu>
                    </div>
                </el-col>
            </el-row>
        </div>
    </div>
</template>

<script setup>
import { Video as VideoCamera } from '@lucide/vue'

import PanSimpleHeader from '@/components/simple-header/index.vue'
import fileService from '@/api/file'
import panUtil from '@/utils/common'
import {useRoute} from 'vue-router'
import {onMounted, ref} from 'vue'
import {ElMessage} from 'element-plus'

const route = useRoute()
const videoName = ref('')
const videoList = ref([])
const videoShowPath = ref('')
const activeIndex = ref('0')

const renderVideoList = (dataList) => {
    videoList.value = dataList.map(item => ({
        ...item,
        filename: item.filename.replace(/\.[^.]+$/, '') || item.filename
    }))
    selectVideo(route.params.fileId)
}

const selectNext = () => {
    let i = '',
        currentFileId = activeIndex.value
    videoList.value.some((item, index) => {
        if (item.fileId === currentFileId) {
            i = index
            return true
        }
    })
    if (i === videoList.value.length - 1) {
        return
    }
    let item = videoList.value[++i]
    videoName.value = item.filename
    videoShowPath.value = panUtil.getPreviewUrl(item.fileId)
    activeIndex.value = item.fileId
}

const selectVideo = (index) => {
    activeIndex.value = index
    videoList.value.some(item => {
        if (item.fileId === index) {
            videoName.value = item.filename
            videoShowPath.value = panUtil.getPreviewUrl(item.fileId)
            return true
        }
    })
}

const listenVideoPlayer = () => {
    document.getElementById('medilink_video_player').addEventListener('ended', () => {
        selectNext()
    }, false)
}

const init = () => {
    fileService.list({
        parentId: route.params.parentId,
        fileTypes: '9'
    }, function (res) {
        if (res.code === 0) {
            renderVideoList(res.data)
            listenVideoPlayer()
        } else {
            ElMessage.error(res.message)
        }
    }, function (err) {
        ElMessage.error(err)
    })
}

onMounted(() => {
    init()
})

</script>

<style scoped>

.pan-video-content {
    width: 100%;
    margin-top: 62px;
    display: block;
}

.pan-video-content .video-name-content {
    display: block;
    width: 100%;
    text-align: center;
    padding: 10px 0 0 0;
}

.pan-video-content .video-name-content .video-name {
    overflow-wrap: anywhere;
    color: #409EFF;
    font-size: 35px;
    font-weight: bold;
    font-family: "Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "微软雅黑", Arial, sans-serif;
}

.pan-video-content .video-content {
    width: 100%;
    display: block;
    text-align: center;
}

.pan-video-content .video-content #medilink_video_player {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
    max-height: 500px;
}

.pan-video-content .video-list-content {
    display: block;
    margin: 0 auto;
    width: min(100%, 350px);
    max-height: 500px;
    overflow: hidden;
}

.pan-video-content .video-list-content .video-list {
    width: 100%;
    max-height: 500px;
    overflow-y: auto;
}

.pan-video-content .video-list i {
    margin-right: 15px;
}

.playlist-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

@media (max-width: 767px) {
    .pan-video-content .video-list-content {
        width: 100%;
        margin-top: 16px;
    }
}

</style>
