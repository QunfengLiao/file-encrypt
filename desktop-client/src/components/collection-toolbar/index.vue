<template>
  <div class="collection-toolbar">
    <div class="collection-actions"><slot /></div>
    <div v-if="$slots.tools" class="collection-tools"><slot name="tools" /></div>
  </div>
</template>

<style>
.collection-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  padding: 20px 0;
}
.collection-actions, .collection-tools, .pan-main-button-content {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.collection-actions { flex-wrap: wrap; }
.collection-actions:empty { display: none; }
.collection-tools { margin-left: auto; }
.collection-toolbar .el-button {
  height: 36px;
  font-size: 13px;
  margin: 0;
  padding-inline: 14px;
}
.collection-toolbar .el-button.is-circle { width: 36px; padding: 0; }
.collection-toolbar .el-input__wrapper { min-height: 36px; }
.collection-toolbar .pan-main-button-content > div, .collection-toolbar .download-button-content {
  margin: 0;
  display: inline-flex;
}
.pan-main-button-content #uploadButton {
  background: var(--soft-green);
  color: var(--green-strong);
  border-color: transparent;
  box-shadow: none;
}
.pan-main-button-content #uploadButton:hover { background: var(--el-color-primary-light-8); }
.collection-tools > .el-input, .collection-toolbar .pan-main-search { width: clamp(200px, 19vw, 290px); font-size: 13px; }
.collection-tools > .el-input .el-input__wrapper, .collection-toolbar .pan-main-search .el-input__wrapper {
  background: var(--hover);
  box-shadow: none;
  padding-inline: 12px 8px;
}
.collection-tools > .el-input .el-input__wrapper.is-focus, .collection-toolbar .pan-main-search .el-input__wrapper.is-focus {
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--green), 0 0 0 3px color-mix(in srgb, var(--green) 8%, transparent);
}
.collection-count { font-size: 13px; color: var(--muted); white-space: nowrap; }
@media (max-width: 1050px) {
  .collection-actions, .pan-main-button-content { gap: 7px; }
  .collection-toolbar .el-button { padding-inline: 10px; }
}
@media (max-width: 680px) {
  .collection-toolbar { gap: 12px; padding: 14px 0; }
  .collection-tools { flex: 1 1 100%; margin: 0; justify-content: space-between; }
  .collection-tools .pan-main-search-content, .collection-tools .el-input { flex: 1; width: 100% !important; }
  .collection-toolbar .el-button { font-size: 12px; padding-inline: 9px; }
  .pan-main-button-content .create-folder-button-content .el-button { padding-inline: 10px; }
}
@media (max-width: 430px) {
  .collection-actions:has(.pan-main-button-content) { width: 100%; }
  .pan-main-button-content { flex: 1; }
  .pan-main-button-content .upload-button-content, .pan-main-button-content #uploadButton { flex: 1; }
  .pan-main-button-content .create-folder-button-content .el-button span { display: none; }
}
</style>
