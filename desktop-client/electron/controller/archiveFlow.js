import path from 'node:path'

// 文件名属于病历内容，随原件一起加密。后端只接触随机版本标识和密文。
const maxSize = 8 * 1024 * 1024
export function packAttachment(name, bytes) {
    const file = Buffer.from(path.basename(name), 'utf8')
    if (!file.length || file.length > 1024 || bytes.length > maxSize) throw new Error('请选择不超过 8 MB 的单份病历')
    const length = Buffer.alloc(2)
    length.writeUInt16BE(file.length)
    return Buffer.concat([length, file, bytes]).toString('base64')
}

function unpackAttachment(plain) {
    const data = Buffer.from(plain, 'base64')
    const n = data.readUInt16BE()
    const name = data.subarray(2, n + 2).toString('utf8')
    if (!n || n > 1024 || n + 2 > data.length || /[\\/:\x00-\x1f]/.test(name) || name === '.' || name === '..')
        throw new Error('病历文件信息无效')
    return { name, bytes: data.subarray(n + 2) }
}

// 仅主进程调用。密钥、私钥证明和恢复出的群元素均不经过渲染进程。
export function createArchiveFlow(post, command) {
    const rpc = (op, data) => command('s2.' + op, [data])
    return {
        async store(form, plain) {
            const params = await post({ ...form, op: 'PREPARE' })
            const pack = await rpc('encrypt', { params, plain })
            return post({ op: 'STORE', rid: params.rid, pack })
        },
        async authorize(form, identity) {
            const data = await post({ ...form, op: 'FORM' })
            if (data.grant.rid !== form.rid || data.grant.cutoff !== form.cutoff ||
                (data.grant.ref || '') !== (form.ref || ''))
                throw new Error('请重新确认报告版本和授权申请')
            const seed = await identity(data.grant.patient)
            const consent = await rpc('consent', { ...data, seed })
            return post({ op: 'AUTHORIZE', consent })
        },
        async screen({ cid }) {
            const { key, session, items } = await post({ cid, op: 'SCREEN' })
            return items.map(({ rid, pin, q, archived, reportNo, version, hospital }) => {
                if (q.cid !== cid || q.rid !== rid || q.archived !== archived || q.session !== session)
                    throw new Error('请重新获取报告清单')
                return { cid, rid, archived, reportNo, version, hospital, context: { key, session, pin, q } }
            })
        },
        async open({ cid, rid, context: selected }) {
            const ref = { cid, rid }
            const context = selected || await post({ ...ref, op: 'MATCH' })
            if (context.q.cid !== cid || context.q.rid !== rid) throw new Error('病历版本或授权不符')
            const proof = await rpc('prove', context)
            const { pack, partial } = await post({ ...ref, op: 'TRANSFORM', proof, nonce: context.q.nonce })
            const { signature, seed } = await rpc('confirm', { ...context, pack, partial })
            const { body } = await post({ ...ref, op: 'RELEASE', challenge: partial.challenge, signature })
            return unpackAttachment(await rpc('decrypt', { seed, brief: pack.brief, body }))
        },
    }
}
