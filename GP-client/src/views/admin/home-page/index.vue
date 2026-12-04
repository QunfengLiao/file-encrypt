<template>
  <section>
    <div class="page-heading"><div><h1>管理概览</h1><p>欢迎回来，{{ user.displayName }}。</p></div></div>
    <section class="welcome-banner">
      <div class="welcome-copy"><h2>协作成员与访问权限</h2><p>为跨院会诊团队配置身份属性，管理成员的访问资格。</p></div>
      <collaboration-art />
    </section>
    <div class="admin-actions"><router-link :to="{ name: 'AdminUser' }" class="content-panel admin-action"><span class="category-icon teal"><el-icon><User /></el-icon></span><h2>协作成员</h2><p>添加协作账号，维护成员身份，<br>分配属性并管理账户访问。</p><span class="text-link">进入成员管理 <el-icon><ArrowRight /></el-icon></span></router-link><router-link :to="{ name: 'AdminAttribute' }" class="content-panel admin-action"><span class="category-icon blue"><el-icon><Key /></el-icon></span><h2>身份属性</h2><p>按机构、科室与职称维护属性，<br>为共享策略提供可选的授权条件。</p><span class="text-link">进入属性管理 <el-icon><ArrowRight /></el-icon></span></router-link></div>
    <section class="content-panel admin-guide"><h2>配置流程</h2><div class="admin-guide-grid"><div><b>01</b><h3>配置身份属性</h3><p>根据协作场景维护机构、科室、职称等属性及其取值。</p></div><div><b>02</b><h3>创建协作成员</h3><p>添加账号并赋予相应属性，成员登录后获取个人密钥。</p></div><div><b>03</b><h3>开展资料共享</h3><p>成员选择资料与访问策略，在桌面端完成加密共享。</p></div></div></section>
  </section>
</template>
<script setup>
import { useUserStore } from '@/stores/user'
import CollaborationArt from '@/components/collaboration-art/index.vue'
const user = useUserStore()
</script>
