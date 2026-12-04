const DATABASE = 'medilink-remembered-login'
const STORE = 'credentials'
const CURRENT = 'current'

function credential(value) {
    if (!value || typeof value.username !== 'string' || typeof value.password !== 'string' ||
        !/^[0-9A-Za-z]{6,16}$/.test(value.username) || value.password.length < 8 || value.password.length > 16) return null
    return { username: value.username, password: value.password }
}

export function createRememberedLoginStorage({ desktopApi, desktopRequired = false, indexedDB, crypto, databaseName = DATABASE }) {
    const requireDesktop = () => {
        if (desktopRequired && !desktopApi) throw new Error('请重启桌面客户端后使用记住密码')
    }
    async function transact(mode, operation) {
        const database = await new Promise((resolve, reject) => {
            const request = indexedDB.open(databaseName, 1)
            request.onupgradeneeded = () => request.result.createObjectStore(STORE)
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => reject(request.error)
            request.onblocked = () => reject(new Error('登录信息存储暂不可用'))
        })
        try {
            return await new Promise((resolve, reject) => {
                const transaction = database.transaction(STORE, mode)
                const request = operation(transaction.objectStore(STORE))
                let result
                request.onsuccess = () => { result = request.result }
                transaction.oncomplete = () => resolve(result)
                transaction.onabort = transaction.onerror = () => reject(transaction.error || request.error || new Error('登录信息存储失败'))
            })
        } finally { database.close() }
    }

    const storage = {
        available: Boolean(desktopApi) || (!desktopRequired && Boolean(indexedDB && crypto?.subtle)),
        async load() {
            requireDesktop()
            if (desktopApi) return credential(await desktopApi.load())
            if (!indexedDB || !crypto?.subtle) return null
            const record = await transact('readonly', store => store.get(CURRENT))
            if (!record) return null
            try {
                if (record.version !== 1 || record.key?.extractable !== false) throw new Error('Invalid saved login')
                const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv }, record.key, record.ciphertext)
                const saved = credential(JSON.parse(new TextDecoder().decode(plaintext)))
                if (!saved) throw new Error('Invalid saved login')
                return saved
            } catch {
                await storage.clear()
                return null
            }
        },
        async save(value) {
            const saved = credential(value)
            if (!saved) throw new Error('登录信息格式不正确')
            requireDesktop()
            if (desktopApi) return desktopApi.save(saved)
            if (!indexedDB || !crypto?.subtle) throw new Error('当前浏览器无法保存密码')
            // The key is non-exportable. Both it and the ciphertext are scoped to
            // this browser origin; this does not protect against same-origin XSS.
            const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
            const iv = crypto.getRandomValues(new Uint8Array(12))
            const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(saved)))
            await transact('readwrite', store => store.put({ version: 1, key, iv: iv.buffer, ciphertext }, CURRENT))
        },
        async clear() {
            requireDesktop()
            if (desktopApi) return desktopApi.clear()
            if (indexedDB) await transact('readwrite', store => store.delete(CURRENT))
        },
        async clearFor(username) {
            const saved = await storage.load()
            if (saved?.username === username) await storage.clear()
        },
    }
    return storage
}

export function rememberedLoginFor(window) {
    let indexedDB, crypto
    try { indexedDB = window.indexedDB; crypto = window.crypto } catch { /* Browser storage can be disabled. */ }
    return createRememberedLoginStorage({
        desktopApi: window.rememberedLoginAPI,
        desktopRequired: Boolean(window.configAPI),
        indexedDB,
        crypto,
    })
}
