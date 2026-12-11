<template>
  <aside class="workspace-sidebar">
    <router-link :to="home" class="workspace-brand"
      :aria-label="isAdmin ? '医联 MediLink，返回管理概览' : '医联 MediLink，返回会诊工作台'"
      @click="$emit('navigate')">
      <img class="workspace-brand__seal" src="/pkuhsc-seal.svg" width="40" height="40" alt="北京大学医学部徽标" />
      <span class="workspace-brand__type">
        <span class="workspace-brand__wordmark" lang="en">MediLink</span>
        <span class="workspace-brand__caption">医联<span aria-hidden="true">·</span>远程会诊</span>
      </span>
    </router-link>
    <div class="workspace-switch"><span class="workspace-avatar"><el-icon><OfficeBuilding /></el-icon></span><div class="workspace-identity"><strong :title="userStore.hospital">{{ userStore.hospital || (isAdmin ? '机构管理空间' : '医疗协作空间') }}</strong><small>{{ userStore.department || (isAdmin ? 'ADMIN WORKSPACE' : 'CLINICAL WORKSPACE') }}</small></div><el-icon class="workspace-lock"><Lock /></el-icon></div>
    <nav aria-label="主导航">
      <template v-for="group in groups" :key="group.label">
        <p class="nav-label">{{ group.label }}</p>
        <router-link v-for="item in group.items" :key="item.name" :to="{ name: item.name }" class="nav-item" :class="{ active: route.name === item.name }" @click="$emit('navigate')">
          <el-icon><component :is="item.icon" /></el-icon><span>{{ item.label }}</span>
        </router-link>
      </template>
    </nav>
    <div class="sidebar-bottom">
      <span class="sidebar-version">MEDILINK <span>V1.0</span></span>
    </div>
  </aside>
</template>
<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { Grid, FolderOpened, Document, Picture, VideoCamera, Headset, Share, MessageBox, Delete, Lock, User, Setting, OfficeBuilding } from '@element-plus/icons-vue'
defineEmits(['navigate'])
const route = useRoute()
const userStore = useUserStore()
const isAdmin = computed(() => userStore.userRole === 'admin')
const home = computed(() => ({ name: isAdmin.value ? 'AdminHome' : 'Dashboard' }))
const groups = computed(() => isAdmin.value ? [
  { label: '管理空间', items: [{ name: 'AdminHome', label: '管理概览', icon: Grid }, { name: 'AdminUser', label: '协作成员', icon: User }, { name: 'AdminAttribute', label: '身份属性', icon: Setting }] },
] : [
  { label: '工作空间', items: [{ name: 'Dashboard', label: '会诊工作台', icon: Grid }, { name: 'Files', label: '会诊资料库', icon: FolderOpened }, { name: 'SharesToMe', label: '接收的共享', icon: MessageBox }, { name: 'Shares', label: '发起的共享', icon: Share }] },
  { label: '资料分类', items: [{ name: 'Docs', label: '病历与报告', icon: Document }, { name: 'Imgs', label: '医学图片', icon: Picture }, { name: 'Videos', label: '会诊视频', icon: VideoCamera }, { name: 'Musics', label: '会诊音频', icon: Headset }] },
  { label: '访问管理', items: [{ name: 'Security', label: '访问控制', icon: Lock }, { name: 'Recycles', label: '回收站', icon: Delete }] },
])
</script>

<style scoped>
@font-face {
  font-family: 'Instrument Serif';
  src: url('../../assets/fonts/instrument-serif/latin-400-italic.woff2') format('woff2');
  font-weight: 400;
  font-style: italic;
  font-display: swap;
}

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
.workspace-brand__seal { display: block; flex: none; }
.workspace-brand__type {
  position: relative;
  display: grid;
  gap: 3px;
  padding-inline-start: 13px;
  white-space: nowrap;
}
.workspace-brand__type::before {
  content: '';
  position: absolute;
  inset: 13% auto 13% 0;
  width: 1px;
  background: #d5e0da;
}
.workspace-brand__wordmark {
  font: italic 400 32px/.95 'Instrument Serif', Georgia, serif;
}
.workspace-brand__caption {
  display: flex;
  align-items: baseline;
  gap: 5px;
  color: #50695d;
  font-size: 11px;
  line-height: 1.35;
  letter-spacing: .055em;
}
@media (max-width: 900px) {
  .workspace-brand { gap: 10px; }
  .workspace-brand__type { padding-inline-start: 10px; }
  .workspace-brand__seal { width: 36px; height: 36px; }
  .workspace-brand__wordmark { font-size: 29px; }
}
@media (max-width: 680px) {
  .workspace-brand { height: 60px; }
}
</style>
