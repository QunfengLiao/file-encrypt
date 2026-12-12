<template>
  <AccessTree v-if="attributes.length" :tree-data="tree" :visible="visible" heading="身份属性树">
    <template #action>
      <el-button link type="primary" :icon="DocumentCopy" @click="copyAttributes">复制身份属性</el-button>
    </template>
  </AccessTree>
  <FriendlyState v-else compact variant="attributes" />
</template>
<script setup>
import { computed } from 'vue'
import { DocumentCopy } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import AccessTree from '@/components/access-tree/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import { attributesToAccessTree } from '@/utils/cpabe/policy'
const props = defineProps({ attributes: { type: Array, default: () => [] }, name: String, visible: { type: Boolean, default: true } })
const tree = computed(() => attributesToAccessTree(props.attributes, props.name))

async function copyAttributes() {
  const text = props.attributes.map(item => item.attributeName + '：' + item.attributeValue).join('\n')
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('身份属性已复制')
  } catch {
    ElMessage.error('复制失败，请检查剪贴板权限')
  }
}
</script>
