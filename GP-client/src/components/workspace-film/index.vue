<template>
  <section class="workspace-film" aria-label="医联会诊影像与工作入口">
    <div class="film-player">
      <FilmPicture @timeupdate="currentTime = $event" />
      <div class="film-mobile-caption" aria-hidden="true">
        <i>MediLink</i>
        <h2>{{ scene.title.join('') }}</h2>
        <p>{{ scene.caption }}</p>
      </div>
      <p class="film-transcript"><span v-for="chapter in chapters" :key="chapter.start">{{ chapter.title.join('') }}{{ chapter.caption }}</span></p>
    </div>
    <div class="film-workspace-bar">
      <div class="film-welcome">
        <strong>{{ greeting }}，{{ user.displayName }}。</strong>
        <span>{{ user.hospital || '医疗协作空间' }} · {{ user.department || '协作成员' }}</span>
      </div>
      <button type="button" class="film-primary" @click="openUpload"><el-icon><Plus /></el-icon>添加会诊资料</button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import { useFileStore } from '@/stores/file'
import { useUserStore } from '@/stores/user'
import FilmPicture from './FilmPicture.vue'
import chapters from './chapters.json'

defineProps({ greeting: { type: String, required: true } })
const user = useUserStore()
const router = useRouter()
const files = useFileStore()
const currentTime = ref(0)
const scene = computed(() => chapters.findLast(chapter => currentTime.value >= chapter.start))
async function openUpload() {
  files.setSearchFlag(false)
  await router.push({ name: 'Files' })
  if (router.currentRoute.value.name === 'Files') files.uploadDialogVisible = true
}
</script>

<style scoped>
.workspace-film {
  container-type: inline-size;
  margin: 0 0 22px;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid #dce6df;
  background: #fff;
}
.film-player { position: relative; background: #101c19; color: #f5f6ef; }
.film-mobile-caption { display: none; }
.film-transcript { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.film-workspace-bar { display: flex; align-items: center; }
.film-workspace-bar { justify-content: space-between; flex-wrap: wrap; gap: 12px 24px; padding: 13px 4.4%; }
.film-welcome { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 13px; min-width: 0; overflow-wrap: anywhere; }
.film-welcome strong { color: #29483c; font-size: 14px; font-weight: 600; }
.film-welcome span { color: #56695f; font-size: 12px; }
.film-primary { display: inline-flex; align-items: center; gap: 7px; min-height: 36px; border: 0; border-radius: 7px; padding: 0 14px; color: #fff; background: #28694f; font: inherit; font-size: 13px; cursor: pointer; }
.film-primary:hover { background: #205840; }

@container (max-width: 760px) {
  .film-mobile-caption { display: block; padding: 16px 20px 20px; }
  .film-mobile-caption i { font: italic 15px Georgia, serif; color: #bfd1c4; }
  .film-mobile-caption h2 { margin: 9px 0 5px; color: #f4f2e6; font: 500 clamp(21px, 5.1cqw, 30px)/1.4 SimSun, 'Songti SC', serif; }
  .film-mobile-caption p { margin: 0; color: #d2ded6; font-size: 12px; line-height: 1.7; }
  .film-workspace-bar { padding: 12px 18px; }
}
</style>
