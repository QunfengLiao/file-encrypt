<template>
    <div>
        <el-dropdown trigger="click" @command="handleCommand">
            <button class="pan-user-info"><span class="user-avatar">{{ (displayName || 'M').slice(0, 1).toUpperCase() }}</span><span class="user-display">{{ displayName }}<small>{{ userStore.isHospitalAdmin ? '医院管理员' : userRole === 'admin' ? '平台管理员' : medicalTitle || '协作成员' }}</small></span><el-icon class="el-icon--right"><arrow-down /></el-icon></button>
            <template #dropdown>
                <el-dropdown-menu>
                    <el-dropdown-item command="attributeInfo" v-if="!userStore.isManager">身份属性</el-dropdown-item>
                    <el-dropdown-item command="systemInfo" v-if="isDesktop && !userStore.isManager">下载设置</el-dropdown-item>
                    <el-dropdown-item command="changePassword">修改密码</el-dropdown-item>
                    <el-dropdown-item command="exit">退出登录</el-dropdown-item>
                </el-dropdown-menu>
            </template>
        </el-dropdown>
        <el-dialog title="修改密码" v-model="changePasswordDialogVisible" @opened="focusPasswordInput"
            @closed="resetChangePasswordForm" width="30%" :append-to-body=true :modal-append-to-body=false :center=true>
            <div>
                <el-form label-width="100px" :rules="changePasswordRules" ref="changePasswordFormRef"
                    :model="changePasswordForm" status-icon @submit.native.prevent>
                    <el-form-item label="旧密码" prop="password">
                        <el-input type="password" show-password ref="passwordEl" @keyup.enter.native="doChangePassword"
                            v-model="changePasswordForm.password" autocomplete="off" />
                    </el-form-item>
                    <el-form-item label="新密码" prop="newPassword">
                        <el-input type="password" show-password @keyup.enter.native="doChangePassword"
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
                    <el-button @click="changePasswordDialogVisible = false">取 消</el-button>
                    <el-button type="primary" @click="doChangePassword" :loading="loading">确 定</el-button>
                </span>
            </template>
        </el-dialog>
        <!-- 属性详情界面 -->
        <el-dialog title="我的身份属性" v-model="attributeInfoDialogVisible" width="min(820px, 94vw)" :append-to-body=true
            :modal-append-to-body=false :center=true>
            <div>
                <identity-tree :attributes="attributes" :name="displayName" :visible="attributeInfoDialogVisible"/>
            </div>
            <template #footer>
                <span class="dialog-footer">
                    <el-button @click="attributeInfoDialogVisible = false">确 定</el-button>
                </span>
            </template>
        </el-dialog>

        <!-- 系统配置界面 -->
        <el-dialog title="系统配置" v-model="systemInfoDialogVisible" width="30%" :append-to-body=true
            :modal-append-to-body=false :center=true>
            <div>
                <div style="display: flex; align-items: center; gap: 10px;">
                    <el-text>系统默认保存路径：</el-text>
                    <el-tag>{{ systemInfoData['文件保存路径'] || '未选择路径' }}</el-tag>
                    <el-button type="primary" @click="selectPath" size="small" >选择路径</el-button>
                </div>
            </div>
            <template #footer>
                <span class="dialog-footer">
                    <el-button @click="systemInfoDialogVisible = false">确 定</el-button>
                </span>
            </template>
        </el-dialog>
    </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import IdentityTree from '@/components/identity-tree/index.vue'
import { storeToRefs } from 'pinia'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import userService from '@/api/user'
import { rememberedLoginFor } from '@/utils/auth/remembered-login'
import { clearToken } from '@/utils/cookie'
import { useUserStore } from '@/stores/user'
import { useBreadcrumbStore } from '@/stores/breadcrumb'
import { useFileStore } from '@/stores/file'
import { useNavbarStore } from '@/stores/navbar'
import { useTaskStore } from '@/stores/task'

const userStore = useUserStore()
const { username, userRole, attributes, displayName, medicalTitle } = storeToRefs(userStore)

const breadcrumbStore = useBreadcrumbStore()
const fileStore = useFileStore()
const navbarStore = useNavbarStore()
const taskStore = useTaskStore()
const systemInfoData = ref({})
const isDesktop = Boolean(window.configAPI)

const changePasswordDialogVisible = ref(false)
const attributeInfoDialogVisible = ref(false)
const systemInfoDialogVisible = ref(false)
const loading = ref(false)

const changePasswordForm = reactive({
    password: '',
    newPassword: '',
    reNewPassword: ''
})

const goLogin = () => {
    clearToken()
    breadcrumbStore.clear()
    userStore.clear()
    fileStore.clear()
    navbarStore.clear()
    taskStore.clear()
    window.location.reload()
}

const doExit = () => {
    ElMessageBox.confirm('确定要退出登录吗?', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
    }).then(() => {
        userService.exit(() => {
            goLogin()
        }, res => {
            ElMessage.error(res.message)
        })

    })
}

const passwordEl = ref(null)

const loadSystemInfo = async () => {
    systemInfoData.value = 
        {
            "文件保存路径": await window.configAPI.getConfig('defaultDownloadPath')
        }
}

const selectPath = async () => {
    let selectDefultPath = await window.fileAPI.selectFolder()
    console.log(selectDefultPath)
    if (selectDefultPath) {
        console.log(selectDefultPath)
        window.configAPI.updateConfig('defaultDownloadPath', selectDefultPath)
        loadSystemInfo()
        // console.log(systemInfoData.value)
    }
}

const handleCommand = (command) => {
    if (command === 'changePassword') {
        changePasswordDialogVisible.value = true
    } else if (command === 'exit') {
        doExit()
    } else if (command === 'attributeInfo') {
        attributeInfoDialogVisible.value = true
    } else if (command === 'systemInfo') {
        loadSystemInfo()
        systemInfoDialogVisible.value = true
    }

    console.log(attributes.value)
}

const changePasswordFormRef = ref(null)

const resetChangePasswordForm = () => {
    changePasswordFormRef.value.resetFields()
}

const focusPasswordInput = () => {
    passwordEl.value.focus()
}

const checkReNewPassword = (rule, value, callback) => {
    if (value !== changePasswordForm.newPassword) {
        return callback(new Error('两次密码不一致'));
    } else {
        callback()
    }
}

const changePasswordRules = reactive({
    password: [
        { required: true, message: '请输入旧密码', trigger: 'blur' },
        { min: 8, max: 16, message: '请输入8-16位的密码', trigger: 'blur' }
    ],
    newPassword: [
        { required: true, message: '请输入新密码', trigger: 'blur' },
        { min: 8, max: 16, message: '请输入8-16位的密码', trigger: 'blur' }
    ],
    reNewPassword: [
        { required: true, message: '请输入确认密码', trigger: 'blur' },
        { validator: checkReNewPassword, trigger: 'blur' }
    ]
})

const doChangePassword = async () => {
    await changePasswordFormRef.value.validate((valid, fields) => {
        if (valid) {
            loading.value = true
            userService.changePassword({
                oldPassword: changePasswordForm.password,
                newPassword: changePasswordForm.newPassword
            }, async () => {
                try {
                    const savedLogin = rememberedLoginFor(window)
                    if (savedLogin.available) await savedLogin.clearFor(username.value)
                }
                catch { ElMessage.warning('密码已修改，但旧登录信息未能清除，请在登录页取消记住密码') }
                loading.value = false
                changePasswordDialogVisible.value = false
                ElNotification({
                    title: '成功',
                    message: '密码修改成功,即将跳转至登录页面',
                    type: 'success'
                })
                setTimeout(goLogin, 1000)
            }, res => {
                ElMessage.error(res.message)
                loading.value = false
            })
        }
    })
}

const initUserInfoIfNecessary = () => {
    if (!username.value) {
        userService.info(res => {
            fileStore.setParentId(res.data.rootFileId)
            fileStore.setDefaultParentId(res.data.rootFileId)
            fileStore.setDefaultParentFilename(res.data.rootFilename)
            userStore.setUsername(res.data.username)
            userStore.setUserRole(res.data.role)
            userStore.setAttributes(res.data.attributes)
        }, res => {
            ElMessage.error(res.message)
        })
    }
}

onMounted(() => {
    initUserInfoIfNecessary()
})

</script>

<style scoped>
.pan-user-info {
    color: #687d6b; display: flex; align-items: center; gap: 9px; border: 0; background: transparent; padding: 0; text-align: left;
}
.user-avatar { display: grid; place-items: center; width: 31px; height: 31px; background: #e9efe3; border: 1px solid #dfe8d7; color: #7f9572; border-radius: 50%; font-size: 12px; }
.user-display { font-size: 12px; color: #34493f; }
.user-display small { display: block; font-size: 11px; color: #52645a; margin-top: 4px; }
.pan-user-info>.el-icon { font-size: 9px; color: #a5b09f; }
@media(max-width:680px) { .user-display { display: none; } }
</style>
