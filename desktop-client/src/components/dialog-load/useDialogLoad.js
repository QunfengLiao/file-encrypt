import { ref, shallowRef } from 'vue'

// 先打开弹窗。每次重开及重试只接收本次请求的结果。
export function useDialogLoad(request) {
    const visible = ref(false), loading = ref(false), loadError = ref(''), data = shallowRef(null)
    let revision = 0, current
    async function open(input) {
        const id = ++revision
        current = input
        visible.value = true
        loading.value = true
        loadError.value = ''
        data.value = null
        try {
            const result = await request(input)
            if (id === revision && visible.value) data.value = result
        } catch (error) {
            if (id === revision && visible.value) loadError.value = error?.message || '加载失败，请重试'
        } finally {
            if (id === revision) loading.value = false
        }
    }
    return { visible, loading, loadError, data, open, retry: () => open(current) }
}
