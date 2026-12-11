<template>
  <div class="access-tree">
    <div class="access-tree-tools"><span>{{ identity ? '身份属性树' : '访问策略树' }}</span><button type="button" @click="draw">重置视图</button></div>
    <div class="access-tree-scroll"><div ref="container" class="access-tree-stage" role="img" :aria-label="description" :style="{ minWidth: `${minimumWidth}px` }"/></div>
    <p class="access-tree-caption">{{ identity ? '此图展示已分配的身份属性，不是某份资料的授权策略。' : '圆形节点与箭头表示访问树。可拖动、滚轮缩放，悬停查看完整属性。' }}</p>
  </div>
</template>
<script setup>
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { init, use } from 'echarts/core'
import { GraphChart } from 'echarts/charts'
import { TooltipComponent, AriaComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
use([GraphChart, TooltipComponent, AriaComponent, SVGRenderer])
const props = defineProps({ treeData: Object, nodes: Array, links: Array, visible: { type: Boolean, default: true }, identity: Boolean })
const container = ref(null)
let chart, observer
const graph = computed(() => {
  if (props.nodes?.length) return { nodes: props.nodes, links: props.links || [] }
  const nodes = [], links = []
  let leaf = 0
  const visit = (node, depth = 0) => {
    const name = String(nodes.length)
    const point = { name, info: node.name, detail: node.detail, x: 0, y: depth * 500 }
    nodes.push(point)
    const children = (node.children || []).map(child => { const result = visit(child, depth + 1); links.push({ source: name, target: result.name }); return result })
    point.x = children.length ? children.reduce((sum, child) => sum + child.x, 0) / children.length : leaf++ * 220
    return point
  }
  if (props.treeData) visit(props.treeData)
  return { nodes, links }
})
const minimumWidth = computed(() => props.identity ? 720 : Math.max(520, Math.min(1200, graph.value.nodes.filter(n => !graph.value.links.some(l => String(l.source) === String(n.name))).length * 165)))
const description = computed(() => graph.value.nodes.map(n => n.info || n.name).join('；'))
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
  const xs = graph.value.nodes.map(n => n.x), ys = graph.value.nodes.map(n => n.y)
  const spanX = Math.max(...xs) - Math.min(...xs) || 2, spanY = Math.max(...ys) - Math.min(...ys) || 2
  // ECharts graph/view scales X and Y independently; compensate symbols so circles stay round.
  const symbolRatio = ((width - 220) / spanX) / ((height - 128) / spanY)
  chart.setOption({
    animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    animationDurationUpdate: 1500, animationEasingUpdate: 'quinticInOut',
    aria: { enabled: true, label: { description: description.value } },
    tooltip: { renderMode: 'richText', confine: true, backgroundColor: '#fff', borderColor: '#cbd5d1', textStyle: { color: '#172b25', fontSize: 14 }, formatter: p => p.dataType === 'node' ? (p.data.detail ? `${p.data.detail}：` : '') + (p.data.info || p.name) : '' },
    series: [{ type: 'graph', layout: 'none', top: 48, bottom: 80, left: 110, right: 110,
      symbol: 'circle', symbolSize: 50, roam: true, scaleLimit: { min: .4, max: 3 },
      label: { show: true, fontSize: 14, color: '#172b25', position: 'bottom', distance: 10, formatter: p => props.identity ? String(p.data.info || p.name).match(/.{1,8}/gu).join('\n') : (p.data.info || p.name) },
      edgeSymbol: ['circle', 'arrow'], edgeSymbolSize: [4, 10],
      data: graph.value.nodes.map(n => ({ ...n, symbolSize: [50, 50 * symbolRatio], itemStyle: { color: '#30946d' }, label: ['and','or'].includes(String(n.info).toLowerCase()) ? { position: 'inside', color: '#fff', fontSize: 16 } : {} })),
      links: graph.value.links, lineStyle: { color: '#4a9c7a', opacity: .9, width: 2, curveness: 0 },
      emphasis: { focus: 'adjacency', itemStyle: { color: '#18794e', shadowBlur: 12, shadowColor: '#30946d55' } }
    }]
  }, { notMerge: true })
}
watch(() => [graph.value, props.visible], draw, { deep: true })
onMounted(() => { draw(); observer = new ResizeObserver(resize); observer.observe(container.value) })
onBeforeUnmount(() => { observer?.disconnect(); chart?.dispose(); chart = null })
</script>
<style scoped>
.access-tree{width:100%;min-width:0}.access-tree-tools{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;color:#344b40;font-size:13px}.access-tree-tools button{font-size:13px;background:none;border:0;color:#176b4f;padding:5px 0}.access-tree-scroll{overflow-x:auto;overflow-y:hidden;background:#fff;border:1px solid #e1e7e3;border-radius:8px}.access-tree-stage{width:100%;height:clamp(260px,48vh,480px)}.access-tree-caption{font-size:12px;line-height:1.8;color:#52645a;margin:12px 0 0}@media(max-width:680px){.access-tree-stage{height:340px}}
</style>
