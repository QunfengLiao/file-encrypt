<template>
  <div class="access-tree">
    <div class="access-tree-tools">
      <span>{{ heading }}</span>
      <slot name="action"><button type="button" @click="draw">重置视图</button></slot>
    </div>
    <div ref="scroll" class="access-tree-scroll"><div ref="container" class="access-tree-stage" role="img" :aria-label="description" :style="{ minWidth: minimumWidth + 'px' }"/></div>
  </div>
</template>
<script setup>
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { init, use } from 'echarts/core'
import { GraphChart } from 'echarts/charts'
import { TooltipComponent, AriaComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
use([GraphChart, TooltipComponent, AriaComponent, SVGRenderer])
const props = defineProps({ treeData: Object, nodes: Array, links: Array, visible: { type: Boolean, default: true },
  heading: { type: String, default: '访问策略树' } })
const container = ref(null), scroll = ref(null)
let chart, observer
const graph = computed(() => {
  if (props.nodes?.length) return { nodes: props.nodes, links: props.links || [] }
  const nodes = [], links = []
  let leaf = 0
  const visit = (node, depth = 0) => {
    const name = String(nodes.length)
    const point = { name, info: node.name, detail: node.detail, kind: node.kind, x: 0, y: depth * 500 }
    nodes.push(point)
    const children = (node.children || []).map(child => { const result = visit(child, depth + 1); links.push({ source: name, target: result.name }); return result })
    point.x = children.length ? children.reduce((sum, child) => sum + child.x, 0) / children.length : leaf++ * 220
    return point
  }
  if (props.treeData) visit(props.treeData)
  return { nodes, links }
})
const parents = computed(() => new Set(graph.value.links.map(link => String(link.source))))
const leafCount = computed(() => graph.value.nodes.filter(n => !parents.value.has(String(n.name))).length)
const minimumWidth = computed(() => leafCount.value < 2 ? 0 : 220 + (leafCount.value - 1) * 86)
const description = computed(() => graph.value.nodes.map(n => n.info || n.name).join('；'))
// 将原有坐标映射到画布像素。单列或单点时与 ECharts 的两单位坐标范围对齐，圆和箭头按原尺寸居中。
function plotAxis(values, size, start, end) {
  const min = Math.min(...values), span = Math.max(...values) - min
  if (!span) return { start: size / 2 - 1, end: size / 2 - 1, project: () => 0 }
  return { start, end, project: value => (value - min) * (size - start - end) / span }
}
let previousSize = ''
function resize() {
  if (!container.value?.clientWidth) return
  const size = `${container.value.clientWidth}:${container.value.clientHeight}`
  if (size !== previousSize) { previousSize = size; draw() }
}
async function draw() {
  await nextTick()
  if (!container.value?.clientWidth || !props.visible || !graph.value.nodes.length) return
  if (!chart) chart = init(container.value, null, { renderer: 'svg' })
  const width = container.value.clientWidth, height = container.value.clientHeight
  previousSize = `${width}:${height}`
  chart.resize({ width, height })
  chart.setOption({
    animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    animationDurationUpdate: 1500, animationEasingUpdate: 'quinticInOut',
    aria: { enabled: true, label: { description: description.value } },
    tooltip: { renderMode: 'richText', confine: true, backgroundColor: '#fff', borderColor: '#cbd5d1',
      textStyle: { color: '#172b25', fontSize: 14 }, formatter: p => p.dataType === 'edge' ? '' : (p.data.detail ? `${p.data.detail}：` : '') + (p.data.info || p.name) },
    series: [graphSeries(width, height)]
  }, { notMerge: true })
  scroll.value.scrollLeft = (scroll.value.scrollWidth - scroll.value.clientWidth) / 2
}
function graphSeries(width, height) {
  const { nodes, links } = graph.value
  const x = plotAxis(nodes.map(n => n.x), width, 110, 110)
  const y = plotAxis(nodes.map(n => n.y), height, 48, 80)
  const labelWidth = leafCount.value > 1 ? (width - 220) / (leafCount.value - 1) - 8 : width - 32
  return { type: 'graph', layout: 'none', top: y.start, bottom: y.end, left: x.start, right: x.end,
      symbol: 'circle', symbolSize: 50, roam: true, scaleLimit: { min: .4, max: 3 },
      itemStyle: { color: '#30946d' },
      label: { show: true, fontSize: 14, color: '#172b25', position: 'bottom', distance: 10, formatter: p => p.data.info || p.name },
      edgeSymbol: ['circle', 'arrow'], edgeSymbolSize: [4, 10],
      data: nodes.map(n => {
        const parent = parents.value.has(String(n.name))
        const operator = parent && !n.kind && ['and','or'].includes(String(n.info).toLowerCase())
        const label = operator ? { position: 'inside', color: '#fff', fontSize: 16 }
          : { width: labelWidth, overflow: 'breakAll', lineHeight: 18, height: 36, lineOverflow: 'truncate',
              textBorderColor: '#fff', textBorderWidth: parent ? 3 : 0 }
        return { ...n, x: x.project(n.x), y: y.project(n.y), label }
      }),
      links, lineStyle: { color: '#4a9c7a', opacity: .9, width: 2, curveness: 0 },
      emphasis: { focus: 'adjacency', itemStyle: { color: '#18794e', shadowBlur: 12, shadowColor: '#30946d55' } }
  }
}
watch(() => [graph.value, props.visible], draw, { deep: true })
onMounted(() => { draw(); observer = new ResizeObserver(resize); observer.observe(container.value) })
onBeforeUnmount(() => { observer?.disconnect(); chart?.dispose(); chart = null })
</script>
<style scoped>
.access-tree{width:100%;min-width:0}.access-tree-tools{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;color:var(--ink,#344b40);font-size:13px}.access-tree-tools button{font-size:13px;background:none;border:0;color:var(--green-strong,#176b4f);padding:5px 0}.access-tree-scroll{overflow-x:auto;overflow-y:hidden;background:#fff;border:1px solid var(--line,#e1e7e3);border-radius:8px}.access-tree-stage{width:100%;height:clamp(260px,48vh,480px)}@media(max-width:680px){.access-tree-stage{height:340px}}
.access-tree-tools button { cursor: pointer; font-family: inherit; }
</style>
