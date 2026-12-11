import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const local = path.join(root, '.local');
const tools = JSON.parse(await readFile(path.join(local, 'tools.json'), 'utf8'));
const { demoPassword } = JSON.parse(await readFile(path.join(local, 'local-secrets.json'), 'utf8'));
const work = path.join(local, 'smoke');
await mkdir(work, { recursive: true });
const base = 'http://127.0.0.1:8082';

async function api(route, token, body, method = body ? 'POST' : 'GET') {
  const response = await fetch(base + route, {
    method,
    headers: { ...(token ? { Authorization: token } : {}), ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(response.status, 200, `${route}: HTTP ${response.status}`);
  const result = await response.json();
  assert.equal(result.code, 0, `${route}: ${result.message}`);
  return result.data;
}

async function binary(route, token) {
  const response = await fetch(base + route, { headers: { Authorization: token }, signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, route);
  assert(!response.headers.get('content-type')?.includes('application/json'), `${route} returned an error instead of a file`);
  return Buffer.from(await response.arrayBuffer());
}

const users = {};
for (const username of ['drwang01', 'drchen01', 'drli01']) {
  const token = await api('/user/login', null, { username, password: demoPassword });
  const info = await api('/user/', token);
  assert.equal(info.username, username);
  assert(info.rootFileId, 'Root folder missing');
  const sk = path.join(work, `${username}.sk`);
  await writeFile(sk, await binary('/cpabe/getSK', token));
  users[username] = { token, info, sk };
  console.log(`PASS login + user info + private key: ${username}`);
}
const badLogin = await fetch(base + '/user/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'drchen01', password: 'WrongPassword!' }),
});
assert.notEqual((await badLogin.json()).code, 0, 'Wrong password was accepted');
console.log('PASS wrong password rejected');

const owner = users.drchen01;
const filename = `local-smoke-${Date.now()}.txt`;
const content = Buffer.concat([Buffer.from('MediLink 本地上传与解密验证\n', 'utf8'), randomBytes(128)]);
const form = new FormData();
form.set('filename', filename);
form.set('identifier', createHash('md5').update(content).digest('hex'));
form.set('totalSize', String(content.length));
form.set('parentId', owner.info.rootFileId);
form.set('encrypted', 'false');
form.set('file', new Blob([content]), filename);
await api('/file/upload', owner.token, form);
const files = await api(`/files?parentId=${encodeURIComponent(owner.info.rootFileId)}`, owner.token);
const uploaded = files.find(file => file.filename === filename);
assert(uploaded, 'Uploaded file not listed');
assert.deepEqual(await binary(`/file/download?fileId=${encodeURIComponent(uploaded.fileId)}`, owner.token), content);
console.log('PASS upload + list + download: byte-for-byte match');

const pkResponse = await api('/cpabe/getPK', owner.token);
const pk = path.join(work, 'pk.properties');
await writeFile(pk, Object.entries(pkResponse).map(([key, value]) => `${key === 'h' ? key : key.toUpperCase()}=${value}`).join('\n'));
const input = path.join(work, 'original.txt');
const encrypted = path.join(work, 'encrypted.ct');
const ct = path.join(work, 'key.ct');
const decrypted = path.join(work, 'decrypted.txt');
const bp = path.join(root, 'desktop-client/electron/res/pairingParameters.properties');
await writeFile(input, content);

const java = spawn(tools.java, ['-Dfile.encoding=UTF-8', '-jar', path.join(root, 'desktop-client/electron/res/CPABE.jar')], { cwd: work, windowsHide: true });
let sequence = 0;
const pending = new Map();
let stderr = '';
java.stderr.on('data', data => { stderr += data; });
readline.createInterface({ input: java.stdout }).on('line', line => {
  let response;
  try { response = JSON.parse(line); } catch { return; }
  const request = pending.get(response.id);
  if (!request) return;
  pending.delete(response.id);
  clearTimeout(request.timer);
  if (response.status === 'success') request.resolve(response.result);
  else request.reject(new Error(response.result));
});
function rpc(method, params) {
  return new Promise((resolve, reject) => {
    const id = sequence++;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out: ${stderr}`)); }, 30000);
    pending.set(id, { resolve, reject, timer });
    java.stdin.write(JSON.stringify({ id, method, params }) + '\n');
  });
}
const encode = encodeURIComponent;
try {
  const attribute = owner.info.attributes.find(a => a.attributeName === '科室').attributeId;
  const tree = { __type: 'com.example.Tree', root: 0, nodes: [{ __type: 'com.example.Node', att: encode(attribute) }] };
  const secret = randomBytes(12).toString('base64');
  await rpc('encryptFile', [input, encrypted, secret].map(encode));
  await rpc('encrypt', [encode(bp), encode(secret), tree, encode(pk), encode(ct)]);
  const receiver = users.drwang01;
  const recovered = await rpc('decrypt', [encode(bp), tree, encode(ct), encode(receiver.sk), receiver.info.attributes.map(a => encode(a.attributeId)), encode(demoPassword)]);
  assert.equal(recovered, secret, 'CP-ABE returned the wrong AES key');
  await rpc('decryptFile', [encrypted, decrypted, recovered].map(encode));
  assert.deepEqual(await readFile(decrypted), content);
  console.log('PASS AES + CP-ABE cross-user encryption/decryption: byte-for-byte match');
  const outsider = users.drli01;
  let deniedKey;
  try {
    deniedKey = await rpc('decrypt', [encode(bp), tree, encode(ct), encode(outsider.sk), outsider.info.attributes.map(a => encode(a.attributeId)), encode(demoPassword)]);
  } catch { /* The engine may reject, or return a non-matching group element. */ }
  assert.notEqual(deniedKey, secret, 'A user without the policy attributes recovered the AES key');
  console.log('PASS user with non-matching attributes cannot recover the encryption key');
} finally {
  java.stdin.end();
  java.kill();
}
await api('/file', owner.token, { fileIds: uploaded.fileId }, 'DELETE');
const remaining = await api(`/files?parentId=${encodeURIComponent(owner.info.rootFileId)}`, owner.token);
assert(!remaining.some(file => file.fileId === uploaded.fileId), 'Deleted test file still visible');
console.log('PASS test upload moved to recycle bin');
console.log('All local smoke checks passed.');
