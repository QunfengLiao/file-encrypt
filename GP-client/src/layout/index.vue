<template>
  <div class="workspace" :class="{ 'nav-open': navOpen, 'workspace-calm': route.name === 'Dashboard' }">
    <button v-if="navOpen" class="nav-scrim" aria-label="关闭导航" @click="navOpen = false" />
    <pan-navbar @navigate="navOpen = false" />
    <div class="workspace-body">
      <pan-header @toggle-nav="navOpen = !navOpen" />
      <pan-app-main />
      <footer class="workspace-footer"><span>医联 MediLink · 跨机构远程会诊文件共享</span><span>V1.0</span></footer>
    </div>
  </div>
</template>
<script setup>
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import PanHeader from '@/components/header/index.vue'
import PanNavbar from '@/components/navbar/index.vue'
import PanAppMain from '@/components/app-main/index.vue'
const navOpen = ref(false)
const route = useRoute()
</script>
