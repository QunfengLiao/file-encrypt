<template>
  <header class="preview-header"><router-link to="/" class="brand"><img src="/pkuhsc-seal.svg" alt="" width="32" height="32"><span class="brand-name">医联 <b>MediLink</b></span></router-link><span class="preview-label">会诊资料预览</span><pan-user-info /></header>
</template>
<script setup>
import PanUserInfo from '@/components/user-info/index.vue'
</script>
<style scoped>.preview-header { position: fixed; top: 0; left: 0; width: 100%; height: 62px; display: flex; align-items: center; padding: 0 28px; gap: 24px; background: white; border-bottom: 1px solid #e7ece9; z-index: 41; }.preview-label { color: #8b9b8c; font-size: 12px; margin-right: auto; }@media(max-width:600px){.preview-label{display:none}.preview-header{justify-content:space-between;padding-inline:15px}.brand-name{font-size:16px}}
</style>
