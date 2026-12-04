import {ref, computed} from 'vue'
import {defineStore} from 'pinia'

export const useUserStore = defineStore('user', () => {

    const username = ref('')

    const userRole = ref('')

    const attributes = ref([])
    const identity = name => attributes.value.find(item => item.attributeName === name)?.attributeValue || ''
    const displayName = computed(() => identity('姓名') || username.value)
    const hospital = computed(() => identity('医院'))
    const department = computed(() => identity('科室'))
    const medicalTitle = computed(() => identity('职称'))

    function setUsername(newUsername) {
        username.value = newUsername
    }

    function setUserRole(newUserRole) {
        userRole.value = newUserRole
    }

    function setAttributes(newAttributes) {
        attributes.value = newAttributes
    }

    function clear() {
        username.value = ''
        userRole.value = ''
        attributes.value = []
    }

    return {username, userRole, attributes, displayName, hospital, department, medicalTitle, setUsername, setUserRole, setAttributes, clear}
})
