<template>
    <div>
        <pan-simple-header/>
        <div class="pan-music-content">
            <div class="music-name-content">
                <p class="music-name">{{ musicName }}</p>
            </div>
            <el-divider></el-divider>
            <el-row>
                <el-col :span="18" :xs="24">
                    <div class="record-img-content">
                        <img class="record-img" src="@/assets/imgs/record.png">
                    </div>
                    <!--音频播放容器-->
                    <div class="music-content">
                        <audio id="medilink_music_player" :src="musicShowPath" autoplay="true" controls="true"/>
                    </div>
                </el-col>
                <el-col :span="6" :xs="24">
                    <div class="music-list-content">
                        <el-menu class="music-list"
                                 :default-active="activeIndex"
                                 @select="selectMusic">
                            <el-menu-item v-for="item in musicList" :key="item.fileId" :index="item.fileId" :title="item.filename">
                                <el-icon aria-hidden="true"><Headset /></el-icon>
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
import { Headphones as Headset } from '@lucide/vue'

import PanSimpleHeader from '@/components/simple-header/index.vue'
import fileService from '@/api/file'
import panUtil from '@/utils/common'
import {useRoute} from 'vue-router'
import {onMounted, ref} from 'vue'
import {ElMessage} from 'element-plus'

const route = useRoute()
const musicName = ref('')
const musicList = ref([])
const musicShowPath = ref('')
const activeIndex = ref('0')

const renderMusicList = (dataList) => {
    musicList.value = dataList.map(item => ({
        ...item,
        filename: item.filename.replace(/\.[^.]+$/, '') || item.filename
    }))
    selectMusic(route.params.fileId)
}

const selectNext = () => {
    let i = '',
        currentFileId = activeIndex.value
    musicList.value.some((item, index) => {
        if (item.fileId === currentFileId) {
            i = index
            return true
        }
    })
    if (i === musicList.value.length - 1) {
        return
    }
    let item = musicList.value[++i]
    musicName.value = item.filename
    musicShowPath.value = panUtil.getPreviewUrl(item.fileId)
    activeIndex.value = item.fileId
}

const selectMusic = (index, indexPath) => {
    activeIndex.value = index
    musicList.value.some(item => {
        if (item.fileId === index) {
            musicName.value = item.filename
            musicShowPath.value = panUtil.getPreviewUrl(item.fileId)
            return true
        }
    })
}

const listenMusicPlayer = () => {
    document.getElementById('medilink_music_player').addEventListener('ended', () => {
        selectNext()
    }, false)
}

const init = () => {
    fileService.list({
        parentId: route.params.parentId,
        fileTypes: '8'
    }, res => {
        if (res.code === 0) {
            renderMusicList(res.data)
            listenMusicPlayer()
        } else {
            ElMessage.error(res.message)
        }
    }, res => {
        ElMessage.error(res.message)
    })
}

onMounted(() => {
    init()
})


</script>

<style scoped>
.pan-music-content {
    width: 100%;
    margin-top: 62px;
    display: block;
}

.pan-music-content .music-name-content {
    display: block;
    width: 100%;
    text-align: center;
    padding: 10px 0 0 0;
}

.pan-music-content .music-name-content .music-name {
    overflow-wrap: anywhere;
    color: #409EFF;
    font-size: 35px;
    font-weight: bold;
    font-family: "Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "微软雅黑", Arial, sans-serif;
}

.pan-music-content .record-img-content {
    display: inline-block;
    width: 100%;
    margin-top: clamp(16px, 5vw, 80px);
    text-align: center;
}

.pan-music-content .record-img-content .record-img {
    width: min(300px, 85%);
}

.pan-music-content .music-content {
    width: 100%;
    margin: 24px 0;
    text-align: center;
}

.pan-music-content .music-content #medilink_music_player {
    display: inline-block;
    width: 100%;
}

.pan-music-content .music-list-content {
    display: block;
    margin: 0 auto;
    width: min(100%, 350px);
    max-height: 500px;
    overflow: hidden;
}

.pan-music-content .music-list-content .music-list {
    width: 100%;
    max-height: 500px;
    overflow-y: auto;
}

.pan-music-content .music-list i {
    margin-right: 15px;
}

.playlist-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

@media (max-width: 767px) {
    .pan-music-content .music-list-content {
        width: 100%;
        margin-top: 16px;
    }
}

</style>
