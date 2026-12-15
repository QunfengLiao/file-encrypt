<template>
  <el-dialog v-model="navbar.settingsOpen" title="系统设置" width="464px" align-center append-to-body destroy-on-close>
    <SegmentedTabs v-model="navbar.settingsTab" :options="tabs" aria-label="系统设置分类" />
    <section v-if="navbar.settingsTab === 'appearance'" class="settings-page">
      <h3>主题色</h3>
      <div class="accents" role="radiogroup" aria-label="主题色">
        <label v-for="(name, value) in accents" :key="value" :data-accent="value">
          <input type="radio" name="accent" :value="value" :checked="accent === value" @change="setAccent(value)">
          <span><Check v-if="accent === value" :size="18" aria-hidden="true" /></span>
          {{ name }}
        </label>
      </div>
    </section>
    <DownloadSettings v-else-if="navbar.settingsTab === 'download' && navbar.canSetDownload" class="settings-page" />
    <section v-else class="settings-page about">
      <div class="product">
        <BrandMark />
        <span>{{ version === '0.0.0' ? '开发版' : 'v' + version }}</span>
      </div>
      <p>{{ projectTitle }}</p>
      <h3>本次更新</h3>
      <ul>
        <li>医生可在病例资料库加密归档病历</li>
        <li>患者可自阅、主动授权或审核医生的调阅申请</li>
        <li>支持单份授权和按条件筛选多家医院的历史报告</li>
      </ul>
    </section>
  </el-dialog>
</template>
<script setup>
import { computed } from 'vue'
import SegmentedTabs from '@/components/segmented-tabs/index.vue'
import { Check } from '@lucide/vue'
import { version } from '../../../package.json'
import BrandMark from '@/components/brand/BrandMark.vue'
import { useNavbarStore } from '@/stores/navbar'
import { projectTitle } from '@/utils/workspace'
import { accents, accent, setAccent } from '@/utils/workspace/appearance'
import DownloadSettings from './DownloadSettings.vue'

const navbar = useNavbarStore()
const tabs = computed(() => [
  { value: 'appearance', label: '外观' },
  ...(navbar.canSetDownload ? [{ value: 'download', label: '下载' }] : []),
  { value: 'about', label: '关于医联' }
])
</script>
<style scoped>
.settings-page { margin-top: 24px; }
.settings-page :deep(h3) { margin-bottom: 14px; color: var(--ink); font-size: 14px; font-weight: 600; }
.accents { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.accents label {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 16px 0 12px;
  color: var(--ink);
  border-radius: 13px;
  background: var(--canvas);
  font-size: 13px;
  cursor: pointer;
  transition: background var(--tap), box-shadow var(--tap);
}
.accents input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; opacity: 0; }
.accents span {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  color: white;
  background: var(--accent);
}
.accents label:is(:hover, :has(:checked)) { background: color-mix(in srgb, var(--accent) 16%, var(--surface)); }
.accents label:has(:checked) { box-shadow: inset 0 0 0 1.5px var(--accent); }
.accents label:has(:focus-visible) { outline: 2px solid var(--green); outline-offset: 3px; }
.product { display: flex; align-items: center; justify-content: space-between; }
.product > span:last-child { padding: 5px 10px; border-radius: 20px; background: var(--hover); color: var(--green-strong); font-size: 12px; }
.about p { margin: 14px 0 22px; line-height: 1.6; }
.about ul { margin: 0; padding-left: 18px; line-height: 2; }
.about li::marker { color: var(--green); }
</style>
