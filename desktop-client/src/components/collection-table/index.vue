<template>
    <div ref="container" class="collection-table" :style="{ '--collection-row-height': rowHeight + 'px' }">
        <FriendlyState v-if="!visibleRows.length" :variant="loading ? 'loading' : emptyVariant" :compact="compact" />
        <FriendlyState v-else-if="columnError" variant="error" title="列表显示失败" :compact="compact"
            action-label="重试" @action="columnError = false" />
        <el-table v-else ref="table" :key="tableKey" v-bind="$attrs" v-loading="loading" :data="visibleRows"
            :max-height="selected && $slots.selection ? maxHeight - rowHeight : maxHeight" scrollbar-always-on @keydown.tab="focusSelection"
            :default-sort="sort" @sort-change="sortRows" @selection-change="selectionChanged">
            <slot />
        </el-table>
        <div v-if="$slots.selection" ref="actions" class="selection-anchor" :class="{ active: selected }">
            <SelectionBar :count="selected" @clear="clearSelection">
                <slot name="selection" />
            </SelectionBar>
        </div>
        <footer v-if="visibleRows.length && !columnError" ref="footer" class="collection-footer">
            <span class="collection-count" aria-live="polite">{{ totalRows == null ? '本页 ' + data.length : '共 ' + totalRows }} 条</span>
            <el-select v-if="!remote && !compact" v-model="size" aria-label="每页条数" :disabled="loading" size="small">
                <el-option :value="0" :label="`自动 · ${fitSize} 条/页`" />
                <el-option v-for="n in [10, 20, 50]" :key="n" :value="n" :label="`${n} 条/页`" />
            </el-select>
            <nav :aria-label="label">
                <span class="page-number" aria-live="polite">第 {{ currentPage }} 页</span>
                <el-pagination :current-page="currentPage" :page-count="pageCount" :disabled="loading"
                    :layout="totalRows == null ? 'prev, next' : 'prev, pager, next'" size="small" :pager-count="5"
                    prev-text="上一页" next-text="下一页" @update:current-page="changePage" />
            </nav>
        </footer>
    </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SelectionBar from './SelectionBar.vue'
import FriendlyState from '@/components/friendly-state/index.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
    data: { type: Array, required: true },
    label: { type: String, default: '列表分页' },
    emptyVariant: { type: String, default: 'files' },
    loading: Boolean,
    compact: Boolean,
    filterKey: String,
    defaultSort: Object,
    page: Number,
    total: Number,
    remotePageSize: Number,
    hasNext: Boolean
})
const emit = defineEmits(['update:page', 'selection-change'])
const container = ref(), table = ref(), footer = ref()
const tableKey = ref(0), columnError = ref(false)
const minRowHeight = 56
const maxHeight = ref(), rowHeight = ref(minRowHeight), fitSize = ref(10), size = ref(0), localPage = ref(1)
const sort = ref(props.defaultSort)
const collator = new Intl.Collator('zh-CN', { numeric: true })
const remote = computed(() => props.page != null)
const currentPage = computed(() => props.page ?? localPage.value)
const pageSize = computed(() => props.compact ? 5 : size.value || fitSize.value)
const totalRows = computed(() => remote.value ? props.total : props.data.length)
const pageCount = computed(() => {
    // 游标接口只开放已确认存在的下一页。
    if (totalRows.value == null) return currentPage.value + Number(props.hasNext)
    return Math.max(1, Math.ceil(totalRows.value / (props.remotePageSize || pageSize.value)))
})

const orderedRows = computed(() => {
    const { prop, order, compare } = sort.value || {}
    if (!order) return props.data
    const direction = order === 'ascending' ? 1 : -1
    const compareRows = compare || ((a, b) => collator.compare(a[prop] ?? '', b[prop] ?? ''))
    return [...props.data].sort((a, b) => direction * compareRows(a, b))
})
const visibleRows = computed(() => {
    if (remote.value) return props.data
    const start = (localPage.value - 1) * pageSize.value
    return orderedRows.value.slice(start, start + pageSize.value)
})

function changePage(page) {
    if (remote.value) emit('update:page', page)
    else localPage.value = page
}
function sortRows({ column, prop, order }) {
    sort.value = { prop, order, compare: column?.sortMethod }
    localPage.value = 1
}
const selected = ref(0), actions = ref()
function focusSelection(event) {
    if (!actions.value || !event.target.checked || event.shiftKey) return
    event.preventDefault()
    actions.value.querySelector('button:enabled')?.focus()
}
function clearSelection() {
    const checkbox = table.value.$el.querySelector('tbody .el-checkbox.is-checked input')
    table.value.clearSelection()
    checkbox?.focus()
}
function selectionChanged(rows) {
    selected.value = rows.length
    emit('selection-change', rows)
}
// Element Plus 挂载后才收集列。若列丢失，保留页码和排序重建一次，仍失败则允许手动重试。
watch([table, () => table.value?.columns.length], ([instance, count], [, previousCount]) => {
    if (count !== 0) return
    requestAnimationFrame(() => {
        if (instance !== table.value || instance.columns.length) return
        if (previousCount === 0) columnError.value = true
        else {
            instance.clearSelection()
            tableKey.value++
        }
    })
}, { flush: 'post' })
watch([() => props.filterKey, size], () => { localPage.value = 1 })
watch(pageCount, count => { if (!remote.value && localPage.value > count) localPage.value = count })
watch([currentPage, pageSize, sort, () => props.filterKey], async () => {
    table.value?.clearSelection()
    await nextTick()
    table.value?.setScrollTop(0)
})

// 按完整行使用剩余空间。批量操作栏展开时只收缩视口，不改变已选记录所在的页。
function measure() {
    if (props.compact) {
        maxHeight.value = Math.min(330, Math.floor(window.innerHeight * 0.42))
        return
    }
    if (!footer.value) return
    const top = container.value.getBoundingClientRect().top + window.scrollY
    const header = 44
    const available = window.innerHeight - Math.ceil(top) - footer.value.offsetHeight - 22 - header
    const capacity = Math.max(3, Math.floor(available / minRowHeight))
    rowHeight.value = Math.max(minRowHeight, Math.floor(available / capacity))
    maxHeight.value = header + capacity * rowHeight.value
    if (!remote.value && !selected.value && fitSize.value !== capacity) {
        // 窗口缩放后仍能看到原页面的首条记录。
        if (!size.value) localPage.value = Math.floor((localPage.value - 1) * fitSize.value / capacity) + 1
        fitSize.value = capacity
    }
}
let observer
onMounted(() => {
    measure()
    window.addEventListener('resize', measure)
    if (props.compact) return
    observer = new ResizeObserver(measure)
    observer.observe(container.value.closest('.legacy-panel') || container.value)
})
onBeforeUnmount(() => {
    observer?.disconnect()
    window.removeEventListener('resize', measure)
    if (selected.value) emit('selection-change', [])
})
</script>

<style scoped>
.collection-table { min-width: 0; container-type: inline-size; }
.selection-anchor { position: relative; z-index: 3; }
.selection-anchor.active { height: var(--collection-row-height); }
.collection-footer, nav { display: flex; align-items: center; gap: 12px; }
.collection-footer { flex-wrap: wrap; padding: 14px 0; color: var(--muted); font-size: 13px; }
.collection-count { margin-right: auto; font-variant-numeric: tabular-nums; }
.el-select { width: 128px; }
.el-select :deep(.el-select__wrapper) { min-height: 28px; }
.page-number { white-space: nowrap; }
.el-pagination { --el-pagination-button-bg-color: transparent; --el-pagination-button-height: 28px; gap: 6px; }
.el-pagination :deep(button) { padding: 0 8px; height: 28px; background: var(--canvas); border-radius: 8px; }
.el-pagination :deep(button:enabled:hover) { background: var(--soft-green); }
.el-pagination :deep(.el-pager li) { margin: 0 2px; min-width: 28px; height: 28px; border-radius: 8px; }
.el-pagination :deep(.el-pager li.is-active) { background: var(--accent); color: white; }
.el-pagination :deep(button:not(:disabled)) { color: var(--green); }
@container (max-width: 660px) {
    .collection-footer { gap: 8px; }
    nav { margin-left: auto; gap: 6px; }
    .page-number:has(+ .el-pagination .el-pager) { display: none; }
}
@container (max-width: 505px) {
    nav { width: 100%; justify-content: center; }
    .el-pagination :deep(.el-pager li) { min-width: 22px; margin: 0; }
    .el-pagination :deep(button) { min-width: 46px; padding: 0; }
}
</style>
