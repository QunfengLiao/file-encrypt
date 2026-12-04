import { spawn } from 'child_process';
import readline from "readline";
import { app, ipcMain } from 'electron';
import { FileController } from './fileController.js';
import path from 'path';
import { fileURLToPath } from 'url';

let id = 0; // 确保 requestId 递增
const resourceDirectory = fileURLToPath(new URL('../res/', import.meta.url));
const javaExecutable = process.env.JAVA_HOME
    ? path.join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
    : 'java';
const javaProcess = spawn(javaExecutable, ['-Dfile.encoding=UTF-8', '-jar', path.join(resourceDirectory, 'CPABE.jar')]);
app.on('before-quit', () => javaProcess.kill());
const callbacks = new Map();
let buffer = '';

javaProcess.stdout.on('data', (data) => {
    buffer += data.toString();
    let lines = buffer.split('\n');
    buffer = lines.pop(); // 可能是未完整的一行
    
    for (const line of lines) {
        try {
            const response = JSON.parse(line);
            const callback = callbacks.get(response.id);
            if (callback) {
                if (response.status === 'success') {
                    callback.resolve(response.result);
                } else {
                    callback.reject(new Error(response.result || 'Java 加解密失败'));
                }
                callbacks.delete(response.id);
            }
        } catch (error) {
            console.error('解析响应失败:', error);
        }
    }
});

function rejectPending(error) {
    for (const callback of callbacks.values()) callback.reject(error);
    callbacks.clear();
}

javaProcess.on('error', (err) => {
    rejectPending(err);
    console.error('Java 进程启动失败:', err);
});
javaProcess.stdin.on('error', rejectPending);

javaProcess.on('exit', (code, signal) => {
    rejectPending(new Error(`Java 加解密进程已退出 (${code ?? signal})`));
    console.error(`Java 进程退出，code: ${code}, signal: ${signal}`);
});

javaProcess.stderr.on('data', (data) => {
    console.error('Java 进程错误输出:', data.toString());
});

function callJavaMethod(method, params) {
    return new Promise((resolve, reject) => {
        const requestId = id++;
        const request = JSON.stringify({ id: requestId, method, params });
        callbacks.set(requestId, { resolve, reject });
        if (javaProcess.exitCode !== null || javaProcess.killed || !javaProcess.stdin.writable) {
            callbacks.delete(requestId);
            reject(new Error('Java 加解密进程不可用'));
            return;
        }
        javaProcess.stdin.write(request + '\n', error => {
            if (error) { callbacks.delete(requestId); reject(error); }
        });
    });
}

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
