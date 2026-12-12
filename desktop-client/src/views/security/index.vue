<template>
  <section>
    <header class="page-heading"><h1>{{ workspacePageTitle('Security') }}</h1></header>
    <div class="security-grid">
      <AppointmentHistory v-if="user.userRole === 'user'" ref="requests" />
      <section v-if="desktop && user.userRole === 'user'" class="content-panel">
        <div class="panel-heading"><div><h2>方案一任职私钥</h2><p aria-live="polite">{{ keyStatus }}</p></div>
          <el-button :loading="syncing" @click="syncKey">同步任职私钥</el-button>
        </div>
        <ul v-if="key?.appointments?.length" class="key-jobs">
          <li v-for="job in key.appointments" :key="JSON.stringify(job)"><el-icon aria-hidden="true"><OfficeBuilding /></el-icon>{{ job.join(' · ') }}</li>
        </ul>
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
import IdentityTree from '@/components/identity-tree/index.vue'
import { useUserStore } from '@/stores/user'
import { onMounted, ref } from 'vue'
import { OfficeBuilding } from '@element-plus/icons-vue'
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
.security-grid { grid-template-columns: minmax(0, 1fr); gap: 18px; }
.panel-heading h2 { font-size: 15px; font-weight: 600; }
.key-jobs { list-style: none; margin: 0 22px 16px; padding: 0; }
.key-jobs li { display: flex; align-items: center; gap: 9px; padding: 10px 0; border-top: 1px solid var(--line); color: var(--ink); }
.key-jobs .el-icon { color: var(--green); }
.identity-tree-panel { padding: 0 22px 18px; }
@media (max-width: 680px) {
  .identity-tree-panel { padding-inline: 12px; }
  .key-jobs { margin-inline: 16px; }
}
</style>
