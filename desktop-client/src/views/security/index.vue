<template>
  <section>
    <header class="page-heading"><h1>访问控制</h1></header>
    <div class="security-grid">
      <AppointmentHistory v-if="user.userRole === 'user'" ref="requests" />
      <section v-if="desktop && user.userRole === 'user'" class="content-panel">
        <div class="panel-heading"><div><h2>方案一任职私钥</h2><p aria-live="polite">{{ keyStatus }}</p></div>
          <el-button :loading="syncing" @click="syncKey">同步任职私钥</el-button>
        </div>
        <ul v-if="key?.appointments?.length"><li v-for="job in key.appointments" :key="JSON.stringify(job)">{{ job.join(' · ') }}</li></ul>
      </section>
      <section class="content-panel">
        <div class="panel-heading"><h2>我的身份属性</h2><span class="subtle-badge">{{ user.attributes.length }} 项</span></div>
        <div class="identity-tree-panel"><identity-tree :attributes="user.attributes" :name="user.displayName" /></div>
      </section>
    </div>
  </section>
</template>
<script setup>
import AppointmentHistory from '@/components/appointments/AppointmentHistory.vue'
import IdentityTree from '@/components/identity-tree/index.vue'
import { useUserStore } from '@/stores/user'
import { onMounted, ref } from 'vue'
import { syncSchemeOneKey } from '@/api/privacy/keys'
const user = useUserStore()
const desktop = Boolean(window.CPABEAPI?.storeSchemeOneKey)
const requests = ref(null)
const key = ref(null), syncing = ref(false), keyStatus = ref('')
async function syncKey() {
  syncing.value = true
  try {
    key.value = await syncSchemeOneKey()
    const state = { NONE:'尚未登记任职', REVOKED:'当前任职已停用', EXPIRED:'私钥已到期，请联系院端管理员核对任职' }
    keyStatus.value = key.value.file ? '当前版本 K' + key.value.keyNo + ' 已同步' : state[key.value.status]
    if (key.value.file) requests.value?.refreshIssuance()
  } catch (e) { key.value = null; keyStatus.value = e.message || '同步失败，请重试' }
  finally { syncing.value = false }
}
onMounted(() => { if (desktop && user.userRole === 'user') syncKey() })
</script>

<style scoped>
.security-grid { grid-template-columns:minmax(0,1fr) }
.identity-tree-panel { padding:0 22px 18px }
</style>
