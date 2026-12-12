import { createJavaRpc, javaPath } from './javaRpc.js';
import { app, ipcMain, safeStorage } from 'electron';
import { promises as fs } from 'fs';
import { randomUUID } from 'crypto';
import { isTrustedLoginSender } from './rememberedLoginVault.js';
import { FileController } from './fileController.js';
import path from 'path';
import { fileURLToPath } from 'url';

// Java 子进程只能读取真实文件，安装版把 JAR 和公开配对参数放在 asar 外。
const resourceDirectory = app.isPackaged ? path.join(process.resourcesPath, 'crypto') : fileURLToPath(new URL('../res/', import.meta.url));
const javaExecutable = javaPath(app.isPackaged, process.env.JAVA_HOME);
const legacy = createJavaRpc(javaExecutable, ['-Dfile.encoding=UTF-8', '-jar', path.join(resourceDirectory, 'CPABE.jar')]);
legacy.start();
app.on('before-quit', legacy.close);
const callJavaMethod = legacy.call;

export const CPABEController = {
    async getCTFileName (username) {
        const userHome = FileController.getUserHomePath();
        return path.join(userHome, '.medilink', username + '.ct');
    },

    async getSKFileName (username) {
        const userHome = FileController.getUserHomePath();
        return path.join(userHome, '.medilink', username + '.sk');
    },

    async getPKFileName () {
        const userHome = FileController.getUserHomePath();
        return path.join(userHome, '.medilink', "pk.properties");
    },

    async getPairingParametersFileName () {
        return path.join(resourceDirectory, 'pairingParameters.properties');
    },

    async getTemporaryEncryptFileName () {
        const userHome = FileController.getUserHomePath();
        return path.join(userHome, '.medilink', "tempEncrypt.ct");
    },

    /**
     * @description CPABE加密
     * @param {string} pairingParametersFileName 密钥对参数文件名
     * @param {string} messageString 待加密的消息字符串
     * @param {obj} tree 树形结构
     * @param {string} pkFileName 公钥文件名
     * @param {string} ctFileName 密文文件名
     * @returns {Promise<string>} 密文文件名
     */
    async CPABEEncrypt(pairingParametersFileName, messageString, tree, pkFileName, ctFileName) {
        try {
            const result = await callJavaMethod('encrypt', [
                encodeURIComponent(pairingParametersFileName),
                encodeURIComponent(messageString),
                tree,
                encodeURIComponent(pkFileName),
                encodeURIComponent(ctFileName)
            ]);
            console.log('cpabe encrypt success');
        } catch (error) {
            console.log('cpabe encrypt failed:', error);
            throw error;
        }
    },

    /**
     * @description CPABE解密
     * @param {string} pairingParametersFileName 密钥对参数文件名
     * @param {obj} tree 树形结构
     * @param {string} ctFileName 密文文件名
     * @param {string} skFileName 私钥文件名
     * @param {string} attributes 用户属性
     * @param {string} secretString 密文对应的明文
     */
    async CPABEDecrypt(pairingParametersFileName, tree, ctFileName, skFileName, attributes, secretString) {
        try {
            const result = await callJavaMethod('decrypt', [
                encodeURIComponent(pairingParametersFileName),
                tree,
                encodeURIComponent(ctFileName),
                encodeURIComponent(skFileName),
                attributes,
                encodeURIComponent(secretString)
            ]);
            console.log('cpabe decrypt success');
            return result;
        } catch (error) {
            console.error('cpabe decrypt failed:', error);
            throw error;
        }
    },

    /**
     * @description 文件加密
     * @param {string} fileName 文件名
     * @param {string} outputFileName 输出文件名
     * @param {string} secretString 加密密钥
     * @returns {Promise<string>} 输出文件名
     */
    async FileEncrypt(fileName, outputFileName, secretString) {
        try {
            const result = await callJavaMethod('encryptFile', [
                encodeURIComponent(fileName),
                encodeURIComponent(outputFileName),
                encodeURIComponent(secretString)
            ]);
            console.log('file encrypt success');
        } catch (error) {
            console.error('file encrypt error:', error)
            throw error;
        }
    },

    /**
     * @description 文件解密
     * @param {string} encryptedFileName 加密文件名
     * @param {string} outputFileName 输出文件名
     * @param {string} secretString 解密密钥
     * @returns {Promise<string>} 输出文件名
     */
    async FileDecrypt(encryptedFileName, outputFileName, secretString) {
        try {
            const result = await callJavaMethod('decryptFile', [
                encodeURIComponent(encryptedFileName),
                encodeURIComponent(outputFileName),
                encodeURIComponent(secretString)
            ]);
            console.log('file decrypt success');
        } catch (error) {
            console.error('file decrypt error:', error)
            throw error;
        }
    },

    registerIpcHandlers() {
        ipcMain.handle('store-scheme-one-key', async (event, bundle) => {
            if (!isTrustedLoginSender(event)) throw new Error('请通过医联桌面客户端同步私钥');
            if (bundle?.schemeType !== 'CPABE_S1' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(bundle.subjectRef)
                || !Number.isSafeInteger(bundle.keyNo) || bundle.keyNo < 1) throw new Error('方案一私钥版本无效');
            if (!safeStorage.isEncryptionAvailable() || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'))
                throw new Error('本机私钥存储暂不可用');
            const folder = path.join(FileController.getUserHomePath(), '.medilink', 'scheme-one', bundle.subjectRef);
            await fs.mkdir(folder, { recursive: true, mode: 0o700 });
            const target = path.join(folder, bundle.keyNo + '.s1.sk');
            const temp = path.join(folder, randomUUID() + '.tmp');
            try {
                await fs.writeFile(temp, safeStorage.encryptString(JSON.stringify(bundle)), { flag: 'wx', mode: 0o600 });
                await fs.rename(temp, target);
            } finally { await fs.rm(temp, { force: true }); }
            return target;
        });
        ipcMain.handle('get-ct-file-name', async (_, username) => {
            return await CPABEController.getCTFileName(username);
        });

        ipcMain.handle('get-sk-file-name', async (_, username) => {
            return await CPABEController.getSKFileName(username);
        });

        ipcMain.handle('get-pk-file-name', async () => {
            return await CPABEController.getPKFileName();
        });

        ipcMain.handle('get-pairing-parameters-name', async () => {
            return await CPABEController.getPairingParametersFileName();
        });

        ipcMain.handle('get-temporary-encrypt-file-name', async () => {
            return await CPABEController.getTemporaryEncryptFileName();
        });

        ipcMain.handle('cpabe-encrypt', async (_, params) => {
            return await CPABEController.CPABEEncrypt(
                params.pairingParametersFileName,
                params.messageString,
                params.tree,
                params.pkFileName,
                params.ctFileName
            );
        });

        ipcMain.handle('cpabe-decrypt', async (_, params) => {
            return await CPABEController.CPABEDecrypt(
                params.pairingParametersFileName,
                params.tree,
                params.ctFileName,
                params.skFileName,
                params.attributes,
                params.secretString
            );
        });

        ipcMain.handle('file-encrypt', async (_, params) => {
            return await CPABEController.FileEncrypt(
                params.fileName,
                params.outputFileName,
                params.secretString
            );
        });

        ipcMain.handle('file-decrypt', async (_, params) => {
            return await CPABEController.FileDecrypt(
                params.encryptedFileName,
                params.outputFileName,
                params.secretString
            );
        });
    }
};
