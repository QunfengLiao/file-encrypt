<template>
  <nav class="collection-categories" aria-label="资料分类">
    <router-link v-for="tab in tabs" :key="tab.name" :to="{ name: tab.name }" :class="{ selected: route.name === tab.name }">
      <motion.span v-if="route.name === tab.name" layoutId="file-category" class="tab-indicator" :transition="slide" aria-hidden="true" />
      {{ tab.label }}
    </router-link>
  </nav>
</template>
<script setup>
import { motion } from 'motion-v'
import { slide } from '@/utils/workspace/motion'
import { useRoute } from 'vue-router'
const route=useRoute()
const tabs=[{name:'Files',label:'全部资料'},{name:'Docs',label:'病历与报告'},{name:'Imgs',label:'医学图片'},{name:'Videos',label:'视频'},{name:'Musics',label:'音频'}]
</script>
<style scoped>
.collection-categories {
  display: none;
  isolation: isolate;
  padding: 4px;
  margin-top: 14px;
  background: color-mix(in srgb, var(--green) 6%, var(--surface));
  border-radius: 22px;
  overflow-x: auto;
  scrollbar-width: none;
}
.collection-categories a {
  position: relative;
  flex: 1 0 auto;
  padding: 7px;
  border-radius: 18px;
  font-size: 12px;
  text-align: center;
  color: var(--muted);
}
.collection-categories a.selected { color: var(--green-strong); font-weight: 600; }
@media (max-width: 900px) { .collection-categories { display: flex; } }
</style>
