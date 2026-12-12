<template>
  <CollectionToolbar><template #tools>
    <el-input v-model="query" aria-label="搜索病历编号" clearable placeholder="搜索病历编号" :prefix-icon="Search" @keyup.enter="load()" @clear="load()"/>
    <el-button :icon="Refresh" circle aria-label="刷新发起共享" @click="load()" :loading="loading"/>
  </template></CollectionToolbar>
  <FriendlyState v-if="error" variant="error" :description="error" action-label="重新加载" @action="load()"/>
  <FriendlyState v-else-if="!rows.length && loading" variant="loading"/>
  <FriendlyState v-else-if="!rows.length && lastQuery" variant="search" title="没有找到匹配的病历编号" action-label="清空搜索" @action="query=''; load()"/>
  <FriendlyState v-else-if="!rows.length" variant="outgoing" action-label="去选择资料" @action="$router.push({name:'Files'})"/>
  <CollectionTable v-else :data="rows" :loading="loading" :page="page" :has-next="hasNext" label="发起的病历共享分页" @update:page="goTo">
    <el-table-column label="病历编号" prop="shareCode" min-width="240"/>
    <el-table-column label="版本" width="70"><template #default="{row}">v{{ row.versionNo }}</template></el-table-column>
    <el-table-column label="共享时间" min-width="160"><template #default="{row}">{{ formatDateTime(row.publishedAt || row.createdAt) }}<br><small>{{ formatDateTime(row.expiresAt, '永久有效') }}</small></template></el-table-column>
    <el-table-column label="状态" min-width="116">
      <template #default="{ row }">
        <StatusBadge :type="row.status === 'PUBLISHED' && row.opened === false ? 'primary' : statusTone[row.status]">{{ state(row) }}</StatusBadge>
      </template></el-table-column>
    <el-table-column label="操作" min-width="320"><template #default="{row}">
      <el-button v-if="row.status==='PUBLISHED'" link type="primary" @click="selected=row">查看编号</el-button>
      <el-button link type="primary" @click="policy(row)">查看策略</el-button>
      <el-button v-if="['PENDING','PUBLISHED','REVOKED'].includes(row.status)" link type="danger" @click="change(row,'REVOKE')">{{ row.status==='REVOKED' ? '同步撤销' : '撤销共享' }}</el-button>
      <el-button v-if="row.available" link type="danger" @click="change(row,'INVALIDATE')">作废报告版本</el-button>
    </template></el-table-column>
  </CollectionTable>
  <el-dialog :model-value="!!selected" title="病历编号" width="min(540px, 94vw)" @update:model-value="selected=null">
    <p class="code">{{ selected?.shareCode }}</p><template #footer><el-button @click="copy(selected.shareCode)">复制编号</el-button><el-button type="primary" @click="copy(shareLink(selected.shareCode))">复制链接</el-button></template>
  </el-dialog>
  <el-dialog v-model="showTree" title="查看访问策略" width="min(820px, 94vw)" append-to-body center>
    <DialogLoad v-if="treeLoading || loadError" :error="loadError" @retry="retry" />
    <AccessTree v-else-if="showTree && tree" :tree-data="tree" :visible="showTree" />
  </el-dialog>
</template>
<script setup>
import { RefreshCw as Refresh, Search } from '@lucide/vue'
import { formatDateTime } from '@/utils/workspace'
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import StatusBadge from '@/components/status-badge/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import CollectionTable from '@/components/collection-table/index.vue'
import { useReportPages } from './useReportPages'
import DialogLoad from '@/components/dialog-load/index.vue'
import { useDialogLoad } from '@/components/dialog-load/useDialogLoad'
import AccessTree from '@/components/access-tree/index.vue'
import { grantRequest } from '@/api/privacy/grants'
import { recordRequest, message, shareLink } from '@/api/privacy/referral'

const selected = ref(null)
const { query, lastQuery, rows, page, hasNext, loading, error, load, goTo } = useReportPages(
    params => grantRequest({ op: 'MINE', ...params }),
    row => ({ beforeId: row.id })
)
const statusTone = { PUBLISHED: 'success', PENDING: 'warning', INVALID: 'danger' }
const state = r => r.status === 'PUBLISHED' ? (r.opened === undefined ? '已发布' : r.opened ? '已调阅' : '待调阅') : ({PENDING:'上传中',REVOKED:'已撤销',EXPIRED:'已到期',INVALID:'报告已作废'}[r.status])
async function copy(value){try{await navigator.clipboard.writeText(value); ElMessage.success('已复制')}catch{ElMessage.error('复制失败，请手动复制')}}
function node(n){
    return n.op ? {name:n.op,detail:n.op==='AND'?'同时满足':'满足任一项',children:n.children.map(node)}
        : {name:n.name+' · '+n.value,detail:n.value}
}
const { visible: showTree, data: tree, loading: treeLoading, loadError, open: policy, retry } =
    useDialogLoad(async row => node((await grantRequest({ op: 'MINE', shareCode: row.shareCode })).policyTree))
async function change(row,op){
    try {
        const revoke=op==='REVOKE'
        await ElMessageBox.confirm(revoke?'撤销后，此病历编号将停止调阅。':'作废后，此报告版本的所有共享码都将停止调阅。',revoke?'撤销共享':'作废报告版本',{confirmButtonText:'确认',cancelButtonText:'取消'})
        if(revoke){
            const result=await grantRequest({op,shareCode:row.shareCode})
            ElMessage[result.mirrorSynced?'success':'warning'](result.mirrorSynced?'共享已撤销':'院端已撤销，可稍后同步云端')
        } else {await recordRequest({op,recordId:row.recordId}); ElMessage.success('报告版本已作废')}
        await goTo(page.value)
    }catch(e){if(e!=='cancel' && e!=='close') ElMessage.error(message(e))}
}
onMounted(load)
</script>
<style scoped>
.code {
  user-select: all;
  overflow-wrap: anywhere;
  color: var(--green-strong);
  background: var(--hover);
  border-radius: var(--radius-control);
  padding: 16px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
small { color: var(--muted); }
</style>
