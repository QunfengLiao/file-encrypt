<template>
  <main class="quiet-error-page">
    <a class="quiet-error-brand" href="/" aria-label="医联 MediLink 首页"><BrandMark /></a>
    <div class="quiet-error-card"><span class="quiet-error-code">500 / SERVICE UNAVAILABLE</span><FriendlyState variant="error" title="服务暂时没有回应" action-label="返回协作空间" @action="$router.push('/')" /></div>
  </main>
</template>
<script setup>
import FriendlyState from '@/components/friendly-state/index.vue'
import BrandMark from '@/components/brand/BrandMark.vue'
import '@/assets/quiet-states.css'
</script>
