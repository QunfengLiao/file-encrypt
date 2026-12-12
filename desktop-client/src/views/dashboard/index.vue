<template>
  <section class="clinical-dashboard" :aria-busy="loading" :data-scope="scope">
    <PageHeading :title="workspacePageTitle(route.name, user.isHospitalAdmin)">
      <div class="console-tools">
        <span>{{ today }}</span>
        <el-button :icon="Refresh" :loading="loading" @click="loadOverview">刷新数据</el-button>
      </div>
    </PageHeading>
    <WorkspaceFilm v-if="personal" :greeting="greeting" />
    <FriendlyState v-if="!overview" :variant="loading ? 'loading' : 'error'"
      :title="loading ? '正在汇总数据' : '工作台统计暂时未能加载'"
      :action-label="loading ? '' : '重新加载'" @action="loadOverview" compact />

    <template v-else>
      <nav v-if="personal" class="personal-stats content-panel" aria-label="我的工作概览">
        <router-link v-for="stat in stats" :key="stat.key" :to="{ name: stat.route, query: stat.query }" class="personal-stat">
          <el-icon class="stat-icon"><component :is="stat.icon" /></el-icon>
          <span class="stat-text"><span>{{ stat.label }}</span><strong>{{ totals[stat.key] ?? '—' }}<small>{{ stat.unit }}</small></strong></span>
        </router-link>
      </nav>
      <header v-else class="network-heading">
        <div class="network-title">
          <h2>{{ hospital ? user.hospital || '本院概览' : '协作网络概览' }}</h2>
          <p v-if="overview.asOf">更新于 <time :datetime="overview.asOf.replace(' ', 'T')">{{ overview.asOf }}</time></p>
        </div>
        <dl class="network-summary">
          <div v-for="item in summary" :key="item.key">
            <dt>{{ item.label }}</dt><dd>{{ totals[item.key] }}<small>{{ item.unit }}</small></dd>
          </div>
        </dl>
      </header>

      <div class="intelligence-grid">
        <article v-if="hospital" class="content-panel intelligence-panel">
          <header><h3>科室医生分布</h3><router-link :to="{ name: 'AdminUser' }">本院成员</router-link></header>
          <MetricRanking v-if="overview.departments.length" :rows="overview.departments" metric="members" unit="人" label="各科室在岗医生人数" />
          <FriendlyState v-else variant="members" title="暂无在岗医生" compact />
        </article>
        <article v-else-if="!personal" class="content-panel intelligence-panel">
          <header><h3>医院协作分布</h3>
            <SegmentedTabs v-model="hospitalMetric" :options="hospitalMetrics" aria-label="医院统计指标" class="chart-segment" />
          </header>
          <MetricRanking :rows="hospitalRows" :metric="hospitalMetric" :unit="hospitalUnit" label="各医院协作数量" />
        </article>

        <article class="content-panel intelligence-panel">
          <header><h3>{{ hospital ? '申请与办理趋势' : personal ? '我的资料与共享趋势' : '资料与共享趋势' }}</h3>
            <SegmentedTabs v-model="trendDays" :options="periods" aria-label="趋势时间范围" class="chart-segment" />
          </header>
          <dl class="trend-totals">
            <div v-for="item in trendSeries" :key="item.key">
              <dt>{{ item.label }}</dt><dd>{{ item.total }}<small>{{ item.unit }}</small></dd>
            </div>
          </dl>
          <DashboardChart v-if="trendSeries.some(item => item.total)" :option="trendOption" :description="trendDescription" />
          <div v-else class="quiet-trend"><el-icon><TrendCharts /></el-icon><p>近 {{ trendDays }} 天暂无{{ hospital ? '任职申请或办理记录' : '新增资料或共享' }}</p></div>
        </article>

        <article v-if="hospital" class="content-panel intelligence-panel department-panel">
          <header><h3>已生效的任职变更</h3></header>
          <MetricRanking :rows="changes" metric="value" unit="项" label="本院已生效的任职变更" />
        </article>
        <article v-else-if="!personal" class="content-panel intelligence-panel department-panel">
          <header><h3>科室资料分布</h3></header>
          <MetricRanking :rows="overview.departments" metric="files" unit="份" label="各科室资料数量" />
        </article>

        <article class="content-panel intelligence-panel">
          <header>
            <h3>{{ hospital ? '任职审批统计' : personal ? '我的资料构成与共享状态' : '资料构成与共享状态' }}</h3>
            <router-link v-if="hospital" :to="{ name: 'AdminHome' }">查看审批</router-link>
          </header>
          <div v-if="compositionTotal" class="composition-body">
            <div class="composition-donut"><DashboardChart :option="compositionOption" :description="compositionDescription" />
              <div class="donut-caption"><strong>{{ compositionTotal }}</strong><span>{{ hospital ? '申请总量' : '资料总量' }}</span></div>
            </div>
            <ul class="document-legend">
              <li v-for="(type, index) in composition" :key="type.name"><i :style="{ background: palette[index % palette.length] }" />
                <span>{{ type.name }}</span><strong>{{ type.value }}</strong></li>
            </ul>
          </div>
          <FriendlyState v-else-if="hospital" variant="incoming" title="暂无任职申请" compact />
          <p v-else class="chart-no-records">暂无资料类型数据</p>
          <dl v-if="!hospital" class="sharing-health" aria-label="发起的共享状态">
            <div><dt>有效</dt><dd>{{ overview.shareStatus.active }}</dd></div>
            <div><dt>已到期</dt><dd>{{ overview.shareStatus.expired }}</dd></div>
            <div><dt>已撤销</dt><dd>{{ overview.shareStatus.revoked }}</dd></div>
            <div><dt>资料失效</dt><dd>{{ overview.shareStatus.unavailable }}</dd></div>
          </dl>
        </article>
      </div>
    </template>
    <article v-if="personal" class="content-panel intelligence-panel console-recent">
      <header><h2>最近更新的资料</h2></header>
      <FriendlyState v-if="!recentFiles.length" :variant="loading ? 'loading' : filesLoaded ? 'files' : 'error'"
        :action-label="!loading && !filesLoaded ? '重新加载' : ''" @action="loadOverview" compact />
      <ul v-else>
        <li v-for="file in recentFiles" :key="file.fileId">
          <FileTypeIcon :file-type="file.fileType" />
          <div><strong :title="file.filename">{{ file.filename }}</strong><small>{{ file.fileSizeDesc || '—' }} · {{ formatDateTime(file.updateTime) }}</small></div>
          <span class="file-format">{{ extension(file.filename) }}</span>
        </li>
      </ul>
    </article>
  </section>
</template>
<script setup>
import { accent, dark } from '@/utils/workspace/appearance'
import { FolderOpen as FolderOpened, Inbox as MessageBox, Share2 as Share, FileCheck2, Stethoscope, ChartNoAxesCombined as TrendCharts, RefreshCw as Refresh } from '@lucide/vue'
import { formatDateTime, workspacePageTitle } from '@/utils/workspace'
import { computed, onMounted, ref } from 'vue'
import { useUserStore } from '@/stores/user'
import fileService from '@/api/file'
import { getOverview } from '@/api/workspace'
import { useRoute } from 'vue-router'
import PageHeading from '@/components/page-heading/index.vue'
import SegmentedTabs from '@/components/segmented-tabs/index.vue'
import FileTypeIcon from '@/components/file-type-icon/index.vue'
import WorkspaceFilm from '@/components/workspace-film/index.vue'
import MetricRanking from './MetricRanking.vue'
import DashboardChart from '@/components/dashboard-chart/index.vue'
import FriendlyState from '@/components/friendly-state/index.vue'
import '@/assets/dashboard.css'
const user = useUserStore()
const route = useRoute()
const scope = computed(() => ({ user: 'personal', hospital_admin: 'hospital', admin: 'platform' })[user.userRole])
const personal = computed(() => scope.value === 'personal')
const hospital = computed(() => scope.value === 'hospital')
const overview = ref(null), loading = ref(true), recentFiles = ref([]), filesLoaded = ref(false)
const totals = computed(() => overview.value.totals)
const hospitalMetric = ref('members'), trendDays = ref(7)
const periods = [{ value: 7, label: '7 天' }, { value: 30, label: '30 天' }]
const hospitalMetrics = [{ value: 'files', label: '资料', unit: '份' }, { value: 'members', label: '成员', unit: '人' }, { value: 'shares', label: '共享', unit: '项' }]
// 图表使用解析后的颜色值，换色时保留当前筛选和数据。
const chartStyle = computed(() => {
  const style = getComputedStyle(document.documentElement)
  const primary = style.getPropertyValue(dark.value ? '--night-accent' : '--accent').trim()
  const secondary = style.getPropertyValue('--chart-alt').trim()
  const others = ['#b28b50', '#8e80a7', '#bd786a', '#80926d', '#688e94', '#ad919c']
  if (accent.value === 'iris') others[1] = '#369780'
  return {
    palette: [primary, secondary, ...others],
    surface: style.getPropertyValue('--surface'),
    ink: style.color,
    muted: style.getPropertyValue('--muted'),
    line: style.getPropertyValue('--line'),
    fontFamily: style.fontFamily
  }
})
const palette = computed(() => chartStyle.value.palette)
const now = new Date()
const today = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'long' }).format(now)
const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', hourCycle: 'h23' }).format(now))
const greeting = hour >= 6 && hour < 12 ? '上午好' : hour >= 12 && hour < 18 ? '下午好' : '晚上好'
const stats = [
  { key: 'files', label: '我的会诊资料', unit: '份', route: 'Files', icon: FolderOpened },
  { key: 'received', label: '接收的文件共享', unit: '项', route: 'SharesToMe', query: { tab: 'file' }, icon: MessageBox },
  { key: 'fileShares', label: '发起的文件共享', unit: '项', route: 'Shares', query: { tab: 'file' }, icon: Share },
  { key: 'reportShares', label: '发起的转诊共享', unit: '项', route: 'Shares', icon: Stethoscope },
  { key: 'opened', label: '已调阅病历', unit: '份', route: 'SharesToMe', icon: FileCheck2 },
]
const summary = computed(() => hospital.value ? [
  { key: 'doctors', label: '本院医生', unit: '人' },
  { key: 'onDuty', label: '在岗医生', unit: '人' },
  { key: 'pending', label: '待处理', unit: '项' },
  { key: 'handled', label: '已办理', unit: '项' },
] : [
  { key: 'hospitals', label: '协作医院', unit: '家' },
  { key: 'departments', label: '参与科室', unit: '个' },
  { key: 'members', label: '协作成员', unit: '人' },
  { key: 'activeShares', label: '有效共享', unit: '项' },
])
const changes = computed(() => [
  { name: '入岗', value: totals.value.entry },
  { name: '转岗', value: totals.value.transfer },
  { name: '离岗', value: totals.value.leave },
  { name: '续签', value: totals.value.renew },
])
const extension = name => (name?.includes('.') ? name.split('.').pop() : 'FILE').toUpperCase()
const axisLabel = computed(() => ({ color: chartStyle.value.muted, fontSize: 11 }))
const base = computed(() => ({
  color: palette.value,
  textStyle: { fontFamily: chartStyle.value.fontFamily },
  tooltip: {
    trigger: 'axis', renderMode: 'richText', backgroundColor: chartStyle.value.surface,
    borderColor: chartStyle.value.line, textStyle: { color: chartStyle.value.ink, fontSize: 11 }, confine: true
  }
}))
const hospitalRows = computed(() => [...(overview.value.hospitals || [])].sort((a, b) => b[hospitalMetric.value] - a[hospitalMetric.value]))
const hospitalUnit = computed(() => hospitalMetrics.find(metric => metric.value === hospitalMetric.value).unit)
const trendRows = computed(() => overview.value.trend.slice(-trendDays.value))
const trendSeries = computed(() => {
  const metrics = hospital.value
    ? [['submitted', '新增申请', '项'], ['handled', '已办理', '项']]
    : [['files', '新增资料', '份'], ['shares', '发起共享', '项']]
  return metrics.map(([key, label, unit]) => ({
    key, label, unit, total: trendRows.value.reduce((sum, day) => sum + day[key], 0)
  }))
})
const trendDescription = computed(() => '近 ' + trendDays.value + ' 天，' +
  trendSeries.value.map(item => item.label + ' ' + item.total + ' ' + item.unit).join('，'))
const trendOption = computed(() => ({
  ...base.value,
  grid: { left: 10, right: 15, top: 14, bottom: 7, containLabel: true },
  xAxis: {
    type: 'category',
    data: trendRows.value.map(row => row.date.slice(5).replace('-', '/')),
    boundaryGap: false,
    axisLabel: axisLabel.value,
    axisTick: { show: false },
    axisLine: { lineStyle: { color: chartStyle.value.line } },
  },
  yAxis: { type: 'value', minInterval: 1, axisLabel: axisLabel.value, splitLine: { lineStyle: { color: chartStyle.value.line, type: 'dashed' } } },
  series: trendSeries.value.map(({ key, label }, index) => ({
    type: 'line',
    name: label,
    symbol: 'circle',
    symbolSize: 5,
    showSymbol: trendDays.value === 7,
    lineStyle: { width: 2, type: index === 0 ? 'solid' : 'dashed' },
    areaStyle: { opacity: index === 0 ? .08 : 0 },
    data: trendRows.value.map(row => row[key]),
  })),
}))
const typeNames = { 0: '未分类', 1: '其他文件', 2: '压缩资料', 3: 'Excel 表格', 4: 'Word 文档', 5: 'PDF 报告', 6: '文本记录', 7: '医学图片 / 示意图', 8: '音频', 9: '视频', 10: '演示文稿', 11: '源码', 12: 'CSV 数据' }
const composition = computed(() => hospital.value ? [
  { name: '已通过', value: totals.value.approved },
  { name: '待处理', value: totals.value.pending },
  { name: '已驳回', value: totals.value.rejected },
] : overview.value.documentTypes.map(item => ({ name: typeNames[item.type] || '其他文件', value: item.value })))
const compositionTotal = computed(() => hospital.value ? totals.value.pending + totals.value.handled : totals.value.files)
const compositionDescription = computed(() => composition.value.map(t => t.name + ' ' + t.value + (hospital.value ? ' 项' : ' 份')).join('，'))
const compositionOption = computed(() => ({
  ...base.value,
  tooltip: { ...base.value.tooltip, trigger: 'item' },
  series: [{
    name: hospital.value ? '任职审批' : '原始资料',
    type: 'pie',
    radius: ['62%', '79%'],
    label: { show: false },
    labelLine: { show: false },
    itemStyle: { borderColor: chartStyle.value.surface, borderWidth: 1, borderRadius: 3 },
    emphasis: { scaleSize: 4 },
    data: composition.value,
  }],
}))

async function loadOverview() {
  loading.value = true
  const tasks = [getOverview()]
  if (personal.value) {
    tasks.push(new Promise((resolve, reject) => fileService.list({ parentId: '-1', fileTypes: '-1' }, resolve, reject)))
  }
  const [response, files] = await Promise.allSettled(tasks)
  const data = response.value?.data
  overview.value = scope.value && data?.scope === scope.value ? data : null
  if (personal.value) {
    filesLoaded.value = Array.isArray(files?.value?.data)
    recentFiles.value = filesLoaded.value ? files.value.data.filter(file => !Number(file.folderFlag) && !file.encrypted)
      .sort((a, b) => String(b.updateTime || '').localeCompare(String(a.updateTime || ''))).slice(0, 3) : []
  }
  loading.value = false
}
onMounted(loadOverview)
</script>
