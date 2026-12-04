<template>
  <div class="pan-main-operating-content"><div class="pan-main-button-content">
    <upload-button v-if="has('upload')" size="default" round-flag />
    <create-folder-button v-if="has('createFolder')" size="default" round-flag />
  </div><div v-if="selected.length" class="selection-actions">
      <span class="selection-count">已选 {{ selected.length }} 项</span>
      <share-button v-if="has('share')" size="default" round-flag />
      <download-button v-if="has('download')" size="default" round-flag />
      <rename-button v-if="has('rename') && selected.length === 1" size="default" round-flag />
      <copy-button v-if="has('copy')" size="default" round-flag />
      <transfer-button v-if="has('transfer')" size="default" round-flag />
      <delete-button v-if="has('delete')" size="default" round-flag />
  </div></div>
</template>
<script setup>
import { computed } from 'vue'
import { useFileStore } from '@/stores/file'
import UploadButton from '@/components/buttons/upload-button/index.vue'
import CreateFolderButton from '@/components/buttons/create-folder-button/index.vue'
import DownloadButton from '@/components/buttons/download-button/index.vue'
import DeleteButton from '@/components/buttons/delete-button/index.vue'
import RenameButton from '@/components/buttons/rename-button/index.vue'
import CopyButton from '@/components/buttons/copy-button/index.vue'
import TransferButton from '@/components/buttons/transfer-button/index.vue'
import ShareButton from '@/components/buttons/share-button/index.vue'
const props = defineProps({ buttonArray: { type: Array, default: () => [] } })
const fileStore = useFileStore()
const selected = computed(() => fileStore.multipleSelection)
const has = name => props.buttonArray.includes(name)
</script>
<style scoped>.selection-count { font-size: 10px; color: #8e9f8e; margin: 0 3px; }</style>
