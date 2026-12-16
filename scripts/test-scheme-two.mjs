import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const jar = process.env.MEDILINK_S1_JAR || fileURLToPath(new URL('../crypto/cli/target/medilink-abe.jar', import.meta.url))
const java = process.env.MEDILINK_S1_JAVA_HOME ? path.join(process.env.MEDILINK_S1_JAVA_HOME, 'bin', 'java') : 'java'
export function worker(t, role, executable = jar) {
    const process = spawn(java, ['-Dfile.encoding=UTF-8', '-jar', executable, role], { windowsHide: true })
    t.after(() => process.stdin.end())
    const lines = createInterface({ input: process.stdout })[Symbol.asyncIterator]()
    return async (name, input, expected = 0, fail = false) => {
        const line = JSON.stringify({ id: 1, method: 's2.' + name, params: [input] })
        if (role === 'cloud') assert.doesNotMatch(line, /心电图|心内科|眼科|心脏超声|"z"|"seed"|"policy"/)
        process.stdin.write(line + '\n')
        const reply = JSON.parse((await lines.next()).value)
        assert.equal(reply.status, fail ? 'error' : 'success', role + '/' + name)
        assert.equal(reply.pairings, expected, name)
        return reply.result
    }
}

test('按患者签署的版本和策略调阅，核验签名、云端转换及正文', async t => {
    const dir = await mkdtemp(path.join(tmpdir(), 'medilink-cid-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const ta = worker(t, 'ta'), client = worker(t, 'client'), cloud = worker(t, 'cloud')
    // 指定旧包时用它生成归档和首份授权，再交给当前版本调阅。
    const baseline = process.env.MEDILINK_S2_BASELINE_JAR
    const issuer = baseline ? worker(t, 'ta', baseline) : ta
    const uploader = baseline ? worker(t, 'client', baseline) : client
    const plain = Buffer.from('合成报告\x00').toString('base64')
    const attributes = ['心内科', '心电图', '常规']
    async function upload(rid) {
        const params = await issuer('prepare', { dir, rid, attributes })
        const { body, ...draft } = await uploader('encrypt', { params, plain })
        const result = await issuer('sign', { dir, rid, org: '1', attributes, pack: draft })
        await cloud('store', { ...result, pack: { ...result.pack, body } })
        return { ...result, body }
    }
    const { pack, pin, body } = await upload('r1')
    const original = JSON.stringify({ pack, body })
    const { seed, vk } = await client('identity', {})
    const { brief, signature } = pack
    const session = 'one', rid = pin.rid, uid = 'doctor'
    async function authorize(policy) {
        const grant = { uid, rid, patient: 'p', policy, hash: brief.hash, expires: Date.now() + 600000 }
        const consent = await client('consent', { grant, seed, pin, pack: { brief, signature } })
        const input = { dir, pack, pin, patientVk: vk, consent }
        const registration = await issuer('issue', input)
        assert.deepEqual(await ta('issue', input), registration)
        await ta('issue', { ...input, consent: { ...consent, grant: { ...consent.grant, uid: 'other' } } }, 0, true)
        return { pack, pin, registration, cid: consent.cid, uid, rid, session }
    }
    const access = await authorize([['心内科', '眼科'], ['心电图'], ['常规']])
    const { cid, registration: { reg } } = access
    const key = await ta('key', { dir, cid })
    const { q, terms } = await cloud('match', access)
    const ctx = { key, pin, q, session }
    await client('prove', { ...ctx, q: { ...q, expires: Date.now() - 1 } }, 0, true)
    const proof = await client('prove', ctx)
    const request = { q, terms, pin, reg, full: pack.full, proof }
    await cloud('transform', { ...request, proof: { ...proof, a: key.y } }, 0, true)
    const partial = await cloud('transform', request, 3)
    const input = { ...ctx, pack: { brief, signature }, partial }
    await client('confirm', { ...input, partial: { ...partial, out: key.y } }, 0, true)
    const confirmed = await client('confirm', input)
    await cloud('release', { q, brief, partial, signature: confirmed.signature })
    await cloud('release', { q, brief, partial: { ...partial, expires: Date.now() - 1 }, signature: confirmed.signature }, 0, true)
    await cloud('release', { q, brief, partial, signature }, 0, true)
    const decrypt = { brief, body, seed: confirmed.seed }
    assert.equal(await client('decrypt', decrypt), plain)
    await client('decrypt', { ...decrypt, body: Buffer.alloc(45).toString('base64') }, 0, true)
    await cloud('match', await authorize([['心脏超声']]), 0, true)
    await cloud('match', { ...access, uid: 'another' }, 0, true)
    for (const other of ['other-patient', 'r2']) {
        const { pack, pin } = await upload(other)
        await cloud('match', { ...access, rid: other, pack, pin }, 0, true)
    }
    assert.equal(JSON.stringify({ pack, body }), original)
})
