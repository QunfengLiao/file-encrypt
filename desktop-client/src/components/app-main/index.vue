<template>
  <main id="main-content" class="workspace-main">
    <PageHeading v-if="!customPage" :title="pageTitle">
      <SegmentedTabs v-if="['Records', 'Files'].includes(route.name)" v-model="libraryTab"
                     :options="libraryTypes" aria-label="资料库类型" />
    </PageHeading>
    <div :class="{ 'content-panel legacy-panel': !customPage }">
      <FileCategories v-if="['Files', 'Docs', 'Imgs', 'Videos', 'Musics'].includes(route.name)" />
      <SegmentedTabs v-if="shares" v-model="tab" :options="shareTypes" aria-label="共享类型" class="share-tabs" />
      <Transition name="page" mode="out-in">
        <div :key="shares ? route.name + tab : route.name">
          <SentReports v-if="route.name === 'Shares' && tab === 'report'" />
          <ReceivedReports v-else-if="route.name === 'SharesToMe' && tab === 'report'" />
          <router-view v-else />
        </div>
      </Transition>
    </div>
  </main>
</template>

<script setup>
import SegmentedTabs from '@/components/segmented-tabs/index.vue'
import PageHeading from '@/components/page-heading/index.vue'
import FileCategories from '@/components/file-categories/index.vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SentReports from '@/components/referral/SentReports.vue'
import ReceivedReports from '@/components/referral/ReceivedReports.vue'
import { workspacePageTitle } from '@/utils/workspace'
import { useUserStore } from '@/stores/user'
const route = useRoute()
const router = useRouter()
const user = useUserStore()
const libraryTypes = [{ value: 'Records', label: '归档病历' }, { value: 'Files', label: '普通文件' }]
const libraryTab = computed({ get: () => route.name, set: name => router.push({ name }) })
const shareTypes = [{ value: 'report', label: '转诊病历' }, { value: 'file', label: '文件共享' }]
const shares = computed(() => ['Shares','SharesToMe'].includes(route.name))
const tab = computed({ get: () => route.query.tab === 'file' ? 'file' : 'report',
  set: value => router.replace({ path:route.path, query:value==='file'?{tab:'file'}:{} }) })
const pageTitle = computed(() => workspacePageTitle(route.name, user.isHospitalAdmin))
const customPage = computed(() => ['Dashboard', 'AdminDashboard', 'Security', 'AdminHome'].includes(route.name))
</script>

<style scoped>
.page-heading { flex-wrap: wrap; row-gap: 8px; }
.share-tabs { align-self: flex-start; margin-top: 18px; }
.page-enter-active { transition: opacity .15s var(--ease-out); }
.page-leave-active { pointer-events: none; transition: opacity 60ms ease-out; }
.page-enter-from, .page-leave-to { opacity: 0; }
</style>
