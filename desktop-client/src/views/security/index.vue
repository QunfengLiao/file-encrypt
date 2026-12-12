<template>
  <section>
    <PageHeading :title="workspacePageTitle('Security')" />
    <div class="security-grid">
      <AppointmentHistory v-if="user.userRole === 'user'" ref="requests" @refresh="loadAppointments">
        <FriendlyState v-if="jobError" compact variant="error" :description="jobError" action-label="重新加载" @action="loadAppointments" />
        <AppointmentBadges v-else-if="current" :current="current" />
        <FriendlyState v-else compact variant="loading" />
      </AppointmentHistory>
      <section v-if="desktop && user.userRole === 'user'" class="content-panel">
        <div class="panel-heading">
          <div class="key-state" aria-live="polite">
            <h2>方案一任职私钥</h2>
            <StatusBadge v-if="keyStatus" :type="keyStatus.type">{{ keyStatus.text }}</StatusBadge>
          </div>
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
import PageHeading from '@/components/page-heading/index.vue'
import StatusBadge from '@/components/status-badge/index.vue'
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
  if (syncError.value) return { type: 'danger', text: syncError.value }
  if (!current.value) return
  const { keyNo, status, ready } = current.value
  if (status === 'REVOKED') return { type: 'danger', text: '当前任职已停用' }
  if (status === 'EXPIRED') return { type: 'warning', text: '私钥已到期，请联系院端管理员核对任职' }
  if (status !== 'VALID') return { type: 'info', text: '尚未登记任职' }
  if (!ready) return { type: 'warning', text: '待签发' }
  return keyNo === syncedNo.value
    ? { type: 'success', text: '当前版本 K' + keyNo + ' 已同步' }
    : { type: 'info', text: '当前版本 K' + keyNo + ' 待同步' }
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
.key-state { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-width: 0; }
.key-state .status-badge { white-space: normal; overflow-wrap: anywhere; }
.security-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; }
.panel-heading h2 { font-size: 15px; font-weight: 600; }
.identity-tree-panel { padding: 0 22px 18px; }
@media (max-width: 680px) {
  .identity-tree-panel { padding-inline: 12px; }
}
</style>
