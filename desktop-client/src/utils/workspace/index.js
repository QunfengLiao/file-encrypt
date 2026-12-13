export const projectTitle = '面向跨机构远程会诊的访问策略隐藏文件共享系统'
export const pageInfo = {
  Dashboard: { title: '会诊工作台' },
  AdminDashboard: { title: '平台工作台' },
  Files: { title: '病例资料库' },
  Records: { title: '病例资料库' },
  Authorized: { title: '授权调阅' },
  PatientRecords: { title: '我的病历' },
  PatientGrants: { title: '授权管理' },
  Docs: { title: '病历与报告' },
  Imgs: { title: '医学图片' },
  Videos: { title: '会诊视频' },
  Musics: { title: '会诊音频' },
  Shares: { title: '发起的共享' },
  SharesToMe: { title: '接收的共享' },
  Security: { title: '我的任职与权限' },
  Recycles: { title: '回收站' },
  AdminHome: { title: '任职审批' },
  AdminUser: { title: '协作成员' },
  AdminAttribute: { title: '属性字典' },
}

export function workspacePageTitle(name, hospitalAdmin) {
  if (hospitalAdmin && name === 'AdminDashboard') return '医院工作台'
  if (hospitalAdmin && name === 'AdminUser') return '本院成员'
  return (pageInfo[name] || pageInfo.Dashboard).title
}

export function formatDateTime(value, empty = '—') {
  if (value == null || value === '') return empty
  const date = new Date(typeof value === 'string' ? value.replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T') : value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = n => String(n).padStart(2, '0')
  const day = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
  return day + ' ' + [date.getHours(), date.getMinutes(), date.getSeconds()].map(pad).join(':')
}

export const formatTimeColumn = (_row, _column, value) => formatDateTime(value)

// 列表接口只提供带单位的展示值，排序前将不同单位换算为同一量级。
function displayedBytes(row) {
  const [value, unit] = (row.fileSizeDesc || '').split(' ')
  const power = ['bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'].indexOf(unit)
  return power < 0 ? 0 : Number(value) * 1024 ** power
}

export const compareFileSizes = (a, b) => displayedBytes(a) - displayedBytes(b)

export function shareValidity(row) {
  if (row.shareStatus === 1) return '包含已删除文件'
  if (row.shareDayType === 0) return '永久有效'
  return row.shareEndTime ? formatDateTime(row.shareEndTime) + ' 到期' : '—'
}
