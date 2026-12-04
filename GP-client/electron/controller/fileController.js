import { ipcMain, dialog } from 'electron';
import fs, { writeFile } from 'fs';
import path from 'path';
import axios from 'axios';
import { URL } from 'url';
import { ConfigController } from './configController.js';
import os from 'os';

const userHome = process.env.MEDILINK_CLIENT_HOME || os.homedir();
// console.log('用户主目录:', userHome);

export const FileController = {
    /**
     * 生成唯一文件路径，避免文件名冲突
     * @param {string} dir 目标目录
     * @param {string} filename 目标文件名
     * @returns {string} 唯一文件路径
     */
    getUniqueFilePath(dir, filename) {
        const ext = path.extname(filename);
        const base = path.basename(filename, ext);

        let counter = 1;
        let newPath = path.join(dir, filename);

        while (fs.existsSync(newPath)) {
            newPath = path.join(dir, `${base} (${counter})${ext}`);
            counter++;
        }
        return newPath;
    },

    /**
     * 下载文件
     * @param {string} url 文件URL
     * @param {string} filename 目标文件名
     * @returns {Promise<string>} 下载后文件的保存路径
     */
    async downloadFile(url, filename) {
        console.log('download:', url, filename);
        let savePath;
        if (!filename.includes(path.sep)) { // 如果指定下载路径
            const saveDir = ConfigController.getConfig('defaultDownloadPath'); // 获取默认下载路径
            savePath = this.getUniqueFilePath(saveDir, filename);
        } else { // 如果指定了下载路径
            savePath = filename
        }
        
        try {
            const parsedUrl = new URL(url);
            const authorization = parsedUrl.searchParams.get('authorization'); // 从 URL 参数中获取认证信息

            const response = await axios({
                method: 'get',
                url,
                headers: authorization ? { Authorization: authorization } : {},
                responseType: 'stream'
            });

            fs.mkdirSync(path.dirname(savePath), { recursive: true });
            const writer = fs.createWriteStream(savePath);
            response.data.pipe(writer);

            return new Promise((resolve, reject) => {
                writer.on('finish', () => resolve(savePath));
                writer.on('error', reject);
            });
        } catch (error) {
            throw new Error(`Download failed: ${error.message}`);
        }
    },

    /**
     * 获取下载路径
     * @param {string} filename 文件名
     * @returns {string} 文件保存路径
     */
    getDownloadPath(filename) {
        const saveDir = ConfigController.getConfig('defaultDownloadPath'); // 获取默认下载路径
        return this.getUniqueFilePath(saveDir, filename);
    },

    /**
     * 删除文件
     * @param {string} filePath 文件路径
     */
    async deleteFile(filePath) {
        try {
            fs.unlinkSync(filePath);
        } catch (error) {
            throw new Error(`Delete failed: ${error.message}`);
        }
    },

    /**
     * 写入文件
     * @param {string} filePath 文件路径
     * @param {obj} data 文件内容
     */
    async writeFile(filePath, data) {
        try {
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            fs.writeFileSync(filePath, data);
        } catch (error) {
            throw new Error(`Write failed: ${error.message}`);
        }
    },

    /**
     * 选择文件夹
     * @returns {Promise<string>} 文件夹路径
     */
    async selectFolder(mainWindow) {
        const result = await dialog.showOpenDialog(mainWindow, {
            properties: ['openDirectory']
        });
        return result.filePaths[0] || '';
    },

    /**
     * 获取用户主目录路径
     * @returns {string} 用户主目录路径
     */
    getUserHomePath() {
        return userHome;
    },

    /**
     * 根据文件名获取文件信息
     * @param {string} filename 文件名
     * @returns {Promise<Object>} 文件信息对象
     */
    async getFileByName(filename) {
        return new Promise((resolve, reject) => {
            fs.access(filename, fs.constants.F_OK, (err) => {
                if (err) {
                    reject(new Error(`File not found: ${filename}`));
                } else {
                    const buffer = fs.readFileSync(filename);
                    resolve({
                        name: path.basename(filename),
                        path: filename,
                        size: buffer.length,
                        buffer: buffer
                    });
                }
            });
        });
    },

    /**
     * 注册 IPC 事件
     */
    registerIpcHandlers() {
        ipcMain.handle('download-file', async (_, { url, filename }) => {
            return await FileController.downloadFile(url, filename);
        });

        ipcMain.handle('get-download-path', async (_, filename) => {
            return FileController.getDownloadPath(filename);
        });

        ipcMain.handle('select-folder', async (event) => {
            return await FileController.selectFolder(event.sender.getOwnerBrowserWindow());
        });

        ipcMain.handle('delete-file', async (_, filePath) => {
            return await FileController.deleteFile(filePath);
        });

        ipcMain.handle('write-file', async (_, filePath, data) => {
            return await FileController.writeFile(filePath, data);
        });

        ipcMain.handle('get-file-by-name', async (_, filename) => {
            return  await FileController.getFileByName(filename);
        });

        ipcMain.handle('get-user-home-path', async () => {
            return FileController.getUserHomePath();
        });
    }
};
