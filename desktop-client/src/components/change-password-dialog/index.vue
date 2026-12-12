<template>
    <el-dialog v-model="open" title="修改密码" width="min(460px, 94vw)" append-to-body align-center class="password-dialog"
        :show-close="canClose" :close-on-click-modal="canClose" :close-on-press-escape="canClose"
        @opened="focusFirstInput" @closed="formRef?.resetFields()">
        <el-form :id="formId" ref="formRef" :model="form" :rules="rules" :disabled="saving"
            label-position="top" status-icon @submit.prevent="submit">
            <el-form-item v-if="!firstLogin" label="旧密码" prop="oldPassword">
                <el-input ref="oldInput" v-model="form.oldPassword" type="password" placeholder="输入旧密码" show-password autocomplete="current-password" />
            </el-form-item>
            <el-form-item label="新密码" prop="newPassword">
                <el-input ref="newInput" v-model="form.newPassword" placeholder="输入新密码" type="password" show-password autocomplete="new-password" />
            </el-form-item>
            <el-form-item label="确认密码" prop="confirmation">
                <el-input v-model="form.confirmation" placeholder="再次输入新密码" type="password" show-password autocomplete="new-password" />
            </el-form-item>
        </el-form>
        <template #footer>
            <el-button v-if="!firstLogin" :disabled="saving" @click="open = false">取消</el-button>
            <el-button type="primary" native-type="submit" :form="formId" :loading="saving">确定</el-button>
        </template>
    </el-dialog>
</template>

<script setup>
import { computed, reactive, ref, useId } from 'vue'
import { ElMessage } from 'element-plus'
import userService from '@/api/user'
import panUtil from '@/utils/common'

const open = defineModel({ type: Boolean, required: true })
const props = defineProps({ firstLogin: Boolean })
const emit = defineEmits(['changed'])
const formId = useId()
const formRef = ref(null), oldInput = ref(null), newInput = ref(null)
const form = reactive({ oldPassword: '', newPassword: '', confirmation: '' })
const saving = ref(false)
const canClose = computed(() => !props.firstLogin && !saving.value)
const lengthRule = { min: 8, max: 16, message: '请输入8-16位的密码', trigger: 'blur' }
const rules = {
    oldPassword: [{ required: true, message: '请输入旧密码', trigger: 'blur' }, lengthRule],
    newPassword: [{ required: true, message: '请输入新密码', trigger: 'blur' }, lengthRule],
    confirmation: [
        { required: true, message: '请输入确认密码', trigger: 'blur' },
        { trigger: 'blur', validator: (_rule, value, done) => done(value === form.newPassword ? undefined : new Error('两次密码不一致')) }
    ]
}

function focusFirstInput() {
    (oldInput.value || newInput.value).focus()
}

function submit() {
    formRef.value.validate(valid => {
        if (!valid || saving.value) return
        saving.value = true
        const change = props.firstLogin ? userService.changeDefaultPassword : userService.changePassword
        const oldPassword = props.firstLogin ? panUtil.getDefultPassword() : form.oldPassword
        const newPassword = form.newPassword
        change({ oldPassword, newPassword }, result => {
            saving.value = false
            if (!result) return
            open.value = false
            emit('changed', newPassword)
        }, error => {
            saving.value = false
            ElMessage.error(error.message)
        })
    })
}
</script>
