import http from '@/utils/http'
import simpleHttp from '@/utils/simple-http'

let userService = {
    login: function (data, resolve, reject) {
        http({
            url: '/user/login',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    
    info: function (resolve, reject) {
        http({
            url: '/user/',
            params: {},
            method: 'get'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    promiseInfo: function () {
        return new Promise((resolve, reject) => {
            http({
                url: '/user/',
                params: {},
                method: 'get'
            }).then(res => resolve(res)).catch(res => reject(res))
        });
    },
    checkUsername: function (data, resolve, reject) {
        http({
            url: '/user/username/check',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    checkAnswer: function (data, resolve, reject) {
        http({
            url: '/user/answer/check',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    resetPassword: function (data, resolve, reject) {
        http({
            url: '/user/password/reset',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    changePassword: function (data, resolve, reject) {
        http({
            url: '/user/password/change',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    changeDefaultPassword: function (data, resolve, reject) {
        http({
            url: '/user/password/changeDefault',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    exit: function (resolve, reject) {
        http({
            url: '/user/exit',
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    searchHistories: function (resolve, reject) {
        http({
            url: '/user/search/histories',
            params: {},
            method: 'get'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    checkUserLoginStatus: function (params, resolve, reject) {
        http({
            url: '/user/login/status',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    checkDefaultPassword: function (params, resolve, reject) {
        http({
            url: '/user/checkDefaultPassword',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    // attributesList: function (params, resolve, reject) {
    //     http({
    //         url: '/user/attribute/list',
    //         params: params,
    //         method: 'get'
    //     }).then(res => resolve(res)).catch(res => reject(res))
    // },
    attributesList: function(params) {
        return new Promise((resolve, reject) => {
            http({
                url: '/user/attribute/list',
                params: params,
                method: 'get'
            }).then(res => resolve(res)).catch(err => reject(err));
        });
    },
    infoWithoutPageJump(resolve) {
        simpleHttp({
            url: '/user/',
            params: {},
            method: 'get'
        }).then(res => resolve(res))
    },
    

    // 需要管理员权限
    userList: function (params, resolve, reject) {
        http({
            url: '/admin/user/list',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    userRegister: function (data, resolve, reject) {
        http({
            url: '/admin/register',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    userDelete: function (params, resolve, reject) {
        http({
            url: '/admin/user/delete',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    userUpdate: function (data, resolve, reject) {
        http({
            url: '/admin/user/edit',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    userResetPassword: function (params, resolve, reject) {
        http({
            url: '/admin/user/reset/password',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    attributeList: function (params, resolve, reject) {
        http({
            url: '/admin/attribute/list',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    attributeDelete: function (params, resolve, reject) {
        http({
            url: '/admin/attribute/delete',
            params: params,
            method: 'get'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    attributeAdd: function (data, resolve, reject) {
        http({
            url: '/admin/attribute/add',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
    attributeAddBatch: function (data, resolve, reject) {
        http({
            url: '/admin/attribute/add/batch',
            data: data,
            method: 'post'
        }).then(res => resolve(res)).catch(res => reject(res))
    },
}

export default userService
