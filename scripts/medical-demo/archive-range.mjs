import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { createArchiveFlow, packAttachment } from '../../desktop-client/electron/controller/archiveFlow.js'

// 一份授权覆盖两个来源。测试账号、归档及临时字典项在外层测试结束时清理。
export async function exerciseRange(ctx) {
    const temp = []
    try {
        await testRange(ctx, temp)
    } finally {
        // node:test 按注册顺序清理。最后登记字典清理，待所有合成患者及其记录删除后再执行。
        ctx.t.after(async () => {
            for (const id of temp)
                await ctx.api('/admin/attribute/delete?' + new URLSearchParams({ attributeIds: id }), ctx.admin)
        })
    }
}

async function testRange({ t, api, admin, attrs, patient, password, reader, origin, enrollPatient, owner,
    doctor, hospital, store, grant, open, rpc, post }, temp) {
    const heart = '科室=心血管内科', gi = '科室=消化内科', exam = '检查项目='
    const labels = [heart, exam + '心电图', exam + '心脏超声']
    const days = 7, suffix = '-' + randomBytes(3).toString('hex').toUpperCase()
    for (const entry of [gi, ...['心电图', '心脏超声', '胃镜', '冠脉造影'].map(s => exam + s)]) {
        const [attributeName, attributeValue] = entry.split('=')
        const same = a => a.attributeName === attributeName && a.attributeValue === attributeValue
        if (attrs.some(same)) continue
        await api('/admin/attribute/add', admin, { attributeName, attributeValue })
        const added = (await api('/admin/attribute/list?pageSize=1000', admin)).find(same)
        temp.push(added.attributeId)
    }
    const second = (await doctor({ op: 'LIST' })).hospitals[0].id
    assert.notEqual(hospital, second)
    const files = new Map()
    const save = async (who, code, item, version = 1, local = true) => {
        const name = item + '报告.txt', bytes = Buffer.from('模拟检查报告\n' + item + '（第 ' + version + ' 版）\n')
        const { rid } = await (local ? store : open).store({
            patient: who, hospital: local ? hospital : second, reportNo: code + suffix, version,
            labels: [item === '胃镜' ? gi : heart, exam + item],
        }, packAttachment(name, bytes))
        files.set(rid, { name, bytes })
        return rid
    }
    if (process.env.MEDILINK_ARCHIVE_UI === '1') {
        await save(patient, 'GI', '胃镜')
        await save(patient, 'US', '心脏超声', 1, false)
        const { desktop } = await import('./archive-ui.mjs')
        await desktop({ origin, reader, patient, password, name: '心电图报告.txt', range: true,
            original: Buffer.from('模拟检查报告\n检查项目　心电图\n出具科室　心血管内科\n') })
        return
    }
    const other = await enrollPatient()
    await save(patient, 'ECG', '心电图')
    const ecg = await save(patient, 'ECG', '心电图', 2)
    await save(patient, 'GI', '胃镜')
    await save(patient, 'CAG', '冠脉造影')
    await save(other.patient, 'OTHER', '心电图')
    const us = await save(patient, 'US', '心脏超声', 1, false)
    const list = async fn => (await fn({ op: 'LIST' })).records
    const cutoff = (await list(owner)).find(row => row.rid === us).archived
    assert.ok(Number.isSafeInteger(cutoff))
    await save(patient, 'LATE1', '心电图')
    await save(patient, 'LATE2', '心脏超声', 1, false)
    const current = await list(owner)
    assert.equal(current.length, 7)
    assert.equal(current.filter(r => r.archived <= cutoff && !r.superseded).length, 4)
    const req = await doctor({ op: 'REQUEST', patient, labels, days })
    const seed = (await rpc.call('s2.identity', [{}])).seed
    const sign = async () => seed
    const form = { recipient: reader.username, labels, days, cutoff }
    await assert.rejects(owner({ ...form, op: 'FORM', rid: ecg }), /授权范围/)
    await assert.rejects(owner({ ...form, op: 'FORM', cutoff: Date.now() + 60000 }), /归档截止时间/)
    const approved = await grant.authorize({ ref: req.ref, cutoff }, sign)
    assert.equal(approved.ref, req.ref)
    assert.ok(!approved.rid && approved.cutoff === cutoff)
    const verify = (items, a, b) => assert.deepEqual(items.map(i => i.rid).sort(), [a, b].sort())
    const hits = await open.screen(approved)
    verify(hits, ecg, us)
    assert.equal(hits.find(i => i.rid === ecg).version, 2)
    assert.equal(hits.find(i => i.rid === us).archived, cutoff)
    assert.equal(new Set(hits.map(i => i.hospital)).size, 2)
    for (const item of hits) assert.deepEqual(await open.open(item), files.get(item.rid))
    t.diagnostic('两院 8 份模拟报告，4 份候选，心电图第 2 版和截止时刻的心脏超声均恢复原件')
    const direct = await grant.authorize(form, sign)
    verify(await open.screen(direct), ecg, us)
    const empty = await grant.authorize({ ...form, cutoff: Math.min(...current.map(r => r.archived)) - 1 }, sign)
    assert.deepEqual(await open.screen(empty), [])
    const stop = createArchiveFlow(async body => {
        if (body.op === 'RELEASE') await owner({ op: 'REVOKE', ref: approved.ref })
        return doctor(body)
    }, rpc.call)
    const before = await open.screen(approved)
    await assert.rejects(stop.open(before[0]), /有效授权/)
    await assert.rejects(open.open(before[1]), /有效授权/)
    await assert.rejects(open.screen(approved), /有效授权/)
    const active = await open.screen(direct)
    assert.deepEqual(await open.open(active.find(i => i.rid === us)), files.get(us))
    await save(patient, 'ECG', '心电图', 3)
    await assert.rejects(open.open(active.find(i => i.rid === ecg)), /当前授权范围/)
    assert.deepEqual((await open.screen(direct)).map(i => i.rid), [us])
    t.diagnostic('主动授权、空清单、部分解密后撤销、独立授权和清单生成后更正均符合预期')
    if (!process.env.MEDILINK_SCOPE_REPORT) return

    // 单独建立计时样本。每个规模仅两份符合条件，后续只增加未匹配的报告。
    const bench = await enrollPatient()
    const requester = post(bench.token), grants = createArchiveFlow(requester, rpc.call)
    const signing = (await rpc.call('s2.identity', [{}])).seed
    const a = await save(bench.patient, 'BENCH-A', '心电图')
    const b = await save(bench.patient, 'BENCH-B', '心脏超声', 1, false)
    let count = 2
    const csv = ['candidates,round,hits,screen_ms,open_two_ms,total_ms,bytes_equal']
    for (const size of [4, 8, 16]) {
        while (count < size) await save(bench.patient, 'BENCH-' + ++count, count % 2 ? '胃镜' : '冠脉造影')
        const reports = await list(requester)
        assert.equal(reports.length, size)
        const token = await grants.authorize({ ...form, cutoff: Math.max(...reports.map(r => r.archived)) }, async () => signing)
        for (let i = 0; i <= 10; i++) {
            const start = performance.now()
            const rows = await open.screen(token)
            const split = performance.now()
            const recovered = []
            for (const row of rows) recovered.push(await open.open(row))
            const end = performance.now()
            verify(rows, a, b)
            rows.forEach((row, j) => assert.deepEqual(recovered[j], files.get(row.rid)))
            if (i) csv.push([size, i, rows.length, ...[split-start, end-split, end-start].map(v => v.toFixed(4)), 1].join(','))
        }
        t.diagnostic(size + ' 份候选，预热 1 轮、实测 10 轮，逐份检查文件名和原件字节')
    }
    await writeFile(process.env.MEDILINK_SCOPE_REPORT, csv.join('\n') + '\n', 'utf8')
}
