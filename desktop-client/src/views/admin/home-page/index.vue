<template>
  <section>
    <div class="page-heading"><div><h1>管理概览</h1></div></div>
    <section class="welcome-banner">
      <div class="welcome-copy"><h2>协作成员与访问权限</h2></div>
      <collaboration-art />
    </section>
    <div class="admin-actions"><router-link :to="{ name: 'AdminUser' }" class="content-panel admin-action"><span class="category-icon teal"><el-icon><User /></el-icon></span><h2>协作成员</h2><span class="text-link">进入成员管理 <el-icon><ArrowRight /></el-icon></span></router-link><router-link :to="{ name: 'AdminAttribute' }" class="content-panel admin-action"><span class="category-icon blue"><el-icon><Key /></el-icon></span><h2>身份属性</h2><span class="text-link">进入属性管理 <el-icon><ArrowRight /></el-icon></span></router-link></div>
  </section>
</template>
<script setup>
import CollaborationArt from '@/components/collaboration-art/index.vue'
</script>
