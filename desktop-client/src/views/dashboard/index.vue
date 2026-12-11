<template>
  <section class="clinical-dashboard" :aria-busy="loading">
    <header class="console-heading">
      <h1>会诊工作台</h1>
      <div class="console-tools">
        <span>{{ today }}</span>
        <button class="console-button" :disabled="loading" @click="loadOverview">
          <el-icon :class="{ 'is-loading': loading }"><Refresh /></el-icon>刷新数据
        </button>
      </div>
    </header>
    <WorkspaceFilm :greeting="greeting" />
    <p v-if="errors.length" class="console-alert" role="alert"><el-icon><Warning /></el-icon>{{ errors.join('、') }}，请刷新重试。</p>

    <nav class="personal-stats" aria-label="我的工作概览">
      <router-link v-for="stat in stats" :key="stat.route" :to="{ name: stat.route, query: stat.query }" class="personal-stat">
        <el-icon class="stat-icon"><component :is="stat.icon" /></el-icon>
        <span class="stat-text"><span>{{ stat.label }}</span><strong>{{ stat.value }}<small>{{ stat.unit }}</small></strong></span>
      </router-link>
    </nav>

    <section class="network-overview" aria-labelledby="network-overview-title">
      <header class="network-heading">
        <div class="network-title">
          <h2 id="network-overview-title">协作网络概览</h2>
          <p v-if="network?.asOf">更新于 <time :datetime="network.asOf.replace(' ', 'T')">{{ network.asOf }}</time></p>
        </div>
        <dl v-if="network?.networkAvailable" class="network-summary">
          <div v-for="item in networkTotals" :key="item.label">
            <dt>{{ item.label }}</dt><dd>{{ item.value }}<small>{{ item.unit }}</small></dd>
          </div>
        </dl>
      </header>

      <div v-if="network?.networkAvailable" class="intelligence-grid">
        <article class="intelligence-panel">
          <header><h3>医院协作分布</h3>
            <div class="chart-segment" role="group" aria-label="医院统计指标">
              <button v-for="metric in hospitalMetrics" :key="metric.key" :aria-pressed="hospitalMetric === metric.key"
                @click="hospitalMetric = metric.key">{{ metric.label }}</button>
            </div>
          </header>
          <MetricRanking :rows="hospitalRows" :metric="hospitalMetric" :unit="hospitalUnit" label="各医院协作数量" />
        </article>

        <article class="intelligence-panel">
          <header><h3>资料与共享趋势</h3>
            <div class="chart-segment" role="group" aria-label="趋势时间范围">
              <button v-for="days in [7, 30]" :key="days" :aria-pressed="trendDays === days" @click="trendDays = days">{{ days }} 天</button>
            </div>
          </header>
          <template v-if="trendRows.length">
            <dl class="trend-totals">
              <div><dt>新增资料</dt><dd>{{ trendTotals.files }}<small>份</small></dd></div>
              <div><dt>发起共享</dt><dd>{{ trendTotals.shares }}<small>项</small></dd></div>
            </dl>
            <DashboardChart v-if="trendTotals.files || trendTotals.shares" :option="trendOption" :description="trendDescription" />
            <div v-else class="quiet-trend"><el-icon><TrendCharts /></el-icon><p>近 {{ trendDays }} 天暂无新增资料或共享</p>
              <small>{{ trendRows[0].date }} 至 {{ trendRows[trendRows.length - 1].date }}</small>
            </div>
          </template>
          <p v-else class="chart-no-records">暂无趋势数据</p>
        </article>

        <article class="intelligence-panel department-panel">
          <header><h3>科室资料分布</h3><span class="panel-note">按资料数排序</span></header>
          <MetricRanking :rows="departmentRows" metric="files" unit="份" label="各科室资料数量" />
        </article>

        <article class="intelligence-panel">
          <header><h3>资料构成与共享状态</h3></header>
          <div v-if="documentTypes.length && network.totals.files" class="composition-body">
            <div class="composition-donut"><DashboardChart :option="documentOption" :description="documentDescription" />
              <div class="donut-caption"><strong>{{ network.totals.files }}</strong><span>资料总量</span></div>
            </div>
            <ul class="document-legend">
              <li v-for="(type, index) in documentTypes" :key="type.name"><i :style="{ background: palette[index % palette.length] }" />
                <span>{{ type.name }}</span><strong>{{ type.value }}</strong></li>
            </ul>
          </div>
          <p v-else class="chart-no-records">暂无资料类型数据</p>
          <dl class="sharing-health">
            <div><dt>有效</dt><dd>{{ network.shareStatus.active }}</dd></div>
            <div><dt>已到期</dt><dd>{{ network.shareStatus.expired }}</dd></div>
            <div><dt>资料失效</dt><dd>{{ network.shareStatus.unavailable }}</dd></div>
          </dl>
        </article>
      </div>
      <FriendlyState v-else :variant="loading ? 'loading' : network ? 'incoming' : 'error'"
        :title="loading ? '正在汇总协作数据' : network ? '当前环境未提供协作统计' : '协作统计暂时未能加载'"
        :description="loading ? '正在读取医院、科室、资料与共享记录。' : network ? '可在上方查看个人资料与共享。' : '请检查网络，再使用页面顶部的刷新按钮。'" compact />
    </section>

    <article class="intelligence-panel console-recent">
      <header><h2>最近更新的资料</h2></header>
      <FriendlyState v-if="!recentFiles.length" :variant="loading ? 'loading' : loaded.files ? 'files' : 'error'"
        :description="loaded.files || loading ? '' : '请检查网络，再使用页面顶部的刷新按钮。'" compact />
      <ul v-else>
        <li v-for="file in recentFiles" :key="file.fileId">
          <span class="recent-file-icon"><el-icon><Document /></el-icon></span>
          <div><strong :title="file.filename">{{ file.filename }}</strong><small>{{ file.fileSizeDesc || '—' }} · {{ file.updateTime || '—' }}</small></div>
          <span class="file-format">{{ extension(file.filename) }}</span>
        </li>
      </ul>
    </article>
  </section>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue'
import { useUserStore } from '@/stores/user'
import fileService from '@/api/file'
import shareService from '@/api/share'
import http from '@/utils/http'
import WorkspaceFilm from '@/components/workspace-film/index.vue'
import MetricRanking from './MetricRanking.vue'
import DashboardChart from '@/components/dashboard-chart/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import { FolderOpened, MessageBox, Share, Key, TrendCharts } from '@element-plus/icons-vue'
import '@/assets/dashboard.css'
const user = useUserStore()
const files = ref([]), incoming = ref([]), outgoing = ref([]), network = ref(null)
const loading = ref(true), errors = ref([]), loaded = ref({ files: false, incoming: false, outgoing: false })
const hospitalMetric = ref('files'), trendDays = ref(7)
const hospitalMetrics = [{ key: 'files', label: '资料', unit: '份' }, { key: 'members', label: '成员', unit: '人' }, { key: 'shares', label: '共享', unit: '项' }]
const palette = ['#267764', '#537f9b', '#b28b50', '#8e80a7', '#bd786a', '#80926d', '#688e94', '#ad919c']
const now = new Date()
const today = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'long' }).format(now)
const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', hourCycle: 'h23' }).format(now))
const greeting = hour >= 6 && hour < 12 ? '上午好' : hour >= 12 && hour < 18 ? '下午好' : '晚上好'
const originalFiles = computed(() => files.value.filter(file => !Number(file.folderFlag) && !file.encrypted))
const stats = computed(() => [
  { label: '我的会诊资料', unit: '份', value: loaded.value.files ? originalFiles.value.length : '—', route: 'Files', icon: FolderOpened },
  { label: '接收的文件共享', unit: '项', value: loaded.value.incoming ? incoming.value.length : '—', route: 'SharesToMe', query: { tab: 'file' }, icon: MessageBox },
  { label: '发起的文件共享', unit: '项', value: loaded.value.outgoing ? outgoing.value.length : '—', route: 'Shares', query: { tab: 'file' }, icon: Share },
  { label: '我的身份属性', unit: '项', value: user.attributes?.length || 0, route: 'Security', icon: Key },
])
const networkTotals = computed(() => [
  { label: '协作医院', value: network.value.totals.hospitals, unit: '家' },
  { label: '参与科室', value: network.value.totals.departments, unit: '个' },
  { label: '协作成员', value: network.value.totals.members, unit: '人' },
  { label: '有效共享', value: network.value.totals.activeShares, unit: '项' },
])
const recentFiles = computed(() => [...originalFiles.value].sort((a, b) => String(b.updateTime || '').localeCompare(String(a.updateTime || ''))).slice(0, 3))
const extension = name => (name?.includes('.') ? name.split('.').pop() : 'FILE').toUpperCase()
const tooltip = { trigger: 'axis', renderMode: 'richText', backgroundColor: '#ffffff', borderColor: '#d6e3d9', textStyle: { color: '#3b5d49', fontSize: 11 }, confine: true }
const axisLabel = { color: '#607063', fontSize: 11, fontFamily: 'Microsoft YaHei, sans-serif' }
const splitLine = { lineStyle: { color: '#e1e8e3', type: 'dashed' } }
const base = { color: palette, textStyle: { fontFamily: 'Microsoft YaHei, sans-serif' }, tooltip }
const hospitalRows = computed(() => [...(network.value?.hospitals || [])].sort((a, b) => b[hospitalMetric.value] - a[hospitalMetric.value]))
const hospitalUnit = computed(() => hospitalMetrics.find(metric => metric.key === hospitalMetric.value).unit)
const departmentRows = computed(() => [...(network.value?.departments || [])].sort((a, b) => b.files - a.files))
const trendRows = computed(() => (network.value?.trend || []).slice(-trendDays.value))
const trendTotals = computed(() => trendRows.value.reduce((total, day) => ({
  files: total.files + day.files,
  shares: total.shares + day.shares,
}), { files: 0, shares: 0 }))

const trendOption = computed(() => ({
  ...base,
  grid: { left: 10, right: 15, top: 14, bottom: 7, containLabel: true },
  xAxis: {
    type: 'category',
    data: trendRows.value.map(row => row.date.slice(5).replace('-', '/')),
    boundaryGap: false,
    axisLabel,
    axisTick: { show: false },
    axisLine: { lineStyle: { color: '#d7e1d8' } },
  },
  yAxis: { type: 'value', minInterval: 1, axisLabel, splitLine },
  series: ['files', 'shares'].map(key => ({
    type: 'line',
    name: key === 'files' ? '新增资料' : '发起共享',
    symbol: 'circle',
    symbolSize: 5,
    showSymbol: trendDays.value === 7,
    lineStyle: { width: 2, type: key === 'files' ? 'solid' : 'dashed' },
    areaStyle: { opacity: key === 'files' ? .08 : 0 },
    data: trendRows.value.map(row => row[key]),
  })),
}))
const typeNames = { 0: '未分类', 1: '其他文件', 2: '压缩资料', 3: 'Excel 表格', 4: 'Word 文档', 5: 'PDF 报告', 6: '文本记录', 7: '医学图片 / 示意图', 8: '音频', 9: '视频', 10: '演示文稿', 11: '源码', 12: 'CSV 数据' }
const documentTypes = computed(() => (network.value?.documentTypes || []).map(item => ({ name: typeNames[item.type] || '其他文件', value: item.value })))
const documentOption = computed(() => ({
  ...base,
  tooltip: { ...tooltip, trigger: 'item' },
  series: [{
    name: '原始资料',
    type: 'pie',
    radius: ['62%', '79%'],
    label: { show: false },
    labelLine: { show: false },
    itemStyle: { borderColor: '#ffffff', borderWidth: 1, borderRadius: 3 },
    emphasis: { scaleSize: 4 },
    data: documentTypes.value,
  }],
}))
const documentDescription = computed(() => `原始资料类型分布：${documentTypes.value.map(t => `${t.name} ${t.value} 份`).join('，')}`)
const trendDescription = computed(() => `近 ${trendDays.value} 天现存记录中，新建原始资料 ${trendTotals.value.files} 份，发起共享 ${trendTotals.value.shares} 项。`)
async function loadOverview() {
  loading.value = true
  errors.value = []
  const tasks = [
    { key: 'files', target: files, label: '资料库加载失败', call: () => new Promise((resolve, reject) => fileService.list({ parentId: '-1', fileTypes: '-1' }, resolve, reject)) },
    { key: 'incoming', target: incoming, label: '接收共享加载失败', call: () => new Promise((resolve, reject) => shareService.getShareToMe(resolve, reject)) },
    { key: 'outgoing', target: outgoing, label: '发起共享加载失败', call: () => new Promise((resolve, reject) => shareService.getShares(resolve, reject)) },
    { key: 'network', target: network, label: '协作网络统计加载失败', call: () => http.get('/workspace/overview') },
  ]
  const results = await Promise.allSettled(tasks.map(task => task.call()))
  results.forEach((result, index) => {
    const task = tasks[index]
    if (result.status === 'fulfilled' && result.value?.data != null) {
      task.target.value = result.value.data
      loaded.value[task.key] = true
    } else {
      task.target.value = task.key === 'network' ? null : []
      loaded.value[task.key] = false
      errors.value.push(task.label)
    }
  })
  loading.value = false
}
onMounted(loadOverview)
</script>
