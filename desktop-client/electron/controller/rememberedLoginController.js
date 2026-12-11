import { ipcMain, safeStorage } from 'electron'
import Store from 'electron-store'
import { createRememberedLoginVault, isTrustedLoginSender } from './rememberedLoginVault.js'

export const RememberedLoginController = {
    registerIpcHandlers() {
        const store = new Store({ name: 'remembered-login', ...(process.env.MEDILINK_CLIENT_DATA ? { cwd: process.env.MEDILINK_CLIENT_DATA } : {}) })
        const vault = createRememberedLoginVault({ store, safeStorage })
        for (const action of ['load', 'save', 'clear']) {
            ipcMain.handle('remembered-login-' + action, (event, value) => {
                if (!isTrustedLoginSender(event)) throw new Error('无权访问已保存的登录信息')
                return vault[action](value)
            })
        }
    },
}
