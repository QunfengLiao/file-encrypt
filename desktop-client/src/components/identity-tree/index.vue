<template>
  <AccessTree v-if="attributes.length" :tree-data="tree" :visible="visible" heading="身份属性树" />
  <FriendlyState v-else compact variant="attributes" />
</template>
<script setup>
import { computed } from 'vue'
import AccessTree from '@/components/access-tree/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import { attributesToAccessTree } from '@/utils/cpabe/policy'
const props = defineProps({ attributes: { type: Array, default: () => [] }, name: String, visible: { type: Boolean, default: true } })
const tree = computed(() => attributesToAccessTree(props.attributes, props.name))
</script>
