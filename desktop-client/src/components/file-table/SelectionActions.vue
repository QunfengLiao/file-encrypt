<template>
  <ShareButton size="default" round-flag />
  <DownloadButton size="default" round-flag />
  <div v-click-outside="closeMenu" class="menu" @keydown.esc="dismiss">
    <button ref="toggle" type="button" class="icon-button more" aria-label="更多操作"
      :aria-expanded="expanded" @click="expanded = !expanded"><Ellipsis :size="18" /></button>
    <div class="secondary" :class="{ expanded }">
      <RenameButton v-if="count === 1" size="default" round-flag />
      <CopyButton size="default" round-flag />
      <TransferButton size="default" round-flag />
      <DeleteButton size="default" round-flag />
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { ClickOutside as vClickOutside } from 'element-plus'
import { Ellipsis } from '@lucide/vue'
import { useFileStore } from '@/stores/file'
import DownloadButton from '@/components/buttons/download-button/index.vue'
import DeleteButton from '@/components/buttons/delete-button/index.vue'
import RenameButton from '@/components/buttons/rename-button/index.vue'
import CopyButton from '@/components/buttons/copy-button/index.vue'
import TransferButton from '@/components/buttons/transfer-button/index.vue'
import ShareButton from '@/components/buttons/share-button/index.vue'

const fileStore = useFileStore()
const count = computed(() => fileStore.multipleSelection.length)
const expanded = ref(false), toggle = ref()
function closeMenu() { expanded.value = false }
watch(count, closeMenu)
function dismiss(event) {
  if (!expanded.value) return
  event.stopPropagation()
  closeMenu()
  toggle.value.focus()
}
</script>

<style scoped>
.menu { display: contents; }
.secondary { display: flex; align-items: center; gap: 2px; }
.menu .more { display: none; }
@container (max-width: 680px) {
  .menu .more { display: flex; }
  .secondary {
    display: none;
    position: absolute;
    bottom: calc(100% + 8px);
    right: 10px;
    width: 140px;
    box-shadow: var(--shadow-pop);
    padding: 5px;
    background: var(--surface);
    border-radius: 15px;
  }
  .secondary.expanded { display: grid; }
  .secondary :deep(.el-button.is-round) { justify-content: flex-start; width: 100%; border-radius: 9px; }
}
</style>
