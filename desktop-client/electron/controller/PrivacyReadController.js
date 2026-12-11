import { dialog, ipcMain, safeStorage } from 'electron'
import { createHash, createPublicKey, randomUUID, verify } from 'node:crypto'
import { createWriteStream, promises as fs } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import os from 'node:os'
import path from 'node:path'
import axios from 'axios'
import extract from 'extract-zip'
import { command, cloud } from './PrivacyPublishController.js'
import { FileController } from './fileController.js'
import { isTrustedLoginSender } from './rememberedLoginVault.js'

const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const canonical = value => Array.isArray(value) ? value.map(canonical)
    : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value
const bytes = value => Buffer.from(JSON.stringify(canonical(value)))
const openReports = new Map()

function verified(pack, permit, code) {
    const { manifest, signature, signerId } = pack.envelope
    const pin = Buffer.from(permit.signingPublicKey, 'base64')
    if (manifest.schemeType !== 'CPABE_S1' || manifest.paramsId !== permit.paramsId ||
        manifest.shareCode !== code || manifest.versionNo !== permit.versionNo ||
        digest(bytes(manifest)) !== permit.manifestHash || pack.manifestHash !== permit.manifestHash ||
        digest(bytes(pack.header)) !== manifest.headerHash || digest(pin) !== signerId ||
        !verify('sha256', bytes(manifest), createPublicKey({ key: pin, format: 'der', type: 'spki' }), Buffer.from(signature, 'base64')))
        throw new Error('病历版本清单核验失败')
    return manifest
}

async function request(ticket, route, data, binary = false) {
    const response = await axios.post(cloud + '/privacy/' + route, data, {
        headers: { 'X-MediLink-Reader': ticket }, maxRedirects: 0, timeout: 90000,
        responseType: binary ? 'stream' : 'json'
    })
    if (binary && response.headers['content-type']?.startsWith('application/octet-stream')) return response
    let reply = response.data
    if (binary) {
        const chunks = []
        for await (const chunk of reply) chunks.push(chunk)
        reply = JSON.parse(Buffer.concat(chunks).toString())
    }
    if (reply.code !== 0 || binary) throw new Error(reply.message || '调阅服务暂不可用')
    return reply.data
}

async function contents(dir, zip, version) {
    const entries = []
    let hasRecord = false
    await extract(zip, { dir, onEntry(entry) {
        if ((entry.externalFileAttributes >>> 16 & 0xf000) === 0xa000) throw new Error('病历附件格式无效')
        if (entry.fileName === 'record.json' && !hasRecord) { hasRecord = true; return }
        const match = /^attachments\/(\d+)\/([^/\\:\x00-\x1f]+)$/.exec(entry.fileName)
        if (!match || match[2] === '.' || match[2] === '..' || entries.some(e => e.entry === entry.fileName))
            throw new Error('病历附件格式无效')
        entries.push({ entry: entry.fileName, name: match[2] })
    } })
    const record = JSON.parse(await fs.readFile(path.join(dir, 'record.json'), 'utf8'))
    if (record.format !== 'medilink-report-v1' || record.versionNo !== version || !entries.length)
        throw new Error('病历正文与报告版本不符')
    const attachments = []
    for (const item of entries) attachments.push({ name: item.name, data: await fs.readFile(path.join(dir, item.entry)) })
    return { record, attachments }
}

async function readReport(event, permit, code) {
    if (!/^[\da-f-]{36}$/.test(permit.subjectRef) || !Number.isSafeInteger(permit.keyNo) || permit.keyNo < 1)
        throw new Error('当前任职私钥无效')
    const keyFile = path.join(FileController.getUserHomePath(), '.medilink', 'scheme-one', permit.subjectRef, permit.keyNo + '.s1.sk')
    const bundle = JSON.parse(safeStorage.decryptString(await fs.readFile(keyFile)))
    if (bundle.subjectRef !== permit.subjectRef || bundle.paramsId !== permit.paramsId || bundle.keyNo !== permit.keyNo)
        throw new Error('请重新同步任职私钥')
    const post = (route, data, binary) => request(permit.ticket, route, data, binary)
    const pack = await post('resolve', { shareCode: code, versionNo: permit.versionNo, manifestHash: permit.manifestHash })
    const manifest = verified(pack, permit, code)
    for (const key of bundle.keys) {
        for (let row = 2; row < pack.header.rows.length; row++) {
            const candidate = { readRef: pack.readRef, attemptRef: randomUUID(), titleRow: row }
            const pre = await command('precheckToken', [key])
            const checked = await post('precheck', { ...candidate, token: pre.token })
            if (!await command('verify', [manifest.verification, checked.value, pre.blind])) continue
            const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'medilink-open-'))
            try {
                const round = await command('decryptToken', [key])
                const response = await post('transform', { ...candidate, token: round.token }, true)
                const body = path.join(dir, 'body.ct'), zip = path.join(dir, 'report.zip')
                const hash = createHash('sha256')
                response.data.on('data', chunk => hash.update(chunk))
                await pipeline(response.data, createWriteStream(body, { flags: 'wx', mode: 0o600 }))
                if (hash.digest('hex') !== manifest.cipherHash) throw new Error('病历密文完整性校验失败')
                await command('open', [pack.header, manifest.verification, response.headers['x-medilink-partial'], round.blind, body, zip])
                const opened = await contents(dir, zip, permit.versionNo)
                if (event.sender.isDestroyed() || !isTrustedLoginSender(event)) throw new Error('调阅窗口已关闭')
                const id = randomUUID()
                openReports.set(event.sender.id, { id, attachments: opened.attachments, ticket: permit.ticket, readRef: pack.readRef })
                return { id, record: opened.record, files: opened.attachments.map(x => ({ name: x.name, size: x.data.length })) }
            } finally { await fs.rm(dir, { recursive: true, force: true, maxRetries: 3 }) }
        }
    }
    throw new Error('当前任职不满足这份病历的调阅条件')
}

export function registerPrivacyRead() {
    const watched = new WeakSet()
    function file(sender, id, index) {
        const report = openReports.get(sender.id)
        if (!report || report.id !== id || !Number.isInteger(index) || !report.attachments[index]) throw new Error('请重新打开病历')
        return report.attachments[index]
    }
    const handlers = {
        's1-open-report': readReport,
        's1-ack-open': ({sender}, id) => {
            const opened = openReports.get(sender.id)
            if (!opened || opened.id !== id) throw new Error('请重新打开病历')
            return request(opened.ticket, 'opens', { op: 'ACK', readRef: opened.readRef })
        },
        's1-open-history': (_, permit, cursor) => permit.empty ? [] : request(permit.ticket, 'opens', { ...cursor, op: 'LIST' }),
        's1-preview-attachment': ({sender}, id, index) => file(sender, id, index).data,
        's1-save-attachment': async ({sender}, id, index) => {
            const f = file(sender, id, index)
            const result = await dialog.showSaveDialog({ defaultPath: f.name })
            if (result.canceled) return false
            await fs.writeFile(result.filePath, f.data)
            return true
        },
        's1-close-report': ({sender}, id) => {
            if (openReports.get(sender.id)?.id === id) openReports.delete(sender.id)
        }
    }
    for (const [name, handle] of Object.entries(handlers)) ipcMain.handle(name, (event, ...args) => {
        if (!isTrustedLoginSender(event)) throw new Error('请通过医联桌面客户端调阅病历')
        const sender = event.sender
        if (!watched.has(sender)) {
            watched.add(sender)
            const id = sender.id
            sender.on('did-start-navigation', (_, url, inPlace, mainFrame) => { if (mainFrame) openReports.delete(id) })
            sender.once('destroyed', () => openReports.delete(id))
        }
        return handle(event, ...args)
    })
}
