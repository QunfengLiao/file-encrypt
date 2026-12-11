<template>
  <main class="quiet-error-page">
    <a class="quiet-error-brand" href="/" aria-label="医联 MediLink 首页"><img src="/pkuhsc-seal.svg" alt="" width="30" height="30" />医联 <span>MediLink</span></a>
    <div class="quiet-error-card"><span class="quiet-error-code">404 / PAGE NOT FOUND</span><FriendlyState variant="missing" action-label="返回协作空间" @action="$router.push('/')" /></div>
    <p class="quiet-error-footer">每一次连接，都值得被温柔对待。</p>
  </main>
</template>
<script setup>
import FriendlyState from '@/components/friendly-state/index.vue'
import '@/assets/quiet-states.css'
</script>
