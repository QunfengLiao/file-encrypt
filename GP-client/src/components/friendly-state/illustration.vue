<template>
  <svg ref="stage" class="state-art" :class="['state-art--' + scene, { 'is-greeted': greeted, 'is-paused': hidden || !inView }]" viewBox="0 0 360 230" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <path d="M65 137C45 92 80 51 132 42c42-8 69 4 99 18s66 33 64 70c-3 44-57 68-116 69S82 177 65 137Z" fill="#F0F6F2" />
    <ellipse cx="180" cy="194" rx="100" ry="9" fill="#E8F0EA" />
    <path d="M54 194h252M80 203h35m136 0h25" stroke="#D7E5DC" stroke-width="1.6" stroke-linecap="round" />
    <g class="sky-drift"><circle cx="269" cy="57" r="19" fill="#F7E6B0" /><circle cx="76" cy="94" r="6" fill="#DCEADB" /><circle cx="289" cy="144" r="4" fill="#D8DDEB" /></g>
    <g class="ambient-stars" stroke="#9BB6A6" stroke-width="1.7" stroke-linecap="round"><path d="M84 59v8m-4-4h8m200 29v6m-3-3h6M59 157v6m-3-3h6" /><circle cx="242" cy="36" r="2" /></g>

    <!-- Headphones, feet and equalizer keep the beat without playing audio. -->
    <g v-if="scene === 'audio'">
      <g class="record" stroke="#759986" stroke-width="1.5">
        <circle cx="89" cy="153" r="29" fill="#DCEBDF" /><circle cx="89" cy="153" r="22" /><circle cx="89" cy="153" r="15" /><circle cx="89" cy="153" r="8" fill="#FAE7B3" stroke="none" /><circle cx="89" cy="153" r="2" fill="#719580" stroke="none" /><path d="m70 140 8 6m21 14 8 6" stroke="#F8FBF7" stroke-width="3" />
      </g>
      <g class="audio-dancer" stroke="#4F816C" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path class="foot foot--left" d="m158 173-5 14h-12" /><path class="foot foot--right" d="m204 173 5 14h12" />
        <path class="hand-left" d="M128 135q-20 5-23-9" /><path class="hand-right" d="M232 135q15 1 20-14" />
        <rect x="130" y="79" width="102" height="99" rx="31" fill="#FFFDF5" />
        <path d="M127 112V99a54 54 0 0 1 108 0v13" stroke="#2E725C" stroke-width="8" /><path d="M133 89a49 49 0 0 1 95 0" stroke="#B3CCB6" stroke-width="3" />
        <rect x="119" y="105" width="17" height="37" rx="8" fill="#4F9378" /><rect x="227" y="105" width="17" height="37" rx="8" fill="#4F9378" />
        <path d="M125 115v15m113-15v15" stroke="#B8D9C2" stroke-width="2" />
        <g class="eyes" fill="#3E6F59" stroke="none"><ellipse cx="166" cy="115" rx="3" ry="4" /><ellipse cx="197" cy="115" rx="3" ry="4" /></g>
        <path d="M176 127q6 6 12 0" /><g fill="#EBC3A6" stroke="none"><ellipse cx="156" cy="125" rx="6" ry="3" /><ellipse cx="207" cy="125" rx="6" ry="3" /></g>
        <rect x="153" y="143" width="57" height="23" rx="9" fill="#E4EFE5" stroke="none" />
        <g class="equalizer" stroke="#689779" stroke-width="3.5"><path v-for="(height, i) in [6, 12, 16, 9, 13]" :key="i" class="sound-bar" :style="{ '--delay': i * -0.17 + 's' }" :d="'M' + (166 + i * 8) + ' 160v-' + height" /></g>
      </g>
      <g class="music-note note-one" stroke="#7B9C7C" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M91 93V74l12-3v16" /><ellipse cx="87" cy="94" rx="5" ry="3.5" fill="#9AB597" stroke="none" /><ellipse cx="99" cy="88" rx="5" ry="3.5" fill="#9AB597" stroke="none" /></g>
      <g class="music-note note-two" stroke="#BC9B54" stroke-width="2.5" stroke-linecap="round"><path d="M265 114V92q9 1 10 8" /><ellipse cx="260" cy="115" rx="6" ry="4" fill="#C7AB68" stroke="none" /></g>
      <path class="music-note note-three" d="m243 47 2 5 6 2-6 2-2 5-2-5-5-2 5-2Z" fill="#AFB4CE" />
    </g>

    <!-- Turning reels, a light beam and an opening-night clap. -->
    <g v-else-if="scene === 'video'">
      <path class="projector-beam" d="m237 127 73-36v93l-73-36Z" fill="#F8EAC0" fill-opacity=".7" />
      <g class="screen" stroke="#A5BCA9" stroke-width="1.6" stroke-linecap="round"><rect x="272" y="90" width="48" height="78" rx="7" fill="#FCFDF8" /><path d="M296 169v20m-12 1h24" /><path class="screen-play" d="m289 119 16 11-16 11Z" fill="#A4C7AE" stroke="none" /><path d="M282 155h28" stroke="#DCE7DC" /></g>
      <g class="projector" stroke="#56836D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="m147 169-8 19h-9m69-19 8 19h9" />
        <g class="reel reel--one"><circle cx="147" cy="87" r="27" fill="#E3EDDE" /><circle cx="147" cy="87" r="5" fill="#FFFDF5" /><g fill="#ABC4A6" stroke="none"><circle cx="147" cy="70" r="6" /><circle cx="162" cy="95" r="6" /><circle cx="132" cy="95" r="6" /></g></g>
        <g class="reel reel--two"><circle cx="203" cy="81" r="32" fill="#F4E8C8" /><circle cx="203" cy="81" r="5" fill="#FFFDF5" /><g fill="#CEBE91" stroke="none"><circle cx="203" cy="61" r="7" /><circle cx="222" cy="87" r="7" /><circle cx="191" cy="98" r="7" /><circle cx="187" cy="70" r="5" /></g></g>
        <rect x="120" y="112" width="105" height="61" rx="17" fill="#FFFDF4" /><path d="m225 128 16-5v29l-16-6Z" fill="#8DB49A" /><path d="M124 157h97" stroke="#D5E1CA" />
        <g class="eyes" fill="#52795F" stroke="none"><circle cx="155" cy="134" r="3" /><circle cx="180" cy="134" r="3" /></g><path d="M163 143q5 5 10 0" /><path d="M134 121h9m47 43h17" stroke="#B8CDAF" />
      </g>
      <g class="clapper" stroke="#718C79" stroke-width="1.7" stroke-linejoin="round"><rect x="62" y="147" width="45" height="32" rx="5" fill="#E2ECDD" /><g class="clapper-lid"><path d="M62 139h45v10H62Z" fill="#6D927E" /><path d="m69 139 7 10m5-10 7 10m5-10 7 10" stroke="#F4F5E8" stroke-width="4" /></g><path d="M71 157h26m-26 7h16" stroke="#A5BCA0" /></g>
    </g>

    <!-- The camera prints a keepsake when tapped; photos drift at rest. -->
    <g v-else-if="scene === 'images'">
      <g class="photo photo--left"><g transform="rotate(-17 103 92)" stroke="#8BA795" stroke-width="1.5"><rect x="72" y="53" width="59" height="76" rx="5" fill="#FFFDF6" /><path d="M79 61h45v46H79Z" fill="#E0EADF" stroke="none" /><circle cx="112" cy="73" r="6" fill="#E9CF90" stroke="none" /><path d="m79 103 14-21 11 13 8-10 12 18" fill="#ACC8AE" stroke="none" /><path d="M88 117h27" stroke="#D0DCCB" /></g></g>
      <g class="photo photo--right"><g transform="rotate(14 251 99)" stroke="#A5A7BC" stroke-width="1.5"><rect x="224" y="67" width="52" height="63" rx="5" fill="#FDFBF6" /><path d="M231 74h38v37h-38Z" fill="#E6E5EE" stroke="none" /><circle cx="251" cy="91" r="10" fill="#B9C3D0" stroke="none" /><path d="M244 119h13" stroke="#D1D0DD" /></g></g>
      <g class="camera" stroke="#57856F" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
        <path d="M124 96v-8a5 5 0 0 1 5-5h20a5 5 0 0 1 5 5v8" fill="#A4C5AE" /><path d="M198 97v-6a4 4 0 0 1 4-4h13a4 4 0 0 1 4 4v6" fill="#E8D49F" />
        <rect x="113" y="97" width="130" height="76" rx="17" fill="#FFFDF4" /><path d="M114 147h128v10a16 16 0 0 1-16 16h-96a16 16 0 0 1-16-16Z" fill="#C4DAC4" />
        <circle cx="198" cy="131" r="26" fill="#A9CBB8" /><circle cx="198" cy="131" r="19" fill="#4C7C68" stroke="none" /><circle cx="198" cy="131" r="12" fill="#719A84" stroke="none" /><path d="M189 126a10 10 0 0 1 9-6" stroke="#D7EADC" stroke-width="3" /><circle cx="205" cy="138" r="3" fill="#CBDECC" stroke="none" />
        <rect x="127" y="106" width="25" height="10" rx="4" fill="#EDE6CC" stroke="none" /><g class="eyes" fill="#4D7C64" stroke="none"><circle cx="132" cy="131" r="2.5" /><circle cx="153" cy="131" r="2.5" /></g><path d="M138 140q4 4 8 0" /><path d="M150 164h53" stroke="#6F947A" stroke-width="4" />
      </g>
      <g class="printed-photo" stroke="#9BAF99" stroke-width="1.4"><rect x="159" y="169" width="39" height="34" rx="3" fill="#FFFDF5" /><path d="M165 174h27v19h-27Z" fill="#E2EBD7" stroke="none" /><path d="M178 180c-7-7-12 3 0 9 12-6 7-16 0-9Z" fill="#CBA792" stroke="none" /></g>
      <path v-if="greeted" class="camera-flash" d="m217 66 4 10 11 4-11 4-4 11-4-11-11-4 11-4Z" fill="#E4BE69" />
    </g>

    <g v-else-if="scene === 'recycle'" stroke="#70926E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <g class="sprout"><path d="M178 147V98" /><path d="M178 116c-36 2-51-21-42-37 27 1 43 14 42 37Z" fill="#AECB9E" /><path d="M178 101c-2-37 23-53 44-46 1 28-17 45-44 46Z" fill="#C6D9AB" /><path d="m178 101 28-28m-28 43-27-24" stroke="#84A77C" /><path class="new-leaf" d="M179 131c5-23 23-29 36-20-5 16-19 21-36 20Z" fill="#D2DDB2" /></g>
      <path d="m146 149 7 35a9 9 0 0 0 9 7h32a9 9 0 0 0 9-7l8-35" fill="#F4E4C1" stroke="#AA9C75" /><rect x="141" y="140" width="75" height="14" rx="5" fill="#FCEDCD" stroke="#AA9C75" />
      <g class="eyes" fill="#847D5A" stroke="none"><circle cx="167" cy="169" r="2.5" /><circle cx="189" cy="169" r="2.5" /></g><path d="M174 177q4 4 8 0" stroke="#847D5A" />
      <g class="watering-can"><path d="m237 108 26-8 10 27-26 9Z" fill="#C2D8CC" /><path d="m241 120-17-6-7-12 8-3 8 10 7 2m25-7c16-10 22 12 5 14" /><path d="m215 111-3 7m13-2-2 7m-17-16-3 6" class="water-drops" stroke="#91B9AF" /></g>
      <g class="butterfly" fill="#DDCE9B" stroke="#C0AE7D" stroke-width="1.2"><path d="M106 99c-24-23-27 10 0 6-12 20 15 20 2-2 21 9 22-15 0-4Z" /><path d="m107 99 2 8" /></g>
    </g>

    <!-- The paper companion has a different little story in each workspace. -->
    <g v-else>
      <path v-if="scene === 'outgoing'" class="flight-trail" d="M84 140c-45-47 7-111 52-77s-23 59-29 21 82-55 148-12" stroke="#B5CDBD" stroke-width="1.5" stroke-dasharray="4 6" stroke-linecap="round" />
      <g v-if="scene === 'files' || scene === 'incoming'" stroke="#8EAF98" stroke-width="2" stroke-linejoin="round"><path d="M108 173v-63a9 9 0 0 1 9-9h32l12 12h77a9 9 0 0 1 9 9v51" fill="#D8E8D8" /></g>
      <g v-if="scene === 'documents'" stroke="#A5BCA2" stroke-width="1.6" stroke-linejoin="round"><path d="m129 84 60-13 19 91-60 13Z" fill="#DEEAD8" /><path d="m151 77 64 8-11 88-64-8Z" fill="#F2E8C9" /><path d="M119 183h111m-103 5h94" stroke="#CBDBCE" stroke-width="3" /></g>
      <g v-if="scene === 'error'" class="little-cloud" stroke="#A4B9B0" stroke-width="1.8" stroke-linecap="round"><path d="M112 67H76a13 13 0 1 1 3-26 19 19 0 0 1 37 4 11 11 0 0 1-4 22Z" fill="#FDFCF7" /><path d="m84 78-2 6m19-6-2 6" /></g>
      <g class="little-page" stroke="#58836B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path v-if="!['files', 'incoming'].includes(scene)" class="paper-feet" d="m164 163-5 20h-8m45-20 5 20h8" />
        <path d="M149 60h45l23 24v72a10 10 0 0 1-10 10h-58a10 10 0 0 1-10-10V70a10 10 0 0 1 10-10Z" fill="#FFFDF4" /><path d="M194 61v16a7 7 0 0 0 7 7h15" fill="#E0ECD8" />
        <path d="M151 80h24m-24 8h15" stroke="#BFD1B7" />
        <g class="eyes" fill="#49765B" stroke="none"><ellipse cx="163" cy="114" rx="2.8" ry="3.8" /><ellipse cx="194" cy="114" rx="2.8" ry="3.8" /></g>
        <path v-if="scene === 'error' || scene === 'missing'" d="M175 127h7" /><path v-else d="M172 125q6 6 12 0" />
        <g fill="#EBCAB0" stroke="none"><ellipse cx="155" cy="125" rx="6" ry="3" /><ellipse cx="202" cy="125" rx="6" ry="3" /></g>
        <path class="paper-hand" d="M217 134q18-3 17-21" /><path d="M139 135q-12 1-15-9" />
        <path v-if="scene === 'documents'" class="writing-line" d="M153 145h39m-39 8h28" stroke="#A9C29D" />
        <path v-if="greeted && ['documents', 'files', 'incoming'].includes(scene)" class="paper-heart" d="M178 141c-9-9-17 4 0 13 17-9 9-22 0-13Z" fill="#D6A387" stroke="none" />
      </g>
      <g v-if="scene === 'files'" stroke="#729B7D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m100 140 13 43a8 8 0 0 0 8 6h115a8 8 0 0 0 8-6l13-43H100Z" fill="#CDE2CD" /><path d="M161 164h35" stroke-width="3" /><path d="M101 141h155" stroke="#99B79A" /><g class="folder-spark"><path d="m98 111 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#EAD799" stroke="none" /></g></g>
      <g v-if="scene === 'incoming'" stroke="#789F83" stroke-width="2" stroke-linejoin="round"><rect x="102" y="141" width="150" height="48" rx="8" fill="#E1EBCD" /><path d="m104 143 66 33a15 15 0 0 0 14 0l66-33" fill="#F4F6E5" /><path d="m104 186 49-28m97 28-49-28" /><circle cx="177" cy="169" r="8" fill="#E6D299" stroke="none" /><path d="m173 169 3 3 5-6" stroke="#A18B55" stroke-width="1.6" /></g>
      <g v-if="scene === 'outgoing'" class="little-plane"><g transform="translate(236 73)" stroke="#749882" stroke-width="1.8" stroke-linejoin="round"><path d="m-27-2 58-23-17 46L-2 2l-25-4Z" fill="#D6E5C4" /><path d="M-2 2 31-25 5 9l-1 12 10-8" /></g></g>
      <g v-if="scene === 'search' || scene === 'missing'" class="magnifier" stroke="#749682" stroke-width="2.5" stroke-linecap="round"><circle cx="226" cy="139" r="26" fill="#F6FBF3" fill-opacity=".8" /><circle cx="226" cy="139" r="19" stroke="#CADFCC" stroke-width="1.5" /><path d="m245 158 20 21" stroke-width="9" /><path d="m215 130 7-4" stroke="white" stroke-width="3" /><path class="found-star" d="m226 130 3 6 6 3-6 2-3 6-2-6-6-2 6-3Z" fill="#D6B267" stroke="none" /></g>
      <g v-if="scene === 'documents'" class="pencil"><g transform="rotate(22 253 135)" stroke="#9A9A75" stroke-width="1.6" stroke-linejoin="round"><path d="M249 108h10v51l-5 11-5-11Z" fill="#F1D99F" /><path d="M249 108v-6a5 5 0 0 1 10 0v6" fill="#D7A991" /><path d="M249 113h10m-5 3v40m-5 3h10m-7 7h4" /></g></g>
      <g v-if="scene === 'transfer'" class="tea-cup" stroke="#A79C74" stroke-width="1.8" stroke-linecap="round"><path d="M233 147h28v30a7 7 0 0 1-7 7h-14a7 7 0 0 1-7-7Z" fill="#F7E8BB" /><path d="M261 153h5a9 9 0 0 1 0 18h-5m-34 14h40" /><g class="tea-steam" stroke="#B6B69E"><path d="M241 137c-7-7 6-9 0-17m12 17c-7-7 6-9 0-17" /></g></g>
    </g>

    <g v-if="greeted" class="celebration" stroke-linecap="round" stroke-width="2.5">
      <path class="confetti confetti--one" d="m84 103 5 5m-7 4 3-1" stroke="#C3A360" />
      <path class="confetti confetti--two" d="m272 80 6-4m0 13 5 1" stroke="#9CABCB" />
      <path class="confetti confetti--three" d="m252 179 5 5m7-8-2 5" stroke="#89AF90" />
      <path class="celebration-heart" d="M118 47c-10-10-20 4 0 15 20-11 10-25 0-15Z" fill="#D8AC93" />
    </g>
  </svg>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

defineProps({ scene: { type: String, default: 'files' }, greeted: Boolean })
const stage = ref(null), hidden = ref(false), inView = ref(true)
let observer
function syncVisibility() { hidden.value = document.hidden }
onMounted(() => {
  syncVisibility()
  document.addEventListener('visibilitychange', syncVisibility)
  observer = new IntersectionObserver(([entry]) => { inView.value = entry.isIntersecting })
  observer.observe(stage.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  document.removeEventListener('visibilitychange', syncVisibility)
})
</script>

<style scoped>
.state-art { display: block; width: 100%; height: auto; overflow: visible; }
.sky-drift { animation: sky-drift 7s ease-in-out infinite; }
.ambient-stars { animation: stars-breathe 4s ease-in-out infinite; }
.eyes { transform-box: fill-box; transform-origin: center; animation: blink 5.8s infinite; }
.audio-dancer { transform-origin: 181px 183px; animation: audio-groove 2.4s ease-in-out infinite; }
.foot { transform-box: fill-box; transform-origin: top; animation: foot-tap 1.2s ease-in-out infinite; }
.foot--right { animation-delay: -.6s; }
.hand-left { transform-origin: 128px 135px; animation: hand-groove 2.4s ease-in-out infinite; }
.hand-right { transform-origin: 232px 135px; animation: hand-groove 2.4s -.6s ease-in-out infinite reverse; }
.sound-bar { transform-box: fill-box; transform-origin: bottom; animation: equalize .85s var(--delay) ease-in-out infinite alternate; }
.record { transform-origin: 89px 153px; animation: spin 9s linear infinite; }
.music-note { animation: note-float 3.6s ease-in-out infinite; }
.note-two { animation-delay: -1.8s; }.note-three { animation-delay: -.9s; }
.projector { transform-origin: 173px 181px; animation: projector-chug 2s ease-in-out infinite; }
.reel--one { transform-origin: 147px 87px; animation: spin 8s linear infinite; }
.reel--two { transform-origin: 203px 81px; animation: spin 10s linear infinite reverse; }
.projector-beam { animation: beam-glow 3s ease-in-out infinite; }
.screen-play { transform-origin: 296px 130px; animation: play-pulse 3s ease-in-out infinite; }
.clapper-lid { transform-origin: 62px 149px; animation: clapper-peek 6s ease-in-out infinite; }
.camera { transform-origin: 178px 172px; animation: camera-bob 5s ease-in-out infinite; }
.photo--left { animation: photo-drift 5s ease-in-out infinite; }.photo--right { animation: photo-drift 6s -2s ease-in-out infinite reverse; }
.printed-photo { animation: photo-print 6s ease-in-out infinite; }
.camera-flash { transform-origin: 217px 80px; animation: flash .8s ease-out both; }
.little-page { transform-origin: 178px 166px; animation: page-peek 5s ease-in-out infinite; }
.paper-hand { transform-origin: 217px 134px; animation: hand-groove 4s ease-in-out infinite; }
.state-art--files .little-page, .state-art--incoming .little-page { animation: folder-peek 5.5s ease-in-out infinite; }
.writing-line { stroke-dasharray: 40; animation: write-line 4s ease-in-out infinite; }
.pencil { transform-origin: 254px 165px; animation: pencil-write 4s ease-in-out infinite; }
.folder-spark { animation: stars-breathe 3s ease-in-out infinite; }
.little-plane { transform-origin: 236px 73px; animation: plane-cruise 5s ease-in-out infinite; }
.flight-trail { animation: trail-move 12s linear infinite; }
.magnifier { transform-origin: 220px 149px; animation: search-sweep 5s ease-in-out infinite; }
.found-star { opacity: 0; }
.tea-steam { animation: steam-rise 3s ease-in-out infinite; }
.sprout { transform-origin: 178px 146px; animation: sprout-sway 4s ease-in-out infinite; }
.butterfly { transform-origin: 107px 103px; animation: butterfly-float 5s ease-in-out infinite; }
.watering-can { transform-origin: 252px 120px; animation: can-hover 5s ease-in-out infinite; }
.water-drops { opacity: 0; }.new-leaf { transform-origin: 179px 131px; animation: leaf-breathe 4s ease-in-out infinite; }
.state-art--error .little-page { animation: none; }

.is-greeted .audio-dancer { animation: audio-dance .6s ease-in-out 4; }
.is-greeted .sound-bar { animation-duration: .3s; }.is-greeted .music-note { animation-duration: 1.2s; }
.is-greeted .hand-left, .is-greeted .hand-right { animation-duration: .4s; }
.is-greeted .projector { animation: projector-hop .8s ease-in-out 3; }
.is-greeted .clapper-lid { animation: clapper-snap .8s ease-in-out 3; }
.is-greeted .reel { animation-duration: 2s; }
.is-greeted .camera { animation: camera-click .8s ease-in-out; }
.is-greeted .printed-photo { animation: photo-deliver 2.4s ease-out both; }
.is-greeted .little-page { animation: paper-hello .8s ease-in-out 3; }
.is-greeted .paper-hand { animation: hand-wave .4s ease-in-out 6; }
.is-greeted .little-plane { animation: plane-loop 2.4s ease-in-out both; }
.is-greeted .magnifier { animation: search-find 2.4s ease-in-out both; }
.is-greeted .found-star { opacity: 1; animation: found-star 2.4s ease-out both; transform-origin: 226px 139px; }
.is-greeted .watering-can { animation: can-water 2.4s ease-in-out both; }
.is-greeted .water-drops { animation: water-fall .6s .35s linear 3; }
.is-greeted .sprout { animation: sprout-grow 2.4s ease-in-out both; }
.is-greeted .tea-cup { transform-origin: 247px 184px; animation: cup-cheers 1.2s ease-in-out 2; }
.confetti { transform-box: fill-box; transform-origin: center; animation: confetti-pop 2.4s ease-out both; }
.confetti--two { animation-delay: .12s; }.confetti--three { animation-delay: .24s; }
.celebration-heart { transform-origin: 118px 52px; animation: heart-rise 2.4s ease-out both; }
.paper-heart { animation: heart-pop 2.4s ease-in-out both; transform-origin: 178px 148px; }
.is-paused * { animation-play-state: paused !important; }

@keyframes sky-drift { 50% { transform: translate(3px,-4px); } }
@keyframes stars-breathe { 0%,100% { opacity: .45; } 50% { opacity: 1; } }
@keyframes blink { 0%,42%,46%,100% { transform: scaleY(1); } 44% { transform: scaleY(.1); } }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes audio-groove { 0%,100% { transform: rotate(-3deg); } 50% { transform: translateY(-4px) rotate(3deg); } }
@keyframes audio-dance { 0%,100% { transform: rotate(-8deg); } 35% { transform: translateY(-13px) rotate(0); } 70% { transform: rotate(8deg); } }
@keyframes foot-tap { 50% { transform: rotate(-15deg); } }
@keyframes hand-groove { 50% { transform: rotate(-15deg); } }
@keyframes equalize { from { transform: scaleY(.35); } to { transform: scaleY(1); } }
@keyframes note-float { 0%,100% { transform: translateY(3px) rotate(-3deg); opacity: .6; } 50% { transform: translateY(-9px) rotate(3deg); opacity: 1; } }
@keyframes projector-chug { 0%,100% { transform: rotate(-1deg); } 50% { transform: translateY(-2px) rotate(1deg); } }
@keyframes projector-hop { 50% { transform: translateY(-8px) rotate(-4deg); } }
@keyframes beam-glow { 0%,100% { opacity: .45; } 50% { opacity: .85; } }
@keyframes play-pulse { 50% { transform: scale(1.1); } }
@keyframes clapper-peek { 0%,60%,100% { transform: rotate(0); } 75%,85% { transform: rotate(-18deg); } }
@keyframes clapper-snap { 0%,100% { transform: rotate(0); } 35% { transform: rotate(-28deg); } 65% { transform: rotate(0); } }
@keyframes camera-bob { 50% { transform: translateY(-3px) rotate(2deg); } }
@keyframes photo-drift { 50% { transform: translate(2px,-7px); } }
@keyframes photo-print { 0%,20%,100% { transform: translateY(-10px); opacity: .55; } 45%,80% { transform: translateY(0); opacity: 1; } }
@keyframes photo-deliver { 0% { transform: translateY(-17px); opacity: 0; } 40%,75% { transform: translateY(4px); opacity: 1; } 100% { transform: translateY(0); opacity: 1; } }
@keyframes camera-click { 30% { transform: translateY(2px) rotate(-3deg) scale(.97); } 60% { transform: translateY(-4px) rotate(2deg); } }
@keyframes flash { 0%,100% { opacity: 0; transform: scale(.5); } 35% { opacity: 1; transform: scale(1.2); } }
@keyframes page-peek { 0%,100% { transform: rotate(-3deg); } 50% { transform: translateY(-6px) rotate(2deg); } }
@keyframes folder-peek { 0%,15%,100% { transform: translateY(8px) rotate(-3deg); } 45%,65% { transform: translateY(-8px) rotate(3deg); } }
@keyframes write-line { 0%,15%,100% { stroke-dashoffset: 40; } 65%,85% { stroke-dashoffset: 0; } }
@keyframes pencil-write { 0%,100% { transform: rotate(-4deg); } 35% { transform: translate(-3px,-6px) rotate(5deg); } 65% { transform: translate(2px,-3px) rotate(-4deg); } }
@keyframes plane-cruise { 0%,100% { transform: translate(-4px,4px) rotate(-6deg); } 50% { transform: translate(7px,-8px) rotate(4deg); } }
@keyframes trail-move { to { stroke-dashoffset: -100; } }
@keyframes plane-loop { 0% { transform: translate(0,0) rotate(0); } 25% { transform: translate(24px,-25px) rotate(-20deg); } 50% { transform: translate(-95px,-30px) rotate(-165deg); } 75% { transform: translate(-110px,45px) rotate(-290deg); } 100% { transform: translate(0,0) rotate(-360deg); } }
@keyframes search-sweep { 0%,100% { transform: translate(-6px,1px) rotate(-8deg); } 50% { transform: translate(5px,-5px) rotate(8deg); } }
@keyframes search-find { 30% { transform: translate(-14px,-6px) rotate(-12deg); } 65%,100% { transform: translate(0,0) rotate(0); } }
@keyframes found-star { 0%,30% { opacity: 0; transform: scale(.4); } 60%,100% { opacity: 1; transform: scale(1); } }
@keyframes steam-rise { 0%,100% { opacity: .25; transform: translateY(2px); } 50% { opacity: .8; transform: translateY(-5px); } }
@keyframes sprout-sway { 0%,100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg); } }
@keyframes butterfly-float { 0%,100% { transform: translate(0,0) rotate(-8deg); } 50% { transform: translate(-9px,-17px) rotate(10deg); } }
@keyframes can-hover { 50% { transform: translateY(-5px) rotate(-5deg); } }
@keyframes leaf-breathe { 50% { transform: rotate(-8deg); } }
@keyframes can-water { 20%,70% { transform: translate(-5px,-10px) rotate(-30deg); } }
@keyframes water-fall { 0% { opacity: 0; transform: translateY(-5px); } 25% { opacity: 1; } 100% { opacity: 0; transform: translate(-5px,20px); } }
@keyframes sprout-grow { 0%,100% { transform: scale(1); } 65% { transform: scale(1.1) rotate(5deg); } }
@keyframes cup-cheers { 50% { transform: translate(-6px,-12px) rotate(-14deg); } }
@keyframes paper-hello { 0%,100% { transform: rotate(-2deg); } 35% { transform: translateY(-15px) rotate(-8deg); } 70% { transform: rotate(5deg); } }
@keyframes hand-wave { 50% { transform: rotate(-25deg); } }
@keyframes confetti-pop { 0% { opacity: 0; transform: scale(.4); } 20%,65% { opacity: 1; } 100% { opacity: 0; transform: scale(1.3) translateY(-12px); } }
@keyframes heart-rise { 0% { opacity: 0; transform: translateY(12px) scale(.5); } 25%,65% { opacity: 1; } 100% { opacity: 0; transform: translateY(-13px) scale(1); } }
@keyframes heart-pop { 0%,100% { opacity: 0; transform: scale(.7); } 30%,80% { opacity: 1; transform: scale(1); } }
@media (prefers-reduced-motion: reduce) { .state-art * { animation: none !important; transition: none !important; }.is-greeted .water-drops, .is-greeted .found-star { opacity: 1; } }
</style>
