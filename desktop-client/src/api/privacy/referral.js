import http from '@/utils/http'
import { syncSchemeOneKey } from './keys'

export function desktop() {
    if (!window.CPABEAPI) throw new Error('请在医联桌面客户端使用病历转诊')
    return window.CPABEAPI
}

async function post(url, data) {
    const result = await http({ url, method: 'post', data })
    if (!result) throw new Error('院端服务暂不可用')
    return result.data
}

export const recordRequest = data => post('/privacy/records', data)
const permit = data => post('/privacy/grants?reader', data)

export function shareCode(value) {
    let code = value.trim()
    if (/^https?:\/\//i.test(code)) {
        try {
            const url = new URL(code)
            code = url.pathname === '/sharesToMe' ? url.searchParams.get('code') || '' : ''
        } catch { code = '' }
    }
    code = code.toUpperCase()
    if (!/^EMR-(?:[A-HJ-NP-Z2-9]{5}-){4}[A-HJ-NP-Z2-9]{6}$/.test(code)) throw new Error('请输入完整的病历编号或调阅链接')
    return code
}

export const shareLink = code => new URL('/sharesToMe?code=' + encodeURIComponent(code), location.origin).href
export const message = e => (e?.message || '操作未完成，请重试').replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '')
export const dateText = value => value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '永久有效'

export async function openReport(input) {
    const bridge = desktop(), code = shareCode(input)
    const key = await syncSchemeOneKey()
    if (!key.file) throw new Error('请联系本院管理员核实任职并签发有效私钥')
    const access = await permit({ shareCode: code })
    if (access.keyNo !== key.keyNo) throw new Error('任职私钥刚刚变更，请重新调阅')
    return bridge.openSchemeOneReport(access, code)
}

export async function openedHistory(cursor = {}) {
    const bridge = desktop()
    return bridge.schemeOneHistory(await permit({}), cursor)
}
