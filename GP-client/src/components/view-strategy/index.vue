<template><AccessTree v-if="visible && nodes.length" :nodes="nodes" :links="links" :visible="visible"/><div v-else-if="visible" class="strategy-empty">暂无可展示的策略树</div></template>
<script setup>
import AccessTree from '@/components/access-tree/index.vue'
defineProps({ nodes: { type: Array, default: () => [] }, links: { type: Array, default: () => [] }, visible: { type: Boolean, default: true } })
</script>
<style scoped>.strategy-empty{padding:80px 20px;text-align:center;color:#52645a}</style>
