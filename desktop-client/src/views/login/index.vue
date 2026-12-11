<template>
  <div class="login-page">
    <section class="login-visual" aria-label="远程会诊协作空间">
      <FilmPicture portrait />
      <div class="brand login-identity">
        <img src="/pkuhsc-seal.svg" width="44" height="44" alt="北京大学医学部徽标" />
        <span class="brand-name">医联 <b>MediLink</b><small>远程会诊协作空间</small></span>
      </div>
      <div class="login-visual-copy">
        <h1>身在两地，<br>共读一份报告。</h1>
        <p>在医联整理病历与影像，将资料加密共享给参与会诊的医生。</p>
      </div>
    </section>
    <section class="login-form-section"><div class="login-form-wrap"><div class="login-form-mark"><el-icon><FirstAidKit /></el-icon></div><span class="eyebrow">WELCOME TO MEDILINK</span><h2>欢迎回到医联</h2><p class="login-subtitle">登录你的账号，进入医疗协作空间。</p>
      <form @submit.prevent="doLogin"><label for="login-username">账号</label><el-input id="login-username" v-model="loginForm.username" ref="usernameEl" placeholder="请输入你的协作账号" autocomplete="username" :disabled="loading" size="large"><template #prefix><el-icon><User /></el-icon></template></el-input><div class="password-label"><label for="login-password">密码</label><button type="button" @click="goForget">忘记密码？</button></div><el-input id="login-password" v-model="loginForm.password" type="password" show-password placeholder="请输入密码" autocomplete="current-password" :disabled="loading" @input="autofilledFor = ''" size="large"><template #prefix><el-icon><Lock /></el-icon></template></el-input><div class="login-options"><el-checkbox v-model="rememberPassword" :disabled="loading || restoringLogin || rememberBusy || !rememberAvailable" :title="rememberAvailable ? '' : rememberUnavailableReason" @change="onRememberChange">记住密码</el-checkbox></div><el-button :disabled="restoringLogin || rememberBusy" native-type="submit" type="primary" :loading="loading" class="login-submit">登录协作空间 <el-icon><Right /></el-icon></el-button></form>
      <div v-if="showDemoAccounts" class="login-demo-accounts"><span>快捷账号 <small>点击填入账号</small></span><div><button v-for="account in demoAccounts" :key="account.username" type="button" :class="{ selected: loginForm.username === account.username }" @click="loginForm.username = account.username"><b>{{ account.name }}</b><small>{{ account.role }}</small></button></div></div>
      <div class="login-account-note">账号由机构管理员统一分配<br>如需开通或变更权限，请联系管理员。</div><div class="login-mode-note"><el-icon><Monitor /></el-icon><span>{{ isDesktop ? '桌面客户端 · 支持本地加密与解密' : '浏览器模式 · 加密共享与解密下载请使用桌面端' }}</span></div>
    </div><footer class="login-footer"><span>MEDILINK</span><span>V1.0</span></footer></section>
  </div>
    <el-dialog title="修改密码" v-model="changePasswordDialogVisible" @opened="focusPasswordInput" width="30%"
        :append-to-body=true :modal-append-to-body=false :center=true :close-on-click-modal="false"
        :close-on-press-escape="false" :show-close="false">
        <div>
            <el-form label-width="100px" :rules="changePasswordRules" ref="changePasswordFormRef"
                :model="changePasswordForm" status-icon @submit.native.prevent>
                <el-form-item label="新密码" prop="newPassword">
                    <el-input type="password" show-password ref="passwordEl" @keyup.enter="doChangePassword"
                        v-model="changePasswordForm.newPassword" autocomplete="off" />
                </el-form-item>
                <el-form-item label="确认密码" prop="reNewPassword">
                    <el-input type="password" show-password @keyup.enter.native="doChangePassword"
                        v-model="changePasswordForm.reNewPassword" autocomplete="off" />
                </el-form-item>
            </el-form>
        </div>
        <template #footer>
            <span class="dialog-footer">
                <el-button type="primary" @click="doChangePassword" :loading="changePasswordLoading">确 定</el-button>
            </span>
        </template>
    </el-dialog>
</template>

<script setup>
import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import panUtil from '@/utils/common'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import userService from '@/api/user'
import cpabeService from '@/api/cpabe'
import { syncSchemeOneKey } from '@/api/privacy/keys'
import FilmPicture from '@/components/workspace-film/FilmPicture.vue'
import { rememberedLoginFor } from '@/utils/auth/remembered-login'
import { setToken, clearToken } from '@/utils/cookie'
import { useFileStore } from '@/stores/file'
import { useUserStore } from '@/stores/user'
import {getToken} from '@/utils/cookie'
const changePasswordFormRef = ref(null)
const isDesktop = Boolean(window.CPABEAPI && window.fileAPI && window.configAPI)
const showDemoAccounts = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(window.location.hostname)
const demoAccounts = [
    { username: 'drchen01', name: '陈明', role: '主诊医师' },
    { username: 'drwang01', name: '王静', role: '会诊专家' },
    { username: 'medadmin', name: '陆宁', role: '平台管理员' },
]

const router = useRouter()
const savedLogin = rememberedLoginFor(window)
const rememberPassword = ref(false)
const restoringLogin = ref(true)
const rememberBusy = ref(false)
const autofilledFor = ref('')
const rememberAvailable = savedLogin.available
const rememberUnavailableReason = isDesktop ? '重启桌面客户端后可使用' : '当前浏览器不支持保存密码，请使用 HTTPS 或本机地址'

const loading = ref(false)
const changePasswordLoading = ref(false)

// 登录时输入账号和密码
const loginForm = reactive({
    username: '',
    password: ''
})
watch(() => loginForm.username, username => {
    if (autofilledFor.value && username !== autofilledFor.value) {
        loginForm.password = ''
        autofilledFor.value = ''
    }
}, { flush: 'sync' })

const onRememberChange = async selected => {
    if (selected) return
    rememberBusy.value = true
    try { await savedLogin.clear() }
    catch {
        rememberPassword.value = true
        ElMessage.error('清除已记住的密码失败，请重试')
    }
    finally { rememberBusy.value = false }
}

const persistRememberedLogin = async password => {
    if (!rememberAvailable) return
    try {
        if (rememberPassword.value) await savedLogin.save({ username: userStore.username, password })
        else await savedLogin.clear()
    } catch {
        ElMessage.warning('登录成功，但未能保存密码偏好，下次请重新输入')
    }
}

const changePasswordForm = reactive({
    newPassword: '',
    reNewPassword: ''
})

const fileStore = useFileStore()
const userStore = useUserStore()

const { setParentId, setDefaultParentId, setDefaultParentFilename } = fileStore
const { setUsername, setUserRole, setAttributes } = userStore
const changePasswordDialogVisible = ref(false)
const passwordEl = ref(null)

const checkReNewPassword = (rule, value, callback) => {
    if (value !== changePasswordForm.newPassword) {
        return callback(new Error('两次密码不一致'));
    } else {
        callback()
    }
}

const changePasswordRules = reactive({
    newPassword: [
        { required: true, message: '请输入新密码', trigger: 'blur' },
        { min: 8, max: 16, message: '请输入8-16位的密码', trigger: 'blur' }
    ],
    reNewPassword: [
        { required: true, message: '请输入确认密码', trigger: 'blur' },
        { validator: checkReNewPassword, trigger: 'blur' }
    ]
})

const usernameEl = ref(null)
onMounted(async () => {
    try {
        const saved = rememberAvailable ? await savedLogin.load() : null
        if (saved && !loginForm.username && !loginForm.password) {
            loginForm.username = saved.username
            loginForm.password = saved.password
            autofilledFor.value = saved.username
            rememberPassword.value = true
        }
    } catch { ElMessage.warning('已保存的登录信息暂时无法读取，请手动输入') }
    finally {
        restoringLogin.value = false
        usernameEl.value?.focus()
    }
})

function enterWorkspace() {
    if (userStore.userRole === 'admin') return router.push({ name: 'Admin' })
    const target = router.currentRoute.value.query.redirect
    if (typeof target === 'string' && target.startsWith('/sharesToMe?')) {
        const { name, query } = router.resolve(target)
        if (name === 'SharesToMe' && typeof query.code === 'string') {
            return router.push({ name, query: { code: query.code } })
        }
    }
    return router.push({ name: 'Index' })
}

const doLogin = () => {
    if (loading.value || restoringLogin.value || rememberBusy.value) return
    if (checkLoginForm()) {
        loading.value = true
        const attempt = { username: loginForm.username, password: loginForm.password }
        userService.login(attempt, res => {
            setToken(res.data)
            userService.info(async res => {
                setParentId(res.data.rootFileId)
                setDefaultParentId(res.data.rootFileId)
                setDefaultParentFilename(res.data.rootFilename)
                setUsername(res.data.username)
                setUserRole(res.data.role)
                setAttributes(res.data.attributes)
                try {
                    if (isDesktop) await initializeSystem(userStore.username, attempt.password)
                } catch (error) {
                    loading.value = false
                    clearToken()
                    userStore.clear()
                    fileStore.clear()
                    ElMessage.error('本地密钥初始化失败：' + error.message)
                    return
                }

                if (isDesktop && userStore.userRole === 'user') {
                    try { await syncSchemeOneKey() }
                    catch { ElMessage.warning('方案一任职私钥同步失败，可在「访问控制」重试。') }
                }
                // 登录成功后检查默认密码
                userService.checkDefaultPassword({
                    "username": res.data.username
                }, async res => {
                    if (res.data) {
                        loading.value = false
                        ElMessage.error('第一次登录请修改默认密码！')
                        changePasswordDialogVisible.value = true
                    } else {
                        await persistRememberedLogin(attempt.password)
                        loading.value = false
                        enterWorkspace()
                    }
                }, res => {
                    loading.value = false
                    ElMessage.error(res.message)
                })
            }, res => {
                loading.value = false
                clearToken()
                userStore.clear()
                ElMessage.error(res.message)
            })
        }, res => {
            ElMessage.error(res.message)
            loading.value = false
        })
    }
}

const doChangePassword = async () => {
    await changePasswordFormRef.value.validate((valid, fields) => {
        if (valid) {
            changePasswordLoading.value = true
            userService.changeDefaultPassword({
                oldPassword: panUtil.getDefultPassword(),
                newPassword: changePasswordForm.newPassword
            }, async () => {
                changePasswordLoading.value = false
                changePasswordDialogVisible.value = false
                ElNotification({
                    title: '成功',
                    message: '密码修改成功,即将跳转至主页面',
                    type: 'success'
                })

                if (isDesktop) {
                    reEncryptSK(userStore.username, panUtil.getDefultPassword(), changePasswordForm.newPassword)
                    window.configAPI.updateConfig("secretPassword", changePasswordForm.newPassword)
                }

                await persistRememberedLogin(changePasswordForm.newPassword)
                enterWorkspace()
            }, res => {
                ElMessage.error(res.message)
                changePasswordLoading.value = false
            })
        }
    })
}

const focusPasswordInput = () => {
    passwordEl.value?.focus()
}

const goForget = () => {
    ElMessageBox.alert('忘记密码请找管理员重置密码！', '忘记密码', {
        confirmButtonText: '确认',
        center: true,
    }).then(() => {
    })
}

const checkLoginForm = () => {
    if (!panUtil.checkUsername(loginForm.username)) {
        ElMessage.error('请输入6-16位只包含数字和字母的用户名')
        return false
    }
    if (!panUtil.checkPassword(loginForm.password)) {
        ElMessage.error('请输入8-16位的密码')
        return false
    }
    return true
}

const initializeSystem = async (username, password) => {
    const skURL = panUtil.getUrlPrefix() + '/cpabe/getSK' + '?authorization=' + getToken()
    const skFileName = await window.CPABEAPI.getSKFileName(username)
    const pkFileName = await window.CPABEAPI.getPKFileName()
    await new Promise((resolve, reject) => cpabeService.getPK(async res => {
        try {
            let pk = ''
            const data = res.data
            for (let parameter in data) {
                if (parameter === 'h') {
                    pk += parameter + '=' + data[parameter] + '\n'
                } else {
                    pk += parameter.toUpperCase() + '=' + data[parameter] + '\n'
                }
            }
            await window.fileAPI.writeFile(pkFileName, pk)
            resolve()
        } catch (error) {
            reject(error)
        }
    }, res => {
        reject(new Error(res.message || '公钥下载失败'))
    }))

    await window.fileAPI.downloadFile(skURL, skFileName)
    await window.configAPI.updateConfig("secretPassword", password);
}

const reEncryptSK = async (username, oldPassword, newPassword) => {
    const skFileName = await window.CPABEAPI.getSKFileName(username)
    await window.CPABEAPI.fileDecrypt(skFileName, skFileName, oldPassword);
    await window.CPABEAPI.fileEncrypt(skFileName, skFileName, newPassword);
}

</script>
<style src="@/assets/login.css"></style>
