import axios from 'axios'
import {clearToken, getToken} from '@/utils/cookie'
import {ElMessage, ElMessageBox} from 'element-plus'
import panUtil from '@/utils/common'
import {useBreadcrumbStore} from '@/stores/breadcrumb'
import {useFileStore} from '@/stores/file'
import {useNavbarStore} from '@/stores/navbar'
import {useUserStore} from '@/stores/user'

const toLogin = function () {
    const breadcrumbStore = useBreadcrumbStore()
    const fileStore = useFileStore()
    const navbarStore = useNavbarStore()
    const userStore = useUserStore()
    
    // 先清除token，防止路由守卫中再次触发请求
    clearToken()
    fileStore.clear()
    breadcrumbStore.clear()
    navbarStore.clear()
    userStore.clear()
    
    // 使用确认框
    ElMessageBox.confirm('您需要重新登陆', '确认退出登录', {
        confirmButtonText: '重新登陆',
        cancelButtonText: '取消',
        type: 'warning'
    }).then(() => {
        // 如果用户确认，刷新页面
        window.location.reload()
    }).catch(() => {
        // 如果用户取消，也需要导航到登录页面以保持一致的状态
        router.push({
            name: 'Login',
            query: { authRedirect: 'true' }
        })
    })
},

http = axios.create({
    baseURL: panUtil.getUrlPrefix(),
    timeout: 1000 * 60,
    headers: {
        'Content-Type': 'application/json;charset=utf-8'
    }
})

// 请求拦截器
http.interceptors.request.use(config => {
    if (config.data) {
        config.data = JSON.stringify(config.data)
    }
    let token = getToken()
    if (token) {
        config.headers['Authorization'] = token
    }
    return config
}, error => {
    ElMessage.error('请求失败')
    return
})

// 响应拦截器
http.interceptors.response.use(res => {
    if (res.data.code === 10) {
        toLogin()
        res.data.message = '您需要重新登陆'
        return Promise.reject(res.data)
    }
    if (res.data.code !== 0) {
        return Promise.reject(res.data)
    }
    return res.data
}, error => {
    ElMessage.error('请求失败')
    return
})

export default http
