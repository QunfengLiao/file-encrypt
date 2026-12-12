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
                <CollectionTable v-else compact label="传输任务分页"
                    :data="taskList"
                    style="width: 100%">
                    <el-table-column label="任务与进度" min-width="145">
                        <template #default="{ row }">
                            <div class="task-name" :title="row.filename">{{ row.filename }}</div>
                            <el-popover :trigger="['hover', 'focus']" placement="top" width="260">
                                <p>上传速度　{{ row.speed }}</p>
                                <p>上传大小　{{ row.uploadedSize }} / {{ row.fileSize }}</p>
                                <p>剩余时间　{{ row.timeRemaining }}</p>
                                <template #reference>
                                    <el-progress tabindex="0" :aria-label="row.filename" :percentage="row.percentage" :stroke-width="5" />
                                </template>
                            </el-popover>
                        </template>
                    </el-table-column>
                    <el-table-column label="状态" align="center" width="90">
                        <template #default="{ row }">
                            <StatusBadge :type="statusTone[row.status]">{{ row.statusText }}</StatusBadge>
                        </template>
                    </el-table-column>
                    <el-table-column label="操作" width="90" align="center">
                        <template #default="{ row }">
                            <el-button v-if="row.status === fileStatus.UPLOADING.code" :icon="Pause" circle
                                aria-label="暂停上传" title="暂停上传" @click="pause(row.filename)" />
                            <el-button v-if="row.status === fileStatus.PAUSE.code" :icon="Play" circle
                                aria-label="继续上传" title="继续上传" @click="resume(row.filename)" />
                            <el-button v-if="row.status === fileStatus.FAIL.code" :icon="RotateCw" circle
                                aria-label="重新上传" title="重新上传" @click="retry(row.filename)" />
                            <el-button v-if="cancelable.includes(row.status)" type="danger" :icon="X" circle
                                aria-label="取消上传" title="取消上传" @click="cancel(row.filename)" />
                        </template>
                    </el-table-column>
                </CollectionTable>
            </div>
            <WaitingCompanion v-if="viewFlag && hasActiveTransfers" class="transfer-waiting-companion" />
            <template #reference>
                <el-badge :max="99" :value="uploadTaskNum" :hidden="uploadTaskFlag" class="item" type="danger">
                    <el-button size="small" :icon="Sort" aria-label="查看资料传输任务" title="资料传输"></el-button>
                </el-badge>
            </template>
        </el-popover>
    </div>
</template>

<script setup>
import { Play, Pause, X, RotateCw, ArrowDownUp as Sort } from '@lucide/vue'
import StatusBadge from '@/components/status-badge/index.vue'
import CollectionTable from '@/components/collection-table/index.vue'

import {useTaskStore} from '@/stores/task'
import FriendlyState from '@/components/friendly-state/index.vue'
import WaitingCompanion from '@/components/waiting-companion/index.vue'
import { computed } from 'vue'
import {storeToRefs} from 'pinia'
import panUtil from '@/utils/common'

const taskStore = useTaskStore()

const {uploadTaskNum, uploadTaskFlag, viewFlag, taskList} = storeToRefs(taskStore)
const {pause, resume, cancel, retry} = taskStore

const fileStatus = panUtil.fileStatus
const cancelable = [fileStatus.WAITING.code, fileStatus.UPLOADING.code, fileStatus.PAUSE.code, fileStatus.FAIL.code]
const statusTone = {
    [fileStatus.UPLOADING.code]: 'primary',
    [fileStatus.SUCCESS.code]: 'success',
    [fileStatus.PAUSE.code]: 'warning',
    [fileStatus.FAIL.code]: 'danger'
}
const hasActiveTransfers = computed(() => taskList.value.some(task => [fileStatus.PARSING.code, fileStatus.WAITING.code, fileStatus.UPLOADING.code, fileStatus.MERGE.code].includes(task.status)))

</script>

<style scoped>
.pan-upload-task-items-content > .friendly-state { min-height: 285px; }
.transfer-waiting-companion { margin: 12px auto 4px; border-top: 1px solid var(--line); }

.task-name { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.el-progress { margin-top: 3px; }
.el-progress :deep(.el-progress__text) { min-width: 38px; text-align: right; font-size: 12px !important; color: var(--muted); }

.item { display: inline-flex; }
</style>
