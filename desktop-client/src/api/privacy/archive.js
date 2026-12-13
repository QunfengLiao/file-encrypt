import http from '@/utils/http'
import { getToken } from '@/utils/cookie'

export async function archiveRequest(op, data = {}) {
    const result = await http({ url: '/privacy/archive', method: 'post', data: { ...data, op } })
    if (!result?.data) throw new Error('无法连接病历归档服务')
    return result.data
}

export function archiveDesktop(action, input) {
    if (!window.archiveAPI) throw new Error('请使用医联桌面客户端完成加密、签署或调阅')
    return window.archiveAPI[action](getToken(), JSON.parse(JSON.stringify(input)))
}
