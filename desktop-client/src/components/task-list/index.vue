<template>
    <div>
        <el-popover
            title="资料传输"
            placement="bottom-end"
            width="600"
            popper-class="transfer-popover"
            trigger="click"
            v-model:visible="viewFlag"
        >
            <div class="pan-upload-task-items-content">
                <FriendlyState v-if="!taskList.length" variant="transfer" compact />
                <el-table
                    v-else
                    empty-text="暂无传输任务"
                    :data="taskList"
                    height="300px"
                    style="width: 100%">
                    <el-table-column
                        align="center"
                        header-align="center"
                        label="文件名称"
                        prop="filename"
                        width="120"
                        :show-overflow-tooltip="true"
                    >
                    </el-table-column>
                    <el-table-column
                        align="center"
                        header-align="center"
                        label="文件状态"
                        width="120">
                        <template #default="scope">
                            <el-popover trigger="hover" placement="top">
                                <p>状态: {{ scope.row.statusText }}</p>
                                <template #reference>
                                    <div class="name-wrapper">
                                        <el-button v-if="scope.row.status === fileStatus.WAITING.code" size="small"
                                                   icon="Clock" circle></el-button>
                                        <el-button v-if="scope.row.status === fileStatus.PAUSE.code" size="small"
                                                   icon="VideoPlay" circle></el-button>
                                        <el-button v-if="scope.row.status === fileStatus.UPLOADING.code"
                                                   size="small" icon="Upload" circle></el-button>
                                        <el-button v-if="scope.row.status === fileStatus.FAIL.code" size="small"
                                                   type="danger" icon="Warning" circle></el-button>
                                        <el-button v-if="scope.row.status === fileStatus.PARSING.code" size="small"
                                                   icon="Loading" circle loading></el-button>
                                        <el-button v-if="scope.row.status === fileStatus.MERGE.code" size="small"
                                                   icon="Coin" circle></el-button>
                                    </div>
                                </template>
                            </el-popover>
                        </template>
                    </el-table-column>
                    <el-table-column
                        align="center"
                        header-align="center"
                        label="上传进度"
                        width="180">
                        <template #default="scope">
                            <el-popover trigger="hover" placement="top" width="300">
                                <p>上传速度: {{ scope.row.speed }} </p>
                                <p>上传大小: {{ scope.row.uploadedSize }}/{{ scope.row.fileSize }} </p>
                                <p>剩余时间: {{ scope.row.timeRemaining }} </p>
                                <template #reference>
                                    <div class="name-wrapper">
                                        <el-progress :stroke-width="8" :color="colors"
                                                     :percentage="scope.row.percentage"></el-progress>
                                    </div>
                                </template>
                            </el-popover>
                        </template>
                    </el-table-column>
                    <el-table-column
                        align="center"
                        header-align="center"
                        label="操作"
                        width="180">
                        <template #default="scope">
                            <el-space :size="3">
                                <el-tooltip class="item"
                                            effect="light" content="暂停上传" placement="top">
                                        <span>
                                            <el-button v-show="scope.row.status === fileStatus.UPLOADING.code"
                                                       @click="pause(scope.row.filename)" size="small" type="primary"
                                                       icon="VideoPause" circle></el-button>
                                        </span>
                                </el-tooltip>
                                <el-tooltip class="item"
                                            effect="light" content="继续上传" placement="top">
                                        <span>
                                            <el-button v-show="scope.row.status === fileStatus.PAUSE.code"
                                                       @click="resume(scope.row.filename)" size="small" type="success"
                                                       icon="VideoPlay" circle></el-button>
                                        </span>
                                </el-tooltip>
                                <el-tooltip class="item"
                                            effect="light" content="取消上传" placement="top">
                                        <span>
                                            <el-button
                                                v-show="scope.row.status === fileStatus.UPLOADING.code || scope.row.status === fileStatus.WAITING.code || scope.row.status === fileStatus.PAUSE.code || scope.row.status === fileStatus.FAIL.code"
                                                @click="cancel(scope.row.filename)" size="small"
                                                type="danger" icon="SwitchButton" circle></el-button>
                                        </span>
                                </el-tooltip>
                                <el-tooltip class="item"
                                            effect="light" content="重新上传" placement="top">
                                        <span>
                                            <el-button v-show="scope.row.status === fileStatus.FAIL.code"
                                                       @click="retry(scope.row.filename)" size="small" type="warning"
                                                       icon="RefreshRight" circle></el-button>
                                        </span>
                                </el-tooltip>
                            </el-space>
                        </template>
                    </el-table-column>
                </el-table>
            </div>
            <WaitingCompanion v-if="viewFlag && hasActiveTransfers" class="transfer-waiting-companion" />
            <template #reference>
                <el-badge :max="99" :value="uploadTaskNum" :hidden="uploadTaskFlag" class="item" type="danger">
                    <el-button size="small" icon="Sort" aria-label="查看资料传输任务" title="资料传输"></el-button>
                </el-badge>
            </template>
        </el-popover>
    </div>
</template>

<script setup>

import {useTaskStore} from '@/stores/task'
import FriendlyState from '@/components/friendly-state/index.vue'
import WaitingCompanion from '@/components/waiting-companion/index.vue'
import { computed } from 'vue'
import {storeToRefs} from 'pinia'
import panUtil from '@/utils/common'

const taskStore = useTaskStore()

const {uploadTaskNum, uploadTaskFlag, viewFlag, taskList} = storeToRefs(taskStore)
const {pause, resume, cancel, retry} = taskStore

const colors = [
    {color: '#909399', percentage: 30},
    {color: '#e6a23c', percentage: 70},
    {color: '#67c23a', percentage: 100}
]

const fileStatus = panUtil.fileStatus
const hasActiveTransfers = computed(() => taskList.value.some(task => [fileStatus.PARSING.code, fileStatus.WAITING.code, fileStatus.UPLOADING.code, fileStatus.MERGE.code].includes(task.status)))

</script>

<style>
.transfer-popover.el-popover { max-width: calc(100vw - 24px); }
</style>

<style scoped>
.pan-upload-task-items-content {
    height: 300px;
    overflow: auto;
}
.pan-upload-task-items-content > .friendly-state { min-height: 285px; }
.transfer-waiting-companion { margin: 12px auto 4px; border-top: 1px solid #e8eee4; }

.pan-upload-task-items-content .infinite-list {
    height: 100%;
    overflow: auto;
}

.item {
    height: 24px;
    line-height: 24px;
}
</style>
