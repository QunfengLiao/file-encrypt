<template>
  <div class="waiting-companion" :class="{ 'is-still': reducedMotion || !inView || hidden, 'has-stumbled': run.stumbled }">
    <button ref="playground" type="button" class="waiting-companion__playground" :aria-label="controlLabel" :aria-describedby="hintId" @click="hop" @keydown="handleKey">
      <svg viewBox="0 0 440 152" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
        <path d="M15 126h410" stroke="#D5E1D5" stroke-width="1.5" />
        <circle cx="359" cy="41" r="15" fill="#F5E7BB" />
        <g class="runner-cloud" stroke="#D5E1D5" stroke-width="1.5" stroke-linecap="round"><path d="M236 50h38c4-10-9-17-15-10-8-14-23-8-23 3h-8" /><path d="M169 70h21" /></g>
        <g class="runner-landscape" stroke="#DAE4D7" stroke-width="1.5" stroke-linecap="round"><path d="m211 126 12-12a5 5 0 0 1 7 0l12 12m79 0 8-8a5 5 0 0 1 7 0l8 8M30 135h9m99 1h17m120 0h6m104-2h12" /><path d="M291 126v-10m0 5 5-4m-5 1-3-3" /></g>
        <g v-if="run.playing || run.stumbled" :transform="`translate(${run.obstacleX}, ${126 - run.obstacleHeight})`" stroke="#8CA185" stroke-width="1.6" stroke-linejoin="round"><path :d="`M0 ${run.obstacleHeight} 3 5 9 0 17 4 21 ${run.obstacleHeight}Z`" fill="#DDE6D0" /><path :d="`M8 ${run.obstacleHeight - 4} 10 7`" stroke="#BDCEB1" /></g>
        <ellipse :cx="PLAYER_X + 16" cy="128" :rx="Math.max(10, 20 - run.height / 8)" ry="3" fill="#DDE6D7" :opacity="1 - run.height / 120" />
        <g :transform="`translate(${PLAYER_X}, ${81 - run.height})`">
          <g class="runner-page" stroke="#60876C" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 0h22l10 11v25a5 5 0 0 1-5 5H5a5 5 0 0 1-5-5V5a5 5 0 0 1 5-5Z" fill="#FFFDF4" />
            <path d="M27 1v7a3 3 0 0 0 3 3h6" fill="#E3EDD9" />
            <path d="M7 9h11m-11 5h6" stroke="#BECFB5" />
            <g v-if="!run.stumbled" class="runner-eyes" fill="#547B61" stroke="none"><circle cx="11" cy="24" r="1.5" /><circle cx="25" cy="24" r="1.5" /></g>
            <path v-else d="m9 22 3 2-3 2m18-4-3 2 3 2" />
            <path d="M16 30q3 3 6 0" />
            <path d="M0 29q-7-1-9-6m46 5q7-2 9-9" />
            <g class="runner-feet" :class="{ 'is-airborne': run.height > 0 }"><path class="runner-foot runner-foot--left" d="m10 41-3 6h5" /><path class="runner-foot runner-foot--right" d="m27 41 3 6h5" /></g>
            <path d="M7 29h2m18 0h2" stroke="#D9B39D" stroke-width="2.4" />
          </g>
        </g>
        <g v-if="run.height > 12 || hello" fill="#B8CAA0"><path d="m57 69 2 4 4 2-4 2-2 4-2-4-4-2 4-2Z" /><path d="M131 59c-7-7-14 3 0 10 14-7 7-17 0-10Z" fill="#D7AF92" /></g>
        <text v-if="started && !reducedMotion" x="417" y="24" text-anchor="end" fill="#748369" font-size="10" font-family="inherit">跃过 {{ run.cleared }} · 最好 {{ best }}</text>
      </svg>
    </button>
    <div class="waiting-companion__caption"><p :id="hintId">{{ hint }}</p><button v-if="started && !reducedMotion" type="button" class="waiting-companion__reset" @click="rest">歇一会儿</button></div>
    <span class="waiting-companion__sr" role="status" aria-live="polite">{{ announcement }}</span>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId } from 'vue'
import { advance, createRun, jump, PLAYER_X } from './runner'

const playground = ref(null), run = shallowRef(createRun())
const started = ref(false), best = ref(0), reducedMotion = ref(false), hidden = ref(false), inView = ref(true)
const hello = ref(false), announcement = ref('')
const hintId = `waiting-play-${useId()}`
let frame = 0, lastFrame = null, media, observer, helloTimer
const controlLabel = computed(() => reducedMotion.value ? '和等待中的小纸页打个招呼' : run.value.stumbled ? '重新开始小跳跃' : '等待彩蛋：点击或按空格，让小纸页跳过石头')
const hint = computed(() => reducedMotion.value
  ? hello.value ? '收到啦，一起等它准备好。' : '小纸页陪你等一会儿 · 点一下打个招呼'
  : run.value.stumbled ? '绊了一小下，点一下再出发。'
    : started.value ? '点击 / 空格跳过石头 · 事情办好就出发'
      : '等候的小空隙，点一下 / 空格，跳一跳')

function stopFrame() { cancelAnimationFrame(frame); frame = 0; lastFrame = null }
function animate(now) {
  frame = 0
  const next = { ...run.value }
  advance(next, lastFrame === null ? 0 : (now - lastFrame) / 1000)
  lastFrame = now
  if (next.stumbled && !run.value.stumbled) announcement.value = `跃过 ${next.cleared} 块石头，点一下可以再出发。`
  best.value = Math.max(best.value, next.cleared)
  run.value = next
  scheduleFrame()
}
function scheduleFrame() {
  if (!frame && run.value.playing && !reducedMotion.value && !hidden.value && inView.value) frame = requestAnimationFrame(animate)
}
function hop() {
  if (reducedMotion.value) {
    hello.value = true
    announcement.value = '收到啦，一起等它准备好。'
    clearTimeout(helloTimer)
    helloTimer = setTimeout(() => { hello.value = false }, 2400)
    return
  }
  const next = run.value.stumbled ? createRun() : { ...run.value }
  if (!jump(next)) return
  started.value = true
  announcement.value = ''
  run.value = next
  scheduleFrame()
}
function handleKey(event) {
  if (!['Space', 'ArrowUp', 'Enter'].includes(event.code)) return
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) hop()
}
function rest() { stopFrame(); run.value = createRun(); started.value = false; announcement.value = '' }
function syncVisibility() { hidden.value = document.hidden; stopFrame(); scheduleFrame() }
function syncMotion() { reducedMotion.value = media.matches; rest() }
onMounted(() => {
  media = window.matchMedia('(prefers-reduced-motion: reduce)')
  syncMotion()
  media.addEventListener('change', syncMotion)
  document.addEventListener('visibilitychange', syncVisibility)
  syncVisibility()
  observer = new IntersectionObserver(([entry]) => { inView.value = entry.isIntersecting; stopFrame(); scheduleFrame() })
  observer.observe(playground.value)
})
onBeforeUnmount(() => {
  stopFrame()
  clearTimeout(helloTimer)
  observer?.disconnect()
  media?.removeEventListener('change', syncMotion)
  document.removeEventListener('visibilitychange', syncVisibility)
})
</script>

<style scoped>
.waiting-companion { width: min(100%, 440px); margin: 0 auto 18px; }
.waiting-companion__playground { display: block; width: 100%; padding: 0; border: 0; border-radius: 12px; background: transparent; cursor: pointer; touch-action: manipulation; color: #607957; }
.waiting-companion__playground svg { display: block; width: 100%; height: auto; overflow: hidden; }
.waiting-companion__playground:focus-visible { outline: 2px solid #89a67a; outline-offset: 4px; }
.waiting-companion__caption { min-height: 28px; display: flex; align-items: center; justify-content: center; gap: 12px; padding-top: 7px; }
.waiting-companion__caption p { margin: 0; color: #75836c; font-size: 11px; line-height: 1.8; }
.waiting-companion__reset { flex-shrink: 0; padding: 3px 0; background: transparent; border: 0; border-bottom: 1px solid #bdcbb5; color: #5a7551; font-size: 11px; cursor: pointer; }
.waiting-companion__reset:focus-visible { outline: 2px solid #89a67a; outline-offset: 3px; }
.waiting-companion__sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.runner-page { animation: runner-bob .48s ease-in-out infinite; }
.runner-foot { transform-box: fill-box; transform-origin: top; animation: runner-stride .48s ease-in-out infinite; }
.runner-foot--right { animation-delay: -.24s; }
.runner-eyes { transform-origin: 18px 24px; animation: runner-blink 5s infinite; }
.runner-cloud { animation: runner-cloud 8s ease-in-out infinite; }
.runner-landscape { animation: runner-landscape 3s linear infinite; }
.is-airborne .runner-foot { animation: none; }
.has-stumbled .runner-page, .has-stumbled .runner-landscape, .has-stumbled .runner-foot { animation-play-state: paused; }
.is-still * { animation: none !important; }
@keyframes runner-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-1.5px); } }
@keyframes runner-stride { 0%,100% { transform: rotate(-17deg); } 50% { transform: rotate(24deg); } }
@keyframes runner-blink { 0%,44%,48%,100% { transform: scaleY(1); } 46% { transform: scaleY(.15); } }
@keyframes runner-cloud { 50% { transform: translateX(-15px); } }
@keyframes runner-landscape { from { transform: translateX(15px); opacity: .6; } 50% { opacity: 1; } to { transform: translateX(-15px); opacity: .6; } }
@media (max-width: 480px) { .waiting-companion__caption { flex-wrap: wrap; gap: 2px 12px; }.waiting-companion__caption p { font-size: 10px; } }
@media (prefers-reduced-motion: reduce) { .waiting-companion * { animation: none !important; transition: none !important; } }
</style>
