import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createJavaRpc } from '../desktop-client/electron/controller/javaRpc.js';
import { directoryToCryptoTree, toCryptoTree } from '../desktop-client/src/utils/cpabe/tree.js';

test('桌面密码进程按请求号回传并发结果，退出后可重新启动', async () => {
  const program = `
    const lines = require('node:readline').createInterface({ input: process.stdin });
    lines.on('line', line => {
      const { id, method, params } = JSON.parse(line);
      if (method === 'exit') return process.exit(1);
      if (method === 'hold') return;
      setTimeout(() => console.log(JSON.stringify({ id, status: 'success', result: params[0] })), params[1]);
    });`;
  const rpc = createJavaRpc(process.execPath, ['--input-type=commonjs', '-e', program]);
  try {
    assert.deepEqual(await Promise.all([rpc.call('echo', ['甲', 15]), rpc.call('echo', ['乙', 0])]), ['甲', '乙']);
    await Promise.all([assert.rejects(rpc.call('hold', [])), assert.rejects(rpc.call('exit', []))]);
    assert.equal(await rpc.call('echo', ['重新连接', 0]), '重新连接');
  } finally { rpc.close(); }
});

const attributes = ['software+==', 'teacher/=='];
const directory = [{ attributeId: 'or', children: attributes.map(attributeId => ({ attributeId })) }];
const server = { root: 2, nodes: [{}, { att: attributes[0] }, { gate: [1, 2], children: [1, 3] }, { att: attributes[1] }] };

test('visual and server trees produce identical CP-ABE rows without mutating the source', () => {
  const before = structuredClone(server);
  assert.deepEqual(directoryToCryptoTree(directory), toCryptoTree(server));
  assert.deepEqual(server, before);
  assert.equal(toCryptoTree(server).root, 0);
  assert.deepEqual(toCryptoTree(server).nodes[0].children, [1, 2]);
  assert.equal(toCryptoTree(server).nodes[1].att, encodeURIComponent(attributes[0]));
});

test('invalid indices, cycles and empty attributes fail before invoking Java', () => {
  assert.throws(() => toCryptoTree({ root: 0, nodes: [{ gate: [1, 1], children: [2] }] }));
  assert.throws(() => toCryptoTree({ root: 0, nodes: [{ gate: [1, 1], children: [0] }] }));
  assert.throws(() => directoryToCryptoTree([{ attributeId: '' }]));
});

const commonSource = readFileSync(new URL('../desktop-client/src/utils/common/index.js', import.meta.url), 'utf8')
  .replace(/^import .*\r?\n/gm, '').replace('export default panUtil', 'return panUtil');

test('list actions have their own scrollable column and are available without hovering a name', () => {
  const tables = [
    ['components/file-table', ['download-button', 'rename-button', 'delete-button', 'share-button', 'copy-button', 'transfer-button']],
    ['views/list-page/recycle', ['restoreOneRecycleFile', 'deleteOneRecycleFile']],
    ['views/list-page/share', ['ToViewStrategy', 'cancelShare']],
    ['views/admin/attribute', ['deleteAttribute(row)']],
    ['views/admin/users', ['editUser', 'reSetUserPassword']],
  ];
  for (const [path, actions] of tables) {
    const source = readFileSync(new URL('../desktop-client/src/' + path + '/index.vue', import.meta.url), 'utf8');
    const column = source.match(/<el-table-column\b[^>]*label="操作"[^>]*>[\s\S]*?<\/el-table-column>/)?.[0];
    assert.ok(column, path);
    assert.doesNotMatch(column, /\bfixed\s*=/, path);
    assert.doesNotMatch(source, /@cell-mouse-(enter|leave)/, path);
    for (const action of actions) assert.ok(column.includes(action), path + ' / ' + action);
  }
});

test('CP-ABE errors propagate and prevent the AES step', async () => {
  let aesCalls = 0;
  const api = {
    getBPFileName: async () => '/bp', getSKFileName: async () => '/sk',
    cpabeDecrypt: async () => { throw new Error('属性不满足'); },
    fileDecrypt: async () => { aesCalls++; },
  };
  const util = new Function('getToken', 'window', commonSource)(() => '', {
    CPABEAPI: api, configAPI: { getConfig: async () => 'password' },
  });
  await assert.rejects(util.decryptFile('/ct', '/file', [], 'user', {}), /属性不满足/);
  assert.equal(aesCalls, 0);
  api.cpabeDecrypt = async () => 'secret';
  api.fileDecrypt = async () => { throw new Error('文件损坏'); };
  await assert.rejects(util.decryptFile('/ct', '/file', [], 'user', {}), /文件损坏/);
  api.getPKFileName = api.getCTFileName = api.getTemporaryEncryptFileName = async () => '/file';
  api.fileEncrypt = async () => { throw new Error('加密失败'); };
  await assert.rejects(util.encryptFile('/file', 'user', {}), /加密失败/);
});

const component = readFileSync(new URL('../desktop-client/src/components/buttons/download-share-button/index.vue', import.meta.url), 'utf8');
const handlers = component.slice(component.indexOf('const doDownload ='), component.indexOf('</script>'));

test('download click handler shows failure, never success, and resets loading', async () => {
  for (const stage of ['strategy', 'download', 'decrypt']) {
    const messages = { success: [], error: [] };
    const loading = { value: false };
    const failure = () => { throw new Error(`${stage} failed`); };
    const window = {
      CPABEAPI: { getCTFileName: async () => '/ct' },
      fileAPI: { downloadFile: async () => stage === 'download' ? failure() : '/file.encrypted', getDownloadPath: async () => '/file.txt' },
    };
    const panUtil = {
      getUrlPrefix: () => 'http://localhost', handleId: encodeURIComponent,
      decryptFile: async () => stage === 'decrypt' ? failure() : undefined,
    };
    const factory = new Function('props', 'multipleSelection', 'loading', 'panUtil', 'getToken', 'getStrategy', 'userStore', 'window', 'toCryptoTree', 'ElMessage', `${handlers}; return downloadFile;`);
    const click = factory({ item: { fileId: 'file', shareId: 'share', fileName: 'file.txt' } }, { value: [] }, loading,
      panUtil, () => '', async () => stage === 'strategy' ? failure() : server,
      { username: 'receiver', attributes: [] }, window, toCryptoTree,
      { success: m => messages.success.push(m), error: m => messages.error.push(typeof m === 'string' ? m : m.message) });
    await click();
    assert.deepEqual(messages.success, []);
    assert.equal(messages.error.length, 1);
    assert.ok(messages.error[0].startsWith(`${stage} failed`));
    if (stage === 'decrypt') assert.match(messages.error[0], /原始密文保留在：\/file.encrypted/);
    assert.equal(loading.value, false);
  }
});

const shareComponent = readFileSync(new URL('../desktop-client/src/components/buttons/share-button/index.vue', import.meta.url), 'utf8');
test('CT business errors reject the upload stage and ciphertext is marked encrypted', async () => {
  const code = shareComponent.slice(shareComponent.indexOf('const uploadEncryptedFiles ='), shareComponent.indexOf('const deleteExtraFiles ='));
  let encryptedFlag;
  const upload = new Function('panUtil', 'addFiles', 'axios', 'getToken', `${code}; return uploadEncryptedFiles;`)(
    { getFileByName: async () => new File(['bytes'], 'encrypted'), getUrlPrefix: () => 'http://localhost' },
    async (file, parentId, encrypted) => { encryptedFlag = encrypted; return { code: 0, data: { fileId: 'ciphertext-id' } }; },
    { post: async () => ({ data: { code: 3, message: 'CT 保存失败' } }) }, () => 'token');
  await assert.rejects(upload(['file.txt'], [{ encryptedFileName: '/cipher', ctFileName: '/ct' }]), /CT 保存失败/);
  assert.equal(encryptedFlag, true);
});

test('create-share promise waits for the HTTP result and propagates failure', async () => {
  const code = shareComponent.slice(shareComponent.indexOf('const doShare ='), shareComponent.indexOf('const directoryToTree ='));
  let resolveHttp, rejectHttp;
  const share = new Function('strategyInputType', 'treeDirectory', 'treeToString', 'strategyText', 'shareFileForm', 'panUtil', 'shareService', 'ElMessage', 'loading', 'shareDialogVisible', `${code}; return doShare;`)(
    { value: 'visual' }, { value: [] }, () => 'policy', { value: '' }, { shareDayType: '1' }, { COMMON_SEPARATOR: '__,__' },
    { createShare: (body, resolve, reject) => { resolveHttp = resolve; rejectHttp = reject; } },
    { success: () => {}, error: () => {} }, { value: true }, { value: true });
  let completed = false;
  const pending = share(['file-id']).then(() => { completed = true; });
  await Promise.resolve();
  assert.equal(completed, false);
  resolveHttp({ code: 0 });
  await pending;
  const failure = share(['file-id']);
  rejectHttp({ message: '分享保存失败' });
  await assert.rejects(failure, /分享保存失败/);
});

test('successful decryption writes a separate plaintext and retains the ciphertext download', async () => {
  const files = new Map(), messages = [];
  const window = { CPABEAPI: { getCTFileName: async () => '/ct' }, fileAPI: {
    downloadFile: async (url, name) => { files.set(name, name === '/ct' ? 'wrapped key' : 'cipher bytes'); return name; },
    getDownloadPath: async name => 'plain/' + name,
  }};
  const panUtil = { getUrlPrefix: () => 'http://localhost', handleId: encodeURIComponent,
    decryptFile: async (ct, input, attrs, user, tree, output) => { assert.notEqual(input, output); files.set(output, 'plaintext'); } };
  const click = new Function('props', 'multipleSelection', 'loading', 'panUtil', 'getToken', 'getStrategy', 'userStore', 'window', 'toCryptoTree', 'ElMessage', `${handlers}; return downloadFile;`)(
    { item: { fileId: 'f', shareId: 's', fileName: 'report.pdf' } }, { value: [] }, { value: false }, panUtil, () => '', async () => server, { username: 'receiver', attributes: [] }, window, toCryptoTree,
    { success: m => messages.push(m.message), error: m => assert.fail(m.message) });
  await click();
  assert.equal(files.get('report.pdf.encrypted'), 'cipher bytes');
  assert.equal(files.get('plain/report.pdf'), 'plaintext');
  assert.equal(messages.length, 1);
});
