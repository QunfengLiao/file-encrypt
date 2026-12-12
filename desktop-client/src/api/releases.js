import { compare, validateStrict } from 'compare-versions'

const source = 'https://api.github.com/repos/QunfengLiao/file-encrypt/releases/latest'

export async function latestRelease(version) {
  // 外部请求独立于院端的 HTTP 客户端，不携带登录信息。
  const response = await fetch(source, {
    credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(10000)
  })
  if (response.status === 404) return '未找到可公开访问的正式版本'
  if ([403, 429].includes(response.status)) return 'GitHub 暂时限制了访问，请稍后再试'
  if (!response.ok) throw new Error('无法检查更新')
  const { tag_name: tag } = await response.json()
  if (!tag) throw new Error('缺少版本标签')
  const latest = tag.replace(/^v/i, '')
  if (version === '0.0.0' || !validateStrict(latest)) return '最新发布版本为 ' + tag
  return compare(latest, version, '>') ? '发现新版本 ' + tag : '当前没有可用更新'
}
