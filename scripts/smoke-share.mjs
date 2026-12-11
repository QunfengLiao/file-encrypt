// Exercises real HTTP storage/sharing and the desktop Java bridge methods.
// Demo logins replace the demo accounts' existing sessions. Test files are recycled.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { directoryToCryptoTree, toCryptoTree } from '../desktop-client/src/utils/cpabe/tree.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const local = path.join(root, '.local');
const tools = JSON.parse(await readFile(path.join(local, 'tools.json'), 'utf8'));
const { demoPassword } = JSON.parse(await readFile(path.join(local, 'local-secrets.json'), 'utf8'));
const work = path.join(local, 'smoke-share', String(Date.now()));
await mkdir(path.join(work, '.medilink'), { recursive: true });
const base = 'http://127.0.0.1:8082';
const createdFiles = [], createdShares = [];
const report = [];
const pass = (name, details = {}) => { report.push({ name, ...details }); console.log(`PASS ${name}`); };

async function api(route, token, body, method = body ? 'POST' : 'GET') {
  const response = await fetch(base + route, {
    method, headers: { ...(token ? { Authorization: token } : {}), ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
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
  assert(!response.headers.get('content-type')?.includes('application/json'), `${route}: expected file bytes`);
  return Buffer.from(await response.arrayBuffer());
}

const java = spawn(tools.java, ['-Dfile.encoding=UTF-8', '-jar', path.join(root, 'desktop-client/electron/res/CPABE.jar')], { cwd: work, windowsHide: true });
let nextId = 0, stderr = '';
const pending = new Map();
java.stderr.on('data', chunk => { stderr += chunk; });
readline.createInterface({ input: java.stdout }).on('line', line => {
  const response = JSON.parse(line);
  const callback = pending.get(response.id);
  if (!callback) return;
  clearTimeout(callback.timer); pending.delete(response.id);
  response.status === 'success' ? callback.resolve(response.result) : callback.reject(new Error(response.result));
});
const rpc = (method, params) => new Promise((resolve, reject) => {
  const id = nextId++;
  const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out: ${stderr}`)); }, 30000);
  pending.set(id, { resolve, reject, timer });
  java.stdin.write(JSON.stringify({ id, method, params }) + '\n');
});

// Invoke the actual bridge object, injecting only its process transport and paths.
const bridgeSource = await readFile(path.join(root, 'desktop-client/electron/controller/CPABEController.js'), 'utf8');
const bridge = new Function('callJavaMethod', 'FileController', 'path', 'resourceDirectory', 'ipcMain',
  bridgeSource.slice(bridgeSource.indexOf('export const CPABEController =')).replace('export const CPABEController =', 'return'))(
  rpc, { getUserHomePath: () => work }, path, path.join(root, 'desktop-client/electron/res'), {});
let activeUser;
const window = {
  CPABEAPI: {
    getPKFileName: () => bridge.getPKFileName(), getBPFileName: () => bridge.getPairingParametersFileName(),
    getCTFileName: username => bridge.getCTFileName(username), getSKFileName: username => bridge.getSKFileName(username),
    getTemporaryEncryptFileName: () => bridge.getTemporaryEncryptFileName(),
    fileEncrypt: (...args) => bridge.FileEncrypt(...args), fileDecrypt: (...args) => bridge.FileDecrypt(...args),
    cpabeEncrypt: (...args) => bridge.CPABEEncrypt(...args), cpabeDecrypt: (...args) => bridge.CPABEDecrypt(...args),
  }, configAPI: { getConfig: async () => demoPassword },
};
const commonSource = (await readFile(path.join(root, 'desktop-client/src/utils/common/index.js'), 'utf8'))
  .replace(/^import .*\r?\n/gm, '').replace('export default panUtil', 'return panUtil');
const util = new Function('getToken', 'window', commonSource)(() => activeUser.token, window);
const encode = encodeURIComponent;
const users = {};

async function upload(filename, content, parentId, encrypted, chunked = false) {
  const identifier = createHash('md5').update(content).digest('hex');
  const chunkSize = 1024 * 1024, totalChunks = Math.ceil(content.length / chunkSize);
  for (let number = 1; number <= (chunked ? totalChunks : 1); number++) {
    const part = chunked ? content.subarray((number - 1) * chunkSize, number * chunkSize) : content;
    const body = new FormData();
    for (const [key, value] of Object.entries({ filename, identifier, parentId, encrypted, totalSize: content.length,
      chunkNumber: number, chunkSize, currentChunkSize: part.length, totalChunks })) body.set(key, String(value));
    body.set('file', new Blob([part]), filename);
    await api(chunked ? '/file/chunk-upload' : '/file/upload', activeUser.token, body);
  }
  let file;
  if (chunked) file = await api('/file/merge', activeUser.token, { filename, identifier, parentId, encrypted, totalSize: content.length });
  else file = (await api(`/files?parentId=${encode(parentId)}`, activeUser.token)).find(f => f.filename === filename);
  assert(file?.fileId, 'Uploaded file ID missing');
  createdFiles.push({ token: activeUser.token, fileId: file.fileId });
  return file;
}

async function roundTrip(label, directory, expression, receiver, content) {
  activeUser = users.drchen01;
  const filename = `${path.basename(work)}-${label}.txt`;
  const original = await upload(filename, content, activeUser.info.rootFileId, false);
  const input = path.join(work, `${label}-original.txt`);
  await writeFile(input, await binary(`/file/download?fileId=${encode(original.fileId)}`, activeUser.token));
  // The Vue API supplies an encoded expression as an Axios query parameter;
  // Axios encodes it again, then Spring and the controller each decode once.
  const preview = await api(`/strategy2tree?strategyString=${encode(encode(expression))}`, activeUser.token);
  const visualTree = directoryToCryptoTree(directory), textTree = toCryptoTree(preview.tree);
  assert.deepEqual(textTree, visualTree, 'Text and visual policy use different attributes/order');
  const encrypted = await util.encryptFile(input, activeUser.info.username, visualTree);
  const encryptedBytes = await readFile(encrypted.encryptedFileName);
  assert.notDeepEqual(encryptedBytes, content);
  const uploaded = await upload(filename, encryptedBytes, '-10', true, true);
  assert.equal(uploaded.encrypted, true);
  const ct = new FormData();
  ct.set('filename', filename); ct.set('totalSize', String((await readFile(encrypted.ctFileName)).length));
  ct.set('originalFileId', uploaded.fileId); ct.set('file', new Blob([await readFile(encrypted.ctFileName)]), 'key.properties');
  await api('/cpabe/saveCipher', activeUser.token, ct);
  const share = await api('/share', activeUser.token, { shareStrategy: encode(expression), shareDayType: 1, shareFileIds: uploaded.fileId });
  createdShares.push({ token: activeUser.token, shareId: share.shareId });
  const shares = await api('/share/toMe', receiver.token);
  const row = shares.find(item => item.shareId === share.shareId);
  assert.equal(row?.fileId, uploaded.fileId, 'Receiver share not linked to ciphertext');
  // Preview must not replace the cached strategy's machine attribute IDs.
  await api(`/treemap?shareId=${encode(share.shareId)}`, receiver.token);
  const strategy = await api(`/cpabe/getStrategy?shareId=${encode(share.shareId)}`, receiver.token);
  assert.deepEqual(toCryptoTree(strategy), visualTree);
  const ctPath = await bridge.getCTFileName(receiver.info.username);
  const output = path.join(work, `${label}-downloaded.txt`);
  await writeFile(ctPath, await binary(`/cpabe/getCipher?fileId=${encode(row.fileId)}`, receiver.token));
  await writeFile(output, await binary(`/share/file/download?fileId=${encode(row.fileId)}&shareId=${encode(row.shareId)}`, receiver.token));
  await util.decryptFile(ctPath, output, receiver.info.attributes.map(a => encode(a.attributeId)), receiver.info.username, toCryptoTree(strategy));
  assert.deepEqual(await readFile(output), content);
  const sha256 = createHash('sha256').update(content).digest('hex');
  pass(`${label}: original upload → chunked ciphertext → CT → share → receiver list → download → decrypt`, {
    bytes: content.length, chunks: Math.ceil(encryptedBytes.length / (1024 * 1024)), sha256,
  });
  return { strategy, tree: visualTree, ctPath, output, content };
}

try {
  for (const username of ['drchen01', 'drwang01', 'drli01']) {
    const token = await api('/user/login', null, { username, password: demoPassword });
    const info = await api('/user/', token);
    await writeFile(await bridge.getSKFileName(username), await binary('/cpabe/getSK', token));
    users[username] = { token, info };
  }
  activeUser = users.drchen01;
  const pk = await api('/cpabe/getPK', activeUser.token);
  await writeFile(await bridge.getPKFileName(), Object.entries(pk).map(([key, value]) => `${key === 'h' ? key : key.toUpperCase()}=${value}`).join('\n'));
  const find = (name, value) => users.drwang01.info.attributes.find(a => a.attributeName === name && a.attributeValue === value).attributeId;
  const cardiology = find('科室', '心血管内科'), hospital = find('医院', '海川大学附属第一医院'), chief = find('职称', '主任医师');
  const leaf = attributeId => ({ attributeId });
  const orDirectory = [{ attributeId: 'or', children: [leaf(cardiology), leaf(chief)] }];
  const orResult = await roundTrip('visual-or', orDirectory, `( ${cardiology} or ${chief} )`, users.drwang01,
    Buffer.concat([Buffer.from('虚构会诊资料：跨医院完整分享验证\n'), randomBytes(1024 * 1024 + 137)]));
  const nested = [{ attributeId: 'or', children: [{ attributeId: 'and', children: [leaf(cardiology), leaf(hospital)] }, leaf(chief)] }];
  await roundTrip('nested-and-or', nested, `( ( ${cardiology} and ${hospital} ) or ${chief} )`, users.drwang01, randomBytes(257));
  const all = [{ attributeId: 'and', children: [leaf(cardiology), leaf(hospital), leaf(chief)] }];
  const andResult = await roundTrip('three-way-and', all, `( ${cardiology} and ${hospital} and ${chief} )`, users.drwang01, randomBytes(513));
  await roundTrip('single-text-attribute', [leaf(chief)], '职称:主任医师', users.drwang01, Buffer.from('单属性文本策略验证'));

  await assert.rejects(util.decryptFile(andResult.ctPath, andResult.output, users.drchen01.info.attributes.map(a => encode(a.attributeId)), 'drchen01', andResult.tree), /属性不满足/);
  pass('AND rejects a doctor from the wrong hospital and medical rank');
  await assert.rejects(bridge.CPABEDecrypt(await bridge.getPairingParametersFileName(), orResult.tree, orResult.ctPath,
    await bridge.getSKFileName('drwang01'), users.drwang01.info.attributes.map(a => encode(a.attributeId)), 'wrong-password'), /解密失败/);
  pass('wrong SK password returns an RPC error');

  const n = orResult.tree.nodes.length;
  const reversed = { root: n - 1, nodes: [...orResult.tree.nodes].reverse().map(node => node.children
    ? { ...node, children: node.children.map(i => n - 1 - i) } : { ...node }) };
  const nonzeroCt = path.join(work, 'nonzero-root.ct');
  await bridge.CPABEEncrypt(await bridge.getPairingParametersFileName(), 'root+password!123', reversed, await bridge.getPKFileName(), nonzeroCt);
  assert.equal(await bridge.CPABEDecrypt(await bridge.getPairingParametersFileName(), reversed, nonzeroCt,
    await bridge.getSKFileName('drwang01'), users.drwang01.info.attributes.map(a => encode(a.attributeId)), demoPassword), 'root+password!123');
  pass('Java handles a nonzero root in both encryption and decryption');

  const invalid = path.join(work, 'truncated.ct');
  await writeFile(invalid, Buffer.from('truncated ciphertext'));
  const before = await readFile(invalid);
  await assert.rejects(bridge.FileDecrypt(invalid, invalid, 'secret'), /解密失败/);
  assert.deepEqual(await readFile(invalid), before);
  pass('truncated AES file returns an error and preserves ciphertext');
  await assert.rejects(bridge.CPABEEncrypt(await bridge.getPairingParametersFileName(), 'secret', { root: 0, nodes: [{ gate: [1, 1], children: [0] }] }, await bridge.getPKFileName(), nonzeroCt), /无效索引或重复节点/);
  await bridge.FileEncrypt(invalid, path.join(work, 'after-error.ct'), 'secret');
  pass('invalid policy reports an RPC error; Java process stays alive');
} finally {
  for (const share of createdShares.reverse()) await api('/share', share.token, { shareIds: share.shareId }, 'DELETE');
  for (const file of createdFiles.reverse()) await api('/file', file.token, { fileIds: file.fileId }, 'DELETE');
  for (const { timer } of pending.values()) clearTimeout(timer);
  java.stdin.end(); java.kill();
  await writeFile(path.join(work, 'report.json'), JSON.stringify({ report, recycledFiles: createdFiles.length, cancelledShares: createdShares.length }, null, 2));
}
console.log(`All share checks passed. Report: ${path.join(work, 'report.json')}`);
