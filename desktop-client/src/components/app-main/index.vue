<template>
  <main id="main-content" class="workspace-main">
    <header v-if="!customPage" class="page-heading collection-heading"><div><h1>{{ pageTitle }}</h1></div></header>
    <div :class="{ 'content-panel legacy-panel': !customPage }">
      <el-radio-group v-if="shares" v-model="tab" aria-label="共享类型" class="share-tabs">
        <el-radio-button label="report">转诊病历</el-radio-button><el-radio-button label="file">文件共享</el-radio-button>
      </el-radio-group>
      <SentReports v-if="route.name==='Shares' && tab==='report'"/>
      <ReceivedReports v-else-if="route.name==='SharesToMe' && tab==='report'"/>
      <router-view v-else/>
    </div>
  </main>
</template>
<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SentReports from '@/components/referral/SentReports.vue'
import ReceivedReports from '@/components/referral/ReceivedReports.vue'
import { workspacePageTitle } from '@/utils/workspace'
import { useUserStore } from '@/stores/user'
const route = useRoute()
const router = useRouter()
const user = useUserStore()
const shares = computed(() => ['Shares','SharesToMe'].includes(route.name))
const tab = computed({ get: () => route.query.tab === 'file' ? 'file' : 'report',
  set: value => router.replace({ path:route.path, query:value==='file'?{tab:'file'}:{} }) })
const pageTitle = computed(() => workspacePageTitle(route.name, user.isHospitalAdmin))
const customPage = computed(() => ['Dashboard', 'Security', 'AdminHome'].includes(route.name))
</script>

<style scoped>
.share-tabs { margin-top: 16px; }
.collection-heading { margin-bottom: 20px; }
.collection-heading h1 { margin: 0; color: #213d35; font-size: clamp(25px, 2.4vw, 33px); line-height: 1.3; }
</style>
