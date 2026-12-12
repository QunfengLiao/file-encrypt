<template>
  <el-tag class="status-badge" :type="type" size="small" effect="light" round>
    <slot />
  </el-tag>
</template>

<script setup>
defineProps({ type: { type: String, default: 'info' } })
</script>

<style scoped>
.status-badge {
  height: auto;
  min-height: 24px;
  padding: 2px 9px;
  font-weight: 500;
  line-height: 18px;
  border: 0;
  background: color-mix(in srgb, currentColor 11%, var(--surface));
}
.status-badge.el-tag--warning { color: light-dark(#8a591d, #f2be78); }
.status-badge.el-tag--info { color: var(--muted); }
.status-badge.el-tag--success { color: var(--el-color-success); }
.status-badge.el-tag--danger { color: var(--danger); }
</style>
