<template>
  <section><div class="page-heading"><div><span class="eyebrow">PRIVACY & ACCESS</span><h1>访问控制<span class="heading-dot">.</span></h1><p>让身份、策略与资料访问建立清晰的对应关系。</p></div><span class="page-label"><el-icon><Lock /></el-icon>按属性授权</span></div>
    <div class="security-intro content-panel"><span class="security-large-icon"><el-icon><Key /></el-icon></span><div><h2>访问资格，来自你的身份属性</h2><p>共享发起方设置访问策略，接收方的属性满足策略后，才能在桌面客户端解密获取资料。</p></div></div>
    <div class="security-grid"><section v-if="desktop && user.userRole === 'user'" class="content-panel">
      <div class="panel-heading"><div><h2>方案一任职私钥</h2><p aria-live="polite">{{ keyStatus }}</p></div>
        <el-button :loading="syncing" @click="syncKey">同步任职私钥</el-button></div>
      <ul v-if="key?.appointments?.length"><li v-for="job in key.appointments" :key="JSON.stringify(job)">{{ job.join(' · ') }}</li></ul>
    </section><section class="content-panel"><div class="panel-heading"><div><h2>我的身份属性</h2><p>由管理员分配，作为策略匹配的依据</p></div><span class="subtle-badge">{{ user.attributes.length }} 项</span></div><div class="identity-tree-panel"><identity-tree :attributes="user.attributes" :name="user.displayName"/></div><div class="panel-footer"><el-icon><InfoFilled /></el-icon>旧版文件共享的属性密钥在登录时更新。</div></section>
      <section class="content-panel access-explainer"><span class="eyebrow">HOW IT WORKS</span><h2>资料共享的三个环节</h2><ol class="workflow-list"><li><span class="step-number">01</span><div><h3>指定访问范围</h3><p>在资料库中选择文件，使用属性与 AND / OR 条件组合访问策略。</p></div></li><li><span class="step-number">02</span><div><h3>加密后共享</h3><p>在桌面端执行文件加密，设置共享有效期并提交。</p></div></li><li><span class="step-number">03</span><div><h3>验证并解密</h3><p>协作方从「接收的共享」下载，使用个人属性密钥进行解密。</p></div></li></ol><router-link :to="{ name: 'Files' }" class="text-link">选择需要共享的资料 <el-icon><ArrowRight /></el-icon></router-link></section></div>  </section>
</template>
<script setup>
import IdentityTree from '@/components/identity-tree/index.vue'
import { useUserStore } from '@/stores/user'
import { onMounted, ref } from 'vue'
import { syncSchemeOneKey } from '@/api/privacy/keys'
const user = useUserStore()
const desktop = Boolean(window.CPABEAPI?.storeSchemeOneKey)
const key = ref(null), syncing = ref(false), keyStatus = ref('')
async function syncKey() {
  syncing.value = true
  try {
    key.value = await syncSchemeOneKey()
    const state = { NONE:'尚未登记任职', REVOKED:'当前任职已停用', EXPIRED:'私钥已到期，请联系院端管理员核对任职' }
    keyStatus.value = key.value.file ? '当前版本 K' + key.value.keyNo + ' 已同步' : state[key.value.status]
  } catch (e) { key.value = null; keyStatus.value = e.message || '同步失败，请重试' }
  finally { syncing.value = false }
}
onMounted(() => { if (desktop && user.userRole === 'user') syncKey() })
</script>

<style scoped>.identity-tree-panel{padding:0 22px 18px}.security-grid{grid-template-columns:1fr}.workflow-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}.workflow-list li{padding-bottom:0}.workflow-list li:before{display:none}@media(max-width:1100px){.security-grid{grid-template-columns:1fr}}@media(max-width:680px){.workflow-list{grid-template-columns:1fr}.identity-tree-panel{padding:0 12px 15px}}</style>
