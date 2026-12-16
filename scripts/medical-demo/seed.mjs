// Seed through the same HTTP API and Java cryptography used by the desktop client.
// Idempotent by account, folder and filename; existing files and shares are preserved.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { toCryptoTree } from '../../desktop-client/src/utils/cpabe/tree.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const local = path.join(root, '.local');
const work = path.join(local, 'medical-demo');
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const catalog = await readJson(path.join(root, 'server/hospital-server/src/main/resources/demo/medical-demo.json'));
const assets = await readJson(path.join(work, 'assets.json'));
const tools = await readJson(path.join(local, 'tools.json'));
const { demoPassword } = await readJson(path.join(local, 'local-secrets.json'));
const base = 'http://127.0.0.1:8082', encode = encodeURIComponent;
const stateFile = path.join(work, 'shares.json');
const state = await readJson(stateFile).catch(error => { if (error.code === 'ENOENT') return {}; throw error; });
const report = { accounts: 0, folders: 0, originalFiles: 0, shares: 0, createdFiles: 0, createdShares: 0, checks: [] };
await mkdir(path.join(work, 'crypto'), { recursive: true });

async function api(route, token, body, retried = false) {
  const response = await fetch(base + route, {
    method: body ? 'POST' : 'GET', headers: { ...(token ? { Authorization: token } : {}),
      ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  assert.equal(response.status, 200, `${route}: HTTP ${response.status}`);
  const result = await response.json();
  // Demo accounts have one active session. Recover once if a client logs in during the import.
  if (result.code === 10 && token && !retried) {
    const user = Object.values(users).find(item => item.token === token);
    if (user) {
      user.token = await api('/user/login', null, { username: user.info.username, password: demoPassword });
      return api(route, user.token, body, true);
    }
  }
  assert.equal(result.code, 0, `${route}: ${result.message}`);
  return result.data;
}
async function binary(route, token) {
  const response = await fetch(base + route, { headers: { Authorization: token }, signal: AbortSignal.timeout(60000) });
  assert.equal(response.status, 200);
  assert(!response.headers.get('content-type')?.includes('application/json'), `Expected file: ${route}`);
  return Buffer.from(await response.arrayBuffer());
}
const users = {}, lists = new Map();
async function files(user, parentId, refresh = false) {
  const key = `${user.info.username}:${parentId}`;
  if (refresh || !lists.has(key)) {
    // -10 is an upload-only sentinel; the list endpoint accepts encrypted IDs or -1 for all.
    const rows = await api(`/files?parentId=${encode(parentId === '-10' ? '-1' : parentId)}`, user.token);
    lists.set(key, rows);
  }
  return lists.get(key);
}
async function upload(user, filename, content, parentId, encrypted = false) {
  const existing = (await files(user, parentId)).find(f => f.filename === filename);
  if (existing) return existing;
  const body = new FormData();
  for (const [key, value] of Object.entries({ filename, parentId, encrypted, totalSize: content.length,
    identifier: createHash('md5').update(content).digest('hex') })) body.set(key, String(value));
  body.set('file', new Blob([content]), filename);
  await api('/file/upload', user.token, body);
  const result = (await files(user, parentId, true)).find(f => f.filename === filename);
  assert(result?.fileId, `Upload missing: ${filename}`);
  assert.equal(result.encrypted, encrypted, 'Upload lost its encryption flag');
  report.createdFiles++;
  return result;
}

const java = spawn(tools.java, ['-Dfile.encoding=UTF-8', '-jar', path.join(root, 'desktop-client/electron/res/CPABE.jar')], { cwd: work, windowsHide: true });
let sequence = 0;
const pending = new Map();
java.stderr.on('data', () => {});
readline.createInterface({ input: java.stdout }).on('line', line => {
  let response;
  try { response = JSON.parse(line); } catch { return; }
  const request = pending.get(response.id);
  if (!request) return;
  clearTimeout(request.timer); pending.delete(response.id);
  response.status === 'success' ? request.resolve(response.result) : request.reject(new Error(response.result));
});
function rpc(method, params) {
  return new Promise((resolve, reject) => {
    const id = sequence++;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out`)); }, 60000);
    pending.set(id, { resolve, reject, timer });
    java.stdin.write(JSON.stringify({ id, method, params }) + '\n');
  });
}
const bp = path.join(root, 'desktop-client/electron/res/pairingParameters.properties');
const pkPath = path.join(work, 'crypto/pk.properties');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

try {
  for (const member of catalog.users) {
    const token = await api('/user/login', null, { username: member.username, password: demoPassword });
    const info = await api('/user/', token);
    assert.equal(info.username, member.username);
    assert(info.attributes.some(a => a.attributeName === '姓名' && a.attributeValue === member.name));
    users[member.username] = { token, info };
    report.accounts++;
  }
  console.log(`Verified ${report.accounts} medical identities.`);
  const adminRows = await api('/admin/user/list?pageNum=1&pageSize=200', users.medadmin.token);
  assert(catalog.users.every(u => adminRows.some(row => row.username === u.username)));
  const attributes = await api('/admin/attribute/list', users.medadmin.token);
  const attr = (name, value) => {
    const item = attributes.find(a => a.attributeName === name && a.attributeValue === value);
    assert(item, `Missing attribute ${name}=${value}`);
    return item.attributeId;
  };
  const pk = await api('/cpabe/getPK', users.drchen01.token);
  await writeFile(pkPath, Object.entries(pk).map(([key, value]) => `${key === 'h' ? key : key.toUpperCase()}=${value}`).join('\n'));
  const folders = new Map();
  for (const item of assets.files) {
    const user = users[item.owner];
    let parentId = user.info.rootFileId;
    if (item.folder) {
      const folderKey = `${item.owner}:${item.folder}`;
      if (!folders.has(folderKey)) {
        let folder = (await files(user, parentId)).find(f => f.filename === item.folder);
        if (!folder) {
          await api('/file/folder', user.token, { parentId, folderName: item.folder });
          folder = (await files(user, parentId, true)).find(f => f.filename === item.folder);
        }
        assert(folder?.fileId, `Folder missing: ${item.folder}`);
        folders.set(folderKey, folder.fileId);
        report.folders++;
      }
      parentId = folders.get(folderKey);
    }
    const content = await readFile(item.path);
    assert.equal(sha(content), item.sha256, `Asset changed: ${item.filename}; regenerate manifest first`);
    await upload(user, item.filename, content, parentId);
    report.originalFiles++;
    if (report.originalFiles % 40 === 0) console.log(`Documents ready: ${report.originalFiles}/${assets.files.length}`);
  }
  const shareLists = new Map();
  for (const caseInfo of catalog.cases) {
    const user = users[caseInfo.owner], receiver = users[caseInfo.receiver];
    const filename = `${caseInfo.id}_授权会诊资料_演示.pdf`;
    if (!shareLists.has(caseInfo.owner)) shareLists.set(caseInfo.owner, await api('/shares', user.token));
    let row = shareLists.get(caseInfo.owner).find(s => s.shareName === filename || s.fileName === filename || s.filename === filename);
    const dept = attr('科室', caseInfo.department), valid = attr('授权状态', '有效授权');
    const hospital = attr('医院', caseInfo.targetHospital), sourceHospital = attr('医院', caseInfo.sourceHospital);
    const chief = attr('职称', '主任医师'), vice = attr('职称', '副主任医师'), attending = attr('职称', '主治医师');
    const expression = caseInfo.index % 3 === 1 ? `( ${hospital} and ${dept} and ${valid} )`
      : caseInfo.index % 3 === 2 ? `( ${dept} and ( ${chief} or ${vice} or ${attending} ) and ${valid} )`
      : `( ( ${hospital} or ${sourceHospital} ) and ${dept} and ${valid} )`;
    if (!row) {
      const tree = toCryptoTree((await api(`/strategy2tree?strategyString=${encode(encode(expression))}`, user.token)).tree);
      const source = assets.files.find(a => a.caseId === caseInfo.id && a.kind === 'pdf');
      const encryptedPath = path.join(work, 'crypto', `${caseInfo.id}.encrypted`);
      const ctPath = path.join(work, 'crypto', `${caseInfo.id}.ct`);
      let existing = (await files(user, '-10')).find(f => f.filename === filename);
      if (existing && !existing.encrypted) {
        // Recover only our own interrupted seed affected by the old upload flag bug.
        assert.equal(sha(await binary(`/file/download?fileId=${encode(existing.fileId)}`, user.token)), sha(await readFile(encryptedPath)));
        const response = await fetch(base + '/file', { method: 'DELETE', headers: { Authorization: user.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ fileIds: existing.fileId }) });
        assert.equal((await response.json()).code, 0);
        await files(user, '-10', true);
        existing = null;
      }
      // Persist cryptographic bytes before upload so an interrupted import can resume safely.
      if (existing) {
        await access(encryptedPath); await access(ctPath);
        assert.equal(sha(await binary(`/file/download?fileId=${encode(existing.fileId)}`, user.token)), sha(await readFile(encryptedPath)), 'Partial share ciphertext differs; refusing to overwrite');
      } else {
        const secret = randomBytes(12).toString('base64');
        await rpc('encryptFile', [source.path, encryptedPath, secret].map(encode));
        await rpc('encrypt', [encode(bp), encode(secret), tree, encode(pkPath), encode(ctPath)]);
      }
      const file = existing || await upload(user, filename, await readFile(encryptedPath), '-10', true);
      const ct = new FormData(), ctBytes = await readFile(ctPath);
      ct.set('filename', filename); ct.set('totalSize', String(ctBytes.length)); ct.set('originalFileId', file.fileId);
      ct.set('file', new Blob([ctBytes]), 'key.properties');
      await api('/cpabe/saveCipher', user.token, ct);
      const share = await api('/share', user.token, { shareStrategy: encode(expression), shareDayType: 0, shareFileIds: file.fileId });
      row = { ...share, fileId: file.fileId, filename };
      report.createdShares++;
    }
    state[caseInfo.id] = { ...row, owner: caseInfo.owner, receiver: caseInfo.receiver, expression };
    await writeFile(stateFile, JSON.stringify(state, null, 2));
    const incoming = await api('/share/toMe', receiver.token);
    assert(incoming.some(s => s.shareId === row.shareId), `Target cannot see ${caseInfo.id}`);
    report.shares++;
    if (report.shares % 9 === 0) console.log(`Encrypted shares ready: ${report.shares}/${catalog.cases.length}`);
  }
  // Check actual downloaded ciphertext and secret keys, not only the API's visibility filter.
  for (const caseId of ['MDT-2026-0001', 'MDT-2026-0002', 'MDT-2026-0003']) {
    const row = state[caseId], receiver = users[row.receiver];
    const incoming = (await api('/share/toMe', receiver.token)).find(s => s.shareId === row.shareId);
    const tree = toCryptoTree(await api(`/cpabe/getStrategy?shareId=${encode(row.shareId)}`, receiver.token));
    const ct = path.join(work, 'crypto', `${caseId}-verify.ct`), encrypted = path.join(work, 'crypto/verify.encrypted');
    const sk = path.join(work, 'crypto/verify.sk'), output = path.join(work, 'crypto/verify.pdf');
    await writeFile(ct, await binary(`/cpabe/getCipher?fileId=${encode(incoming.fileId)}`, receiver.token));
    await writeFile(encrypted, await binary(`/share/file/download?fileId=${encode(incoming.fileId)}&shareId=${encode(row.shareId)}`, receiver.token));
    await writeFile(sk, await binary('/cpabe/getSK', receiver.token));
    const secret = await rpc('decrypt', [encode(bp), tree, encode(ct), encode(sk), receiver.info.attributes.map(a => encode(a.attributeId)), encode(demoPassword)]);
    await rpc('decryptFile', [encrypted, output, secret].map(encode));
    assert.equal(sha(await readFile(output)), assets.files.find(a => a.caseId === caseId && a.kind === 'pdf').sha256);
    for (const username of caseId === 'MDT-2026-0001' ? ['drli01', 'drzhao01'] : ['drli01']) {
      const outsider = users[username];
      assert(!(await api('/share/toMe', outsider.token)).some(s => s.shareId === row.shareId));
      await writeFile(sk, await binary('/cpabe/getSK', outsider.token));
      let denied;
      try { denied = await rpc('decrypt', [encode(bp), tree, encode(ct), encode(sk), outsider.info.attributes.map(a => encode(a.attributeId)), encode(demoPassword)]); } catch { /* Expected attribute mismatch. */ }
      assert.notEqual(denied, secret, `${username} recovered a key without all required attributes`);
      report.checks.push(`${caseId}: ${username} denied by API and actual CP-ABE key recovery`);
    }
    report.checks.push(`${caseId}: allowed recipient decrypted exact PDF (SHA-256 match)`);
  }
  for (const username of ['drdu01', 'medadmin']) {
    const incoming = await api('/share/toMe', users[username].token);
    assert(!incoming.some(s => Object.values(state).some(row => row.shareId === s.shareId)), `${username} unexpectedly received medical shares`);
    report.checks.push(`${username}: no demo medical shares (pending authorization or administrator only)`);
  }
  await writeFile(path.join(work, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  for (const { timer } of pending.values()) clearTimeout(timer);
  java.stdin.end(); java.kill();
}
