<template>
  <section>
    <div class="page-heading"><div><h1>{{ workspacePageTitle('AdminHome', user.isHospitalAdmin) }}</h1></div></div>
    <AppointmentHistory v-if="user.isHospitalAdmin" admin />
    <div class="admin-actions"><router-link :to="{ name: 'AdminUser' }" class="content-panel admin-action"><span class="category-icon teal"><el-icon><User /></el-icon></span><h2>{{ workspacePageTitle('AdminUser', user.isHospitalAdmin) }}</h2><span class="text-link">进入成员管理 <el-icon><ArrowRight /></el-icon></span></router-link><router-link v-if="!user.isHospitalAdmin" :to="{ name: 'AdminAttribute' }" class="content-panel admin-action"><span class="category-icon blue"><el-icon><Key /></el-icon></span><h2>{{ workspacePageTitle('AdminAttribute') }}</h2><span class="text-link">进入属性管理 <el-icon><ArrowRight /></el-icon></span></router-link></div>
  </section>
</template>
<script setup>
import { workspacePageTitle } from '@/utils/workspace'
import { useUserStore } from '@/stores/user'
import AppointmentHistory from '@/components/appointments/AppointmentHistory.vue'
const user = useUserStore()
</script>
