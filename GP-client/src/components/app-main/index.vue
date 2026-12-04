<template>
  <main id="main-content" class="workspace-main">
    <header v-if="!customPage" class="page-heading collection-heading"><div><h1>{{ page.title }}</h1><p>{{ page.description }}</p></div></header>
    <div :class="{ 'content-panel legacy-panel': !customPage }"><router-view /></div>
  </main>
</template>
<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { pageInfo } from '@/utils/workspace'
const route = useRoute()
const page = computed(() => pageInfo[route.name] || pageInfo.Dashboard)
const customPage = computed(() => ['Dashboard', 'Security', 'AdminHome'].includes(route.name))
</script>

<style scoped>
.collection-heading { margin-bottom: 20px; }
.collection-heading h1 { margin: 0; color: #213d35; font-size: clamp(25px, 2.4vw, 33px); line-height: 1.3; }
.collection-heading p { max-width: none; margin: 7px 0 0; color: #52685c; font-size: 14px; }
</style>
