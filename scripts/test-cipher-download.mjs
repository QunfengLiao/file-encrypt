// Read-only server integration: use an existing demo share; write only local verification files.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toCryptoTree } from '../desktop-client/src/utils/cpabe/tree.js';
import { parsePolicyText } from '../desktop-client/src/utils/cpabe/text-policy.js';
import { directoryToStrategy } from '../desktop-client/src/utils/cpabe/policy.js';
import { directoryToCryptoTree } from '../desktop-client/src/utils/cpabe/tree.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const local = path.join(root, '.local');
const { demoPassword } = JSON.parse(await readFile(path.join(local, 'local-secrets.json'), 'utf8'));
const tools = JSON.parse(await readFile(path.join(local, 'tools.json'), 'utf8'));
const work = path.join(local, 'cipher-verification', String(Date.now()));
await mkdir(work, { recursive: true });
const base = 'http://127.0.0.1:8082'; let token = '';
async function api(route, body) {
  const response = await fetch(base + route, { method: body ? 'POST' : 'GET', headers: { Authorization: token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  const result = await response.json(); assert.equal(result.code, 0, result.message); return result.data;
}
token = await api('/user/login', { username: 'drliu01', password: demoPassword });
const user = await api('/user/');
const attributes = await api('/user/attribute/list?page=1&pageSize=1000');
for (const expression of ['科室： 心血管内科 and 医院： 青岚区人民医院', '科室:心血管内科 or 医院:青岚区人民医院 and 职称:主任医师', '(科室:心血管内科 OR 医院:青岚区人民医院) AND 职称:主任医师']) {
  const directory = parsePolicyText(expression, attributes);
  const result = await api('/strategy2tree?' + new URLSearchParams({ strategyString: directoryToStrategy(directory) }));
  assert.deepEqual(directoryToCryptoTree(directory), toCryptoTree(result.tree));
}
console.log('PASS: screenshot text and mixed precedence round-trip to identical encryption rows');
const shares = await api('/share/toMe');
const item = shares.find(row => row.fileName.includes('_演示.pdf'));
assert(item, 'No authorized demo PDF share to verify');
const strategy = await api('/cpabe/getStrategy?' + new URLSearchParams({ shareId: item.shareId }));
async function downloadFile(url, filename) {
  const response = await fetch(url, { headers: { Authorization: token }, signal: AbortSignal.timeout(30000) });
  assert(response.ok && !response.headers.get('content-type')?.includes('json'));
  const dest = path.isAbsolute(filename) ? filename : path.join(work, filename);
  await writeFile(dest, Buffer.from(await response.arrayBuffer())); return dest;
}
const sk = await downloadFile(base + '/cpabe/getSK', 'recipient.sk');
const java = spawn(tools.java, ['-Dfile.encoding=UTF-8', '-jar', path.join(root, 'desktop-client/electron/res/CPABE.jar')], { cwd: work, windowsHide: true });
let sequence = 0;
const pending = new Map();
readline.createInterface({ input: java.stdout }).on('line', line => {
  const result = JSON.parse(line), callback = pending.get(result.id);
  if (!callback) return;
  clearTimeout(callback.timer); pending.delete(result.id);
  result.status === 'success' ? callback.resolve(result.result) : callback.reject(new Error(result.result));
});
java.stderr.on('data', () => {});
const rpc = (method, params) => new Promise((resolve, reject) => {
  const id = sequence++, timer = setTimeout(() => { pending.delete(id); reject(new Error('Java verification timed out')); }, 30000);
  pending.set(id, { resolve, reject, timer }); java.stdin.write(JSON.stringify({ id, method, params }) + '\n');
});
const enc = encodeURIComponent;
const window = { configAPI: { getConfig: async () => demoPassword }, fileAPI: { downloadFile, getDownloadPath: async filename => path.join(work, filename) }, CPABEAPI: {
  getCTFileName: async () => path.join(work, 'recipient.ct'), getSKFileName: async () => sk,
  getBPFileName: async () => path.join(root, 'desktop-client/electron/res/pairingParameters.properties'),
  cpabeDecrypt: (bp, tree, ct, key, attrs, password) => rpc('decrypt', [enc(bp), tree, enc(ct), enc(key), attrs, enc(password)]),
  fileDecrypt: (input, output, key) => rpc('decryptFile', [enc(input), enc(output), enc(key)]),
} };
const source = (await readFile(path.join(root, 'desktop-client/src/utils/common/index.js'), 'utf8')).replace(/^import .*\r?\n/gm, '').replace('export default panUtil', 'return panUtil');
const util = new Function('getToken', 'window', source)(() => token, window);
const component = await readFile(path.join(root, 'desktop-client/src/components/buttons/download-share-button/index.vue'), 'utf8');
const handlers = component.slice(component.indexOf('const doDownload ='), component.indexOf('</script>'));
const notifications = [];
const download = new Function('props', 'multipleSelection', 'loading', 'panUtil', 'getToken', 'getStrategy', 'userStore', 'window', 'toCryptoTree', 'ElMessage', `${handlers}; return doDownload;`)(
  {}, { value: [] }, { value: false }, util, () => token, async () => strategy, user, window, toCryptoTree, { success: m => notifications.push(m) });
try {
  await download(item);
  const cipherPath = path.join(work, item.fileName + '.encrypted');
  const plain = await readFile(path.join(work, item.fileName)), cipher = await readFile(cipherPath);
  assert.equal(plain.subarray(0, 5).toString(), '%PDF-'); assert.notDeepEqual(plain, cipher);
  assert.equal(notifications.length, 1);
  console.log('PASS: actual download handler + Java bridge produce a readable PDF and retain a separate .encrypted file');
  user.attributes = [];
  const rejectedItem = { ...item, fileName: 'rejected.pdf' };
  await assert.rejects(download(rejectedItem), /原始密文保留在/);
  assert.deepEqual(await readFile(path.join(work, 'rejected.pdf.encrypted')), cipher);
  await assert.rejects(readFile(path.join(work, 'rejected.pdf')), { code: 'ENOENT' });
  assert.equal(notifications.length, 1, 'failed decryption must not report success');
  console.log('PASS: unsatisfied attributes produce no plaintext; ciphertext bytes remain unchanged');
  await writeFile(path.join(work, 'result.json'), JSON.stringify({ plaintextBytes: plain.length, ciphertextBytes: cipher.length, retainedOnFailure: true }, null, 2));
} finally {
  java.kill(); for (const task of pending.values()) clearTimeout(task.timer);
}
