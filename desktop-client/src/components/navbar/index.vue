<template>
  <aside class="workspace-sidebar">
    <router-link :to="home" class="workspace-brand"
      :aria-label="'医联 MediLink，返回' + workspacePageTitle(home.name, userStore.isHospitalAdmin)"
      @click="$emit('navigate')">
      <BrandMark seal-only />
    </router-link>
    <div class="workspace-switch"><span class="workspace-avatar"><el-icon><OfficeBuilding /></el-icon></span><div class="workspace-identity"><strong :title="userStore.hospital">{{ userStore.hospital || (userStore.isPatient ? '个人健康档案' : userStore.isManager ? '机构管理空间' : '医疗协作空间') }}</strong><small v-if="userStore.department">{{ userStore.department }}</small></div><el-icon class="workspace-lock"><Lock /></el-icon></div>
    <nav aria-label="主导航">
      <template v-for="group in groups" :key="group.label">
        <p class="nav-label">{{ group.label }}</p>
        <router-link v-for="item in group.items" :key="item.name" :to="{ name: item.name }" class="nav-item" :class="{ active: (route.name === 'Files' ? 'Records' : route.name) === item.name }" @click="$emit('navigate')">
          <motion.span v-if="(route.name === 'Files' ? 'Records' : route.name) === item.name" class="nav-indicator" layoutId="workspace-menu"
            :transition="slide" aria-hidden="true" />
          <el-icon><component :is="item.icon" /></el-icon><span>{{ workspacePageTitle(item.name, userStore.isHospitalAdmin) }}</span>
        </router-link>
      </template>
    </nav>
    <footer class="sidebar-tools" aria-label="系统工具">
      <el-tooltip v-for="item in tools" :key="item.id" :content="item.label" placement="top"
        :show-after="280" :trigger="['hover', 'focus']" :trigger-keys="[]" :disabled="showUpdate || showNotices">
        <button class="icon-button" type="button" :aria-label="item.label" :class="item.id" @click="item.open($event.currentTarget)">
          <component :is="item.icon" :size="18" aria-hidden="true" />
        </button>
      </el-tooltip>
    </footer>
  </aside>
  <el-dialog v-model="showNotices" title="本院任职变更公告" width="min(680px, 94vw)" align-center append-to-body destroy-on-close>
    <AppointmentNotices v-if="showNotices" />
  </el-dialog>
  <el-dialog v-model="showUpdate" title="检查更新" width="min(410px, 94vw)" align-center append-to-body destroy-on-close>
    <UpdateCheck v-if="showUpdate" />
  </el-dialog>
</template>
<script setup>
import { motion } from 'motion-v'
import { slide } from '@/utils/workspace/motion'
import {
  LayoutGrid as Grid, FolderOpen as FolderOpened, FileText as Document, Images as Picture,
  Video as VideoCamera, Headphones as Headset, Share2 as Share, Inbox as MessageBox,
  Trash2 as Delete, LockKeyhole as Lock, User, Settings as Setting, Hospital as OfficeBuilding,
  Download, Megaphone, MoonStar, Sun, ClipboardCheck
} from '@lucide/vue'
import { computed, ref } from 'vue'
import { dark, toggleMode } from '@/utils/workspace/appearance'
import AppointmentNotices from '@/components/appointments/AppointmentNotices.vue'
import UpdateCheck from './UpdateCheck.vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '@/stores/user'
import BrandMark from '@/components/brand/BrandMark.vue'
import { workspacePageTitle } from '@/utils/workspace'
const emit = defineEmits(['navigate'])
const route = useRoute()
const userStore = useUserStore()
const showNotices = ref(false)
const showUpdate = ref(false)
const tools = computed(() => [
  { id: 'update', label: '检查更新', icon: Download, open: () => openDialog(showUpdate) },
  ...(userStore.isPatient || userStore.userRole === 'admin' ? [] : [
    { id: 'notices', label: '本院任职变更公告', icon: Megaphone, open: () => openDialog(showNotices) }
  ]),
  { id: 'appearance', label: dark.value ? '切换到浅色模式' : '切换到深色模式', icon: dark.value ? MoonStar : Sun, open: toggleMode }
])
function openDialog(dialog) {
  emit('navigate')
  dialog.value = true
}
const home = computed(() => ({ name: userStore.isPatient ? 'PatientRecords' : userStore.isManager ? 'AdminDashboard' : 'Dashboard' }))
const groups = computed(() => userStore.isPatient ? [
  { label: '患者工作台', items: [{ name: 'PatientRecords', icon: FolderOpened }, { name: 'PatientGrants', icon: ClipboardCheck }] },
] : userStore.isHospitalAdmin ? [
  { label: '医院管理', items: [{ name: 'AdminDashboard', icon: Grid }, { name: 'AdminHome', icon: ClipboardCheck }, { name: 'AdminUser', icon: User }] },
] : userStore.isManager ? [
  { label: '管理空间', items: [{ name: 'AdminDashboard', icon: Grid }, { name: 'AdminUser', icon: User }, { name: 'AdminAttribute', icon: Setting }] },
] : [
  { label: '工作空间', items: [{ name: 'Dashboard', icon: Grid }, { name: 'Records', icon: FolderOpened }, { name: 'Authorized', icon: ClipboardCheck }, { name: 'SharesToMe', icon: MessageBox }, { name: 'Shares', icon: Share }] },
  { label: '资料管理', items: [{ name: 'Docs', icon: Document }, { name: 'Imgs', icon: Picture }, { name: 'Videos', icon: VideoCamera }, { name: 'Musics', icon: Headset }, { name: 'Recycles', icon: Delete }] },
  { label: '访问管理', items: [{ name: 'Security', icon: Lock }] },
])
</script>

<style scoped>
.workspace-brand {
  display: flex;
  align-items: center;
  flex: none;
  justify-content: center;
  --brand-size: 44px;
  height: var(--header-height);
  margin-inline: calc(-1 * var(--sidebar-gutter));
  padding-inline: calc(var(--sidebar-gutter) + 6px);
}
.workspace-brand:focus-visible { outline-offset: -4px; }
.sidebar-tools {
  display: flex;
  flex: none;
  justify-content: space-around;
  margin-top: 12px;
  padding: 10px 0 12px;
  border-top: 1px solid var(--line);
}
.sidebar-tools button {
  width: 38px;
  height: 36px;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  border-radius: var(--radius-control);
}
.sidebar-tools button:is(:hover, :focus-visible) { background: var(--hover); color: var(--green-strong); }
@media (prefers-reduced-motion: no-preference) {
  .update:is(:hover, :focus-visible) svg { animation: lower 1.8s ease-in-out infinite; }
  .notices:is(:hover, :focus-visible) svg { transform-origin: 50% 70%; animation: rock 1.8s ease-in-out infinite; }
  .appearance:is(:hover, :focus-visible) .lucide-sun { animation: turn 8s linear infinite; }
  .appearance:is(:hover, :focus-visible) .lucide-moon-star { animation: sway 3.2s ease-in-out infinite; }
  .appearance:is(:hover, :focus-visible) .lucide-moon-star :deep(path:last-child) { animation: twinkle 2.4s ease-in-out infinite; }
}
@keyframes lower { 30% { transform: translateY(2px); } 65% { transform: none; } }
@keyframes rock {
  18% { transform: rotate(-10deg); }
  40% { transform: rotate(6deg); }
  65% { transform: rotate(0deg); }
}
@keyframes sway { 50% { transform: rotate(-14deg); } }
@keyframes twinkle { 50% { opacity: .3; } }
@keyframes turn { to { transform: rotate(1turn); } }
</style>
