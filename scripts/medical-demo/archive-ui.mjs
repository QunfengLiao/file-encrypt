import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, rm, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const client = path.resolve(fileURLToPath(new URL('../../desktop-client/', import.meta.url)))
const require = createRequire(path.join(client, 'package.json'))
const { _electron } = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright')
const installed = process.env.MEDILINK_PACKAGED_EXE
const site = installed ? 'https://medilink.localhost' : 'http://localhost:3000'

// 使用临时账号和隔离的客户端目录。仅替换操作系统文件对话框，实际选择的文件仍由主进程读取、加密和保存。
export async function desktop({ origin, reader, patient, password, name, original, range = false }) {
    const home = await mkdtemp(path.join(tmpdir(), 'medilink-archive-'))
    const fixture = path.join(home, name), output = path.join(home, 'recovered.txt')
    await writeFile(fixture, original)
    const env = { ...process.env, MEDILINK_CLIENT_HOME: home, MEDILINK_CLIENT_DATA: path.join(home, 'config') }
    delete env.ELECTRON_RUN_AS_NODE
    const app = await _electron.launch({ executablePath: installed || require('electron'), args: installed ? [] : [client], cwd: client, env })
    const page = await app.firstWindow()
    const snapshots = fileURLToPath(new URL(range ? '../../.local/ui-preview/archive-range/' : '../../.local/ui-preview/archive/', import.meta.url))
    await mkdir(snapshots, { recursive: true })
    const capture = async key => {
        if (key !== 'check') await page.locator('.el-message:visible').first().waitFor({ state: 'hidden' })
        await page.screenshot({ path: path.join(snapshots, key + '.png'), animations: 'disabled' })
        if (range && ['consent', 'matches', 'read'].includes(key))
            await page.locator('.el-dialog:visible').last().screenshot({
                path: path.join(snapshots, key + '-dialog.png'), animations: 'disabled',
            })
    }
    const button = name => page.getByRole('button', { name, exact: true }).first()
    async function as(user, route) {
        await app.context().clearCookies()
        if (user) await app.context().addCookies([{ name: 'login_token', value: user.token, url: site }])
        await page.goto(site + route)
    }
    async function department(request = false) {
        const box = page.locator('.el-dialog:visible .el-select').last()
        await box.click()
        await page.locator('.el-select-dropdown__item:visible').filter({ hasText: '科室 · 心血管内科' }).first().click()
        if (range) {
            const options = ['心电图']
            if (request) options.push('心脏超声')
            for (const item of options)
                await page.locator('.el-select-dropdown__item:visible').filter({ hasText: '检查项目 · ' + item }).first().click()
        }
        await page.keyboard.press('Escape')
    }
    async function openEcg(doctor) {
        await as(doctor, '/authorized')
        if (range) {
            await button('筛选报告').click()
            const matches = page.locator('.el-dialog:visible .el-table__row')
            const ecg = matches.filter({ hasText: 'ECG-UI' })
            await ecg.first().waitFor()
            assert.equal(await matches.count(), 2)
            assert.equal(await matches.filter({ hasText: 'US-' }).count(), 1)
            await capture(doctor === reader ? 'matches' : 'direct-matches')
            await ecg.getByRole('button', { name: '解密查看' }).click()
        } else await button('解密查看').click()
        await page.locator('.verified-file pre').waitFor()
        assert.equal(await page.locator('.verified-file pre').textContent(), original.toString())
    }
    let stage = '病例资料库'
    try {
        await app.evaluate(({ dialog }, { fixture, output }) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fixture] })
            dialog.showSaveDialog = async () => ({ canceled: false, filePath: output })
        }, { fixture, output })
        page.setDefaultTimeout(18000)
        await page.waitForURL(u => u.origin === site)
        if (range) await app.evaluate(({ BrowserWindow }) => {
            const window = BrowserWindow.getAllWindows()[0]
            window.setContentSize(1344, 756)
        })
        await as(origin, '/records')
        await page.locator('.archive-info').waitFor()
        await button('上传病历').click()
        await page.getByPlaceholder('输入患者提供的医联账号').fill(patient)
        await page.getByPlaceholder('填写原报告编号').fill('ECG-UI')
        await department()
        stage = '上传'
        await button('选择原件并加密归档').click()
        await page.getByText('ECG-UI', { exact: true }).first().waitFor()
        await capture('records')
        stage = '医生申请'
        await as(reader, '/authorized')
        await page.locator('.archive-info').waitFor()
        await button('申请调阅').click()
        await page.getByPlaceholder('输入患者提供的医联账号').fill(patient)
        await department(true)
        await button('发送申请').click()
        await page.locator('.el-table').getByText('待确认', { exact: true }).first().waitFor()
        stage = '患者登录'
        await as(null, '/login')
        await page.locator('#login-username').fill(patient)
        await page.locator('#login-password').fill(password)
        await button('登录协作空间').click()
        await page.waitForURL('**/patient/records')
        await page.getByText('ECG-UI', { exact: true }).first().waitFor()
        await capture('patient')
        assert.equal(await page.getByRole('link', { name: '病例资料库' }).count(), 0)
        stage = '患者确认'
        await page.getByRole('link', { name: '授权管理' }).click()
        await button('审核申请').click()
        if (range) {
            await page.getByText('按条件筛选多份报告', { exact: true }).click()
            await page.locator('.scope-summary').getByText('当前符合条件的报告共 2 份').waitFor()
        } else {
            await page.locator('.el-dialog:visible .el-select').click()
            await page.locator('.el-select-dropdown__item:visible').filter({ hasText: 'ECG-UI' }).click()
        }
        await capture('consent')
        await button('确认并签署授权').click()
        await button('撤销').waitFor()
        await capture('approved')
        stage = '本人调阅'
        await page.getByRole('link', { name: '我的病历', exact: true }).click()
        const ecg = page.locator('.el-table__row:visible').filter({ hasText: 'ECG-UI' }).first()
        await ecg.getByRole('button', { name: '本人调阅' }).click()
        await button('签署并调阅').click()
        await page.locator('.verified-file pre').waitFor()
        assert.equal(await page.locator('.verified-file pre').textContent(), original.toString())
        await page.locator('.el-dialog__footer').getByText('关闭').click()
        stage = '患者主动授权'
        if (range) {
            await button('主动授权').click()
            await page.getByText('按条件筛选多份报告', { exact: true }).click()
            await department(true)
            await page.locator('.scope-summary').getByText('当前符合条件的报告共 2 份').waitFor()
        } else await ecg.getByRole('button', { name: '授权', exact: true }).click()
        await page.getByPlaceholder('输入接诊医生的医联账号').fill(origin.username)
        await button('确认并签署授权').click()
        await page.getByText('已签署授权', { exact: true }).first().waitFor()
        stage = '接诊医生调阅'
        await openEcg(reader)
        await capture('read')
        await button('另存原件').click()
        await page.getByText('已保存病历原件').waitFor()
        assert.deepEqual(await readFile(output), original)
        if (range) {
            await page.locator('.el-dialog__footer').getByText('关闭', { exact: true }).last().click()
            await page.locator('.el-dialog:visible .el-table__row').filter({ hasText: 'US-' })
                .getByRole('button', { name: '解密查看' }).click()
            await page.locator('.verified-file pre').filter({ hasText: '心脏超声' }).waitFor()
        }
        stage = '患者主动授权后调阅'
        await openEcg(origin)
    } catch (e) {
        await capture('check').catch(() => {})
        const messages = await page.locator('.el-alert__title,.el-message__content,.friendly-state__copy').allInnerTexts()
        throw new Error(stage + ' ' + messages.join(' ') + ' ' + e.message.slice(0, 270))
    } finally {
        await app.close()
        if (path.dirname(home) === path.resolve(tmpdir()) && path.basename(home).startsWith('medilink-archive-'))
            await rm(home, { recursive: true, force: true, maxRetries: 3 })
    }
}
