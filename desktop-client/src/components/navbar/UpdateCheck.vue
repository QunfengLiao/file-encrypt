<template>
  <div class="version-check" role="status">
    <BrandMark />
    <p>当前版本 · {{ version === '0.0.0' ? '开发版' : 'v' + version }}</p>
    <strong>{{ message }}</strong>
    <el-button v-if="retry" @click="check">重新检查</el-button>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { version } from '../../../package.json'
import BrandMark from '@/components/brand/BrandMark.vue'
import { latestRelease } from '@/api/releases'

const message = ref('正在检查更新…')
const retry = ref(false)

async function check() {
  retry.value = false
  message.value = '正在检查更新…'
  try {
    message.value = await latestRelease(version)
  } catch (error) {
    retry.value = true
    message.value = error.name === 'TimeoutError' ? '检查更新超时' : '暂时无法连接 GitHub Releases'
  }
}
onMounted(check)
</script>

<style scoped>
.version-check { display: grid; justify-items: center; gap: 12px; padding: 8px 0 14px; text-align: center; }
.version-check p { color: var(--muted); font-size: 13px; }
.version-check strong { font-weight: 550; overflow-wrap: anywhere; max-width: 100%; }
</style>
