<template>
  <section class="friendly-state" :class="{ 'friendly-state--compact': compact, 'friendly-state--busy': busy }" :data-state="variant">
    <WaitingCompanion v-if="busy" />
    <component :is="playful ? 'button' : 'div'" v-else class="friendly-state__art" :type="playful ? 'button' : undefined" :aria-label="playful ? '播放插画动画' : undefined" @click="sayHello">
      <StateIllustration :key="scene" :scene="scene" :greeted="greeted" />
    </component>
    <div class="friendly-state__copy" role="status" aria-live="polite" aria-atomic="true">
      <h3>{{ title || content.title }}<span v-if="busy" class="waiting-dots" aria-hidden="true"><i/><i/><i/></span></h3>
      <p v-if="variant === 'error' && description">{{ description }}</p>
    </div>
    <p v-if="busy" class="friendly-state__slow" role="status" aria-live="polite">{{ slow ? '这一步比平时久一些，仍在等待处理结果。' : '' }}</p>
    <div v-if="!busy && (actionLabel || $slots.actions)" class="friendly-state__actions">
      <slot name="actions"><button type="button" class="friendly-state__action" @click="$emit('action')">{{ actionLabel }}<span aria-hidden="true">↗</span></button></slot>
    </div>
    <slot />
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import StateIllustration from './illustration.vue'
import WaitingCompanion from '@/components/waiting-companion/index.vue'

const props = defineProps({
  variant: { type: String, default: 'files' },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  actionLabel: { type: String, default: '' },
  compact: Boolean,
})
defineEmits(['action'])

const states = {
  files: { title: '暂无资料' },
  documents: { title: '暂无文档' },
  images: { title: '暂无图片' },
  video: { title: '暂无视频' },
  audio: { title: '暂无音频' },
  folder: { title: '文件夹为空', scene: 'files' },
  search: { title: '没有匹配结果' },
  incoming: { title: '暂无接收的共享' },
  outgoing: { title: '暂无发起的共享' },
  transfer: { title: '暂无传输任务' },
  recycle: { title: '回收站为空' },
  loading: { title: '正在加载' },
  members: { title: '暂无成员', scene: 'incoming' },
  attributes: { title: '暂无身份属性', scene: 'files' },
  encrypt: { title: '正在加密' },
  error: { title: '加载失败' },
  missing: { title: '页面不存在' },
}
const content = computed(() => states[props.variant] || states.files)
const scene = computed(() => content.value.scene || (states[props.variant] ? props.variant : 'files'))
const busy = computed(() => ['loading', 'encrypt'].includes(props.variant))
const playful = computed(() => !busy.value && props.variant !== 'error')
const greeted = ref(false), slow = ref(false)
let greetingTimer, slowTimer
function sayHello() {
  if (!playful.value || greeted.value) return
  greeted.value = true
  greetingTimer = setTimeout(() => { greeted.value = false }, 2400)
}
watch(() => props.variant, () => { clearTimeout(greetingTimer); greeted.value = false })
watch([() => props.variant, () => props.title], () => {
  clearTimeout(slowTimer)
  slow.value = false
  if (busy.value) slowTimer = setTimeout(() => { slow.value = true }, 12000)
}, { immediate: true })
onBeforeUnmount(() => { clearTimeout(greetingTimer); clearTimeout(slowTimer) })
</script>

<style scoped>
.friendly-state { width: 100%; min-height: 365px; padding: 32px 24px 25px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; color: var(--ink); line-height: 1.6; }
.friendly-state__art { display: block; flex-shrink: 0; width: 328px; max-width: 100%; padding: 0; margin: 0 0 12px; border: 0; background: transparent; border-radius: 24px; color: inherit; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
button.friendly-state__art { cursor: pointer; transition: transform .2s ease; }
button.friendly-state__art:hover { transform: translateY(-3px); }
.friendly-state__art:focus-visible, .friendly-state__action:focus-visible { outline: 2px solid var(--green); outline-offset: 5px; }
.friendly-state__copy { width: min(100%, 380px); min-width: 0; overflow-wrap: anywhere; }
.friendly-state__copy h3 { margin: 0; color: var(--ink); font-size: 18px; font-weight: 550; letter-spacing: .4px; line-height: 1.6; }
.friendly-state__copy p { margin: 9px 0 0; color: var(--muted); font-size: 13px; line-height: 1.9; text-wrap: pretty; }
.friendly-state__actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px; margin-top: 20px; }
.friendly-state__action { display: inline-flex; align-items: center; justify-content: center; gap: 20px; min-height: 37px; padding: 8px 17px; background: var(--accent); border: none; border-radius: var(--radius-control); font-size: 13px; color: #fff; cursor: pointer; transition: background var(--tap), transform var(--tap); }
.friendly-state__action:hover { background: var(--button-hover); transform: translateY(-1px); }
.friendly-state__action:active { transform: scale(.985); }
.friendly-state__action span { font-size: 16px; line-height: 1; }
.friendly-state__slow { min-height: 20px; margin: 14px 0 0; color: var(--muted); font-size: 11px; line-height: 1.8; }
.friendly-state--compact { min-height: 245px; padding: 18px 20px; }
.friendly-state--compact .friendly-state__art { width: 212px; margin-bottom: 4px; }
.friendly-state--compact h3 { font-size: 15px; }
.friendly-state--compact .friendly-state__copy p { font-size: 12px; margin-top: 6px; }
.friendly-state--compact .friendly-state__actions { margin-top: 14px; }
.friendly-state--busy .friendly-state__art { animation: state-arrive .3s .15s both; }
.waiting-dots { display: inline-flex; gap: 3px; margin-left: 7px; vertical-align: middle; }
.waiting-dots i { width: 3px; height: 3px; border-radius: 50%; background: var(--green); animation: waiting-dot 1.6s ease-in-out infinite; }
.waiting-dots i:nth-child(2) { animation-delay: .2s; }.waiting-dots i:nth-child(3) { animation-delay: .4s; }
@keyframes waiting-dot { 0%,70%,100% { opacity: .35; transform: translateY(0); } 35% { opacity: 1; transform: translateY(-3px); } }
@keyframes state-arrive { from { opacity: 0; } to { opacity: 1; } }
@media (max-width: 480px) { .friendly-state { min-height: 345px; padding: 24px 16px; }.friendly-state__art { width: 280px; }.friendly-state__copy h3 { font-size: 17px; }.friendly-state--compact { min-height: 240px; padding: 16px; }.friendly-state--compact h3 { font-size: 15px; } }
@media (prefers-reduced-motion: reduce) { .friendly-state *, .friendly-state *::before { animation: none !important; transition: none !important; }button.friendly-state__art:hover, .friendly-state__action:hover { transform: none; } }
</style>
