import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { demoPassword } = JSON.parse(await readFile(new URL('../.local/local-secrets.json', import.meta.url), 'utf8'));
const base = 'http://127.0.0.1:8082';
async function request(route, token, body) {
  const response = await fetch(base + route, { method: body ? 'POST' : 'GET', headers: { ...(token ? { Authorization: token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200);
  return response.json();
}
assert.equal((await request('/workspace/overview')).code, 10, 'statistics must require login');
const login = await request('/user/login', null, { username: 'drdu01', password: demoPassword });
assert.equal(login.code, 0, login.message);
const token = typeof login.data === 'string' ? login.data : login.data.token;
const response = await request('/workspace/overview', token);
assert.equal(response.code, 0, response.message);
const data = response.data;
assert.equal(data.networkAvailable, true);
assert.ok(data.totals.hospitals >= 6);
assert.ok(data.totals.departments >= 9);
assert.ok(data.totals.members >= 27);
assert.ok(data.totals.files >= 242);
assert.ok(data.totals.activeShares >= 54);
for (const groups of [data.hospitals, data.departments]) {
  for (const key of ['files', 'members']) assert.equal(groups.reduce((n, group) => n + group[key], 0), data.totals[key], `${key} group total`);
  assert.equal(groups.reduce((n, group) => n + group.shares, 0), data.totals.activeShares);
}
assert.equal(data.documentTypes.reduce((n, type) => n + type.value, 0), data.totals.files);
assert.equal(Object.values(data.shareStatus).reduce((a, b) => a + b, 0), data.totals.shares);
assert.equal(data.trend.length, 30);
assert.equal(new Set(data.trend.map(day => day.date)).size, 30);
for (const day of data.trend) {
  assert.ok(Number.isInteger(day.files) && day.files >= 0);
  assert.ok(Number.isInteger(day.shares) && day.shares >= 0);
}
assert.ok(data.trend.reduce((n, day) => n + day.files, 0) <= data.totals.files);
assert.ok(data.trend.reduce((n, day) => n + day.shares, 0) <= data.totals.shares);
const serialized = JSON.stringify(data);
for (const privateField of ['userId', 'fileId', 'filename', 'shareStrategy', 'realPath', 'token']) assert.ok(!serialized.includes(`"${privateField}"`), `no raw ${privateField} in global aggregates`);
const incoming = await request('/share/toMe', token);
assert.equal(incoming.code, 0);
assert.equal(incoming.data.length, 0, 'pending doctor receives no files despite access to aggregate demo statistics');
console.log('PASS: login gate, live aggregate totals, 30-day series, no individual records, pending-account isolation');
console.log(JSON.stringify(data.totals));
