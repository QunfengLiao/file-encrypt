import { app, BrowserWindow, net, protocol } from 'electron';
import winStateDefault from 'electron-win-state';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
// const ConfigController = require('./controller/configController.js'); // 导入配置控制器
import { ConfigController} from './controller/configController.js';
import { FileController } from './controller/fileController.js';
import { CPABEController } from './controller/CPABEController.js';
import { registerPrivacyPublish } from './controller/PrivacyPublishController.js';
import { registerArchive } from './controller/ArchiveController.js';
import { registerPrivacyRead } from './controller/PrivacyReadController.js';
import { RememberedLoginController } from './controller/rememberedLoginController.js';
import { packagedOrigin } from './controller/rememberedLoginVault.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appIcon = path.join(__dirname, 'res', process.platform === 'win32' ? 'medilink.ico' : 'medilink.png');
const WinState = winStateDefault.default;

if (process.env.MEDILINK_CLIENT_DATA) {
    app.setPath('userData', process.env.MEDILINK_CLIENT_DATA);
}

app.commandLine.appendSwitch('lang', 'zh-CN');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

// 安装版从包内提供页面，保留登录 Cookie、前端路由刷新和预览窗口的同源行为。
function serveRenderer(request) {
    const url = new URL(request.url);
    if (url.origin !== packagedOrigin) return net.fetch(request, { bypassCustomProtocolHandlers: true });
    const file = /^\/(assets\/[\w.-]+|pkuhsc-seal\.svg)$/.test(url.pathname) ? url.pathname.slice(1) : 'index.html';
    return net.fetch(pathToFileURL(path.join(app.getAppPath(), 'dist', file)).href);
}

const createWindow = () => {
    const winState = new WinState({
        defaultWidth: 1000,
        defaultHeight: 800
    });

    const win = new BrowserWindow({
        ...winState.winOptions,
        icon: appIcon,
        autoHideMenuBar: process.platform === 'win32',
        webPreferences: {
            preload: path.resolve(__dirname, './preload/index.js')
        }
    });

    if (app.isPackaged) {
        win.webContents.on('will-navigate', (event, url) => {
            if (new URL(url).origin !== packagedOrigin) event.preventDefault();
        });
        win.webContents.setWindowOpenHandler(({ url }) => ({
            action: new URL(url).origin === packagedOrigin ? 'allow' : 'deny'
        }));
    }
    win.loadURL(app.isPackaged ? packagedOrigin + '/' : 'http://localhost:3000');
    
    if (process.env.MEDILINK_DEVTOOLS === '1') {
        win.webContents.openDevTools();
    }

    winState.manage(win);
};

app.whenReady().then(() => {
    if (app.isPackaged) protocol.handle('https', serveRenderer);
    app.dock?.setIcon(appIcon);
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });

    ConfigController.initConfig();
    ConfigController.registerIpcHandlers();
    FileController.registerIpcHandlers();
    CPABEController.registerIpcHandlers();
    registerPrivacyPublish();
    registerPrivacyRead();
    registerArchive();
    RememberedLoginController.registerIpcHandlers();
    createWindow();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
