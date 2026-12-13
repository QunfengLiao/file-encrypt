<template>
  <header class="workspace-header">
    <div class="header-location"><button class="icon-button mobile-menu" aria-label="展开导航" @click="$emit('toggle-nav')"><el-icon><Expand /></el-icon></button><span>{{ user.isManager ? '机构管理' : '工作空间' }}</span><el-icon><ArrowRight /></el-icon><strong>{{ title }}</strong></div>
    <div class="header-actions"><template v-if="!user.isManager && !user.isPatient"><div class="header-transfer"><pan-task-list /></div><span class="header-divider"/></template><pan-user-info /></div>
  </header>
</template>
<script setup>
import { Menu as Expand, ChevronRight as ArrowRight } from '@lucide/vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { workspacePageTitle } from '@/utils/workspace'
import PanUserInfo from '@/components/user-info/index.vue'
import PanTaskList from '@/components/task-list/index.vue'
defineEmits(['toggle-nav'])
const route = useRoute()
const user = useUserStore()
const title = computed(() => workspacePageTitle(route.name, user.isHospitalAdmin))
</script>
