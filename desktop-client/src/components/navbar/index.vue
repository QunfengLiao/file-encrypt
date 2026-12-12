<template>
  <aside class="workspace-sidebar">
    <router-link :to="home" class="workspace-brand"
      :aria-label="'医联 MediLink，返回' + workspacePageTitle(home.name, userStore.isHospitalAdmin)"
      @click="$emit('navigate')">
      <BrandMark />
    </router-link>
    <div class="workspace-switch"><span class="workspace-avatar"><el-icon><OfficeBuilding /></el-icon></span><div class="workspace-identity"><strong :title="userStore.hospital">{{ userStore.hospital || (userStore.isManager ? '机构管理空间' : '医疗协作空间') }}</strong><small v-if="userStore.department">{{ userStore.department }}</small></div><el-icon class="workspace-lock"><Lock /></el-icon></div>
    <nav aria-label="主导航">
      <template v-for="group in groups" :key="group.label">
        <p class="nav-label">{{ group.label }}</p>
        <router-link v-for="item in group.items" :key="item.name" :to="{ name: item.name }" class="nav-item" :class="{ active: route.name === item.name }" @click="$emit('navigate')">
          <el-icon><component :is="item.icon" /></el-icon><span>{{ workspacePageTitle(item.name, userStore.isHospitalAdmin) }}</span>
        </router-link>
      </template>
    </nav>
  </aside>
</template>
<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '@/stores/user'
import BrandMark from '@/components/brand/BrandMark.vue'
import { workspacePageTitle } from '@/utils/workspace'
import { Grid, FolderOpened, Document, Picture, VideoCamera, Headset, Share, MessageBox, Delete, Lock, User, Setting, OfficeBuilding } from '@element-plus/icons-vue'
defineEmits(['navigate'])
const route = useRoute()
const userStore = useUserStore()
const home = computed(() => ({ name: userStore.isManager ? 'AdminHome' : 'Dashboard' }))
const groups = computed(() => userStore.isHospitalAdmin ? [
  { label: '医院管理', items: [{ name: 'AdminHome', icon: Grid }, { name: 'AdminUser', icon: User }] },
] : userStore.isManager ? [
  { label: '管理空间', items: [{ name: 'AdminHome', icon: Grid }, { name: 'AdminUser', icon: User }, { name: 'AdminAttribute', icon: Setting }] },
] : [
  { label: '工作空间', items: [{ name: 'Dashboard', icon: Grid }, { name: 'Files', icon: FolderOpened }, { name: 'SharesToMe', icon: MessageBox }, { name: 'Shares', icon: Share }] },
  { label: '资料分类', items: [{ name: 'Docs', icon: Document }, { name: 'Imgs', icon: Picture }, { name: 'Videos', icon: VideoCamera }, { name: 'Musics', icon: Headset }] },
  { label: '访问管理', items: [{ name: 'Security', icon: Lock }, { name: 'Recycles', icon: Delete }] },
])
</script>

<style scoped>
.workspace-brand {
  display: flex;
  align-items: center;
  flex: none;
  gap: 13px;
  height: 70px;
  margin-inline: calc(-1 * var(--sidebar-gutter));
  padding-inline: calc(var(--sidebar-gutter) + 6px);
  border-bottom: 1px solid var(--line);
  color: #193f36;
}
.workspace-brand:focus-visible { outline-offset: -4px; }
@media (max-width: 900px) {
  .workspace-brand { --brand-size: 36px; }
}
@media (max-width: 680px) {
  .workspace-brand { height: 60px; }
}
</style>
