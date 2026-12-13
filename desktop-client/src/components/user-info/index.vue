<template>
    <div>
        <el-dropdown trigger="click" @command="handleCommand">
            <button class="pan-user-info"><span class="user-avatar">{{ (displayName || 'M').slice(0, 1).toUpperCase() }}</span><span class="user-display">{{ displayName }}<small>{{ userStore.isPatient ? '患者' : userStore.isHospitalAdmin ? '医院管理员' : userRole === 'admin' ? '平台管理员' : medicalTitle || '协作成员' }}</small></span><el-icon class="el-icon--right"><ArrowDown /></el-icon></button>
            <template #dropdown>
                <el-dropdown-menu>
                    <el-dropdown-item command="settings" :icon="Settings">系统设置</el-dropdown-item>
                    <el-dropdown-item command="changePassword" :icon="LockKeyhole">修改密码</el-dropdown-item>
                    <el-dropdown-item command="exit" :icon="LogOut" divided>退出登录</el-dropdown-item>
                </el-dropdown-menu>
            </template>
        </el-dropdown>
        <ChangePasswordDialog v-model="changePasswordDialogVisible" @changed="onPasswordChanged" />
        <SystemSettings />
    </div>
</template>

<script setup>
import { ChevronDown as ArrowDown, Settings, LockKeyhole, LogOut } from '@lucide/vue'
import { onMounted, ref } from 'vue'
import ChangePasswordDialog from '@/components/change-password-dialog/index.vue'
import SystemSettings from './SystemSettings.vue'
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
const { username, userRole, displayName, medicalTitle } = storeToRefs(userStore)

const breadcrumbStore = useBreadcrumbStore()
const fileStore = useFileStore()
const navbarStore = useNavbarStore()
const taskStore = useTaskStore()

const changePasswordDialogVisible = ref(false)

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

const handleCommand = (command) => {
    if (command === 'changePassword') {
        changePasswordDialogVisible.value = true
    } else if (command === 'exit') {
        doExit()
    } else if (command === 'settings') {
        navbarStore.openSettings()
    }
}

async function onPasswordChanged() {
    try {
        const savedLogin = rememberedLoginFor(window)
        if (savedLogin.available) await savedLogin.clearFor(username.value)
    } catch { ElMessage.warning('密码已修改，但旧登录信息未能清除，请在登录页取消记住密码') }
    ElNotification({ title: '成功', message: '密码修改成功，请重新登录', type: 'success' })
    setTimeout(goLogin, 1000)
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
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    border-radius: 12px;
    color: var(--ink);
    background: transparent;
    padding: 6px 8px;
    text-align: left;
}
.pan-user-info:hover { background: var(--hover); }
.user-avatar {
    display: grid;
    place-items: center;
    width: 35px;
    height: 35px;
    background: var(--soft-green);
    color: var(--green-strong);
    border-radius: 50%;
    font-weight: 600;
    font-size: 14px;
}
.user-display { font-size: 13px; font-weight: 550; }
.user-display small { display: block; font-size: 11px; font-weight: 400; color: var(--muted); margin-top: 4px; }
.pan-user-info > .el-icon { font-size: 12px; color: var(--muted); }
@media (max-width: 680px) { .user-display, .pan-user-info > .el-icon { display: none; } }
</style>
