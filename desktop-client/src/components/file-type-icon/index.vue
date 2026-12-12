<template>
  <component :is="icons[fileType] || File" :size="19" class="file-icon" :data-type="fileType" aria-hidden="true" />
</template>

<script setup>
import { Archive, File, FileAudio, FileCode, FileImage, FileText, FileVideo, Folder, Presentation, Sheet } from '@lucide/vue'

defineProps({ fileType: Number })
const icons = {
  0: Folder, 2: Archive, 3: Sheet, 4: FileText, 5: FileText, 6: FileText,
  7: FileImage, 8: FileAudio, 9: FileVideo, 10: Presentation, 11: FileCode
}
</script>

<style scoped>
.file-icon {
  box-sizing: content-box;
  padding: 7px;
  border-radius: 10px;
  color: var(--green);
  background: color-mix(in srgb, currentColor 13%, var(--surface));
}
.file-icon:is([data-type="0"], [data-type="2"], [data-type="10"]) { color: light-dark(#ad731d, #efbd69); }
.file-icon:is([data-type="4"], [data-type="7"]) { color: light-dark(#4478b6, #88c5ff); }
.file-icon[data-type="5"] { color: light-dark(#c55752, #ff9696); }
.file-icon:is([data-type="8"], [data-type="9"]) { color: light-dark(#8362af, #c5a9ff); }
</style>
