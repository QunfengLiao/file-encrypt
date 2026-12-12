<template><div ref="container" class="dashboard-chart" role="img" :aria-label="description" /></template>
<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { init, use } from 'echarts/core'
import { LineChart, PieChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, AriaComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
use([LineChart, PieChart, GridComponent, TooltipComponent, AriaComponent, SVGRenderer])
const props = defineProps({ option: { type: Object, required: true }, description: { type: String, required: true } })
const container = ref(null)
let chart, observer
function render(option, previous) {
  const recoloring = previous && option.color !== previous.color
  chart?.setOption({ ...props.option, animation: !recoloring && !window.matchMedia('(prefers-reduced-motion: reduce)').matches, animationDuration: 300, aria: { enabled: true, label: { description: props.description } } }, { notMerge: true })
}
watch(() => props.option, render, { deep: true })
onMounted(() => {
  chart = init(container.value, null, { renderer: 'svg' })
  render()
  observer = new ResizeObserver(() => chart?.resize())
  observer.observe(container.value)
})
onBeforeUnmount(() => { observer?.disconnect(); chart?.dispose(); chart = null })
</script>
<style scoped>.dashboard-chart { width:100%; height:255px; min-width:0; }</style>
