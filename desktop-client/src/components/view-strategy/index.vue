<template>
  <AccessTree v-if="visible && nodes.length" :nodes="nodes" :links="links" :visible="visible" />
  <FriendlyState v-else-if="visible" compact variant="attributes" title="暂无访问策略" />
</template>
<script setup>
import AccessTree from '@/components/access-tree/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
defineProps({ nodes: { type: Array, default: () => [] }, links: { type: Array, default: () => [] }, visible: { type: Boolean, default: true } })
</script>
