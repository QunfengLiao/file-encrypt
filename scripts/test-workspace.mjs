import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { createHospitalApprover, createTestDoctor } from './medical-demo/hospital-approver.mjs';
import { readFile } from 'node:fs/promises';
const { demoPassword } = JSON.parse(await readFile(new URL('../.local/local-secrets.json', import.meta.url), 'utf8'));
const base = 'http://127.0.0.1:8082';
async function request(route, token, body) {
  const response = await fetch(base + route, { method: body ? 'POST' : 'GET', headers: { ...(token ? { Authorization: token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200);
  return response.json();
}

async function api(...args) {
  const response = await request(...args);
  assert.equal(response.code, 0, response.message);
  return response.data;
}
const login = username => api('/user/login', null, { username, password: demoPassword });
const overview = token => api('/workspace/overview', token);
const appointment = (token, input) => api('/privacy/appointment-requests', token, input);

function checkAggregates(data) {
  assert.equal(new Set(data.trend.map(row => row.date)).size, 30);
  assert.equal(data.trend.length, 30);
  assert.equal(data.documentTypes.reduce((n, type) => n + type.value, 0), data.totals.files);
  assert.equal(Object.values(data.shareStatus).reduce((a, b) => a + b, 0), data.totals.shares);
  assert.equal(data.totals.shares, data.totals.fileShares + data.totals.reportShares);
  for (const key of ['files', 'shares']) {
    assert.ok(data.trend.every(day => Number.isInteger(day[key]) && day[key] >= 0));
    assert.ok(data.trend.reduce((n, day) => n + day[key], 0) <= data.totals[key]);
  }
  assert.doesNotMatch(JSON.stringify(data), /"(userId|fileId|filename|shareStrategy|realPath|token|subjectRef|shareCode|keyNo|reason)"/);
}

test('工作台按登录身份限定范围，医生无法切到平台统计', async () => {
  assert.equal((await request('/workspace/overview')).code, 10);
  const doctor = await login('drdu01');
  const mine = await api('/workspace/overview?role=admin&scope=platform&userId=1', doctor);
  assert.equal(mine.scope, 'personal');
  assert.equal(mine.networkAvailable, false);
  assert.deepEqual(mine.hospitals, []);
  assert.deepEqual(mine.departments, []);
  assert.equal(mine.totals.members, undefined);
  assert.equal(mine.totals.received, (await api('/share/toMe', doctor)).length);
  assert.equal(mine.totals.received, 0, '未授权的演示医生没有受邀共享');
  const files = await api('/files?parentId=-1&fileTypes=-1', doctor);
  assert.equal(mine.totals.files, files.filter(file => !Number(file.folderFlag) && !file.encrypted).length);
  checkAggregates(mine);

  const all = await overview(await login('medadmin'));
  assert.equal(all.scope, 'platform');
  assert.equal(all.networkAvailable, true);
  assert.ok(all.totals.hospitals >= 6 && all.totals.departments >= 9 && all.totals.members >= 27);
  assert.ok(all.totals.files >= 242 && all.totals.activeShares >= 54);
  assert.equal(all.totals.opened, undefined);
  for (const groups of [all.hospitals, all.departments]) {
    for (const key of ['files', 'members']) assert.equal(groups.reduce((n, group) => n + group[key], 0), all.totals[key]);
    assert.equal(groups.reduce((n, group) => n + group.shares, 0), all.totals.activeShares);
  }
  checkAggregates(all);
});

test('两院兼任按岗位归属统计，审批、离岗只影响本院', async t => {
  const platform = await login('medadmin');
  const attributes = await api('/admin/attribute/list?pageSize=1000', platform);
  const hospitals = ['云州市中心医院', '海川大学附属第一医院'];
  const createAdmin = name => createHospitalApprover(t, api, platform,
    attributes.find(a => a.attributeName === '医院' && a.attributeValue === name).attributeId);
  const left = await createAdmin(hospitals[0]), right = await createAdmin(hospitals[1]);
  const before = await overview(left.token), other = await overview(right.token);
  const count = (data, name) => data.departments.find(row => row.name === name)?.members || 0;
  const doctor = await createTestDoctor(t, api, platform, left);
  const a = [hospitals[0], '心血管内科', '主治医师'], b = [hospitals[1], '神经内科', '主治医师'];
  await doctor.processJob(left, 'ENTRY', a);
  await doctor.processJob(right, 'ENTRY', b);
  const own = await overview(doctor.token);
  assert.equal(own.totals.opened, 0);
  assert.equal(own.totals.shares, 0);
  const { version } = await appointment(doctor.token, { op: 'CONTEXT' });
  const leave = () => appointment(doctor.token, { op: 'SUBMIT', kind: 'LEAVE', fromJob: a,
    expectedKeyNo: version.keyNo, expectedStatus: version.status, requestRef: randomUUID() });
  const first = await leave();
  const stats = await api('/workspace/overview?scope=platform&hospital=' + encodeURIComponent(hospitals[1]), left.token);
  assert.equal(stats.scope, 'hospital');
  assert.deepEqual(stats.hospitals, []);
  assert.equal(stats.totals.files, undefined);
  assert.equal(stats.totals.doctors, before.totals.doctors + 1);
  assert.equal(stats.totals.onDuty, before.totals.onDuty + 1);
  assert.equal(stats.totals.pending, before.totals.pending + 1);
  assert.equal(stats.totals.entry, before.totals.entry + 1);
  assert.equal(count(stats, a[1]), count(before, a[1]) + 1);
  assert.equal(count(stats, b[1]), count(before, b[1]));
  const otherStats = await overview(right.token);
  assert.equal(otherStats.totals.pending, other.totals.pending);
  assert.equal(count(otherStats, b[1]), count(other, b[1]) + 1);
  assert.doesNotMatch(JSON.stringify(stats), /"(doctorName|subjectRef|reason|keyNo|userId|requestId)"/);
  await appointment(left.token, { op: 'REJECT', requestId: first.requestId, reason: '模拟审批' });
  const second = await leave();
  await appointment(left.token, { op: 'APPROVE', requestId: second.requestId });
  const final = await overview(left.token);
  assert.equal(final.totals.pending, before.totals.pending);
  assert.equal(final.totals.rejected, before.totals.rejected + 1);
  assert.equal(final.totals.handled, before.totals.handled + 3);
  assert.equal(final.totals.leave, before.totals.leave + 1);
  assert.equal(final.totals.onDuty, before.totals.onDuty);
  assert.equal(final.trend.at(-1).submitted, before.trend.at(-1).submitted + 3);
  assert.equal(final.trend.at(-1).handled, before.trend.at(-1).handled + 3);
  assert.deepEqual((await overview(right.token)).totals, otherStats.totals);
});
