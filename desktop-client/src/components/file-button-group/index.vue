<template>
  <div class="pan-main-button-content">
    <UploadButton size="default" round-flag />
    <CreateFolderButton v-if="createFolder" size="default" round-flag />
  </div>
</template>

<script setup>
import UploadButton from '@/components/buttons/upload-button/index.vue'
import CreateFolderButton from '@/components/buttons/create-folder-button/index.vue'

defineProps({ createFolder: Boolean })
</script>
