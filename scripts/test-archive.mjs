import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createHospitalApprover, createTestDoctor, findMember } from './medical-demo/hospital-approver.mjs'
import { createArchiveFlow, packAttachment } from '../desktop-client/electron/controller/archiveFlow.js'
import { createJavaRpc, javaPath } from '../desktop-client/electron/controller/javaRpc.js'

const dir = fileURLToPath(new URL('../.local/', import.meta.url))
const jar = fileURLToPath(new URL('../crypto-cli/scheme-one/target/medilink-cpabe-s1.jar', import.meta.url))
async function api(route, token, data) {
    const result = await fetch('http://127.0.0.1:8082' + route, {
        method: data ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
        body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(90000),
    })
    assert.equal(result.status, 200, route)
    const reply = await result.json()
    if (reply.code !== 0) throw new Error((data?.op || route) + ' ' + reply.message)
    return reply.data
}

test('院端、医疗云、归档医生、患者和接诊医生完成双向授权与调阅', { timeout: 240000 }, async t => {
    const { demoPassword } = JSON.parse(await readFile(path.join(dir, 'local-secrets.json')))
    const { mysqld } = JSON.parse(await readFile(path.join(dir, 'tools.json')))
    const sql = statement => {
        const result = spawnSync(path.join(path.dirname(mysqld), 'mysql.exe'), [
            '--defaults-extra-file=' + path.join(dir, 'mysql-client.ini'), '-N', '-B', 'medilink_local',
        ], { windowsHide: true, encoding: 'utf8', input: statement })
        assert.equal(result.status, 0, '本轮合成病历校验或清理失败')
        return result.stdout.trim()
    }
    const login = (username, password) => api('/user/login', null, { username, password })
    const admin = await login('medadmin', demoPassword)
    const attrs = await api('/admin/attribute/list?pageSize=1000', admin)
    const hospitals = ['云州市中心医院', '海川大学附属第一医院']
    async function clinician(name) {
        const org = attrs.find(a => a.attributeName === '医院' && a.attributeValue === name)
        const hospital = await createHospitalApprover(t, api, admin, org.attributeId)
        const doctor = await createTestDoctor(t, api, admin, hospital)
        await doctor.processJob(hospital, 'ENTRY', [name, '心血管内科', '主治医师'])
        return { ...doctor, leave: () => doctor.processJob(hospital, 'LEAVE', [name, '心血管内科', '主治医师']) }
    }
    const origin = await clinician(hospitals[0]), reader = await clinician(hospitals[1])
    async function enrollPatient() {
        const patient = 'pt' + randomBytes(5).toString('hex')
        await api('/admin/register', admin, { username: patient, role: 'patient', attributeID: [] })
        const member = await findMember(api, admin, patient)
        const id = sql("SELECT user_id FROM ml_user WHERE role='patient' AND username='" + patient + "'")
        assert.match(id, /^\d+$/)
        t.after(async () => {
            // 只处理本次创建的临时患者和对应的合成记录。
            const ids = sql('SELECT cid FROM ml_archive_consent WHERE cid IS NOT NULL AND patient_id=' + id)
            sql('START TRANSACTION; DELETE a FROM medilink_cloud.ml_cloud_archive a JOIN ml_archive_record r ON r.rid=a.rid WHERE r.patient_id=' + id +
                '; DELETE FROM ml_archive_consent WHERE patient_id=' + id + '; DELETE FROM ml_archive_record WHERE patient_id=' + id +
                '; DELETE FROM ml_archive_identity WHERE patient_id=' + id + '; COMMIT;')
            for (const cid of ids.split(/\r?\n/).filter(Boolean)) {
                assert.match(cid, /^[A-Za-z0-9+/]{43}=$/)
                await rm(path.join(dir, 'crypto/scheme-two/keys', Buffer.from(cid, 'base64').toString('base64url') + '.json'), { force: true })
            }
            await api('/admin/user/delete?' + new URLSearchParams({ userIds: member.userId }), admin)
        })
        const first = await login(patient, '12345678')
        const password = randomBytes(8).toString('hex')
        await api('/user/password/changeDefault', first, { oldPassword: '12345678', newPassword: password })
        const token = await login(patient, password)
        assert.equal((await api('/user/', token)).role, 'patient')
        return { patient, token, password }
    }
    const { patient, token, password } = await enrollPatient()
    const rpc = createJavaRpc(javaPath(false, process.env.MEDILINK_S1_JAVA_HOME), ['-Dfile.encoding=UTF-8', '-jar', jar, 'client'])
    t.after(() => rpc.close())
    const post = token => data => api('/privacy/archive', token, data)
    const author = post(origin.token), owner = post(token), doctor = post(reader.token)
    const store = createArchiveFlow(author, rpc.call), grant = createArchiveFlow(owner, rpc.call), open = createArchiveFlow(doctor, rpc.call)
    const labels = ['科室=心血管内科'], days = 7
    const data = await author({ op: 'LIST' })
    const hospital = data.hospitals[0].id
    assert.ok(data.dictionary.includes(labels[0]))
    const info = { hospital, reportNo: 'KP-' + randomUUID(), patient, version: 1, labels }
    const original = Buffer.from('医联模拟报告\n心电图记录\n', 'utf8'), name = '合成心电图.txt'
    if (process.env.MEDILINK_ARCHIVE_RANGE === '1') {
        const { exerciseRange } = await import('./medical-demo/archive-range.mjs')
        await exerciseRange({ t, api, admin, attrs, patient, password, reader, origin, enrollPatient, owner, doctor,
            hospital, store, grant, open, rpc, post })
        return
    }
    if (process.env.MEDILINK_ARCHIVE_UI === '1') {
        const { desktop } = await import('./medical-demo/archive-ui.mjs')
        await desktop({ origin, reader, patient, password, name, original })
        return
    }
    const file = packAttachment(name, original)
    await assert.rejects(owner({ ...info, op: 'PREPARE' }))
    await assert.rejects(author({ ...info, op: 'PREPARE', labels: ['医学·未登记项=无'] }))
    const { rid } = await store.store(info, file)
    await assert.rejects(store.store(info, file))
    const maxBytes = 8 * 1024 * 1024
    assert.throws(() => packAttachment(name, Buffer.alloc(maxBytes + 1)), /8 MB/)
    const largest = randomBytes(maxBytes)
    const v2 = await store.store({ ...info, version: 2 }, packAttachment('合成数据.bin', largest))
    const other = post((await enrollPatient()).token)
    assert.equal((await other({ op: 'LIST' })).records.length, 0)
    await assert.rejects(other({ op: 'FORM', rid, self: true, labels, days }))
    await assert.rejects(post(admin)({ op: 'LIST' }))
    await assert.rejects(api('/privacy/appointment-requests', token, { op: 'CONTEXT' }), /患者账号/)
    assert.equal((await owner({ op: 'LIST' })).records.length, 2)
    assert.equal((await doctor({ op: 'LIST' })).records.length, 0)
    const saved = () => sql("SELECT SHA2(cipher,256) FROM medilink_cloud.ml_cloud_archive WHERE rid='" + rid + "'")
    const before = saved()
    const headers = sql("SELECT headers FROM medilink_cloud.ml_cloud_archive WHERE rid='" + rid + "'")
    assert.ok(![name, info.reportNo, patient, '科室', '心血管内科', '心电图'].some(mark => headers.includes(mark)),
        '云端密文头应隐藏原件名称、医学属性和患者身份')
    assert.match(before, /^[0-9a-f]{64}$/)
    const req = await doctor({ op: 'REQUEST', patient, days, labels })
    const pending = (await doctor({ op: 'LIST' })).grants[0]
    assert.equal(pending.status, 'PENDING')
    assert.ok(!pending.cid && !pending.rid)
    const identity = await rpc.call('s2.identity', [{}])
    const sign = async () => identity.seed
    await assert.rejects(other({ op: 'REJECT', ref: req.ref }))
    const approved = await grant.authorize({ rid, ref: req.ref }, sign)
    await assert.rejects(other({ op: 'REVOKE', ref: req.ref }))
    await assert.rejects(grant.authorize({ rid, recipient: reader.username, labels, days },
        async () => (await rpc.call('s2.identity', [{}])).seed), /原签名设备/)
    await assert.rejects(grant.authorize({ rid, ref: req.ref }, sign))
    const opened = await open.open(approved)
    assert.equal(opened.name, name)
    assert.deepEqual(opened.bytes, original)
    await assert.rejects(open.open({ ...approved, rid: v2.rid }))
    const newVersion = await grant.authorize({ rid: v2.rid, recipient: reader.username, labels, days }, sign)
    const recovered = await open.open(newVersion)
    assert.ok(recovered.bytes.equals(largest), '8 MB 版本须完整恢复')
    if (process.env.MEDILINK_SINGLE_REPORT) {
        // 前两次完整恢复已分别预热。每轮交换大小附件顺序，计时截止至解包完成。
        const samples = ['round,order,original_bytes,open_ms,byte_equal']
        const versions = [[approved, original], [newVersion, largest]]
        for (let round = 1; round <= 10; round++) {
            for (const [order, [authorization, bytes]] of versions.entries()) {
                const start = performance.now()
                const result = await open.open(authorization)
                const elapsed = performance.now() - start
                assert.ok(result.bytes.equals(bytes))
                samples.push([round, order + 1, bytes.length, elapsed.toFixed(4), 1].join(','))
            }
            versions.reverse()
        }
        await writeFile(process.env.MEDILINK_SINGLE_REPORT, samples.join('\n') + '\n', 'utf8')
        t.diagnostic('单份授权，两个版本各预热 1 轮、再实测 10 轮，全部逐字节一致')
    }
    await assert.rejects(store.open(approved))
    await assert.rejects(grant.open(approved))
    const direct = await grant.authorize({ rid, recipient: reader.username, labels, days }, sign)
    assert.notEqual(approved.cid, direct.cid)
    const self = await grant.authorize({ rid, self: true, labels, days: 1 }, sign)
    assert.deepEqual((await grant.open(self)).bytes, original)
    // 同一用户的不同授权独立。合法的确认仅能交付一次。
    const once = await doctor({ ...direct, op: 'MATCH' })
    const converted = await doctor({ ...direct, op: 'TRANSFORM', nonce: once.q.nonce, proof: await rpc.call('s2.prove', [once]) })
    const proofOfOpen = await rpc.call('s2.confirm', [{ ...once, ...converted }])
    const release = { ...direct, op: 'RELEASE', challenge: converted.partial.challenge, signature: proofOfOpen.signature }
    assert.ok((await doctor(release)).body)
    await assert.rejects(doctor(release))
    const later = await doctor({ op: 'REQUEST', patient, days, labels })
    await owner({ op: 'REJECT', ref: later.ref })
    await assert.rejects(grant.authorize({ rid, ref: later.ref }, sign))
    const round = await doctor({ ...approved, op: 'MATCH' })
    const proof = await rpc.call('s2.prove', [round])
    const step = { ...approved, op: 'TRANSFORM', nonce: round.q.nonce, proof }
    const transformed = await doctor(step)
    await assert.rejects(doctor(step))
    const confirm = await rpc.call('s2.confirm', [{ ...round, ...transformed }])
    await owner({ op: 'REVOKE', ref: approved.ref })
    await assert.rejects(doctor({ ...approved, op: 'RELEASE', signature: confirm.signature, challenge: transformed.partial.challenge }))
    await assert.rejects(open.open(approved))
    assert.deepEqual((await open.open(direct)).bytes, original)
    assert.equal(saved(), before)
    // 走真实签名和发钥过程，为测试赋予较短的有效期。
    const expiring = await owner({ op: 'FORM', recipient: reader.username, rid, labels, days })
    expiring.grant.expires = Date.now() + 3500
    const consent = await rpc.call('s2.consent', [{ ...expiring, seed: identity.seed }])
    const short = await owner({ op: 'AUTHORIZE', consent })
    await new Promise(resolve => setTimeout(resolve, Math.max(1, expiring.grant.expires - Date.now() + 50)))
    await assert.rejects(open.open(short), /有效授权/)
    assert.equal((await owner({ op: 'LIST' })).grants.find(row => row.ref === short.ref).status, 'EXPIRED')
    await reader.leave()
    await assert.rejects(open.open(direct), /有效任职/)
    await assert.rejects(doctor({ op: 'REQUEST', patient, days, labels }), /有效任职/)
})
