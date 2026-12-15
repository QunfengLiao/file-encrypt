import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { _electron } = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright-core')
const manifest = require('../package.json')

test('安装版独立加载登录页并调用随包的两种密码程序', { timeout: 90000 }, async t => {
    const home = await mkdtemp(path.join(os.tmpdir(), 'medilink-packaged-'))
    let app
    t.after(async () => {
        await app?.close()
        await rm(home, { recursive: true, force: true, maxRetries: 5 })
    })
    const env = { ...process.env, MEDILINK_CLIENT_HOME: home, MEDILINK_CLIENT_DATA: path.join(home, 'profile'),
        JAVA_HOME: home, MEDILINK_S1_JAVA_HOME: home }
    delete env.ELECTRON_RUN_AS_NODE
    app = await _electron.launch({ executablePath: path.resolve(process.env.MEDILINK_PACKAGED_EXE), env })
    assert.deepEqual(await app.evaluate(({ app }) => [app.isPackaged, app.getVersion()]), [true, manifest.version])
    const resources = await app.evaluate(() => process.resourcesPath)
    const entries = require('@electron/asar').listPackage(path.join(resources, 'app.asar'))
    for (const file of ['crypto/CPABE.jar', 'medilink-cpabe-s1.jar']) {
        const names = execFileSync('jar', ['tf', path.join(resources, file)], { encoding: 'utf8' })
        entries.push(...names.split(/\r?\n/))
    }
    assert.deepEqual(entries.filter(entry => /(^|[/\\])(\.local|\.env(\..*)?|msk\.properties|local-secrets\.json)([/\\]|$)|\.(sk|ct|pem|p12|pfx|sql|log)$/i.test(entry)), [])
    const page = await app.firstWindow()
    page.setDefaultTimeout(20000)
    await page.locator('#login-username').waitFor()
    const login = new URL(page.url())
    assert.equal(login.origin + login.pathname, 'https://medilink.localhost/login')
    await page.reload()
    await page.locator('#login-password').waitFor()
    await page.waitForFunction(() => document.querySelector('.workspace-brand__seal')?.naturalWidth > 0)
    assert.equal(await page.locator('.login-demo-accounts').count(), 0)
    assert.equal(await page.evaluate(() => typeof window.archiveAPI?.screen), 'function')
    assert.ok(await page.evaluate(async () => {
        document.cookie = 'test_session=1; path=/'
        return document.cookie.includes('test_session=1') && await window.rememberedLoginAPI.load() === null
    }))
    const input = path.join(home, '测试报告 sample.txt')
    const content = randomBytes(128)
    await writeFile(input, content)
    const result = await page.evaluate(async ({ input, key }) => {
        const api = window.CPABEAPI
        await api.fileEncrypt(input, input + '.encrypted', key)
        await api.fileDecrypt(input + '.encrypted', input + '.out', key)
        return { digest: await api.schemeOneReportHash([input]), params: await api.getBPFileName() }
    }, { input, key: randomBytes(12).toString('hex') })
    assert.deepEqual(await readFile(input + '.out'), content)
    assert.equal(result.digest, createHash('sha256').update(content).digest('hex'))
    assert.deepEqual(await readFile(result.params), await readFile(new URL('../electron/res/pairingParameters.properties', import.meta.url)))

    // 使用安装包自身的运行时与 JAR 验证 KP-ABE，避免误用构建机上的工具。
    const testEnv = { ...process.env, MEDILINK_S1_JAVA_HOME: path.join(resources, 'runtime'),
        MEDILINK_S1_JAR: path.join(resources, 'medilink-cpabe-s1.jar') }
    // 独立运行协议测试，避免子进程继承 node:test 上下文而跳过执行。
    delete testEnv.NODE_TEST_CONTEXT
    execFileSync(process.execPath, [require.resolve('../../scripts/test-scheme-two.mjs')], {
        env: testEnv, stdio: 'inherit', timeout: 60000,
    })
})
