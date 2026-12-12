import { app, ipcMain } from 'electron'
import { createJavaRpc } from './javaRpc.js'
import { createReadStream, promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import axios from 'axios'
import { FileController } from './fileController.js'
import { isTrustedLoginSender } from './rememberedLoginVault.js'

const schemeJar = process.env.MEDILINK_S1_JAR || (app.isPackaged
    ? path.join(process.resourcesPath, 'medilink-cpabe-s1.jar')
    : fileURLToPath(new URL('../../../crypto-cli/scheme-one/target/medilink-cpabe-s1.jar', import.meta.url)))
const java = process.env.MEDILINK_S1_JAVA_HOME ? path.join(process.env.MEDILINK_S1_JAVA_HOME, 'bin/java') : 'java'
export const cloud = process.env.MEDILINK_S1_CLOUD_URL || 'http://127.0.0.1:8083'

const cryptoProcess = createJavaRpc(java, ['-Dfile.encoding=UTF-8', '-jar', schemeJar, 'client'])
app.on('before-quit', cryptoProcess.close)
export const command = cryptoProcess.call

function location(ref) {
    if (typeof ref !== 'string' || !/^[a-zA-Z0-9_-]{16,64}$/.test(ref)) throw new Error('发布请求号无效')
    return path.join(FileController.getUserHomePath(), '.medilink', 'scheme-one', 'publish', ref)
}
async function load(dir) {
    try { return JSON.parse(await fs.readFile(path.join(dir, 'package.json'), 'utf8')) }
    catch (e) { if (e.code === 'ENOENT') return null; throw e }
}
function sameDraft(draft, prepared) {
    if (draft.shareCode !== prepared.shareCode || draft.contentHash !== prepared.contentHash ||
        draft.header.paramsId !== prepared.publicKey.paramsId) throw new Error('本次发布与暂存密文不一致')
    return draft
}

async function seal(ref, prepared, paths) {
    const dir = location(ref)
    const saved = await load(dir)
    if (saved) return sameDraft(saved, prepared)
    await fs.mkdir(path.dirname(dir), { recursive: true, mode: 0o700 })
    const temp = await fs.mkdtemp(path.join(path.dirname(dir), '.sealing-'))
    try {
        const sealed = await command('sealReport', [prepared.publicKey, prepared.values, paths, prepared.report,
            prepared.contentHash, path.join(temp, 'body.ct')])
        const draft = { ...sealed, shareCode: prepared.shareCode }
        await fs.writeFile(path.join(temp, 'package.json'), JSON.stringify(draft), { mode: 0o600 })
        try { await fs.rename(temp, dir) }
        catch (e) {
            const winner = await load(dir)
            if (winner) return sameDraft(winner, prepared)
            throw e
        }
        return draft
    } finally { await fs.rm(temp, { recursive: true, force: true }) }
}

async function upload(ref, signed) {
    const dir = location(ref)
    const draft = await load(dir)
    if (!draft || draft.shareCode !== signed.envelope.manifest.shareCode) throw new Error('请先在本机加密本次报告')
    const meta = JSON.stringify({ header: draft.header, envelope: signed.envelope, uploadTicket: signed.uploadTicket })
    const response = await axios.postForm(cloud + '/privacy/packages', { meta, cipher: createReadStream(path.join(dir,'body.ct')) },
        { maxRedirects: 0, maxBodyLength: Infinity })
    if (response.data.code !== 0) throw new Error(response.data.message || '密文上传失败')
    return response.data.data
}
async function discard(ref, code) {
    const dir = location(ref)
    // 主动放弃时本地只保存了请求号，正常发布完成后仍核对共享编号。
    if (code !== undefined && (await load(dir))?.shareCode !== code) return
    await fs.rm(dir, { recursive: true, force: true })
}

export function registerPrivacyPublish() {
    const handlers = { 's1-report-hash': paths => command('reportHash', [paths]), 's1-seal-report': seal,
        's1-upload-report': upload, 's1-discard-report': discard }
    for (const [name, handler] of Object.entries(handlers)) ipcMain.handle(name, (event, ...args) => {
        if (!isTrustedLoginSender(event)) throw new Error('请通过医联桌面客户端发布报告')
        return handler(...args)
    })
}
