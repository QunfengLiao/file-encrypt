<template>
  <article class="staff-badge" role="listitem">
    <div class="badge-rotor" :class="{ flipped }">
      <div class="badge-face badge-front" :aria-hidden="flipped"><slot /></div>
      <div class="badge-face badge-back" :aria-hidden="!flipped"><BrandMark /></div>
    </div>
    <button type="button" class="flip-badge" :aria-label="'翻转任职工牌，' + label" :aria-pressed="flipped"
      @click="flipped = !flipped" />
  </article>
</template>

<script setup>
import { ref } from 'vue'
import BrandMark from '@/components/brand/BrandMark.vue'

defineProps({ label: { type: String, required: true } })
const flipped = ref(false)
</script>

<style scoped>
.staff-badge {
  position: relative;
  flex: 0 1 422px;
  min-width: 0;
  perspective: 1100px;
}
.badge-rotor { transform-style: preserve-3d; transition-property: none; }
.badge-rotor.flipped { transform: rotateY(180deg); }
@media (prefers-reduced-motion: no-preference) {
  .badge-rotor { transition: transform 480ms cubic-bezier(.22, .68, .25, 1); }
}
.badge-face {
  backface-visibility: hidden;
  padding: 17px 17px 15px;
  border: 7px solid transparent;
  border-radius: 17px;
  background: linear-gradient(var(--surface), var(--surface)) padding-box, linear-gradient(135deg, var(--green), var(--accent)) border-box;
  box-shadow: 0 3px var(--button-hover), 0 8px 14px #15574920;
  overflow-wrap: anywhere;
}
.staff-badge::before {
  content: '';
  position: absolute;
  z-index: 1;
  pointer-events: none;
  top: -7px;
  left: 50%;
  transform: translateX(-50%);
  width: 92px;
  height: 17px;
  border: 1px solid #a9bab8;
  border-radius: 7px 7px 3px 3px;
  background: linear-gradient(#bececb, #f6faf9 43%, #9bafad);
  box-shadow: 0 3px 5px #244a4326;
}
.badge-back {
  position: absolute;
  inset: 0;
  transform: rotateY(180deg);
  display: grid;
  place-items: center;
  overflow: hidden;
  --brand-size: clamp(40px, 13cqw, 56px);
  --brand-ink: white;
  --brand-caption: #c8eee3;
  --brand-seal-bg: white;
  --brand-rule: #ffffff5c;
  background:
    radial-gradient(ellipse at 0 110%, #42b4a245, transparent 60%) padding-box,
    linear-gradient(125deg, #1a8375, #075348) padding-box,
    linear-gradient(130deg, #3ca896, #086457) border-box;
}
.badge-back::before, .badge-back::after {
  content: '';
  position: absolute;
  width: 65%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: repeating-radial-gradient(circle closest-side, transparent 0 10px, #ffffff19 10px 11px);
}
.badge-back::before { top: 0; right: 0; transform: translate(40%, -60%); }
.badge-back::after { bottom: 0; left: 0; transform: translate(-40%, 60%); }
.flip-badge {
  position: absolute;
  inset: 0;
  border: 0;
  padding: 0;
  background: transparent;
  border-radius: 17px;
}
@container (max-width: 420px) {
  .badge-face { padding: 15px 11px 11px; border-width: 5px; }
}
</style>
