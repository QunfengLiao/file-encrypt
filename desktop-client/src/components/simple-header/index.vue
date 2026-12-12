<template>
  <header class="preview-header">
    <router-link to="/" aria-label="医联 MediLink 首页"><BrandMark /></router-link>
    <span class="preview-label">会诊资料预览</span>
    <pan-user-info />
  </header>
</template>
<script setup>
import PanUserInfo from '@/components/user-info/index.vue'
import BrandMark from '@/components/brand/BrandMark.vue'
</script>
<style scoped>
.preview-header {
  --brand-size: 34px;
  display: flex;
  align-items: center;
  position: fixed;
  inset: 0 0 auto;
  height: 62px;
  padding: 0 var(--gutter);
  gap: 24px;
  background: var(--surface);
  box-shadow: var(--shadow-card);
  z-index: 41;
}
.preview-header a { display: flex; border-radius: var(--radius-control); }
.preview-label { color: var(--muted); font-size: 14px; margin-right: auto; }
@media (max-width: 600px) {
  .preview-label { display: none; }
  .preview-header { justify-content: space-between; padding-inline: 15px; }
}
</style>
