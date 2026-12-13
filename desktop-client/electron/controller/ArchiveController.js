import { app, dialog, ipcMain, safeStorage } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import axios from 'axios'
import { command } from './PrivacyPublishController.js'
import { createArchiveFlow, packAttachment } from './archiveFlow.js'
import { FileController } from './fileController.js'
import { isTrustedLoginSender } from './rememberedLoginVault.js'

const endpoint = 'http://127.0.0.1:8082/privacy/archive'
const fingerprint = value => createHash('sha256').update(value).digest('hex')
let opened

async function signingSeed(subject) {
    if (!safeStorage.isEncryptionAvailable() ||
        (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'))
        throw new Error('请先启用系统密钥存储服务，再签署授权')
    const dir = path.join(FileController.getUserHomePath(), '.medilink', 'scheme-two', 'patients')
    const file = path.join(dir, fingerprint(subject) + '.key')
    await fs.mkdir(dir, { recursive: true, mode: 0o700 })
    try {
        return safeStorage.decryptString(await fs.readFile(file))
    } catch (error) {
        if (error.code !== 'ENOENT') throw new Error('无法读取患者签名密钥，请恢复原设备上的密钥')
        const { seed } = await command('s2.identity', [{}])
        await fs.writeFile(file, safeStorage.encryptString(seed), { flag: 'wx', mode: 0o600 })
        return seed
    }
}

function flow(login) {
    return createArchiveFlow(async data => {
        const reply = await axios.post(endpoint, data, {
            headers: { Authorization: login }, maxRedirects: 0, timeout: 90000, proxy: false,
        }).catch(() => { throw new Error('院端归档服务连接失败') })
        if (reply.data.code !== 0) throw new Error(reply.data.message || '归档请求未完成')
        return reply.data.data
    }, command)
}

async function store(login, form) {
    const choice = await dialog.showOpenDialog({ title: '选择病历原件（不超过 8 MB）', properties: ['openFile'] })
    if (choice.canceled) return null
    const [file] = choice.filePaths
    if ((await fs.stat(file)).size > 8 * 1024 * 1024) throw new Error('请选择不超过 8 MB 的病历')
    return flow(login).store(form, packAttachment(file, await fs.readFile(file)))
}

function clear() {
    if (opened) {
        clearTimeout(opened.timer)
        opened.bytes.fill(0)
        opened = null
    }
}

async function read(login, ref) {
    const { name, bytes } = await flow(login).open(ref)
    clear()
    const id = randomUUID()
    opened = { name, bytes, id, owner: fingerprint(login), timer: setTimeout(clear, 300000) }
    const types = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.pdf': 'application/pdf', '.txt': 'text/plain' }
    const mime = types[path.extname(name).toLowerCase()]
    return { id, name, size: bytes.length, mime, preview: mime ? bytes : null }
}

async function save(login, id) {
    const report = opened
    if (!report || report.id !== id || report.owner !== fingerprint(login)) throw new Error('请重新调阅病历')
    const result = await dialog.showSaveDialog({ defaultPath: path.join(app.getPath('downloads'), report.name) })
    if (result.canceled) return false
    if (opened !== report) throw new Error('预览已过期，请重新调阅')
    await fs.writeFile(result.filePath, report.bytes)
    return true
}

export function registerArchive() {
    const actions = {
        store, read, save,
        authorize: (login, form) => flow(login).authorize(form, signingSeed),
        close: (login, id) => { if (opened?.id === id && opened?.owner === fingerprint(login)) clear() },
    }
    for (const [name, fn] of Object.entries(actions)) ipcMain.handle('archive-' + name, (event, login, data) => {
        if (!isTrustedLoginSender(event) || !login) throw new Error('请在医联桌面客户端登录')
        return fn(login, data)
    })
    app.on('before-quit', clear)
}
