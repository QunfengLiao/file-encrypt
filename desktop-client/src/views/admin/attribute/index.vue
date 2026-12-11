<template>
    <div>
        <div class="share-button-content">
            <div class="cancel-button-content">
                <el-button type="primary" size="default" round icon="Plus" @click="addAttribute">添加属性</el-button>
                <el-button size="default" round icon="Upload" @click="addBatchAttribute">批量导入</el-button>
                <el-button v-if="multipleSelection.length" type="danger" plain size="default" round icon="Delete"
                    :disabled="tableLoading" @click="delectAttributes">
                    删除所选属性
                </el-button>
            </div>
            <div class="search-content">
                <el-input v-model="attributeSearch" clearable placeholder="搜索身份属性…" aria-label="搜索身份属性"><template #prefix><el-icon><SearchIcon /></el-icon></template></el-input>
            </div>
        </div>
        <div class="share-list-content">
            <FriendlyState v-if="!filteredGroups.length || loadError" :variant="tableLoading ? 'loading' : loadError ? 'error' : attributeSearch.trim() ? 'search' : 'attributes'" :description="tableLoading ? '' : loadError || (attributeSearch.trim() ? '没有找到匹配的身份属性。试试更短的关键词，或清空搜索。' : '')" :action-label="tableLoading ? '' : loadError ? '重新加载' : attributeSearch.trim() ? '清空搜索' : ''" @action="handleEmptyAction" />
            <el-table v-else ref="shareTable" v-loading="tableLoading" :data="filteredGroups" :max-height="560"
                tooltip-effect="dark" style="width: 100%" row-key="attributeName" @selection-change="handleSelectionChange">
                <el-table-column type="selection" width="55">
                </el-table-column>
                <el-table-column label="属性名" prop="attributeName" sortable show-overflow-tooltip min-width="280">
                    <template #default="{ row }">
                        <button type="button" class="attribute-name" :title="row.attributeName" @click="showAttributeValues(row)">{{ row.attributeName }}</button>
                    </template>
                </el-table-column>
                <el-table-column prop="createTime" sortable align="center" label="创建时间" min-width="175">
                </el-table-column>
                <el-table-column label="操作" width="108" align="center">
                    <template #default="{ row }">
                        <el-button link type="danger" @click="deleteAttribute(row)">删除属性</el-button>
                    </template>
                </el-table-column>
            </el-table>
        </div>

        <!-- 添加/编辑属性对话框 -->
        <el-dialog v-model="editDialogVisible" title="添加属性" width="30%">
            <el-form ref="formRef" :model="form" label-width="100px" :rules="rules">
                <el-form-item label="属性名" prop="attributeName">
                    <el-input v-model="form.attributeName" placeholder="请输入属性名"></el-input>
                </el-form-item>
                <el-form-item label="属性值" prop="attributeValue">
                    <el-input v-model="form.attributeValue" placeholder="请输入属性值"></el-input>
                </el-form-item>
                <el-form-item>
                    <el-button @click="resetForm">重置</el-button>
                    <el-button type="primary" @click="submitForm">提交</el-button>
                </el-form-item>
            </el-form>
        </el-dialog>

        <!-- 属性值列表对话框 -->
        <el-dialog v-model="attributeValuesDialogVisible" :title="`属性名: ${currentAttribute.attributeName}`" width="50%">
            <el-table :data="currentAttribute.values" border style="width: 100%">
                <el-table-column prop="attributeValue" label="属性值" min-width="550">
                </el-table-column>
                <el-table-column prop="createTime" label="创建时间" min-width="175" align="center">
                </el-table-column>
                <el-table-column label="操作" width="150" align="center">
                    <template #default="scope">
                        <el-button type="danger" size="small" @click="deleteAttributeValue(scope.row)" icon="Delete">
                            删除
                        </el-button>
                    </template>
                </el-table-column>
            </el-table>
        </el-dialog>

        <!-- 批量导入对话框 -->
        <el-dialog title="批量导入" v-model="attributeAddBatch" width="60%" append-to-body
            @opened="rebindUploader" center>
            <div>
                <div class="upload-content" id="upload-content">
                    <div v-if="!csvData.length" class="drag-content" id="drop-area">
                        <div class="drag-icon-content">
                            <el-icon size="7em" color="#DCDFE6" class="el-icon--upload">
                                <upload-filled />
                            </el-icon>
                        </div>
                        <div class="drag-text-content">
                            <el-link :underline="false" type="info">将文件拖到此处,或</el-link>
                            <el-link :underline="false" type="primary" @click="triggerFileInput">点击上传</el-link>
                        </div>
                        <input type="file" ref="fileInput" @change="handleFileChange" style="display:none"
                            accept=".xlsx,.xls,.csv">
                    </div>
                    <div class="upload-file-list" v-if="uploadedFiles.length > 0">
                        <div class="upload-file-item" v-for="(file, index) in uploadedFiles" :key="index">
                            <span>{{ file.name }}</span>
                            <el-button type="danger" size="small" circle @click="removeFile(index)">
                                <el-icon>
                                    <Delete />
                                </el-icon>
                            </el-button>
                        </div>
                    </div>
                    <div v-if="csvData.length" class="csv-preview">
                        <h3>CSV 文件预览</h3>
                        <div class="csv-container">
                            <el-table :data="csvDataForTable" border style="width: 100%">
                                <el-table-column v-for="(header, index) in csvHeaders" :key="index" :label="header"
                                    :prop="header">
                                </el-table-column>
                            </el-table>
                        </div>
                        <div class="csv-data-actions">
                            <el-button type="primary" @click="importCsvDataToAttributes">确认导入数据</el-button>
                            <el-button @click="resetCsvData">重新上传</el-button>
                        </div>
                    </div>

                    <div class="upload-actions" v-if="uploadedFiles.length > 0 && !csvData.length">
                        <el-button type="primary" @click="parseUploadedFile">预览数据</el-button>
                        <el-button @click="cancelUpload">取消</el-button>
                    </div>
                </div>
            </div>
        </el-dialog>
    </div>
</template>

<script setup>
import FriendlyState from '@/components/friendly-state/index.vue'
import { Search as SearchIcon } from '@element-plus/icons-vue'
import userService from '@/api/user'
import { onMounted, ref, reactive, onBeforeUnmount, computed } from 'vue'
import { useFileStore } from '@/stores/file'
import { ElMessage, ElMessageBox } from 'element-plus'
import useClipboard from 'vue-clipboard3'
import { Edit, Delete, Upload, UploadFilled } from '@element-plus/icons-vue'

const { toClipboard } = useClipboard()

const fileStore = useFileStore()

const tableData = ref([])
const attributeGroups = ref([]) // 按属性名分组的数据
const attributeSearch = ref('')
const filteredGroups = computed(() => attributeGroups.value.filter(group => (group.attributeName || '').toLowerCase().includes(attributeSearch.value.trim().toLowerCase())))
const tableHeight = ref(window.innerHeight - 200)
const multipleSelection = ref([])
const tableLoading = ref(true)
const loadError = ref('')
const handleEmptyAction = () => {
    if (loadError.value) return loadTableData()
    if (attributeSearch.value.trim()) attributeSearch.value = ''
}
const editDialogVisible = ref(false)
const attributeAddBatch = ref(false)
const attributeValuesDialogVisible = ref(false) // 属性值对话框显示状态
const formRef = ref(null)
const fileInput = ref(null)
const uploadedFiles = ref([])
const roundFlag = ref(true)
const circleFlag = ref(false)
const size = ref('default')
const csvData = ref([]) // 存储解析后的CSV数据
const currentAttribute = ref({ attributeName: '', values: [] }) // 当前选中的属性及其值列表

// 计算属性，用于CSV表格数据展示
const csvHeaders = computed(() => {
    if (csvData.value.length > 0) {
        // 使用第一行作为表头
        return csvData.value[0];
    }
    return [];
});

const csvDataForTable = computed(() => {
    if (csvData.value.length > 1) {
        // 将CSV数据转换为表格数据格式
        const headers = csvHeaders.value;
        return csvData.value.slice(1).map(row => {
            const rowData = {};
            headers.forEach((header, index) => {
                rowData[header] = row[index] || '';
            });
            return rowData;
        });
    }
    return [];
});

const form = reactive({
    attributeName: '',
    attributeValue: ''
});

const loadTableData = () => {
    tableLoading.value = true
    loadError.value = ''
    multipleSelection.value = []
    const failed = error => {
        tableLoading.value = false
        loadError.value = error?.message || '身份属性暂时未能加载，请检查网络后重试。'
    }
    userService.attributeList({
        // page: 1,
        // pageSize: 10
    }, res => {
        if (!Array.isArray(res?.data)) return failed()
        tableLoading.value = false
        tableData.value = res.data
        
        // 按属性名分组数据
        const groups = {};
        tableData.value.forEach(item => {
            if (!groups[item.attributeName]) {
                groups[item.attributeName] = {
                    attributeName: item.attributeName,
                    attributeId: item.attributeId, // 保留第一个ID用于删除整个属性
                    createTime: item.createTime, // 使用第一条记录的创建时间
                    values: []
                };
            }
            groups[item.attributeName].values.push({
                attributeId: item.attributeId,
                attributeValue: item.attributeValue,
                createTime: item.createTime
            });
        });
        
        attributeGroups.value = Object.values(groups);
        console.log('按属性名分组的数据:', attributeGroups.value);
    }, failed)
}

onMounted(() => {
    fileStore.setSearchFlag(false)
    loadTableData()

    // 添加拖拽上传相关事件监听
    const dropArea = document.getElementById('drop-area')
    if (dropArea) {
        dropArea.addEventListener('dragover', handleDragOver)
        dropArea.addEventListener('drop', handleDrop)
    }

    window.addEventListener('resize', handleResize)
})

onBeforeUnmount(() => {
    // 清理事件监听器
    const dropArea = document.getElementById('drop-area')
    if (dropArea) {
        dropArea.removeEventListener('dragover', handleDragOver)
        dropArea.removeEventListener('drop', handleDrop)
    }

    window.removeEventListener('resize', handleResize)
})

const handleResize = () => {
    tableHeight.value = window.innerHeight - 200
}

// 显示属性值对话框
const showAttributeValues = (attribute) => {
    currentAttribute.value = {
        attributeName: attribute.attributeName,
        attributeId: attribute.attributeId,
        values: attribute.values
    }
    attributeValuesDialogVisible.value = true
}

// 删除某个属性值
const deleteAttributeValue = (attributeValue) => {
    ElMessageBox.confirm('属性值删除后将不可恢复，您确定这样做吗？', '删除属性值', {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        type: 'warning'
    }).then(() => {
        userService.attributeDelete({
            attributeIds: attributeValue.attributeId
        }, () => {
            ElMessage.success('删除属性值成功')
            
            // 从当前显示的属性值列表中移除
            const index = currentAttribute.value.values.findIndex(item => item.attributeId === attributeValue.attributeId)
            if (index !== -1) {
                currentAttribute.value.values.splice(index, 1)
            }
            
            // 重新加载全部数据
            loadTableData()
        }, res => {
            ElMessage.error(res.message)
        })
    }, () => {})
}

const doDeleteAttributes = (attributeIds) => {
    ElMessageBox.confirm('属性删除后将不可恢复，您确定这样做吗？', '属性删除', {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        type: 'warning'
    }).then(() => {
        console.log(attributeIds)
        userService.attributeDelete({
            attributeIds: attributeIds
        }, () => {
            ElMessage.success('删除属性成功')
            loadTableData()
        }, res => {
            ElMessage.error(res.message)
        })
    }, () => {})
}

const addAttribute = () => {
    editDialogVisible.value = true
}

const addBatchAttribute = () => {
    attributeAddBatch.value = true
    csvData.value = []  // 清空之前的数据
    uploadedFiles.value = []  // 清空之前上传的文件
}

const delectAttributes = () => {
    if (multipleSelection.value && multipleSelection.value.length > 0) {
        let attributeIdArr = multipleSelection.value.map(item => {
            // 获取该属性名下所有属性值的ID
            const allIds = item.values ? item.values.map(val => val.attributeId) : [item.attributeId];
            return allIds;
        }).flat();
        
        doDeleteAttributes(attributeIdArr.join('__,__'))
        return
    }
    ElMessage.error('请选择要删除的属性')
}

const deleteAttribute = (row) => {
    // 删除整个属性名下的所有属性值
    const allAttributeIds = row.values ? row.values.map(val => val.attributeId) : [row.attributeId];
    doDeleteAttributes(allAttributeIds.join('__,__'))
}

const handleSelectionChange = (newMultipleSelection) => {
    multipleSelection.value = newMultipleSelection
}

const rules = {
    attributeName: [{ required: true, message: '请输入属性名', trigger: 'blur' }],
    attributeValue: [{ required: true, message: '请输入属性值', trigger: 'blur' }]
};

// 提交表单
const submitForm = () => {
    formRef.value.validate((valid) => {
        if (valid) {
            console.log(form)
            userService.attributeAdd({
                "attributeName": form.attributeName,
                "attributeValue": form.attributeValue
            }, res => {
                ElMessage.success('添加属性成功')
                loadTableData()
                editDialogVisible.value = false
                resetForm()
            }, res => {
                ElMessage.error(res.message)
            })
        } else {
            console.log('表单验证失败');
        }
    });
};

// 重置表单
const resetForm = () => {
    formRef.value.resetFields();
};

// 上传相关方法
const rebindUploader = () => {
    // 重新绑定上传事件
    const dropArea = document.getElementById('drop-area')
    if (dropArea) {
        dropArea.addEventListener('dragover', handleDragOver)
        dropArea.addEventListener('drop', handleDrop)
    }
}

const handleDragOver = (e) => {
    e.preventDefault()
    e.stopPropagation()
}

const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()

    const files = e.dataTransfer.files
    handleFiles(files)
}

const triggerFileInput = () => {
    fileInput.value.click()
}

const handleFileChange = (e) => {
    const files = e.target.files
    handleFiles(files)
    e.target.value = ''
}

const handleFiles = (files) => {
    if (files.length === 0) return

    // 检查文件类型并且只保留一个文件
    const allowedTypes = ['.xlsx', '.xls', '.csv']
    const file = files[0] // 只取第一个文件
    const fileExt = file.name.substring(file.name.lastIndexOf('.')).toLowerCase()

    if (allowedTypes.includes(fileExt)) {
        // 清空之前的文件列表，只保留当前文件
        uploadedFiles.value = [file]
    } else {
        ElMessage.error(`文件类型不支持: ${file.name}. 请上传 Excel 或 CSV 文件`)
    }
}

const removeFile = (index) => {
    uploadedFiles.value.splice(index, 1)
    csvData.value = [] // 清空CSV数据
}

// 解析上传的文件
const parseUploadedFile = () => {
    if (uploadedFiles.value.length === 0) {
        ElMessage.warning('请选择要上传的文件')
        return
    }

    const file = uploadedFiles.value[0]
    const reader = new FileReader()

    reader.onload = (e) => {
        try {
            const text = e.target.result
            // 处理CSV数据，按行分割，然后每行按逗号分割
            const rows = text.split(/\r?\n/).filter(row => row.trim() !== '').map(row => {
                // 处理CSV中的引号和逗号
                const cells = []
                let inQuotes = false
                let cellBuilder = ''

                for (let i = 0; i < row.length; i++) {
                    const char = row[i]

                    if (char === '"') {
                        inQuotes = !inQuotes
                    } else if (char === ',' && !inQuotes) {
                        cells.push(cellBuilder.trim())
                        cellBuilder = ''
                    } else {
                        cellBuilder += char
                    }
                }

                cells.push(cellBuilder.trim())
                return cells
            })

            csvData.value = rows
            ElMessage.success('文件解析成功')
        } catch (error) {
            console.error('解析文件出错:', error)
            ElMessage.error('解析文件出错，请检查文件格式')
            csvData.value = []
        }
    }

    reader.onerror = () => {
        ElMessage.error('读取文件出错')
        csvData.value = []
    }

    reader.readAsText(file)
}

// 重置CSV数据
const resetCsvData = () => {
    csvData.value = []
    uploadedFiles.value = []
}

// 导入CSV数据到属性
const importCsvDataToAttributes = () => {
    if (csvData.value.length <= 1) {
        ElMessage.warning('没有可导入的数据')
        return
    }

    const headers = csvData.value[0]
    // 查找属性名和属性值的列索引
    const nameIndex = headers.findIndex(h => h.toLowerCase().includes('名') || h.toLowerCase().includes('name'))
    const valueIndex = headers.findIndex(h => h.toLowerCase().includes('值') || h.toLowerCase().includes('value'))

    if (nameIndex === -1 || valueIndex === -1) {
        ElMessage.error('无法识别属性名和属性值的列，请确保CSV文件包含这些列')
        return
    }

    // 准备导入数据
    const attributesToImport = csvData.value.slice(1).map(row => ({
        attributeName: row[nameIndex],
        attributeValue: row[valueIndex]
    })).filter(attr => attr.attributeName && attr.attributeValue)

    if (attributesToImport.length === 0) {
        ElMessage.warning('没有有效的属性数据可导入')
        return
    }

    // 调用批量导入API
    ElMessage.success(`准备导入 ${attributesToImport.length} 条属性数据`)
    console.log('要导入的属性数据:', attributesToImport)

    userService.attributeAddBatch(attributesToImport, res => {
        ElMessage.success(`成功导入 ${attributesToImport.length} 条属性数据`)
        loadTableData()
        attributeAddBatch.value = false
        resetCsvData()
    }, res => {
        ElMessage.error(res.message)
        loadTableData()
        attributeAddBatch.value = false
        resetCsvData()
    })
}

const cancelUpload = () => {
    uploadedFiles.value = []
    csvData.value = []
    attributeAddBatch.value = false
}

</script>

<style scoped>
.share-button-content {
    display: flex;
}

.share-button-content .cancel-button-content {
    margin: 20px 0 0 30px;
}

.search-content {
    margin: 20px 0 0 auto;
    padding-right: 30px;
}

.share-list-content {
    width: 100%;
    height: 100%;
    margin-top: 20px;
}

.attribute-name {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: middle;
    border: 0;
    padding: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
}

.upload-content {
    width: 100%;
}

.drag-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 200px;
    border: 2px dashed #DCDFE6;
    border-radius: 6px;
    cursor: pointer;
}

.drag-content:hover {
    border-color: #409EFF;
}

.drag-icon-content {
    margin-bottom: 10px;
}

.drag-text-content {
    display: flex;
    gap: 5px;
}

.upload-file-list {
    margin-top: 20px;
}

.upload-file-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px;
    border-bottom: 1px solid #EBEEF5;
}

.upload-actions {
    margin-top: 20px;
    display: flex;
    justify-content: center;
    gap: 10px;
}

.csv-preview {
    margin-top: 20px;
}

.csv-container {
    margin: 10px 0;
}

.csv-data-actions {
    display: flex;
    justify-content: center;
    gap: 10px;
    margin-top: 15px;
}
</style>
