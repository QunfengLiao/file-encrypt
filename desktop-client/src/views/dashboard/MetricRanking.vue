<template>
  <ol v-if="rows.length" class="metric-ranking" :aria-label="label">
    <li v-for="row in rows" :key="row.name">
      <span class="ranking-name">{{ row.name }}</span>
      <span class="ranking-track" aria-hidden="true"><i :style="{ width: (maxValue ? row[metric] / maxValue * 100 : 0) + '%' }" /></span>
      <strong>{{ row[metric] }}<span class="ranking-unit">{{ unit }}</span></strong>
    </li>
  </ol>
  <p v-else class="chart-no-records">暂无分布数据</p>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({
  rows: { type: Array, required: true },
  metric: { type: String, required: true },
  unit: { type: String, required: true },
  label: { type: String, required: true },
})
const maxValue = computed(() => props.rows.reduce((max, row) => Math.max(max, row[props.metric]), 0))
</script>
