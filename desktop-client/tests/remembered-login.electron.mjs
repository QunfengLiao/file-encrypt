import { app, safeStorage } from 'electron'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRememberedLoginVault } from '../electron/controller/rememberedLoginVault.js'

// Native encryption smoke check: no BrowserWindow and no real account data.
const profile = fileURLToPath(new URL('../../.local/remembered-login-native-test/', import.meta.url))
mkdirSync(profile, { recursive: true })
app.setPath('userData', profile)
app.whenReady().then(() => {
    const data = new Map()
    const store = { get: key => data.get(key), set: (key, value) => data.set(key, value), delete: key => data.delete(key) }
    const fixture = { username: 'vaultuser', password: 'OnlyTest123!' }
    const create = () => createRememberedLoginVault({ store, safeStorage })
    create().save(fixture)
    assert.equal(Buffer.from(data.get('credential'), 'base64').includes(Buffer.from(fixture.password)), false)
    assert.deepEqual(create().load(), fixture)
    create().clear()
    assert.equal(data.size, 0)
    writeFileSync(new URL('../../.local/remembered-login-native-test/result.json', import.meta.url), JSON.stringify({ passed: true, electron: process.versions.electron, checkedAt: new Date().toISOString() }))
    console.log('PASS: native OS encryption, vault reload and clear')
    app.exit(0)
}).catch(error => {
    console.error('Native remembered-login check failed:', error.message)
    app.exit(1)
})
