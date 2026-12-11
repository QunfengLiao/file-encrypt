import http from '@/utils/http'

export async function keyRequest(data) {
    const result = await http({ url: '/privacy/keys', method: 'post', data })
    if (!result?.data) throw new Error('任职密钥服务暂不可用')
    return result.data
}

// 登录与按需调阅共用。只有本次在线同步成功，才返回当前版本的本地文件。
export async function syncSchemeOneKey() {
    const { keyNo, status, ready, bundle } = await keyRequest({ op: 'SYNC' })
    if (!ready) return { keyNo, status }
    const file = await window.CPABEAPI.storeSchemeOneKey(bundle)
    return { keyNo, status, file, appointments: bundle.appointments }
}
