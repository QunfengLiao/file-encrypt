const KEY = 'credential'
export const packagedOrigin = 'https://medilink.localhost'

function credential(value) {
    if (!value || typeof value.username !== 'string' || typeof value.password !== 'string' ||
        !/^[0-9A-Za-z]{6,16}$/.test(value.username) || value.password.length < 8 || value.password.length > 16) throw new Error('登录信息格式不正确')
    return { username: value.username, password: value.password }
}

export function isTrustedLoginSender(event, packaged = Boolean(process.versions.electron && !process.defaultApp)) {
    try {
        if (event.senderFrame !== event.sender.mainFrame) return false
        const origin = new URL(event.senderFrame.url).origin
        return packaged ? origin === packagedOrigin : ['http://localhost:3000', 'http://127.0.0.1:3000'].includes(origin)
    } catch { return false }
}

export function createRememberedLoginVault({ store, safeStorage, platform = process.platform }) {
    function available() {
        if (!safeStorage.isEncryptionAvailable() ||
            (platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) {
            throw new Error('系统密码保护服务暂不可用')
        }
    }
    return {
        load() {
            const ciphertext = store.get(KEY)
            if (!ciphertext) return null
            available()
            try {
                return credential(JSON.parse(safeStorage.decryptString(Buffer.from(ciphertext, 'base64'))))
            } catch {
                store.delete(KEY)
                return null
            }
        },
        save(value) {
            const saved = credential(value)
            available()
            store.set(KEY, safeStorage.encryptString(JSON.stringify(saved)).toString('base64'))
        },
        clear() { store.delete(KEY) },
    }
}
