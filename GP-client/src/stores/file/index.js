import {computed, ref} from 'vue'
import {defineStore} from 'pinia'
import fileService from '@/api/file'

export const useFileStore = defineStore('file', () => {

    const parentId = ref('')
    const defaultParentId = ref('')
    const defaultParentFilename = ref('')
    const fileList = ref([])
    const multipleSelection = ref([])
    const fileTypes = ref('-1')
    const searchFlag = ref(false)
    const searchKey = ref('')
    const tableLoading = ref(true)
    const loadError = ref('')
    const uploadDialogVisible = ref(false)
    let loadVersion = 0

    const paramParentId = computed(() => parentId.value === '-1' ? defaultParentId.value : parentId.value)

    function setParentId(newParentId) {
        parentId.value = newParentId
    }

    function refreshParentId() {
        parentId.value = defaultParentId.value
    }

    function setDefaultParentId(newDefaultParentId) {
        defaultParentId.value = newDefaultParentId
    }

    function setDefaultParentFilename(newDefaultParentFilename) {
        defaultParentFilename.value = newDefaultParentFilename
    }

    function setFileList(newFileList) {
        fileList.value = newFileList
    }

    function setMultipleSelection(newMultipleSelection) {
        multipleSelection.value = newMultipleSelection
    }

    function setFileTypes(newFileTypes) {
        fileTypes.value = newFileTypes
    }

    function setSearchFlag(newSearchFlag) {
        if (!newSearchFlag) {
            searchKey.value = ''
        }
        searchFlag.value = newSearchFlag
    }

    function setSearchKey(newSearchKey) {
        searchKey.value = newSearchKey
    }

    function setTableLoading(newTableLoading) {
        tableLoading.value = newTableLoading
    }

    function clear(state) {
        parentId.value = ''
        defaultParentId.value = ''
        defaultParentFilename.value = ''
        fileList.value = new Array()
        multipleSelection.value = new Array()
        fileTypes.value = '-1'
        searchFlag.value = false
        searchKey.value = ''
        tableLoading.value = true
        loadError.value = ''
        uploadDialogVisible.value = false
        loadVersion++
    }

    function loadFileList() {
        const version = ++loadVersion
        setTableLoading(true)
        loadError.value = ''
        setMultipleSelection([])
        const resolve = res => {
            if (version !== loadVersion) return
            if (!Array.isArray(res?.data)) return reject(new Error('资料暂时未能加载，请重试。'))
            setFileList(res.data)
            setTableLoading(false)
        }
        const reject = error => {
            if (version !== loadVersion) return
            loadError.value = error?.message || '资料暂时未能加载，请检查网络后重试。'
            setFileList([])
            setTableLoading(false)
        }
        if (searchFlag.value) fileService.search({ keyword: searchKey.value, fileTypes: '-1' }, resolve, reject)
        else fileService.list({ parentId: parentId.value, fileTypes: fileTypes.value }, resolve, reject)
    }

    return {
        parentId,
        defaultParentId,
        defaultParentFilename,
        fileList,
        multipleSelection,
        fileTypes,
        searchFlag,
        searchKey,
        tableLoading,
        loadError,
        uploadDialogVisible,
        paramParentId,
        setParentId,
        refreshParentId,
        setDefaultParentId,
        setDefaultParentFilename,
        setFileList,
        setMultipleSelection,
        setFileTypes,
        setSearchFlag,
        setSearchKey,
        setTableLoading,
        clear,
        loadFileList
    }
})
