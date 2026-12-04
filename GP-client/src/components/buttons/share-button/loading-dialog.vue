<template>
  <el-dialog :model-value="modelValue" title="正在处理" width="440px" append-to-body :show-close="false" :close-on-click-modal="false" :close-on-press-escape="false" @update:model-value="$emit('update:modelValue', $event)">
    <FriendlyState v-if="modelValue" variant="loading" title="稍等一下，正在准备好" description="正在处理你的请求。请保持窗口开启，完成后会自动更新。" compact />
  </el-dialog>
</template>
<script setup>
import FriendlyState from '@/components/friendly-state/index.vue'
defineProps({ modelValue: Boolean })
defineEmits(['update:modelValue'])
</script>
