import { ref } from 'vue'
import { message } from '@/api/privacy/referral'

const pageSize = 20

export function useReportPages(request, cursorOf) {
    const query = ref(''), lastQuery = ref(''), rows = ref([])
    const page = ref(1), hasNext = ref(false), loading = ref(false), error = ref('')
    // 每页只记它的起点。多取一条判断末页，下一页仍从最后一条已展示的记录之后读。
    let cursors = [], requestNo = 0

    function load() {
        lastQuery.value = query.value.trim()
        cursors = []
        return goTo(1)
    }

    async function goTo(target) {
        const current = ++requestNo
        loading.value = true
        error.value = ''
        try {
            const data = await request({ query: lastQuery.value, pageSize: pageSize + 1, ...cursors[target - 1] })
            if (current !== requestNo) return
            if (!data.length && target > 1) return goTo(target - 1)
            rows.value = data.slice(0, pageSize)
            page.value = target
            hasNext.value = data.length > pageSize
            if (hasNext.value) cursors[target] = cursorOf(rows.value.at(-1))
        } catch (e) {
            if (current === requestNo) error.value = message(e)
        } finally {
            if (current === requestNo) loading.value = false
        }
    }
    return { query, lastQuery, rows, page, hasNext, loading, error, load, goTo }
}
