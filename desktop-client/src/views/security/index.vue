<template>
  <section>
    <header class="page-heading"><h1>{{ workspacePageTitle('Security') }}</h1></header>
    <div class="security-grid">
      <AppointmentHistory v-if="user.userRole === 'user'" ref="requests" @refresh="loadAppointments">
        <FriendlyState v-if="jobError" compact variant="error" :description="jobError" action-label="重新加载" @action="loadAppointments" />
        <AppointmentBadges v-else-if="current" :current="current" />
        <FriendlyState v-else compact variant="loading" />
      </AppointmentHistory>
      <section v-if="desktop && user.userRole === 'user'" class="content-panel">
        <div class="panel-heading"><div><h2>方案一任职私钥</h2><p aria-live="polite">{{ keyStatus }}</p></div>
          <el-button :loading="syncing" @click="syncKey">同步任职私钥</el-button>
        </div>
      </section>
      <section class="content-panel">
        <div class="panel-heading"><h2>我的身份属性</h2><span class="collection-count">{{ user.attributes.length }} 项</span></div>
        <div class="identity-tree-panel"><identity-tree :attributes="user.attributes" :name="user.displayName" /></div>
      </section>
    </div>
  </section>
</template>
<script setup>
import { workspacePageTitle } from '@/utils/workspace'
import AppointmentHistory from '@/components/appointments/AppointmentHistory.vue'
import AppointmentBadges from '@/components/appointments/AppointmentBadges.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import IdentityTree from '@/components/identity-tree/index.vue'
import { useUserStore } from '@/stores/user'
import { computed, onMounted, ref } from 'vue'
import { appointmentRequest } from '@/api/privacy/appointments'
import { syncSchemeOneKey } from '@/api/privacy/keys'
const user = useUserStore()
const desktop = Boolean(window.CPABEAPI?.storeSchemeOneKey)
const requests = ref(null)
const current = ref(null), jobError = ref('')
const syncedNo = ref(null), syncing = ref(false), syncError = ref('')
const keyStatus = computed(() => {
  if (syncError.value || !current.value) return syncError.value
  const { keyNo, status, ready } = current.value
  const state = { NONE: '尚未登记任职', REVOKED: '当前任职已停用', EXPIRED: '私钥已到期，请联系院端管理员核对任职' }
  if (status !== 'VALID') return state[status]
  if (ready && keyNo === syncedNo.value) return '当前版本 K' + keyNo + ' 已同步'
  return ready ? '当前版本 K' + keyNo + ' 待同步' : '待签发'
})

async function loadAppointments() {
  try {
    const { version, appointments } = await appointmentRequest({ op: 'CONTEXT' })
    current.value = { ...version, appointments }
    jobError.value = ''
  } catch (e) { jobError.value = e.message || '任职加载失败' }
}

async function syncKey() {
  syncing.value = true
  syncError.value = ''
  try {
    const { keyNo, status, file, appointments } = await syncSchemeOneKey()
    if (!file) {
      await loadAppointments()
      return
    }
    current.value = { keyNo, status, ready: true, appointments }
    jobError.value = ''
    syncedNo.value = keyNo
    requests.value?.refreshIssuance()
  } catch (e) {
    syncError.value = e.message || '同步失败，请重试'
    await loadAppointments()
  }
  finally { syncing.value = false }
}
onMounted(() => {
  if (user.userRole === 'user') return desktop ? syncKey() : loadAppointments()
})
</script>

<style scoped>
.security-grid { grid-template-columns: minmax(0, 1fr); gap: 18px; }
.panel-heading h2 { font-size: 15px; font-weight: 600; }
.identity-tree-panel { padding: 0 22px 18px; }
@media (max-width: 680px) {
  .identity-tree-panel { padding-inline: 12px; }
}
</style>
