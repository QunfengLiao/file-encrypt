<template>
  <main class="quiet-error-page">
    <a class="quiet-error-brand" href="/" aria-label="医联 MediLink 首页"><img src="/pkuhsc-seal.svg" alt="" width="30" height="30" />医联 <span>MediLink</span></a>
    <div class="quiet-error-card"><span class="quiet-error-code">500 / SERVICE UNAVAILABLE</span><FriendlyState variant="error" title="服务暂时没有回应" action-label="返回协作空间" @action="$router.push('/')" /></div>
  </main>
</template>
<script setup>
import FriendlyState from '@/components/friendly-state/index.vue'
import '@/assets/quiet-states.css'
</script>
