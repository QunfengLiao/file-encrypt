<template>
    <HospitalMembers v-if="userStore.isHospitalAdmin" />
    <div v-else>
        <el-tabs v-model="tab">
            <el-tab-pane label="协作成员" name="members">
                <CollectionToolbar>
                    <div class="pan-main-button-content">
                        <el-button type="primary" icon="Plus" @click="addUser">添加成员</el-button>
                        <el-button v-if="multipleSelection.length" type="danger" plain icon="Delete"
                            :disabled="tableLoading" @click="doDeleteUsers(multipleSelection)">
                            删除所选成员
                        </el-button>
                    </div>
                    <template #tools>
                        <el-input v-model="memberSearch" class="pan-main-search" :prefix-icon="SearchIcon" clearable placeholder="搜索姓名、账号、医院或科室…" aria-label="搜索协作成员" />
                    </template>
                </CollectionToolbar>
                <div class="member-filters"><el-select v-model="hospitalFilter" clearable placeholder="全部医疗机构" aria-label="筛选医疗机构"><el-option v-for="hospital in hospitals" :key="hospital" :label="hospital" :value="hospital"/></el-select><el-select v-model="departmentFilter" clearable placeholder="全部科室" aria-label="筛选科室"><el-option v-for="department in departments" :key="department" :label="department" :value="department"/></el-select><span>{{ filteredMembers.length }} 位成员 / {{ hospitals.length }} 家医疗机构</span></div>
                <div class="share-list-content">
                    <FriendlyState v-if="!filteredMembers.length || loadError" :variant="tableLoading ? 'loading' : loadError ? 'error' : hasFilters ? 'search' : 'members'" :description="loadError" :action-label="tableLoading ? '' : loadError ? '重新加载' : hasFilters ? '清空筛选' : ''" @action="handleEmptyAction" />
                    <el-table v-else ref="shareTable" v-loading="tableLoading" :data="pagedMembers" row-key="userId" :max-height="560"
                        tooltip-effect="dark" style="width: 100%" @selection-change="handleSelectionChange">
                        <el-table-column type="selection" :selectable="canDeleteMember" width="55" />
                        <el-table-column label="成员 / 协作账号" prop="username" sortable show-overflow-tooltip min-width="210">
                            <template #default="{ row }">
                                <span class="member-name">{{ identity(row, '姓名') || row.username }}<small>{{ row.username }}</small></span>
                            </template>
                        </el-table-column>
                        <el-table-column label="所属医院" min-width="185" show-overflow-tooltip><template #default="{ row }">{{ identity(row, '医院') || '平台管理' }}</template></el-table-column>
                        <el-table-column label="科室" min-width="170" show-overflow-tooltip><template #default="{ row }">{{ identity(row, '科室') || '—' }}</template></el-table-column>
                        <el-table-column label="职称" min-width="110"><template #default="{ row }">{{ identity(row, '职称') || '—' }}</template></el-table-column>
                        <el-table-column prop="role" sortable label="协作角色" min-width="120">
                            <template #default="{ row }">{{ row.role === 'hospital_admin' ? '医院管理员' : identity(row, '协作角色') || (row.role === 'admin' ? '平台管理员' : '协作成员') }}</template>
                        </el-table-column>
                        <el-table-column label="授权状态" min-width="110"><template #default="{ row }"><el-tag size="small" :type="identity(row, '授权状态') === '待审核' ? 'warning' : 'info'">{{ identity(row, '授权状态') || '平台权限' }}</el-tag></template></el-table-column>
                        <el-table-column label="操作" width="94" align="center">
                            <template #default="{ row }">
                                <el-dropdown trigger="click" placement="bottom-end">
                                    <el-button size="small" :aria-label="`管理成员 ${row.username}`">
                                        管理<el-icon class="el-icon--right"><ArrowDown /></el-icon>
                                    </el-button>
                                    <template #dropdown>
                                        <el-dropdown-menu>
                                            <el-dropdown-item :icon="Edit" @click="editUser(row)">编辑成员</el-dropdown-item>
                                            <el-dropdown-item :icon="Key" @click="reSetUserPassword(row)">重置密码</el-dropdown-item>
                                            <el-dropdown-item :icon="Delete" divided class="delete-member" :disabled="!canDeleteMember(row)" @click="doDeleteUsers([row])">删除成员</el-dropdown-item>
                                        </el-dropdown-menu>
                                    </template>
                                </el-dropdown>
                            </template>
                        </el-table-column>
                    </el-table>
                    <MemberPagination v-if="!loadError" v-model="currentPage" :page-count="pageCount" :disabled="tableLoading" />
                </div>

            </el-tab-pane>
        </el-tabs>
        <el-dialog v-model="editDialogVisible" :title="title" min-width="30%">
            <el-form ref="formRef" :model="form" label-width="100px" :rules="rules">
                <el-form-item label="用户名" prop="username">
                    <el-input v-model="form.username" placeholder="请输入用户名"></el-input>
                </el-form-item>
                <el-form-item label="角色" prop="role">
                    <el-radio-group v-model="form.role">
                        <el-radio value="admin">平台管理员</el-radio>
                        <el-radio value="hospital_admin">医院管理员</el-radio>
                        <el-radio value="user">协作成员</el-radio>
                    </el-radio-group>
                </el-form-item>
                <el-form-item v-if="form.role === 'hospital_admin'" label="所属医院" prop="selectedAttributeIds">
                    <el-select v-model="hospitalId" filterable placeholder="选择一家医院" aria-label="所属医院">
                        <el-option v-for="h in hospitalOptions" :key="h.attributeId" :label="h.attributeValue" :value="h.attributeId" />
                    </el-select>
                </el-form-item>
                <el-form-item label="属性" prop="selectedAttributeIds" v-else-if="form.role === 'user'"
                    style="display: flex; gap: 10px;">
                    <attribute-select ref="attributeSelectRef" v-model="form.selectedAttributeIds"
                        :attributeList="allAttributes" />
                </el-form-item>
                <el-form-item>
                    <el-button @click="resetForm">重置</el-button>
                    <el-button type="primary" @click="submitForm">提交</el-button>
                </el-form-item>
            </el-form>
        </el-dialog>
    </div>
</template>

<script setup>
import { ArrowDown, Delete, Edit, Key, Search as SearchIcon } from '@element-plus/icons-vue'

import userService from '@/api/user'
import { onMounted, ref, reactive, computed, watch } from 'vue'
import { useFileStore } from '@/stores/file'
import { ElMessage, ElMessageBox } from 'element-plus'
import useClipboard from 'vue-clipboard3'
import { useUserStore } from '@/stores/user'
import attributeSelect from '@/components/attribute-select/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import MemberPagination from '@/components/member-pagination/index.vue'
import HospitalMembers from '@/components/appointments/HospitalMembers.vue'

const { toClipboard } = useClipboard()

const userStore = useUserStore()
const fileStore = useFileStore()
const editModel = ref('add')
const title = ref('添加用户')

const tableData = ref([])
const allAttributes = ref([])
const tab = ref('members')
const memberSearch = ref('')
const hospitalFilter = ref(''), departmentFilter = ref(''), currentPage = ref(1)
const identity = (member, name) => member.attributes?.find(item => item.attributeName === name)?.attributeValue || ''
const hospitals = computed(() => [...new Set(tableData.value.map(row => identity(row, '医院')).filter(Boolean))])
const departments = computed(() => [...new Set(tableData.value.map(row => identity(row, '科室')).filter(Boolean))])
const filteredMembers = computed(() => tableData.value.filter(member => {
    const searchable = [member.username, ...(member.attributes || []).map(a => a.attributeValue)].join(' ').toLowerCase()
    return searchable.includes(memberSearch.value.trim().toLowerCase()) && (!hospitalFilter.value || identity(member, '医院') === hospitalFilter.value) && (!departmentFilter.value || identity(member, '科室') === departmentFilter.value)
}))
const pageSize = 10
const pageCount = computed(() => Math.max(1, Math.ceil(filteredMembers.value.length / pageSize)))
const pagedMembers = computed(() => filteredMembers.value.slice((currentPage.value - 1) * pageSize, currentPage.value * pageSize))
watch([memberSearch, hospitalFilter, departmentFilter], () => { currentPage.value = 1 })
const tableHeight = ref(window.innerHeight - 200)
const multipleSelection = ref([])
const canDeleteMember = member => !member.currentUser
const tableLoading = ref(true)
const loadError = ref('')
const hasFilters = computed(() => !!(memberSearch.value.trim() || hospitalFilter.value || departmentFilter.value))
const handleEmptyAction = () => {
    if (loadError.value) return loadTableData()
    memberSearch.value = ''; hospitalFilter.value = ''; departmentFilter.value = ''
}
const editDialogVisible = ref(false)
const formRef = ref(null); // 用于表单验证
const attributeSelectRef = ref(null);
const form = reactive({
    userId: '',
    username: '',
    role: 'user',
    selectedAttributeIds: [],
});

const hospitalOptions = computed(() => allAttributes.value.filter(a => a.attributeName === '医院'))
const hospitalId = computed({
    get: () => hospitalOptions.value.find(h => form.selectedAttributeIds.includes(h.attributeId))?.attributeId,
    set: id => {
        const others = form.selectedAttributeIds.filter(value => !hospitalOptions.value.some(h => h.attributeId === value))
        form.selectedAttributeIds = [...others, id]
    }
})

async function loadPages(request, errorMessage) {
    const rows = []
    for (let pageNum = 1; ; pageNum++) {
        const res = await new Promise((resolve, reject) => request({ pageNum, pageSize: 100 }, resolve, reject))
        if (!Array.isArray(res?.data)) throw new Error(errorMessage)
        rows.push(...res.data)
        if (res.data.length < 100) return rows
    }
}

const loadTableData = async () => {
    tableLoading.value = true
    loadError.value = ''
    multipleSelection.value = []
    try {
        tableData.value = await loadPages(userService.userList, '成员信息暂时未能加载，请检查网络后重试。')
        currentPage.value = Math.min(currentPage.value, pageCount.value)
        allAttributes.value = await loadPages(userService.attributeList, '身份属性暂时未能加载，请检查网络后重试。')
    } catch (error) {
        loadError.value = error?.message || '成员信息暂时未能加载，请检查网络后重试。'
    } finally {
        tableLoading.value = false
    }
}

onMounted(() => {
    fileStore.setSearchFlag(false)
    if (!userStore.isHospitalAdmin) loadTableData()
})

const doDeleteUsers = (members) => {
    if (!members.length) return
    const userIds = members.map(member => member.userId).join('__,__')
    const target = members.length === 1 ? `账号「${members[0].username}」` : `选中的 ${members.length} 位成员`
    ElMessageBox.confirm(`确定删除${target}吗？这些账号及其全部文件将被永久删除。`, '删除成员', {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        type: 'warning'
    }).then(() => {
        userService.userDelete({
            userIds: userIds
        }, result => {
            if (!result) return
            ElMessage.success('删除用户成功')
            loadTableData()
        }, res => {
            ElMessage.error(res.message)
        })
    }, () => {})
}

const addUser = () => {
    editModel.value = 'add'
    title.value = '添加协作成员'
    resetForm()
    editDialogVisible.value = true
}

const reSetUserPassword = (row) => {
    ElMessageBox.confirm(`确定重置「${row.username}」的密码吗？重置后，该成员将使用默认密码登录。`, '重置用户密码', {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        type: 'warning'
    }).then(() => {
        userService.userResetPassword({  // TODO 重置用户密码
            userId: row.userId
        }, () => {
            ElMessage.success('重置用户密码成功')
        }, error => ElMessage.error(error?.message || '重置密码失败'))
    }, () => {})
}

const handleSelectionChange = (newMultipleSelection) => {
    multipleSelection.value = newMultipleSelection
}

const editUser = async (row) => {
    editModel.value = 'edit'
    editDialogVisible.value = true
    title.value = '修改用户'
    form.userId = row.userId
    form.role = row.role
    form.username = row.username
    form.selectedAttributeIds = row.attributes.map(({ attributeId }) => attributeId);
}

// 表单验证规则
const rules = {
    username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
    role: [{ required: true, message: '请选择角色', trigger: 'change' }],
    selectedAttributeIds: [{
        required: true,
        message: '请选择属性',
        trigger: 'change',
        validator: (rule, value, callback) => {
            if (form.role === 'hospital_admin' && allAttributes.value.filter(a => a.attributeName === '医院' && value.includes(a.attributeId)).length !== 1) {
                callback(new Error('医院管理员须绑定一家医院'));
            } else if (form.role === 'admin' || (Array.isArray(value) && value.length > 0)) {
                callback();
            } else {
                callback(new Error('请至少选择一个属性'));
            }
        }
    }]
};

// 提交表单
const submitForm = () => {
    formRef.value.validate((valid) => {
        if (valid) {
            if (editModel.value === 'add') {
                userService.userRegister({
                    "username": form.username,
                    "role": form.role,
                    "attributeID": form.selectedAttributeIds
                }, res => {
                    ElMessage.success('添加用户成功')
                    editDialogVisible.value = false
                    loadTableData()
                    resetForm();
                }, res => {
                    ElMessage.error(res.message)
                    console.log(res)
                }, () => {
                })
            } else if (editModel.value === 'edit') {
                // console.log('修改用户', form)
                // console.log('修改用户', form.selectedAttributeIds)
                // console.log('修改用户', userStore.attributes)
                userService.userUpdate({
                    "userid": form.userId,
                    "username": form.username,
                    "role": form.role,
                    "attributeID": form.selectedAttributeIds
                }, res => {
                    ElMessage.success('修改用户成功')
                    editDialogVisible.value = false
                    loadTableData()
                    resetForm();
                }, res => {
                    ElMessage.error(res.message)
                    console.log(res)
                }, () => { 
                })
            }
        }
    });
};

// 重置表单
const resetForm = () => {
    if (formRef.value) {
        formRef.value.resetFields()
    }
    form.userId = ''
    form.username = ''
    form.role = 'user'
    form.selectedAttributeIds = [] // 或者设置为其他初始值
    attributeSelectRef.value?.reset()
}

watch(() => form.role, (newRole) => {
    if (newRole === 'admin') {
        form.selectedAttributeIds = [];
    }
});
</script>

<style scoped>
.member-filters{display:flex;align-items:center;gap:12px;padding:0 0 12px}.member-filters .el-select{width:210px}.member-filters>span{margin-left:auto;font-size:11px;color:#84937c}.member-name{display:block;color:#425d49;font-weight:500}.member-name small{display:block;font-size:10px;color:#9ca88e;font-weight:400;margin-top:5px}.member-filters+.share-list-content{margin-top:16px}@media(max-width:700px){.member-filters{flex-wrap:wrap}.member-filters .el-select{width:calc(50% - 6px)}.member-filters>span{margin-left:0}}


.share-list-content {
    width: 100%;
    height: 100%;
    margin-top: 20px;
}

.delete-member {
    color: var(--el-color-danger);
}
</style>
