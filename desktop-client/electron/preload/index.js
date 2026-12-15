const { contextBridge, ipcRenderer, webUtils } = require('electron');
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

contextBridge.exposeInMainWorld('archiveAPI', {
    store: (login, form) => ipcRenderer.invoke('archive-store', login, form),
    authorize: (login, form) => ipcRenderer.invoke('archive-authorize', login, form),
    screen: (login, ref) => ipcRenderer.invoke('archive-screen', login, ref),
    read: (login, ref) => ipcRenderer.invoke('archive-read', login, ref),
    save: (login, id) => ipcRenderer.invoke('archive-save', login, id),
    close: (login, id) => ipcRenderer.invoke('archive-close', login, id)
})

contextBridge.exposeInMainWorld('CPABEAPI', {
    reportFilePath: file => webUtils.getPathForFile(file),
    openSchemeOneReport: (permit, code) => ipcRenderer.invoke('s1-open-report', permit, code),
    acknowledgeSchemeOneReport: id => ipcRenderer.invoke('s1-ack-open', id),
    schemeOneHistory: (permit, cursor) => ipcRenderer.invoke('s1-open-history', permit, cursor),
    previewSchemeOneAttachment: (id, index) => ipcRenderer.invoke('s1-preview-attachment', id, index),
    saveSchemeOneAttachment: (id, index) => ipcRenderer.invoke('s1-save-attachment', id, index),
    closeSchemeOneReport: id => ipcRenderer.invoke('s1-close-report', id),
    schemeOneReportHash: paths => ipcRenderer.invoke('s1-report-hash', paths),
    sealSchemeOneReport: (ref, prepared, paths) => ipcRenderer.invoke('s1-seal-report', ref, prepared, paths),
    uploadSchemeOneReport: (ref, signed) => ipcRenderer.invoke('s1-upload-report', ref, signed),
    discardSchemeOneReport: (ref, code) => ipcRenderer.invoke('s1-discard-report', ref, code),
    getPKFileName: () => ipcRenderer.invoke('get-pk-file-name'),
    getBPFileName: () => ipcRenderer.invoke('get-pairing-parameters-name'),
    getTemporaryEncryptFileName: () => ipcRenderer.invoke('get-temporary-encrypt-file-name'),
    getSKFileName: (username) => ipcRenderer.invoke('get-sk-file-name', username),
    storeSchemeOneKey: (bundle) => ipcRenderer.invoke('store-scheme-one-key', bundle),
    getCTFileName: (username) => ipcRenderer.invoke('get-ct-file-name', username),
    cpabeEncrypt: (pairingParametersFileName, messageString, tree, pkFileName, ctFileName) => ipcRenderer.invoke('cpabe-encrypt', { pairingParametersFileName, messageString, tree, pkFileName, ctFileName }),
    cpabeDecrypt: (pairingParametersFileName, tree, ctFileName, skFileName, attributes, secretString) => ipcRenderer.invoke('cpabe-decrypt', { pairingParametersFileName, tree, ctFileName, skFileName, attributes, secretString }),
    fileEncrypt: (fileName, outputFileName, secretString) => ipcRenderer.invoke('file-encrypt', { fileName, outputFileName, secretString }),
    fileDecrypt: (encryptedFileName, outputFileName, secretString) => ipcRenderer.invoke('file-decrypt', { encryptedFileName, outputFileName, secretString })
})
