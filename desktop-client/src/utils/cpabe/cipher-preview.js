export function formatHex(bytes) {
  return Array.from({ length: Math.ceil(bytes.length / 16) }, (_, row) => {
    const chunk = bytes.slice(row * 16, row * 16 + 16)
    const hex = [...chunk].map(b => b.toString(16).padStart(2, '0')).join(' ')
    const ascii = [...chunk].map(b => b >= 32 && b <= 126 ? String.fromCharCode(b) : '.').join('')
    return `${(row * 16).toString(16).padStart(8, '0')}  ${hex.padEnd(47)}  ${ascii}`
  }).join('\n')
}

// Read a bounded prefix of the existing authenticated download, never a fabricated sample.
export async function readCipherPrefix(url, token, { fetcher = fetch, limit = 512, signal } = {}) {
  const response = await fetcher(url, { headers: { Authorization: token, Range: `bytes=0-${limit - 1}` }, signal })
  if (!response.ok) throw new Error(`文件读取失败（HTTP ${response.status}）`)
  if (response.headers.get('content-type')?.includes('json')) {
    const result = await response.json()
    throw new Error(result.message || '服务未返回文件，请刷新共享列表后重试')
  }
  if (!response.body) throw new Error('没有可读取的文件内容')
  const reader = response.body.getReader(), bytes = new Uint8Array(limit)
  let size = 0
  try {
    while (size < limit) {
      const { done, value } = await reader.read()
      if (done) break
      const part = value.subarray(0, limit - size)
      bytes.set(part, size)
      size += part.length
    }
  } finally { await reader.cancel().catch(() => {}) }
  if (!size) throw new Error('文件内容为空')
  const range = response.headers.get('content-range')
  const length = range ? Number(range.split('/')[1]) : response.status === 200 ? Number(response.headers.get('content-length')) : 0
  return { bytes: bytes.slice(0, size), total: Number.isFinite(length) && length > 0 ? length : null }
}
