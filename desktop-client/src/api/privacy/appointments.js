import http from '@/utils/http'

export const appointmentKinds = { ENTRY: '入岗', TRANSFER: '转岗', LEAVE: '离岗', RENEW: '任职续签' }

export function appointmentStatus(row) {
    if (row.status === 'PENDING') return '待审批'
    if (row.status === 'REJECTED') return '已驳回'
    const result = { WAITING: '待签发', ISSUED: '已签发', DISABLED: '任职已停用', INACTIVE: '版本已失效' }
    return '已通过 · ' + result[row.issuance]
}

export async function appointmentRequest(data) {
    const result = await http({ url: '/privacy/appointment-requests', method: 'post', data })
    if (!result) throw new Error('院端任职服务暂不可用')
    return result.data
}

export async function appointmentNotices(page) {
    const result = await http({ url: '/privacy/appointment-notices', method: 'get', params: { page } })
    if (!result) throw new Error('暂时无法获取任职公告')
    return result.data
}
