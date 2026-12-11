<template>
  <section class="friendly-state" :class="{ 'friendly-state--compact': compact, 'friendly-state--busy': busy }" :data-state="variant">
    <WaitingCompanion v-if="busy" />
    <component :is="playful ? 'button' : 'div'" v-else class="friendly-state__art" :type="playful ? 'button' : undefined" :aria-label="playful ? interaction.hint : undefined" @click="sayHello">
      <StateIllustration :key="scene" :scene="scene" :greeted="greeted" />
    </component>
    <div class="friendly-state__copy" role="status" aria-live="polite" aria-atomic="true">
      <h3>{{ title || content.title }}<span v-if="busy" class="waiting-dots" aria-hidden="true"><i/><i/><i/></span></h3>
      <p>{{ description || content.description }}</p>
    </div>
    <p v-if="busy" class="friendly-state__slow" role="status" aria-live="polite">{{ slow ? '这一步比平时久一些，仍在等待处理结果。' : '' }}</p>
    <div v-if="!busy && (actionLabel || $slots.actions)" class="friendly-state__actions">
      <slot name="actions"><button type="button" class="friendly-state__action" @click="$emit('action')">{{ actionLabel }}<span aria-hidden="true">↗</span></button></slot>
    </div>
    <slot />
    <p v-if="playful" class="friendly-state__whisper" :class="{ 'has-greeting': greeting }" aria-live="polite" aria-atomic="true"><span aria-hidden="true">✧</span>{{ greeting || interaction.hint }}</p>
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
  files: { title: '留一点空白，给新的可能', description: '上传第一份会诊资料，让协作从这里开始。' },
  documents: { title: '这里，等下一份重要记录', description: '上传的病历与报告会自动归入这里。' },
  images: { title: '为下一张影像，留个位置', description: '上传的医学图片会自动归入这里。' },
  video: { title: '小小放映室，准备就绪', description: '上传后，可以在这里回看会诊视频。' },
  audio: { title: '会诊音频，等你开场', description: '上传后，可以在这里回听会诊录音。' },
  folder: { title: '小文件夹，准备就绪', description: '把相关资料放在一起，下次找起来更轻松。', scene: 'files' },
  search: { title: '换个词，也许就找到了', description: '没有找到匹配的资料。试试更短的关键词，或清空搜索看看。' },
  incoming: { title: '这里，等一份协作的心意', description: '暂时没有可接收的共享。协作方共享给你后，资料会显示在这里。' },
  outgoing: { title: '让一份资料，连接下一次协作', description: '还没有发起共享。在资料库选择文件，设置接收范围，就能开始。' },
  transfer: { title: '此刻没有传输，歇一小会儿', description: '上传资料时，进度会出现在这里。' },
  recycle: { title: '收拾妥当，清清爽爽', description: '回收站是空的。之后删除的资料，可以在这里找回。' },
  loading: { title: '正在把资料整理好', description: '正在读取内容，请稍等片刻。' },
  members: { title: '协作，从认识彼此开始', description: '添加第一位成员，一起建立医疗协作空间。', scene: 'incoming' },
  attributes: { title: '为每一份身份，添上注解', description: '添加医院、科室等身份属性，方便为共享设置接收范围。', scene: 'files' },
  encrypt: { title: '正在为资料加上保护', description: '加密完成后，会继续上传并创建共享。请保持窗口开启。' },
  error: { title: '连接暂时没跟上', description: '暂时未能加载内容。可以检查网络后，再试一次。' },
  missing: { title: '这一页，好像走远了', description: '链接可能已失效，或地址有误。回到熟悉的地方继续吧。' },
}
const content = computed(() => states[props.variant] || states.files)
const scene = computed(() => content.value.scene || (states[props.variant] ? props.variant : 'files'))
const busy = computed(() => ['loading', 'encrypt'].includes(props.variant))
const playful = computed(() => !busy.value && props.variant !== 'error')
const interactions = {
  files: { hint: '点一下，看看文件夹藏了什么', greetings: ['接住！一份小小的好心情。', '文件夹就位，今天也一起加油。'] },
  documents: { hint: '点一下，小纸页给你比个心', greetings: ['重要的记录，值得被好好珍藏。', '给认真记录的你，一颗小小的心。'] },
  audio: { hint: '点一下，让小耳机跳支舞', greetings: ['这一小段快乐，送给认真工作的你。', '跟上节拍，给心情充一格电。'] },
  video: { hint: '点一下，小放映机开场啦', greetings: ['三、二、一，给今天一个精彩开场。', '下一帧，愿有好事发生。'] },
  images: { hint: '点一下，收获一张好心情', greetings: ['咔嚓！把这一刻的好心情留下。', '今天的小确幸，已经装进相框。'] },
  incoming: { hint: '点一下，拆开一封小小的问候', greetings: ['叮咚，收到一份好心情。', '小信封把今天的问候送到啦。'] },
  outgoing: { hint: '点一下，让纸飞机兜个圈', greetings: ['带着好心情，出发。', '绕一小圈，再把快乐带回来。'] },
  search: { hint: '点一下，和小侦探找颗星星', greetings: ['找到啦，一颗藏起来的小星星。', '换个角度，总会有新的发现。'] },
  missing: { hint: '点一下，和小侦探找颗星星', greetings: ['星星找到了，我们也回去吧。', '跟着小星星，回到熟悉的地方。'] },
  recycle: { hint: '点一下，给小绿芽浇点水', greetings: ['喝到水啦，又长高了一点点。', '收拾好旧的，也给新的留点空间。'] },
  transfer: { hint: '点一下，和小纸页碰个杯', greetings: ['忙里偷闲，给自己一小段休息。', '茶刚刚好，慢慢来。'] },
}
const interaction = computed(() => interactions[scene.value] || interactions.files)
const greeted = ref(false), greeting = ref('')
const slow = ref(false)
let greetingCount = 0, greetingTimer, slowTimer
function sayHello() {
  if (!playful.value || greeted.value) return
  const greetings = interaction.value.greetings
  greeting.value = greetings[greetingCount++ % greetings.length]
  greeted.value = true
  clearTimeout(greetingTimer)
  greetingTimer = setTimeout(() => { greeted.value = false }, 2400)
}
watch(() => props.variant, () => { clearTimeout(greetingTimer); greeted.value = false; greeting.value = ''; greetingCount = 0 })
watch([() => props.variant, () => props.title], () => {
  clearTimeout(slowTimer)
  slow.value = false
  if (busy.value) slowTimer = setTimeout(() => { slow.value = true }, 12000)
}, { immediate: true })
onBeforeUnmount(() => { clearTimeout(greetingTimer); clearTimeout(slowTimer) })
</script>

<style scoped>
.friendly-state { width: 100%; min-height: 365px; padding: 32px 24px 25px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; color: #2e4639; line-height: 1.6; }
.friendly-state__art { display: block; flex-shrink: 0; width: 328px; max-width: 100%; padding: 0; margin: 0 0 12px; border: 0; background: transparent; border-radius: 24px; color: inherit; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
button.friendly-state__art { cursor: pointer; transition: transform .2s ease; }
button.friendly-state__art:hover { transform: translateY(-3px); }
.friendly-state__art:focus-visible, .friendly-state__action:focus-visible { outline: 2px solid #247b63; outline-offset: 5px; }
.friendly-state__copy { width: min(100%, 380px); min-width: 0; overflow-wrap: anywhere; }
.friendly-state__copy h3 { margin: 0; color: #304c3c; font-size: 18px; font-weight: 550; letter-spacing: .4px; line-height: 1.6; }
.friendly-state__copy p { margin: 9px 0 0; color: #657369; font-size: 13px; line-height: 1.9; text-wrap: pretty; }
.friendly-state__actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px; margin-top: 20px; }
.friendly-state__action { display: inline-flex; align-items: center; justify-content: center; gap: 20px; min-height: 37px; padding: 8px 17px; background: #247b63; border: 1px solid #247b63; border-radius: 7px; font-size: 13px; color: #fff; cursor: pointer; transition: background .2s, transform .2s; }
.friendly-state__action:hover { background: #1d6652; transform: translateY(-1px); }
.friendly-state__action span { font-size: 16px; line-height: 1; }
.friendly-state__whisper { min-height: 20px; margin: 18px 0 0; font-size: 11px; color: #748174; line-height: 1.8; }
.friendly-state__whisper span { margin-right: 6px; color: #899b79; }
.friendly-state__whisper.has-greeting { color: #53744c; }
.friendly-state__slow { min-height: 20px; margin: 14px 0 0; color: #6e7b68; font-size: 11px; line-height: 1.8; }
.friendly-state--compact { min-height: 245px; padding: 18px 20px; }
.friendly-state--compact .friendly-state__art { width: 212px; margin-bottom: 4px; }
.friendly-state--compact h3 { font-size: 15px; }
.friendly-state--compact .friendly-state__copy p { font-size: 12px; margin-top: 6px; }
.friendly-state--compact .friendly-state__actions { margin-top: 14px; }
.friendly-state--compact .friendly-state__whisper { margin-top: 12px; }
.friendly-state--busy .friendly-state__art { animation: state-arrive .3s .15s both; }
.waiting-dots { display: inline-flex; gap: 3px; margin-left: 7px; vertical-align: middle; }
.waiting-dots i { width: 3px; height: 3px; border-radius: 50%; background: #789a77; animation: waiting-dot 1.6s ease-in-out infinite; }
.waiting-dots i:nth-child(2) { animation-delay: .2s; }.waiting-dots i:nth-child(3) { animation-delay: .4s; }
@keyframes waiting-dot { 0%,70%,100% { opacity: .35; transform: translateY(0); } 35% { opacity: 1; transform: translateY(-3px); } }
@keyframes state-arrive { from { opacity: 0; } to { opacity: 1; } }
@media (max-width: 480px) { .friendly-state { min-height: 345px; padding: 24px 16px; }.friendly-state__art { width: 280px; }.friendly-state__copy h3 { font-size: 17px; }.friendly-state--compact { min-height: 240px; padding: 16px; }.friendly-state--compact h3 { font-size: 15px; } }
@media (prefers-reduced-motion: reduce) { .friendly-state *, .friendly-state *::before { animation: none !important; transition: none !important; }button.friendly-state__art:hover, .friendly-state__action:hover { transform: none; } }
</style>
