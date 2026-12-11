import {getToken} from '@/utils/cookie'

let panUtil = {
    COMMON_SEPARATOR: '__,__',
    fileStatus: {
        PARSING: {
            code: 1,
            text: '解析中'
        },
        WAITING: {
            code: 2,
            text: '等待上传'
        },
        UPLOADING: {
            code: 3,
            text: '正在上传'
        },
        PAUSE: {
            code: 4,
            text: '暂停上传'
        },
        SUCCESS: {
            code: 5,
            text: '上传成功'
        },
        FAIL: {
            code: 6,
            text: '上传失败'
        },
        MERGE: {
            code: 7,
            text: '服务器处理中'
        }
    },
    className: {
        "Node": 'com.example.Node',
        "Tree": 'com.example.Tree'
    },
    translateFileSize(fileSize) {
        let KB_STR = 'K',
            MB_STR = 'M',
            GB_STR = 'G',
            UNIT = 1024,
            fileSizeSuffix = KB_STR
        fileSize = fileSize / UNIT;
        if (fileSize >= UNIT) {
            fileSize = fileSize / UNIT;
            fileSizeSuffix = MB_STR;
        }
        if (fileSize >= UNIT) {
            fileSize = fileSize / UNIT;
            fileSizeSuffix = GB_STR;
        }
        return fileSize.toFixed(2) + fileSizeSuffix;
    },
    translateSpeed(byteSpeed) {
        return this.translateFileSize(byteSpeed) + '/s'
    },
    translateTime(timeRemaining) {
        if (!timeRemaining || Number.POSITIVE_INFINITY === timeRemaining) {
            return '--:--:--'
        }
        let timeRemainingInt = parseInt(timeRemaining),
            hNum = Math.floor(timeRemainingInt / 3600),
            mNum = Math.floor((timeRemainingInt / 60 % 60)),
            sNum = Math.floor((timeRemainingInt % 60)),
            h = hNum < 10 ? '0' + hNum : hNum,
            m = mNum < 10 ? '0' + mNum : mNum,
            s = sNum < 10 ? '0' + sNum : sNum
        return h + ':' + m + ':' + s
    },
    checkUsername(username) {
        return !!username && /^[0-9A-Za-z]{6,16}$/.test(username) // （6-16位字母或数字）
    },
    checkPassword(password) {
        return !!password && password.length >= 8 && password.length <= 16
    },
    getFileFontElement(type) {
        let tagStr = 'fa fa-file'
        switch (type) {
            case 0:
                tagStr = 'fa fa-folder-o'
                break
            case 2:
                tagStr = 'fa fa-file-archive-o'
                break
            case 3:
                tagStr = 'fa fa-file-excel-o'
                break
            case 4:
                tagStr = 'fa fa-file-word-o'
                break
            case 5:
                tagStr = 'fa fa-file-pdf-o'
                break
            case 6:
                tagStr = 'fa fa-file-text-o'
                break
            case 7:
                tagStr = 'fa fa-file-image-o'
                break
            case 8:
                tagStr = 'fa fa-file-audio-o'
                break
            case 9:
                tagStr = 'fa fa-file-video-o'
                break
            case 10:
                tagStr = 'fa fa-file-powerpoint-o'
                break
            case 11:
                tagStr = 'fa fa-file-code-o'
                break
            default:
                break
        }
        return tagStr
    },
    getPreviewUrl(fileId) {
        // TODO
        return this.getUrlPrefix() + '/file/preview?fileId=' + this.handleId(fileId) + '&authorization=' + getToken()
    },
    getUrlPrefix() {
        // TODO 
        // return 'https://pan.tangrl.cn/api'
        return 'http://127.0.0.1:8082'
    },
    getChunkSize() {
        if (this.getChunkUploadSwitch()) {
            return 1024 * 1024 * 1
        }
        return this.getMaxFileSize()
    },
    getMaxFileSize() {
        return 1024 * 1024 * 1024 * 3
    },
    getChunkUploadSwitch() {
        return true
    },
    goHome() {
        window.location.href = '/'
    },
    handleId(id) {
        return encodeURIComponent(id)
    },
    getDefultPassword() {
        return '12345678'
    },
    generateRandomSecretString() {
        const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const lowercase = 'abcdefghijklmnopqrstuvwxyz';
        const digits = '0123456789';
        const specialChars = '!@#$%^&*()_-{}[]:;,.?~';
        
        const getRandomChar = (str) => str[Math.floor(Math.random() * str.length)];
        
        let result = [
            getRandomChar(uppercase),
            getRandomChar(lowercase),
            getRandomChar(digits),
            getRandomChar(specialChars)
        ];
        
        const allAllowedChars = uppercase + lowercase + digits + specialChars;
        
        for (let i = 4; i < 16; i++) {
            result.push(getRandomChar(allAllowedChars));
        }
        
        for (let i = result.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [result[i], result[j]] = [result[j], result[i]];
        }
        
        return result.join('');
    },
    serializeObject(obj, className) {
        return {
            __type: className,
            ...obj
        };
    },
    async getFileByName(filename) {
        try {
            const fileData = await window.fileAPI.getFile(filename);
            const arrayBuffer = fileData.buffer.buffer.slice(
                fileData.buffer.byteOffset,
                fileData.buffer.byteOffset + fileData.buffer.byteLength
            );
            const blob = new Blob([arrayBuffer]);
            const file = new File([blob], fileData.name);
            return file;
        } catch (error) {
            console.error('Error creating file object:', error);
            throw error;
        }
    },
    async deleteFile(filePath) {
        try {
            await window.fileAPI.deleteFile(filePath);
        } catch (error) {
            console.error('Error deleting file:', error);
        }
    },
    async encryptFile(filename, username, tree) {
        const pkFileName = await window.CPABEAPI.getPKFileName();
        const bpFileName = await window.CPABEAPI.getBPFileName();
        const ctFileName = await window.CPABEAPI.getCTFileName(username);
        const secretString = this.generateRandomSecretString()
        const encryptedFileName = await window.CPABEAPI.getTemporaryEncryptFileName(username);
        console.log(tree)

        try {
            await window.CPABEAPI.fileEncrypt(filename, encryptedFileName, secretString);
            await window.CPABEAPI.cpabeEncrypt(bpFileName, secretString, tree, pkFileName, ctFileName);
            return {
                encryptedFileName,
                ctFileName
            }  //  返回加密后的文件名和ct文件名, 上传之后要删除本地文件
        } catch (error) {
            console.error('Error encrypting file:', error);
            throw error;
        }
    },
    async decryptFile(ctFileName, filename, attributes, username, tree, outputFilename = filename) {
        const bpFileName = await window.CPABEAPI.getBPFileName();
        const skFileName = await window.CPABEAPI.getSKFileName(username); // 这个sk是用用户密码AES加密后的
        const password = await window.configAPI.getConfig("secretPassword");

        try {
            const secretString = await window.CPABEAPI.cpabeDecrypt(bpFileName, tree, ctFileName, skFileName, attributes, password);
            await window.CPABEAPI.fileDecrypt(filename, outputFilename, secretString);
        } catch (error) {
            console.error('Error decrypting file:', error);
            throw error;
        }
    },
}

export default panUtil
