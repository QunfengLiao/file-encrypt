import http from '@/utils/http'

let cpabeService = {
    getPK: function (resolve, reject) {
        http({
            url: '/cpabe/getPK',
            params: {},
            method: 'get'
        }).then(res => resolve(res)).catch(err => reject(err))
    },
    getCipher: function (params, resolve, reject) {
        http({
            url: '/cpabe/getCipher',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(err => reject(err))
    },
    updateCipher: function (data, resolve, reject) {
        http({
            url: '/cpabe/saveCipher',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(err => reject(err))
    },
    getStrategy: function (params, resolve, reject) {
        http({
            url: '/cpabe/getStrategy',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(err => reject(err))
    }
}

export default cpabeService
