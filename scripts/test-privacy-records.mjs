import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createHospitalApprover, createTestDoctor } from './medical-demo/hospital-approver.mjs';

const base = 'http://127.0.0.1:8082';
async function api(url, token, body) {
    const response = await fetch(base + url, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30000)
    });
    assert.equal(response.status, 200, url);
    return response.json();
}

test('有效任职决定报告医院，跨院兼任可登记，离岗后不能新增或作废', async t => {
    const { demoPassword } = JSON.parse(await readFile(new URL('../.local/local-secrets.json', import.meta.url), 'utf8'));
    const login = async username => {
        const result = await api('/user/login', null, { username, password: demoPassword });
        assert.equal(result.code, 0, result.message);
        return result.data;
    };
    const allowed = async (...args) => {
        const reply = await api(...args);
        assert.equal(reply.code, 0, reply.message);
        return reply.data;
    };
    const platform = await login('medadmin');
    const attrs = await allowed('/admin/attribute/list?pageSize=1000', platform);
    const hospitals = ['云州市中心医院', '海川大学附属第一医院'];
    const ids = hospitals.map(name => attrs.find(a => a.attributeName === '医院' && a.attributeValue === name).attributeId);
    const [a, b] = await Promise.all(ids.map(id => createHospitalApprover(t, allowed, platform, id)));
    const sender = await createTestDoctor(t, allowed, platform, a);
    const colleague = await createTestDoctor(t, allowed, platform, a);
    const doctor = sender.token;
    const [jobA, jobB] = hospitals.map(h => [h, '心血管内科', '主治医师']);
    const record = (user, data) => api('/privacy/records', user, data);
    const draft = {
        op: 'IMPORT', sourceRecordNo: 'S1-TEST-' + randomUUID(), patientNo: 'TEST-P1', versionNo: 1,
        contentHash: createHash('sha256').update('合成转诊病历').digest('hex')
    };
    assert.notEqual((await record(null, draft)).code, 0);
    assert.match((await record(doctor, draft)).message, /有效任职/);
    await sender.processJob(a, 'ENTRY', jobA);
    await colleague.processJob(a, 'ENTRY', jobA);
    const imported = await Promise.all(Array.from({ length: 4 }, () => record(doctor, draft)));
    for (const result of imported) assert.equal(result.code, 0, result.message);
    const id = imported[0].data;
    assert.equal(typeof id, 'string');
    assert.ok(id.length);
    assert.ok(imported.every(result => result.data === id));
    for (const change of [{ patientNo: 'TEST-P2' }, { contentHash: '0'.repeat(64) }]) {
        assert.match((await record(doctor, { ...draft, ...change })).message, /不一致/);
    }
    assert.match((await record(colleague.token, draft)).message, /其他医生登记/);
    const otherDraft = { ...draft, hospitalId: ids[1] };
    assert.match((await record(doctor, otherDraft)).message, /无权/);
    await allowed('/privacy/appointment-requests', b.token, { op: 'ENROLL', username: sender.username });
    await sender.processJob(b, 'ENTRY', jobB);
    assert.ok(!(await allowed('/user/', doctor)).attributes.some(row => row.attributeValue === hospitals[1]));
    assert.match((await record(doctor, draft)).message, /选择/);
    const second = await allowed('/privacy/records', doctor, otherDraft);
    assert.notEqual(second, id);
    await sender.processJob(b, 'LEAVE', jobB);
    assert.match((await record(doctor, { op: 'INVALIDATE', recordId: second })).message, /无权/);
    const invalidate = { op: 'INVALIDATE', recordId: id };
    assert.match((await record(colleague.token, invalidate)).message, /无权/);
    for (let i = 0; i < 2; i++) assert.equal((await record(doctor, invalidate)).data, id);
    assert.match((await record(doctor, draft)).message, /已作废/);
    const corrected = await record(doctor, { ...draft, versionNo: 2 });
    assert.equal(corrected.code, 0, corrected.message);
    assert.notEqual(corrected.data, id);
    await sender.processJob(a, 'LEAVE', jobA);
    assert.match((await record(doctor, { op: 'INVALIDATE', recordId: corrected.data })).message, /有效任职/);
    assert.match((await record(doctor, { ...draft, versionNo: 3 })).message, /有效任职/);
});
