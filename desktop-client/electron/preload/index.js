const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('rememberedLoginAPI', {
    load: () => ipcRenderer.invoke('remembered-login-load'),
    save: (credentials) => ipcRenderer.invoke('remembered-login-save', credentials),
    clear: () => ipcRenderer.invoke('remembered-login-clear')
});
// import { contextBridge, ipcRenderer } from 'electron';

// 让渲染进程（Vue）能够调用 `ConfigController`
contextBridge.exposeInMainWorld('configAPI', {
    getConfig: (key) => ipcRenderer.invoke('get-config', key),
    updateConfig: (key, value) => ipcRenderer.invoke('update-config', key, value),
    resetConfig: () => ipcRenderer.invoke('reset-config')
});

contextBridge.exposeInMainWorld('fileAPI', {
    downloadFile: (url, filename) => ipcRenderer.invoke('download-file', { url, filename }),
    getDownloadPath: (filename) => ipcRenderer.invoke('get-download-path', filename),
    selectFolder: () => ipcRenderer.invoke('select-folder'),
    deleteFile: (filePath) => ipcRenderer.invoke('delete-file', filePath),
    writeFile: (filePath, data) => ipcRenderer.invoke('write-file', filePath, data),
    getUserHomePath: () => ipcRenderer.invoke('get-user-home-path'),
    getFile: async (filename) => ipcRenderer.invoke('get-file-by-name', filename)
});

contextBridge.exposeInMainWorld('CPABEAPI', {
    getPKFileName: () => ipcRenderer.invoke('get-pk-file-name'),
    getBPFileName: () => ipcRenderer.invoke('get-pairing-parameters-name'),
    getTemporaryEncryptFileName: () => ipcRenderer.invoke('get-temporary-encrypt-file-name'),
    getSKFileName: (username) => ipcRenderer.invoke('get-sk-file-name', username),
    getCTFileName: (username) => ipcRenderer.invoke('get-ct-file-name', username),
    cpabeEncrypt: (pairingParametersFileName, messageString, tree, pkFileName, ctFileName) => ipcRenderer.invoke('cpabe-encrypt', { pairingParametersFileName, messageString, tree, pkFileName, ctFileName }),
    cpabeDecrypt: (pairingParametersFileName, tree, ctFileName, skFileName, attributes, secretString) => ipcRenderer.invoke('cpabe-decrypt', { pairingParametersFileName, tree, ctFileName, skFileName, attributes, secretString }),
    fileEncrypt: (fileName, outputFileName, secretString) => ipcRenderer.invoke('file-encrypt', { fileName, outputFileName, secretString }),
    fileDecrypt: (encryptedFileName, outputFileName, secretString) => ipcRenderer.invoke('file-decrypt', { encryptedFileName, outputFileName, secretString })
})
