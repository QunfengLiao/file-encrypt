import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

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

test('已登录医生登记、复用与作废本院的报告版本', async () => {
    const { demoPassword } = JSON.parse(await readFile(new URL('../.local/local-secrets.json', import.meta.url), 'utf8'));
    const login = async username => {
        const result = await api('/user/login', null, { username, password: demoPassword });
        assert.equal(result.code, 0, result.message);
        return result.data;
    };
    const doctor = await login('drchen01'), colleague = await login('drliu01'), external = await login('drwang01');
    const record = (user, data) => api('/privacy/records', user, data);
    const draft = {
        op: 'IMPORT', sourceRecordNo: 'S1-TEST-' + randomUUID(), patientNo: 'TEST-P1', versionNo: 1,
        contentHash: createHash('sha256').update('合成转诊病历').digest('hex')
    };
    assert.notEqual((await record(null, draft)).code, 0);
    const imported = await Promise.all(Array.from({ length: 4 }, () => record(doctor, draft)));
    for (const result of imported) assert.equal(result.code, 0, result.message);
    const id = imported[0].data;
    assert.equal(typeof id, 'string');
    assert.ok(id.length);
    assert.ok(imported.every(result => result.data === id));
    for (const change of [{ patientNo: 'TEST-P2' }, { contentHash: '0'.repeat(64) }]) {
        assert.match((await record(doctor, { ...draft, ...change })).message, /不一致/);
    }
    const otherHospital = (await api('/user/', external)).data.attributes.find(a => a.attributeName === '医院');
    assert.match((await record(doctor, { ...draft, hospitalId: otherHospital.attributeId })).message, /无权/);
    const invalidate = { op: 'INVALIDATE', recordId: id };
    for (const user of [colleague, external])
        assert.match((await record(user, invalidate)).message, /无权/);
    for (let i = 0; i < 2; i++) assert.equal((await record(doctor, invalidate)).data, id);
    assert.match((await record(doctor, draft)).message, /已作废/);
    const corrected = await record(doctor, { ...draft, versionNo: 2 });
    assert.equal(corrected.code, 0, corrected.message);
    assert.notEqual(corrected.data, id);
    assert.equal((await record(doctor, { op: 'INVALIDATE', recordId: corrected.data })).code, 0);
});
