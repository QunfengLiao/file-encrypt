<template>
  <div v-if="jobs.length" class="badge-rack" role="list" aria-label="任职工牌">
    <article v-for="[hospital, department, title] in jobs" :key="JSON.stringify([hospital, department, title])"
      class="staff-badge" role="listitem">
      <header>
        <img src="/pkuhsc-seal.svg" alt="" width="28" height="28">
        <strong>{{ hospital }}</strong>
        <span :class="{ active: current.status === 'VALID' }">{{ status }}</span>
      </header>
      <svg class="pulse" viewBox="0 0 400 36" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 20H36q6-12 12 0h26l4 5 6-22 7 30 6-13h17q11-17 22 0h54q6-12 12 0h26l4 5 6-22 7 30 6-13h17q11-17 22 0h47q6-12 12 0h51" />
      </svg>
      <dl>
        <div class="badge-name"><dt>姓名</dt><dd>{{ user.displayName }}</dd></div>
        <div class="badge-field department"><dt>科室</dt><dd>{{ department }}</dd></div>
        <div class="badge-field"><dt>职称</dt><dd>{{ title }}</dd></div>
      </dl>
    </article>
  </div>
  <FriendlyState v-else compact variant="attributes" :title="current.status === 'REVOKED' ? '已离岗' : '暂无登记任职'" />
</template>

<script setup>
import { computed } from 'vue'
import { useUserStore } from '@/stores/user'
import FriendlyState from '@/components/friendly-state/index.vue'

const props = defineProps({ current: { type: Object, required: true } })
const user = useUserStore()
const status = computed(() => ({ VALID: '在岗', NONE: '未登记', EXPIRED: '私钥已到期' })[props.current.status])
const jobs = computed(() => {
  if (props.current.status !== 'NONE') return props.current.appointments || []
  // 老账号只有单值身份属性时可展示资料，不能把多院、多科室拼成未经确认的任职。
  const fields = ['医院', '科室', '职称']
  if (!fields.every(name => user.attributes.filter(item => item.attributeName === name).length === 1)) return []
  return [[user.hospital, user.department, user.medicalTitle]]
})
</script>

<style scoped>
.badge-rack {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 32px 24px;
  margin-bottom: 18px;
  padding: 32px 14px 26px;
  border-radius: 9px;
  background: radial-gradient(#d9e8e2 1px, transparent 1px) center / 18px 18px, #f7fbf9;
}
.staff-badge {
  position: relative;
  flex: 0 1 422px;
  min-width: 0;
  padding: 17px 17px 15px;
  border: 7px solid transparent;
  border-radius: 17px;
  background: linear-gradient(white, white) padding-box, linear-gradient(135deg, #329c8d, #0b7668) border-box;
  box-shadow: 0 3px #095e55, 0 8px 14px #15574920;
  overflow-wrap: anywhere;
}
.staff-badge::before {
  content: '';
  position: absolute;
  top: -14px;
  left: 50%;
  transform: translateX(-50%);
  width: 92px;
  height: 17px;
  border: 1px solid #a9bab8;
  border-radius: 7px 7px 3px 3px;
  background: linear-gradient(#bececb, #f6faf9 43%, #9bafad);
  box-shadow: 0 3px 5px #244a4326;
}
header, header span, .badge-field { display: flex; align-items: center; gap: 9px; }
header strong { flex: 1; font-size: 16px; }
header span { gap: 6px; color: var(--muted); font-size: 12px; white-space: nowrap; }
header span::before { content: ''; width: 7px; height: 7px; background: currentColor; border-radius: 50%; }
header .active { color: var(--green); }
.pulse {
  display: block;
  width: 100%;
  height: 34px;
  margin: 12px 0;
  border: 1px solid #dceee8;
  border-radius: 5px;
  background: linear-gradient(#e4f2ee 1px, transparent 1px), linear-gradient(90deg, #e4f2ee 1px, transparent 1px), #f5fbf9;
  background-size: 16px 16px;
  fill: none;
  stroke: #138c7b;
  stroke-width: 2;
  stroke-linejoin: round;
}
dl { display: grid; grid-template-columns: 30% 1fr; gap: 7px 12px; margin: 0; }
dt { color: var(--muted); font-size: 13px; flex: none; }
dd { margin: 0; font-weight: 600; }
.badge-name { grid-row: span 2; align-self: center; text-align: center; }
.badge-name dd { margin-top: 5px; font-size: 21px; }
.badge-field { justify-content: space-between; border: 1px solid var(--line); border-radius: 8px; padding: 9px 12px; text-align: right; }
.department { color: #14594c; border-color: #b0dcd0; background: #eaf8f3; }
@container (max-width: 420px) {
  .badge-rack { padding-inline: 8px; }
  .staff-badge { padding: 15px 11px 11px; border-width: 5px; }
  header strong { font-size: 14px; }
  dl { grid-template-columns: 1fr; }
  .badge-name { display: flex; align-items: center; justify-content: space-between; padding: 0 12px; }
  .badge-name dd { margin: 0; font-size: 17px; }
}
</style>
