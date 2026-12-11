<template>
  <FriendlyState variant="encrypt" :title="stage.title" :description="stage.description">
    <slot />
    <ol class="share-wait-steps" aria-label="共享处理阶段">
      <li v-for="(item, key) in stages" :key="key" :class="{ current: phase === key }" :aria-current="phase === key ? 'step' : undefined">
        <i aria-hidden="true"/>{{ item.label }}
      </li>
    </ol>
  </FriendlyState>
</template>
<script setup>
import { computed } from 'vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import '@/assets/quiet-states.css'
const props = defineProps({ phase: { type: String, default: 'prepare' } })
const stages = {
  prepare: { label: '准备', title: '正在准备这份协作', description: '正在核对资料与调阅条件。' },
  encrypt: { label: '加密', title: '正在为资料加上保护', description: '正在本机加密，请保持窗口开启。' },
  upload: { label: '上传', title: '正在上传密文', description: '上传完成后会继续确认共享。' },
  create: { label: '共享', title: '正在确认共享', description: '正在等待服务端确认。' },
}
const stage = computed(() => stages[props.phase] || stages.prepare)
</script>
