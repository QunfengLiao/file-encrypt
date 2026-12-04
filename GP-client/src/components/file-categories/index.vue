<template><nav class="collection-categories" aria-label="资料分类"><router-link v-for="tab in tabs" :key="tab.name" :to="{ name: tab.name }" :class="{ selected: route.name === tab.name }">{{ tab.label }}</router-link></nav></template>
<script setup>
import { useRoute } from 'vue-router'
const route=useRoute()
const tabs=[{name:'Files',label:'全部资料'},{name:'Docs',label:'病历与报告'},{name:'Imgs',label:'医学图片'},{name:'Videos',label:'视频'},{name:'Musics',label:'音频'}]
</script>
<style scoped>.collection-categories{display:none;gap:23px;overflow-x:auto;border-top:1px solid #edf1ec;border-bottom:1px solid #edf1ec}.collection-categories a{padding:12px 0;font-size:13px;white-space:nowrap;color:#606862;border-bottom:2px solid transparent}.collection-categories a.selected{color:#31745a;border-bottom-color:#347b60;font-weight:500}@media(max-width:680px){.collection-categories{display:flex;gap:18px}.collection-categories a{font-size:12px}}</style>
