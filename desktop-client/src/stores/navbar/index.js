import {computed, ref} from 'vue'
import {useUserStore} from '@/stores/user'
import {useRouter} from 'vue-router'
import {defineStore} from 'pinia'

export const useNavbarStore = defineStore('navbar', () => {
    const router = useRouter()

    const active = ref('Files')

    const user = useUserStore()
    const settingsOpen = ref(false)
    const settingsTab = ref('appearance')
    const canSetDownload = computed(() => user.userRole === 'user' && Boolean(window.configAPI))

    function openSettings(tab = 'appearance') {
        settingsTab.value = tab
        settingsOpen.value = true
    }

    function change(newActive) {
        active.value = newActive
        router.push({name: newActive})
    }

    function clear() {
        active.value = 'Files'
        settingsOpen.value = false
    }

    return {active, change, clear, settingsOpen, settingsTab, canSetDownload, openSettings}
})
