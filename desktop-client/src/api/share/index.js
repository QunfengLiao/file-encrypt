import http from '@/utils/http'
import simpleHttp from '@/utils/simple-http'

let shareService = {
    strategy2tree: function (params, resolve, reject) {
        http({
            url: '/strategy2tree',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(err => reject(err))
    },
    getTreemap: function (params, resolve, reject) {
        http({
            url: '/treemap',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(err => reject(err))
    },
    getShareToMe: function (resolve, reject) {
        http({
            url: '/share/toMe',
            params: {},
            method: 'get'
        }).then(res => resolve(res)).catch(err => reject(err))
    },

    getShareDetail: function (resolve) {
        simpleHttp({
            url: '/share',
            params: {},
            method: 'get'
        }).then(res => resolve(res))
    },
    createShare: function (data, resolve, reject) {
        http({
            url: '/share',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(err => reject(err))
    },
    cancelShare: function (data, resolve, reject) {
        http({
            url: '/share',
            data: data,
            method: 'delete'
        }).then(res => resolve(res)).catch(err => reject(err))
    },
    checkShareCode: function (data, resolve) {
        simpleHttp({
            url: '/share/code/check',
            data: data,
            method: 'post'
        }).then(res => resolve(res))
    },
    getShareFiles: function (params, resolve) {
        simpleHttp({
            url: '/share/file/list',
            params: params,
            method: 'get'
        }).then(res => resolve(res))
    },
    saveShareFiles: function (data, resolve) {
        simpleHttp({
            url: '/share/save',
            data: data,
            method: 'post'
        }).then(res => resolve(res))
    },
    getShares: function (resolve, reject) {
        http({
            url: '/shares',
            params: {},
            method: 'get'
        }).then(res => resolve(res)).catch(err => reject(err))
    },
    getSimpleShareDetail: function (params, resolve) {
        simpleHttp({
            url: '/share/simple',
            params: params,
            method: 'get'
        }).then(res => resolve(res))
    }
}

export default shareService
