<template>
  <span class="medilink-brand">
    <img class="workspace-brand__seal" :src="src" alt="" width="40" height="40">
    <span v-if="!sealOnly" class="workspace-brand__type">
      <span class="workspace-brand__wordmark" lang="en">MediLink</span>
      <span class="workspace-brand__caption">医联</span>
    </span>
  </span>
</template>
<script setup>
defineProps({ sealOnly: Boolean, src: { type: String, default: '/pkuhsc-seal.svg' } })
</script>
<style scoped>
@font-face {
  font-family: 'Instrument Serif';
  src: url('../../assets/fonts/instrument-serif/latin-400-italic.woff2') format('woff2');
  font-weight: 400; font-style: italic; font-display: swap;
}
.medilink-brand { display: inline-flex; align-items: center; gap: .32em; font-size: var(--brand-size, 40px); color: var(--brand-ink, #193f36); }
.workspace-brand__seal { display: block; flex: none; width: 1em; height: 1em; background: var(--brand-seal-bg, transparent); border-radius: 50%; }
.workspace-brand__type { display: grid; gap: 3px; padding-inline-start: .32em; border-inline-start: 1px solid var(--brand-rule, #d5e0da); white-space: nowrap; }
.workspace-brand__wordmark { font: italic 400 .8em/.95 'Instrument Serif', Georgia, serif; }
.workspace-brand__caption { color: var(--brand-caption, #50695d); font: 400 11px/1.35 var(--el-font-family, 'Segoe UI', 'Microsoft YaHei', sans-serif); letter-spacing: .055em; }
</style>
