import http from '@/utils/http'

export async function grantRequest(data) {
    const reply = await http({ url: '/privacy/grants', method: 'post', data })
    if (!reply?.data) throw new Error('共享登记服务暂不可用')
    return reply.data
}

// 调用方在开始发布时生成 requestRef，断线后以原请求重试。
export async function publishReport(input, paths, onPhase = () => {}) {
    const bridge = window.CPABEAPI
    const prepared = await grantRequest({ ...input, op: 'PREPARE' })
    if (prepared.outcome !== 'UPLOAD') {
        if (prepared.outcome === 'REUSED' || prepared.outcome === 'TERMINAL')
            await bridge.discardSchemeOneReport(input.requestRef, prepared.shareCode)
        return prepared
    }
    onPhase('encrypt')
    const draft = await bridge.sealSchemeOneReport(input.requestRef, prepared, paths)
    const owner = { requestRef: input.requestRef, shareCode: prepared.shareCode }
    const signed = await grantRequest({ op: 'SIGN', ...owner, header: draft.header, verification: draft.verification,
        contentHash: draft.contentHash, cipherHash: draft.cipherHash, cipherBytes: draft.cipherBytes })
    onPhase('upload')
    const receipt = await bridge.uploadSchemeOneReport(input.requestRef, signed)
    if (receipt.manifestHash !== signed.manifestHash) throw new Error('云端返回的密文清单不一致')
    onPhase('create')
    const published = await grantRequest({ op: 'CONFIRM', ...owner, manifestHash: signed.manifestHash })
    await bridge.discardSchemeOneReport(input.requestRef, prepared.shareCode)
    return published
}
