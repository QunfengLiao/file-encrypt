<template><access-tree v-if="attributes.length" :tree-data="tree" :visible="visible" identity/><div v-else class="identity-empty">暂未分配身份属性，请联系管理员。</div></template>
<script setup>
import { computed } from 'vue'
import AccessTree from '@/components/access-tree/index.vue'
import { attributesToAccessTree } from '@/utils/cpabe/policy'
const props = defineProps({ attributes: { type: Array, default: () => [] }, name: String, visible: { type: Boolean, default: true } })
const tree = computed(() => attributesToAccessTree(props.attributes, props.name))
</script>
<style scoped>.identity-empty{padding:60px 20px;text-align:center;color:#819387}</style>
