import { ipcMain } from 'electron';
import Store from 'electron-store';
import { app } from 'electron';

const store = new Store(process.env.MEDILINK_CLIENT_DATA ? { cwd: process.env.MEDILINK_CLIENT_DATA } : {});

// 默认配置
const defaultConfig = {
    defaultDownloadPath: process.env.MEDILINK_DOWNLOADS || app.getPath('downloads'),
    downloadSpeedLimit: 0, // 0表示不限制
    maxConcurrentDownloads: 3,
    enableDownloadNotification: true,
    serverAddress: 'http://localhost:3000',
    serverPort: 3000,
    proxyEnabled: false,
    proxyAddress: '',
    networkTimeout: 30000,
    theme: 'light',
    language: 'zh-CN',
    layout: 'default',
    fontSize: 14,
    autoLogin: false,
    fileEncryption: false,
    securityProtocol: 'https',
    fileNamingRule: '{originalName}',
    fileConflictStrategy: 'rename',
    fileTypeFilter: [],
    maxFileSize: 1024 * 1024 * 1024, // 1GB
    autoStart: false,
    systemTray: true,
    shortcuts: {
        newShare: 'CommandOrControl+N',
        pauseAll: 'CommandOrControl+P',
        settings: 'CommandOrControl+,'
    },
    fileAssociations: true
};

export const ConfigController = {
    initConfig() {
        // 初始化所有配置项
        Object.keys(defaultConfig).forEach(key => {
            if (!store.has(key)) {
                store.set(key, defaultConfig[key]);
            }
        });
    },

    getConfig(key) {
        console.log(encodeURIComponent('你好'))
        return store.get(key);
    },

    updateConfig(key, value) {
        store.set(key, value);
    },

    resetConfig() {
        store.clear();
    },

    registerIpcHandlers() {
        ipcMain.handle('get-config', (event, key) => {
            return ConfigController.getConfig(key);
        });

        ipcMain.handle('update-config', (event, key, value) => {
            ConfigController.updateConfig(key, value);
            return true;
        });

        ipcMain.handle('reset-config', () => {
            ConfigController.resetConfig();
            return true;
        });
    }
};
