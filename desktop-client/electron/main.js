import { app, BrowserWindow } from 'electron';
import winStateDefault from 'electron-win-state';
import path from 'path';
import { fileURLToPath } from 'url';
// const ConfigController = require('./controller/configController.js'); // 导入配置控制器
import { ConfigController} from './controller/configController.js';
import { FileController } from './controller/fileController.js';
import { CPABEController } from './controller/CPABEController.js';
import { registerPrivacyPublish } from './controller/PrivacyPublishController.js';
import { registerPrivacyRead } from './controller/PrivacyReadController.js';
import { RememberedLoginController } from './controller/rememberedLoginController.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appIcon = path.join(__dirname, 'res', process.platform === 'win32' ? 'medilink.ico' : 'medilink.png');
const WinState = winStateDefault.default;

if (process.env.MEDILINK_CLIENT_DATA) {
    app.setPath('userData', process.env.MEDILINK_CLIENT_DATA);
}

app.commandLine.appendSwitch('lang', 'zh-CN');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.LANG = 'zh_CN.UTF-8';
process.env.LC_ALL = 'zh_CN.UTF-8';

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

    win.loadURL('http://localhost:3000');
    
    if (process.env.MEDILINK_DEVTOOLS === '1') {
        win.webContents.openDevTools();
    }

    winState.manage(win);
};

app.whenReady().then(() => {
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
    RememberedLoginController.registerIpcHandlers();
    createWindow();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
