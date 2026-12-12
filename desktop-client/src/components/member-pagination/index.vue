<template>
    <nav v-if="availablePages > 1" class="member-pagination" aria-label="成员分页">
        <span class="collection-count" aria-live="polite">第 {{ page }} 页</span>
        <el-pagination v-model:current-page="page" :page-count="availablePages" :disabled="disabled"
            :layout="pageCount == null ? 'prev, next' : 'prev, pager, next'" size="small" :pager-count="5"
            prev-text="上一页" next-text="下一页" />
    </nav>
</template>

<script setup>
import { computed } from 'vue'

const page = defineModel({ type: Number, required: true })
const props = defineProps({ pageCount: Number, hasNext: Boolean, disabled: Boolean })
// 医院接口只返回下一页是否存在。给翻页按钮提供可到达的边界。
const availablePages = computed(() => props.pageCount ?? (page.value + (props.hasNext ? 1 : 0)))
</script>

<style scoped>
.member-pagination { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 6px 12px; padding-top: 14px; }
</style>
