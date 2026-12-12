<template>
  <div v-if="error" class="dialog-error" role="alert">
    <span>{{ error }}</span>
    <el-button @click="$emit('retry')">重新加载</el-button>
  </div>
  <el-skeleton v-else class="dialog-loading" role="status" aria-label="正在加载" animated>
    <template #template>
      <el-skeleton-item variant="text" />
      <el-skeleton-item variant="rect" />
      <el-skeleton-item variant="rect" />
    </template>
  </el-skeleton>
</template>

<script setup>
defineProps({ error: String })
defineEmits(['retry'])
</script>

<style scoped>
.dialog-error { display: flex; align-items: center; gap: 16px; justify-content: space-between; padding: 16px 0; }
.dialog-loading {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  padding: 10px 0 16px;
  --el-skeleton-color: var(--soft-green);
  --el-skeleton-to-color: var(--hover);
}
.dialog-loading > :first-child { grid-column: 1 / -1; width: 30%; }
.dialog-loading > :not(:first-child) { width: 100%; height: 38px; border-radius: 10px; }
</style>
