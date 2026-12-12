import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { webcrypto, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import { IDBFactory } from 'fake-indexeddb'
import { reactive, ref, watch } from 'vue'
import { createRememberedLoginStorage, rememberedLoginFor } from '../src/utils/auth/remembered-login.js'
import { createRememberedLoginVault, isTrustedLoginSender } from '../electron/controller/rememberedLoginVault.js'

const alice = { username: 'doctor01', password: 'Remember123!' }
const bob = { username: 'doctor02', password: 'Changed456!' }
function browserStorage() {
    const indexedDB = new IDBFactory()
    const create = () => createRememberedLoginStorage({ indexedDB, crypto: webcrypto })
    async function record(change) {
        const database = await new Promise((resolve, reject) => {
            const request = indexedDB.open('medilink-remembered-login', 1)
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
        })
        try {
            return await new Promise((resolve, reject) => {
                const transaction = database.transaction('credentials', change ? 'readwrite' : 'readonly')
                const store = transaction.objectStore('credentials')
                const request = store.get('current')
                let value
                request.onsuccess = () => {
                    value = request.result
                    if (change) { change(value); store.put(value, 'current') }
                }
                transaction.oncomplete = () => resolve(value)
                transaction.onerror = () => reject(transaction.error)
            })
        } finally { database.close() }
    }
    return { create, record }
}

test('browser credentials survive a new storage instance without plaintext or exportable keys', async () => {
    const { create, record } = browserStorage()
    await create().save(alice)
    const saved = await record()
    assert.equal(saved.username, undefined)
    assert.equal(saved.password, undefined)
    assert.equal(saved.key.extractable, false)
    assert.equal(Buffer.from(saved.ciphertext).includes(Buffer.from(alice.password)), false)
    await assert.rejects(webcrypto.subtle.exportKey('raw', saved.key))
    assert.deepEqual(await create().load(), alice)
})

test('only the latest remembered account is restored; clear removes it for subsequent visits', async () => {
    const { create, record } = browserStorage()
    await create().save(alice)
    await create().save(bob)
    assert.deepEqual(await create().load(), bob)
    await create().clear()
    assert.equal(await create().load(), null)
    assert.equal(await record(), undefined)
})

test('a password change only forgets credentials belonging to the modified account', async () => {
    const { create } = browserStorage()
    await create().save(alice)
    await create().clearFor(bob.username)
    assert.deepEqual(await create().load(), alice)
    await create().clearFor(alice.username)
    assert.equal(await create().load(), null)
})

test('damaged ciphertext is discarded rather than autofilling a corrupted password', async () => {
    const { create, record } = browserStorage()
    await create().save(alice)
    await record(value => { new Uint8Array(value.ciphertext)[0] ^= 1 })
    assert.equal(await create().load(), null)
    assert.equal(await record(), undefined)
})

test('unavailable browser crypto and outdated desktop bridges do not fall back to plaintext', async () => {
    const browser = createRememberedLoginStorage({ indexedDB: new IDBFactory() })
    assert.equal(await browser.load(), null)
    await assert.rejects(browser.save(alice), /无法保存密码/)
    const desktop = createRememberedLoginStorage({ desktopRequired: true, indexedDB: new IDBFactory(), crypto: webcrypto })
    await assert.rejects(desktop.save(alice), /重启/)
    await assert.rejects(desktop.load(), /重启/)
})

function desktopVault() {
    const map = new Map()
    const key = randomBytes(32)
    let encryptionAvailable = true
    const store = { get: name => map.get(name), set: (name, value) => map.set(name, value), delete: name => map.delete(name) }
    const safeStorage = {
        isEncryptionAvailable: () => encryptionAvailable,
        encryptString(value) {
            const iv = randomBytes(12)
            const cipher = createCipheriv('aes-256-gcm', key, iv)
            const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
            return Buffer.concat([iv, cipher.getAuthTag(), data])
        },
        decryptString(value) {
            const decipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12))
            decipher.setAuthTag(value.subarray(12, 28))
            return Buffer.concat([decipher.update(value.subarray(28)), decipher.final()]).toString('utf8')
        },
    }
    return { map, store, safeStorage, create: () => createRememberedLoginVault({ store, safeStorage, platform: 'win32' }), unavailable: () => { encryptionAvailable = false } }
}

test('desktop vault encrypts its record, restores it and can clear it without OS decryption', () => {
    const vault = desktopVault()
    vault.create().save(alice)
    const stored = vault.map.get('credential')
    assert.equal(stored.includes(alice.password), false)
    assert.equal(stored.includes(alice.username), false)
    assert.deepEqual(vault.create().load(), alice)
    vault.unavailable()
    assert.throws(() => vault.create().save(bob), /暂不可用/)
    assert.equal(vault.map.get('credential'), stored)
    vault.create().clear()
    assert.equal(vault.map.size, 0)
})

test('desktop vault discards unreadable data and refuses Linux plaintext backends', () => {
    const vault = desktopVault()
    vault.map.set('credential', 'broken record')
    assert.equal(vault.create().load(), null)
    assert.equal(vault.map.size, 0)
    const linux = createRememberedLoginVault({ store: vault.store, safeStorage: { ...vault.safeStorage, getSelectedStorageBackend: () => 'basic_text' }, platform: 'linux' })
    assert.throws(() => linux.save(alice), /暂不可用/)
    assert.equal(vault.map.size, 0)
})

test('desktop IPC accepts only the application main frame', () => {
    function sender(url, main = true) { const frame = { url }; return { senderFrame: frame, sender: { mainFrame: main ? frame : {} } } }
    assert.equal(isTrustedLoginSender(sender('http://localhost:3000/login')), true)
    assert.equal(isTrustedLoginSender(sender('http://127.0.0.1:3000/login')), true)
    for (const url of ['https://example.com', 'http://localhost:8082', 'http://localhost.evil.test:3000', 'file:///login.html']) {
        assert.equal(isTrustedLoginSender(sender(url)), false)
    }
    assert.equal(isTrustedLoginSender(sender('http://localhost:3000', false)), false)
    assert.equal(isTrustedLoginSender(sender('https://medilink.localhost/login'), true), true)
    assert.equal(isTrustedLoginSender(sender('http://localhost:3000/login'), true), false)
    assert.equal(isTrustedLoginSender(sender('https://medilink.localhost.evil.test'), true), false)
    assert.equal(isTrustedLoginSender(sender('https://medilink.localhost', false), true), false)
})

const loginScript = readFileSync(new URL('../src/views/login/index.vue', import.meta.url), 'utf8')
    .split('<script setup>')[1].split('</script>')[0].replace(/^import .*\r?\n/gm, '').replaceAll('import.meta.env.DEV', 'false')
async function loginHarness({ rejectLogin = false, defaultPassword = false, saved = null, saveFails = false, clearFails = false } = {}) {
    const writes = [], pending = [], routes = [], notices = []
    let clears = 0, mounted
    const storage = { available: true, load: async () => saved, save: async value => { if (saveFails) throw new Error('Storage unavailable'); writes.push(value) }, clear: async () => { if (clearFails) throw new Error('Storage unavailable'); clears++ } }
    const user = { username: '', userRole: '', setUsername: value => { user.username = value }, setUserRole: value => { user.userRole = value }, setAttributes() {}, clear() {} }
    const service = {
        login: (_data, ok, fail) => rejectLogin ? fail({ message: '账号或密码错误' }) : ok({ data: 'token' }),
        info: ok => pending.push(Promise.resolve(ok({ data: { username: alice.username, role: 'user', attributes: [], rootFileId: 1 } }))),
        checkDefaultPassword: (_data, ok) => pending.push(Promise.resolve(ok({ data: defaultPassword }))),
    }
    const factory = new Function('ref', 'reactive', 'watch', 'onMounted', 'useRouter', 'useUserStore', 'useFileStore', 'rememberedLoginFor', 'window', 'userService', 'panUtil', 'ElMessage', 'ElMessageBox', 'ElNotification', 'setToken', 'clearToken', 'getToken', 'cpabeService', loginScript + '\nreturn {doLogin,loginForm,rememberPassword,onRememberChange,onDefaultPasswordChanged,loading};')
    const form = factory(ref, reactive, watch, callback => { mounted = callback }, () => ({ currentRoute: ref({ query: {} }), push: value => routes.push(value) }), () => user,
        () => ({ setParentId() {}, setDefaultParentId() {}, setDefaultParentFilename() {}, clear() {} }), () => storage, {}, service,
        { checkUsername: () => true, checkPassword: () => true }, { error: value => notices.push(value), warning: value => notices.push(value) }, {}, () => {}, () => {}, () => {}, () => '', {})
    await mounted()
    return { form, writes, routes, notices, clears: () => clears, flush: async () => { await Promise.all(pending) } }
}

test('failed login never saves or replaces remembered credentials', async () => {
    const h = await loginHarness({ rejectLogin: true })
    Object.assign(h.form.loginForm, alice)
    h.form.rememberPassword.value = true
    h.form.doLogin()
    await h.flush()
    assert.deepEqual(h.writes, [])
    assert.equal(h.clears(), 0)
    assert.equal(h.form.loading.value, false)
})

test('successful authentication saves when selected and clears when unselected', async () => {
    for (const selected of [true, false]) {
        const h = await loginHarness()
        Object.assign(h.form.loginForm, alice)
        h.form.rememberPassword.value = selected
        h.form.doLogin()
        await h.flush()
        assert.deepEqual(h.writes, selected ? [alice] : [])
        assert.equal(h.clears(), selected ? 0 : 1)
        assert.equal(h.routes.length, 1)
        assert.equal(h.form.loading.value, false)
    }
})

test('initial default passwords are not remembered before the required password change', async () => {
    const h = await loginHarness({ defaultPassword: true })
    Object.assign(h.form.loginForm, alice)
    h.form.rememberPassword.value = true
    h.form.doLogin()
    await h.flush()
    assert.deepEqual(h.writes, [])
    assert.deepEqual(h.routes, [])
    assert.equal(h.form.loading.value, false)
    await h.form.onDefaultPasswordChanged(bob.password)
    assert.deepEqual(h.writes, [{ username: alice.username, password: bob.password }])
    assert.equal(h.routes.length, 1)
})

test('restored credentials select the checkbox; switching accounts clears the autofilled password', async () => {
    const h = await loginHarness({ saved: alice })
    assert.deepEqual({ ...h.form.loginForm }, alice)
    assert.equal(h.form.rememberPassword.value, true)
    h.form.loginForm.username = bob.username
    assert.equal(h.form.loginForm.password, '')
    await h.form.onRememberChange(false)
    assert.equal(h.clears(), 1)
})

test('blocked browser storage never prevents the login component from being created', async () => {
    const window = { get indexedDB() { throw new Error('Storage blocked') } }
    const storage = rememberedLoginFor(window)
    assert.equal(storage.available, false)
    assert.equal(await storage.load(), null)
    await storage.clear()
})

test('a failed save does not turn successful authentication into a failed login', async () => {
    const h = await loginHarness({ saveFails: true })
    Object.assign(h.form.loginForm, alice)
    h.form.rememberPassword.value = true
    h.form.doLogin()
    await h.flush()
    assert.equal(h.routes.length, 1)
    assert.equal(h.form.loading.value, false)
    assert.deepEqual(h.writes, [])
    assert.ok(h.notices.some(message => message.includes('未能保存')))
})

test('a failed clear keeps the checkbox selected instead of claiming the password was forgotten', async () => {
    const h = await loginHarness({ saved: alice, clearFails: true })
    h.form.rememberPassword.value = false
    await h.form.onRememberChange(false)
    assert.equal(h.form.rememberPassword.value, true)
    assert.ok(h.notices.some(message => message.includes('清除')))
})
