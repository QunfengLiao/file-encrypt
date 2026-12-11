<template>
  <header class="workspace-header">
    <div class="header-location"><button class="icon-button mobile-menu" aria-label="展开导航" @click="$emit('toggle-nav')"><el-icon><Expand /></el-icon></button><span>{{ isAdmin ? '机构管理' : '工作空间' }}</span><el-icon><ArrowRight /></el-icon><strong>{{ page.title }}</strong></div>
    <div class="header-actions"><template v-if="!isAdmin"><div class="header-transfer"><pan-task-list /></div><span class="header-divider"/></template><pan-user-info /></div>
  </header>
</template>
<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { pageInfo } from '@/utils/workspace'
import PanUserInfo from '@/components/user-info/index.vue'
import PanTaskList from '@/components/task-list/index.vue'
defineEmits(['toggle-nav'])
const route = useRoute()
const user = useUserStore()
const isAdmin = computed(() => user.userRole === 'admin')
const page = computed(() => pageInfo[route.name] || pageInfo.Dashboard)
</script>
