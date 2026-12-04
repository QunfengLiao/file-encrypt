import { ref } from 'vue'
import Uploader from 'simple-uploader.js'
import { getToken } from '@/utils/cookie'
import panUtil from '@/utils/common'
import { MD5 } from '@/utils/md5'
import fileService from '@/api/file'
import { ElMessage } from 'element-plus'

// 导出上传对话框可视状态
export const uploadDialogVisible = ref(false)
// 导出上传器实例
export let uploader = undefined
// 导出父目录ID参数
export const paramParentId = ref("-10")
// 导出分配标志
export const assignFlag = ref(false)
// 导出加密标志，默认为false
export const paramEncrypted = ref(false)
// 存储文件上传结果的映射
const fileResponseMap = new Map()
// 存储文件Promise解析器的映射
const filePromiseResolvers = new Map()

/**
 * 创建上传配置选项
 * @returns {Object} 上传器配置选项
 */
const createFileOptions = () => {
    return {
        target: function (file, chunk) {
            if (panUtil.getChunkUploadSwitch()) {
                return panUtil.getUrlPrefix() + '/file/chunk-upload'
            }
            return panUtil.getUrlPrefix() + '/file/upload'
        },
        singleFile: false,
        chunkSize: panUtil.getChunkSize(),
        testChunks: panUtil.getChunkUploadSwitch(),
        forceChunkSize: false,
        simultaneousUploads: 3,
        fileParameterName: 'file',
        query: function (file, chunk) {
            return {
                parentId: paramParentId.value,
                encrypted: paramEncrypted.value
            }
        },
        headers: {
            Authorization: getToken()
        },
        checkChunkUploadedByResponse: function (chunk, message) {
            let objMessage = {}
            try {
                objMessage = JSON.parse(message)
            } catch (e) {
            }
            if (objMessage.data) {
                return (objMessage.data.uploadedChunks || []).indexOf(chunk.offset + 1) >= 0
            }
            return true
        },
        maxChunkRetries: 0,
        chunkRetryInterval: null,
        progressCallbacksInterval: 500,
        successStatuses: [200, 201, 202],
        permanentErrors: [404, 415, 500, 501],
        initialPaused: false
    }
}

/**
 * 绑定上传器到DOM元素
 * @param {string} browseElementId 浏览文件按钮元素ID
 * @param {string} dropElementId 拖放区域元素ID
 */
export const rebindUploader = (browseElementId = 'upload-content', dropElementId = 'upload-content') => {
    if (uploader && !uploader.support) {
        ElMessage.error('本浏览器不支持simple-uploader，请更换浏览器重试')
    }
    if (uploader && !assignFlag.value) {
        uploader.assignBrowse(document.getElementById(browseElementId))
        uploader.assignDrop(document.getElementById(dropElementId))
        assignFlag.value = true
    }
}

// 上传回调函数
const filesAdded = (files, fileList, event) => {
    uploadDialogVisible.value = false
    try {
        files.forEach((f) => {
            f.pause()
            if (f.size > panUtil.getMaxFileSize()) {
                const errorMessage = '文件：' + f.name + '大小超过了最大上传文件的限制（' + panUtil.translateFileSize(panUtil.getMaxFileSize()) + '）'
                ElMessage.error(errorMessage)
                
                // 如果有Promise解析器，解析错误
                if (filePromiseResolvers.has(f.id)) {
                    filePromiseResolvers.get(f.id).reject(new Error(errorMessage))
                    filePromiseResolvers.delete(f.id)
                }
                
                f.cancel()
                return
            }
            let taskItem = {
                target: f,
                filename: f.name,
                fileSize: panUtil.translateFileSize(f.size),
                uploadedSize: panUtil.translateFileSize(0),
                status: panUtil.fileStatus.PARSING.code,
                statusText: panUtil.fileStatus.PARSING.text,
                timeRemaining: panUtil.translateTime(Number.POSITIVE_INFINITY),
                speed: panUtil.translateSpeed(f.averageSpeed),
                percentage: 0,
                parentId: new String(paramParentId.value),
                encrypted: paramEncrypted.value
            }

            // 添加任务项到上传任务列表（这里添加监听器）
            if (onFileAddedCallback) {
                onFileAddedCallback(taskItem)
            }

            // 计算MD5并进行秒传验证
            MD5(f.file, (e, md5) => {
                f['uniqueIdentifier'] = md5
                fileService.secUpload({
                    filename: f.name,
                    identifier: md5,
                    parentId: paramParentId.value,
                    encrypted: paramEncrypted.value
                }, res => {
                    if (res.code === 0) {
                        f.cancel()
                        // 保存秒传结果
                        fileResponseMap.set(f.id, res)
                        
                        // 如果有Promise解析器，解析结果
                        if (filePromiseResolvers.has(f.id)) {
                            filePromiseResolvers.get(f.id).resolve(res)
                            filePromiseResolvers.delete(f.id)
                        }
                        
                        if (uploader.files.length === 0 && onCompleteCallback) {
                            onCompleteCallback()
                        }
                    } else {
                        f.resume()
                    }
                }, res => {
                    f.resume()
                })
            })
        })
    } catch (e) {
        ElMessage.error(e.message)
        uploader.cancel()
        
        // 解析所有待处理的Promise为错误
        for (const resolver of filePromiseResolvers.values()) {
            resolver.reject(e)
        }
        filePromiseResolvers.clear()
        
        return false
    }
    return true
}

const uploadProgress = (rootFile, file, chunk) => {
    if (file.isUploading()) {
        // 更新上传进度
        if (onProgressCallback) {
            const progressData = {
                filename: file.name,
                size: file.size,
                uploadedSize: file.sizeUploaded(),
                progress: file.progress(),
                speed: file.averageSpeed,
                remainingTime: file.timeRemaining()
            }
            onProgressCallback(progressData)
        }
    }
}

const doMerge = (file) => {
    fileService.merge({
        filename: file.name,
        identifier: file.uniqueIdentifier,
        parentId: paramParentId.value,
        totalSize: file.size,
        encrypted: paramEncrypted.value
    }, res => {
        // 保存合并结果
        fileResponseMap.set(file.id, res)
        
        // 如果有Promise解析器，解析结果
        if (filePromiseResolvers.has(file.id)) {
            filePromiseResolvers.get(file.id).resolve(res)
            filePromiseResolvers.delete(file.id)
        }
        
        uploader.removeFile(file)
        if (uploader.files.length === 0 && onCompleteCallback) {
            onCompleteCallback()
        }
        if (onFileSuccessCallback) {
            onFileSuccessCallback(file, res)
        }
    }, res => {
        file.pause()
        
        // 如果有Promise解析器，解析为错误
        if (filePromiseResolvers.has(file.id)) {
            filePromiseResolvers.get(file.id).reject(res)
            filePromiseResolvers.delete(file.id)
        }
        
        if (onErrorCallback) {
            onErrorCallback(file, res)
        }
    })
}

const fileUploaded = (rootFile, file, message, chunk) => {
    let res = {}
    try {
        res = JSON.parse(message)
    } catch (e) {
    }
    if (res.code === 0) {
        if (res.data) {
            if (res.data.mergeFlag) {
                doMerge(file)
            } else if (res.data.uploadedChunks && res.data.uploadedChunks.length === file.chunks.length) {
                doMerge(file)
            }
        } else {
            // 保存上传结果
            fileResponseMap.set(file.id, res)
            
            // 如果有Promise解析器，解析结果
            if (filePromiseResolvers.has(file.id)) {
                filePromiseResolvers.get(file.id).resolve(res)
                filePromiseResolvers.delete(file.id)
            }
            
            uploader.removeFile(file)
            if (uploader.files.length === 0 && onCompleteCallback) {
                onCompleteCallback()
            }
            if (onFileSuccessCallback) {
                onFileSuccessCallback(file, res)
            }
        }
    } else {
        file.pause()
        
        // 如果有Promise解析器，解析为错误
        if (filePromiseResolvers.has(file.id)) {
            filePromiseResolvers.get(file.id).reject(res)
            filePromiseResolvers.delete(file.id)
        }
        
        if (onErrorCallback) {
            onErrorCallback(file, res)
        }
    }
}

const uploadComplete = () => {
    if (onCompleteCallback) {
        onCompleteCallback()
    }
}

const uploadError = (rootFile, file, message, chunk) => {
    // 如果有Promise解析器，解析为错误
    if (filePromiseResolvers.has(file.id)) {
        filePromiseResolvers.get(file.id).reject(message)
        filePromiseResolvers.delete(file.id)
    }
    
    if (onErrorCallback) {
        onErrorCallback(file, message)
    }
}

// 回调函数存储
let onFileAddedCallback = null
let onProgressCallback = null
let onFileSuccessCallback = null
let onCompleteCallback = null
let onErrorCallback = null

/**
 * 初始化上传器
 * @param {Object} options 上传配置选项
 * @returns {Uploader} 上传器实例
 */
export const initUploader = (options = {}) => {
    // 合并默认配置与自定义配置
    const fileOptions = {
        ...createFileOptions(),
        ...options
    }

    // 实例化一个上传对象
    uploader = new Uploader(fileOptions)

    // 如果不支持 需要降级的地方
    if (!uploader.support) {
        ElMessage.error('本浏览器不支持simple-uploader，请更换浏览器重试')
    }

    // 绑定事件监听
    uploader.on("filesAdded", filesAdded)
    uploader.on("fileProgress", uploadProgress)
    uploader.on("fileSuccess", fileUploaded)
    uploader.on("complete", uploadComplete)
    uploader.on("fileError", uploadError)

    return uploader
}

/**
 * 设置上传事件回调
 * @param {Object} callbacks 回调函数对象
 */
export const setUploadCallbacks = (callbacks = {}) => {
    onFileAddedCallback = callbacks.onFileAdded || null
    onProgressCallback = callbacks.onProgress || null
    onFileSuccessCallback = callbacks.onFileSuccess || null
    onCompleteCallback = callbacks.onComplete || null
    onErrorCallback = callbacks.onError || null
}

/**
 * 添加文件到上传器
 * @param {File|Array<File>} files 文件对象或文件对象数组
 * @param {String} parentId 上传目标父目录ID
 * @param {Boolean} encrypted 文件是否加密，默认为false
 * @returns {Promise<Object|Array<Object>>} 上传完成后的响应结果，单文件返回单个响应对象，多文件返回响应对象数组
 */
export const addFiles = (files, parentId = "-10", encrypted = false) => {
    if (!uploader) {
        initUploader()
    }

    // 设置父目录ID和加密标志
    paramParentId.value = parentId
    paramEncrypted.value = encrypted

    // 创建Promise来跟踪上传结果
    const filePromises = []
    const fileArray = Array.isArray(files) ? files : [files]
    
    fileArray.forEach(file => {
        const uniqueId = Date.now() + '_' + Math.random().toString(36).substr(2, 9)
        
        const filePromise = new Promise((resolve, reject) => {
            // 当文件被添加到上传器时，会分配ID
            const onFileAddedHandler = (uploadFile) => {
                if (uploadFile.file === file) {
                    // 存储解析器，以便在适当的时候解析Promise
                    filePromiseResolvers.set(uploadFile.id, { resolve, reject })
                    uploader.off('fileAdded', onFileAddedHandler)
                }
            }
            
            uploader.on('fileAdded', onFileAddedHandler)
            
            // 超时处理，避免Promise永远不解析的情况
            setTimeout(() => {
                if (filePromiseResolvers.has(uniqueId)) {
                    filePromiseResolvers.get(uniqueId).reject(new Error('上传超时或文件未被添加到上传器'))
                    filePromiseResolvers.delete(uniqueId)
                }
            }, 30000) // 30秒超时
        })
        
        filePromises.push(filePromise)
    })

    // 添加文件到上传器
    if (Array.isArray(files)) {
        uploader.addFiles(files)
    } else {
        uploader.addFile(files)
    }

    // 如果是单个文件，只返回单个Promise，否则返回Promise数组
    return Array.isArray(files) ? Promise.all(filePromises) : filePromises[0]
}

/**
 * 暂停所有上传
 */
export const pauseAll = () => {
    if (uploader) {
        uploader.pause()
    }
}

/**
 * 恢复所有上传
 */
export const resumeAll = () => {
    if (uploader) {
        uploader.resume()
    }
}

/**
 * 取消所有上传
 */
export const cancelAll = () => {
    if (uploader) {
        uploader.cancel()
        
        // 解析所有待处理的Promise为错误
        for (const resolver of filePromiseResolvers.values()) {
            resolver.reject(new Error('上传已取消'))
        }
        filePromiseResolvers.clear()
    }
}

/**
 * 获取当前上传列表
 * @returns {Array} 上传文件列表
 */
export const getFileList = () => {
    return uploader ? uploader.files : []
}

/**
 * 设置加密标志
 * @param {Boolean} encrypted 是否加密
 */
export const setEncrypted = (encrypted = false) => {
    paramEncrypted.value = encrypted
}