<template>
  <CollectionToolbar><template #tools>
    <el-input v-model="query" clearable placeholder="搜索病历编号" :prefix-icon="Search" @keyup.enter="load(false)" @clear="load(false)"/>
    <el-button :icon="Refresh" circle aria-label="刷新发起共享" @click="load(false)" :loading="loading"/>
  </template></CollectionToolbar>
  <FriendlyState v-if="error" variant="error" :description="error" action-label="重新加载" @action="load(false)"/>
  <FriendlyState v-else-if="!rows.length && loading" variant="loading"/>
  <FriendlyState v-else-if="!rows.length && lastQuery" variant="search" title="没有找到匹配的病历编号" action-label="清空搜索" @action="query=''; load(false)"/>
  <FriendlyState v-else-if="!rows.length" variant="outgoing" action-label="去选择资料" @action="$router.push({name:'Files'})"/>
  <el-table v-else :data="rows" v-loading="loading">
    <el-table-column label="病历编号" prop="shareCode" min-width="240"/>
    <el-table-column label="版本" width="70"><template #default="{row}">v{{ row.versionNo }}</template></el-table-column>
    <el-table-column label="共享时间" min-width="160"><template #default="{row}">{{ formatDateTime(row.publishedAt || row.createdAt) }}<br><small>{{ formatDateTime(row.expiresAt, '永久有效') }}</small></template></el-table-column>
    <el-table-column label="状态" min-width="95"><template #default="{row}">{{ state(row) }}</template></el-table-column>
    <el-table-column label="操作" min-width="240"><template #default="{row}">
      <el-button v-if="row.status==='PUBLISHED'" link type="primary" @click="selected=row">查看编号</el-button>
      <el-button link type="primary" @click="policy(row)">查看策略</el-button>
      <el-button v-if="['PENDING','PUBLISHED','REVOKED'].includes(row.status)" link type="danger" @click="change(row,'REVOKE')">{{ row.status==='REVOKED' ? '同步撤销' : '撤销共享' }}</el-button>
      <el-button v-if="row.available" link type="danger" @click="change(row,'INVALIDATE')">作废报告版本</el-button>
    </template></el-table-column>
  </el-table>
  <el-button v-if="more && !error" link @click="load(true)" :loading="loading">加载更多</el-button>
  <el-dialog :model-value="!!selected" title="病历编号" width="min(540px, 94vw)" @update:model-value="selected=null">
    <p class="code">{{ selected?.shareCode }}</p><template #footer><el-button @click="copy(selected.shareCode)">复制编号</el-button><el-button type="primary" @click="copy(shareLink(selected.shareCode))">复制链接</el-button></template>
  </el-dialog>
  <el-dialog v-model="showTree" title="查看访问策略" width="min(820px, 94vw)" center><AccessTree v-if="showTree && tree" :tree-data="tree" :visible="showTree"/></el-dialog>
</template>
<script setup>
import { formatDateTime } from '@/utils/workspace'
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import CollectionToolbar from '@/components/collection-toolbar/index.vue'
import AccessTree from '@/components/access-tree/index.vue'
import { grantRequest } from '@/api/privacy/grants'
import { recordRequest, message, shareLink } from '@/api/privacy/referral'

const query=ref(''), rows=ref([]), more=ref(false), loading=ref(false), error=ref(''), selected=ref(null), tree=ref(null), showTree=ref(false)
const lastQuery=ref('')
let requestNo = 0
const state = r => r.status === 'PUBLISHED' ? (r.opened === undefined ? '已发布' : r.opened ? '已调阅' : '待调阅') : ({PENDING:'上传中',REVOKED:'已撤销',EXPIRED:'已到期',INVALID:'报告已作废'}[r.status])
async function load(append=false) {
    if (append && loading.value) return
    const current = ++requestNo
    loading.value=true; error.value=''
    try {
        if (!append) lastQuery.value=query.value.trim()
        const page=await grantRequest({op:'MINE',query:lastQuery.value,pageSize:30,beforeId:append?rows.value.at(-1)?.id:null})
        if (current !== requestNo) return
        rows.value=append ? rows.value.concat(page) : page
        more.value=page.length===30
    } catch (e) {
        if (current === requestNo) error.value = message(e)
    } finally {
        if (current === requestNo) loading.value = false
    }
}
async function copy(value){try{await navigator.clipboard.writeText(value); ElMessage.success('已复制')}catch{ElMessage.error('复制失败，请手动复制')}}
function node(n){
    return n.op ? {name:n.op,detail:n.op==='AND'?'同时满足':'满足任一项',children:n.children.map(node)}
        : {name:n.name+' · '+n.value,detail:n.value}
}
async function policy(row){
    try {tree.value=node((await grantRequest({op:'MINE',shareCode:row.shareCode})).policyTree); showTree.value=true}
    catch(e){ElMessage.error(message(e))}
}
async function change(row,op){
    try {
        const revoke=op==='REVOKE'
        await ElMessageBox.confirm(revoke?'撤销后，此病历编号将停止调阅。':'作废后，此报告版本的所有共享码都将停止调阅。',revoke?'撤销共享':'作废报告版本',{confirmButtonText:'确认',cancelButtonText:'取消'})
        if(revoke){
            const result=await grantRequest({op,shareCode:row.shareCode})
            ElMessage[result.mirrorSynced?'success':'warning'](result.mirrorSynced?'共享已撤销':'院端已撤销，可稍后同步云端')
        } else {await recordRequest({op,recordId:row.recordId}); ElMessage.success('报告版本已作废')}
        await load(false)
    }catch(e){if(e!=='cancel' && e!=='close') ElMessage.error(message(e))}
}
onMounted(()=>load(false))
</script>
<style scoped>.code{user-select:all;overflow-wrap:anywhere;color:#186449;font-weight:600}small{color:#64766d}</style>
