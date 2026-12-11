<template>
  <div class="login-network" :class="{ 'network-light': light }">
    <svg viewBox="0 0 720 400" role="img" :aria-labelledby="uid + '-title'">
      <title :id="uid + '-title'">医疗机构之间的资料协作插画</title>
      <defs>
        <radialGradient :id="uid + '-floor'"><stop stop-color="#8bbfaa" stop-opacity=".22"/><stop offset="1" stop-color="#8bbfaa" stop-opacity="0"/></radialGradient>
        <linearGradient :id="uid + '-folder'" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#398d76"/><stop offset="1" stop-color="#1c6657"/></linearGradient>
        <linearGradient :id="uid + '-paper'" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#f2f8f5"/></linearGradient>
        <filter :id="uid + '-shadow'" x="-40%" y="-30%" width="190%" height="190%"><feDropShadow dx="0" dy="14" stdDeviation="13" flood-color="#163f32" flood-opacity=".12"/></filter>
        <filter :id="uid + '-small-shadow'" x="-40%" y="-30%" width="190%" height="190%"><feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#163f32" flood-opacity=".07"/></filter>
      </defs>
      <ellipse cx="367" cy="328" rx="290" ry="58" :fill="paint('floor')"/>
      <g class="collaboration-routes" fill="none" stroke-linecap="round">
        <path d="M159 242 C235 324 491 330 568 214"/>
        <path d="M164 183 C234 91 475 81 568 162"/>
        <path d="M420 295 C466 329 513 336 546 320"/>
      </g>
      <g v-for="hospital in hospitals" :key="hospital.name" :transform="'translate(' + hospital.x + ' ' + hospital.y + ') scale(' + hospital.scale + ')'">
        <g class="institution-float" :style="{ animationDelay: hospital.delay + 's' }">
          <ellipse cx="52" cy="113" rx="71" ry="21" class="institution-ground"/>
          <g :filter="paint('small-shadow')">
            <path d="M0 30 17 20 110 20 94 30Z" fill="#c8e1d6"/>
            <path d="M94 30 110 20v76l-16 13Z" fill="#c1dbce"/>
            <path d="M0 32a7 7 0 0 1 7-7h80a7 7 0 0 1 7 7v70a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7Z" class="institution-front"/>
            <path d="M29 11 42 3 76 3 65 11Z" fill="#dbece4"/>
            <path d="M65 11 76 3v38l-11 7Z" fill="#b5d3c4"/>
            <rect x="29" y="11" width="36" height="38" rx="4" fill="#f9fcfa" stroke="#d4e4db"/>
            <path d="M44 20h7v7h7v7h-7v7h-7v-7h-7v-7h7Z" fill="#428a70"/>
            <g fill="#b1d2c2"><rect v-for="(x, i) in [14, 39, 64]" :key="i" :x="x" y="61" width="13" height="13" rx="2"/><rect v-for="(x, i) in [14, 64]" :key="'lower-' + i" :x="x" y="83" width="13" height="13" rx="2"/></g>
            <path d="M40 109V88a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v21" fill="#5f9d83"/>
          </g>
          <text x="47" y="146" text-anchor="middle" class="institution-name">{{ hospital.name }}</text>
        </g>
      </g>
      <g class="document-float">
        <g transform="rotate(9 369 196)" :filter="paint('shadow')">
          <path d="M295 98a13 13 0 0 1 13-13h48l15 17h66a13 13 0 0 1 13 13v164a13 13 0 0 1-13 13H308a13 13 0 0 1-13-13Z" :fill="paint('folder')"/>
          <rect x="309" y="117" width="125" height="157" rx="7" fill="#bcdccc"/>
        </g>
        <g transform="rotate(-8 353 205)" :filter="paint('shadow')">
          <rect x="267" y="103" width="172" height="218" rx="13" :fill="paint('paper')" stroke="#d5e5dc"/>
          <image href="/pkuhsc-seal.svg" x="285" y="122" width="27" height="27"/>
          <text x="322" y="141" fill="#49715f" font-size="13" font-weight="600" letter-spacing=".5">MediLink</text>
          <path d="M285 163h136" stroke="#e0e9e3"/>
          <text x="286" y="194" fill="#2d4d3e" font-size="21" font-weight="600">会诊资料</text>
          <rect x="286" y="210" width="117" height="5" rx="2.5" fill="#d2e1d7"/>
          <rect x="286" y="223" width="85" height="5" rx="2.5" fill="#e0eae3"/>
          <g transform="translate(286 249)">
            <rect width="34" height="25" rx="5" fill="#edf1e7"/><text x="17" y="16" text-anchor="middle" fill="#7c8467" font-size="9" font-weight="600">PDF</text>
            <rect x="43" width="34" height="25" rx="5" fill="#e8f0f7"/><text x="60" y="16" text-anchor="middle" fill="#668199" font-size="9" font-weight="600">DOC</text>
            <rect x="86" width="34" height="25" rx="5" fill="#e6f2ec"/><text x="103" y="16" text-anchor="middle" fill="#5b8a71" font-size="9" font-weight="600">IMG</text>
          </g>
          <path d="M287 296h50m8 0h14" stroke="#8db29c" stroke-width="3" stroke-linecap="round"/>
          <circle cx="407" cy="293" r="12" fill="#2f7d64"/><path d="m402 293 3 3 6-7" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </g>
      <g class="transfer-packet"><animateMotion dur="8s" begin="-2s" repeatCount="indefinite" path="M160 242 C236 324 490 330 568 214"/><rect x="-9" y="-12" width="18" height="24" rx="4" fill="#fff" stroke="#8bbda5"/><path d="M-4-4h8m-8 5h8m-8 5h5" stroke="#69a285" stroke-width="1.5" stroke-linecap="round"/></g>
      <g class="transfer-packet"><animateMotion dur="9s" begin="-5s" repeatCount="indefinite" path="M568 162 C475 81 234 91 164 183"/><rect x="-9" y="-12" width="18" height="24" rx="4" fill="#eef8f2" stroke="#8bbda5"/><path d="M-4-4h8m-8 5h8m-8 5h5" stroke="#69a285" stroke-width="1.5" stroke-linecap="round"/></g>
      <g class="collaboration-sparks" fill="#83b39c"><circle cx="233" cy="94" r="3"/><circle cx="472" cy="62" r="2"/><circle cx="215" cy="316" r="2"/><path d="M487 215v10m-5-5h10" fill="none" stroke="#a3c4b1" stroke-width="1.5" stroke-linecap="round"/></g>
    </svg>
  </div>
</template>
<script setup>
import { useId } from 'vue'
defineProps({ light: Boolean })
const uid = 'care-art-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
const paint = name => 'url(#' + uid + '-' + name + ')'
const hospitals = [
  { name: '云州市中心医院', x: 69, y: 149, scale: .92, delay: -1 },
  { name: '海川大学附属第一医院', x: 533, y: 103, scale: .86, delay: -3 },
  { name: '云州医学影像中心', x: 515, y: 272, scale: .60, delay: -2 },
]
</script>
<style scoped>
.login-network{width:100%;max-width:720px;margin:0 auto;position:relative}
.login-network svg{display:block;width:100%;height:auto;overflow:visible}
.collaboration-routes{stroke:#79ae94;stroke-width:1.5;stroke-dasharray:4 7;opacity:.48}
.institution-front{fill:#f3faf6;stroke:#c5decf;stroke-width:1}
.institution-ground{fill:#82b09a;opacity:.12}
.institution-name{fill:#b1cdbd;font-size:12px;letter-spacing:.3px}
.institution-float{animation:institution-float 7s ease-in-out infinite}
.document-float{animation:document-float 8s ease-in-out infinite}
.collaboration-sparks{animation:spark-breathe 5s ease-in-out infinite}
.network-light .institution-name{fill:#5a7464}
.network-light .collaboration-routes{stroke:#8ab5a0;opacity:.6}
@keyframes institution-float{50%{transform:translateY(-5px)}}
@keyframes document-float{50%{transform:translateY(-8px)}}
@keyframes spark-breathe{50%{opacity:.35}}
</style>
