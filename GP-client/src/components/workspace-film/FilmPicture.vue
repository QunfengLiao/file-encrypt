<template>
  <button ref="surface" type="button" class="film-picture" :class="{ 'film-picture--portrait': portrait }"
    :disabled="failed" :aria-label="playing ? '暂停会诊影像' : '播放会诊影像'" @click="toggle">
    <span class="film-frame">
      <video v-show="!failed" ref="video" :src="filmUrl" :poster="posterUrl" muted playsinline loop preload="metadata"
        disablepictureinpicture aria-hidden="true" @timeupdate="readTime" @play="playing = true"
        @pause="playing = false" @error="usePoster" />
      <img v-if="failed" :src="posterUrl" alt="" />
    </span>
  </button>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import filmUrl from '@/assets/film/between-hospitals.mp4'
import posterUrl from '@/assets/film/between-hospitals.webp'

defineProps({ portrait: Boolean })
const emit = defineEmits(['timeupdate'])
const surface = ref(null)
const video = ref(null)
const playing = ref(false)
const failed = ref(false)
let wantsPlayback = false
let inView = false
let observer
let motionPreference

function readTime(event) {
  if (!failed.value) emit('timeupdate', event.currentTarget.currentTime)
}
function stop() {
  wantsPlayback = false
  playing.value = false
}
function usePoster() {
  stop()
  failed.value = true
  emit('timeupdate', 0)
}
function syncPlayback() {
  const media = video.value
  if (!media) return
  if (!wantsPlayback || !inView || document.hidden || failed.value) {
    media.pause()
    return
  }
  media.play().catch(error => {
    if (error.name !== 'AbortError' && media === video.value) stop()
  })
}
function toggle() {
  const media = video.value
  if (media.ended) media.currentTime = 0
  wantsPlayback = media.paused
  syncPlayback()
}
function onMotionChange(event) {
  if (event.matches) {
    wantsPlayback = false
    syncPlayback()
  }
}
onMounted(() => {
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  wantsPlayback = !motionPreference.matches && !navigator.connection?.saveData
  observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    syncPlayback()
  })
  observer.observe(surface.value)
  motionPreference.addEventListener('change', onMotionChange)
  document.addEventListener('visibilitychange', syncPlayback)
})
onBeforeUnmount(() => {
  wantsPlayback = false
  video.value?.pause()
  observer?.disconnect()
  motionPreference?.removeEventListener('change', onMotionChange)
  document.removeEventListener('visibilitychange', syncPlayback)
})
</script>

<style scoped>
.film-picture {
  position: relative; display: block; width: 100%; padding: 0; border: 0; border-radius: 0;
  aspect-ratio: 3.3; overflow: hidden; background: #101c19; cursor: pointer;
}
.film-picture:focus-visible { outline: 2px solid #d7ead7; outline-offset: -4px; }
.film-picture:disabled { opacity: 1; cursor: default; }
.film-frame, .film-frame :is(video,img) { display: block; width: 100%; height: 100%; }
.film-frame :is(video,img) { object-fit: cover; object-position: center 33%; }
@container (max-width: 760px) {
  .film-picture:not(.film-picture--portrait) { aspect-ratio: 2.55; }
  .film-picture:not(.film-picture--portrait) .film-frame {
    position: absolute; right: 0; top: 50%; width: 175%; height: auto; aspect-ratio: 3; transform: translateY(-50%);
  }
}
.film-picture--portrait { position: absolute; inset: 0; height: 100%; aspect-ratio: auto; container-type: size; }
.film-picture--portrait .film-frame {
  position: absolute; top: 50%; left: 50%; width: max(100cqw, 150cqh); aspect-ratio: 1.5;
  height: auto; overflow: hidden; transform: translate(-50%, -50%);
}
.film-picture--portrait .film-frame :is(video,img) {
  position: absolute; right: 0; top: 0; width: 200%; height: 100%; object-fit: fill;
}
</style>
