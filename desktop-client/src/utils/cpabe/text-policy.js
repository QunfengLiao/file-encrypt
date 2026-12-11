// Convert readable input into the same ID-based tree used by the condition editor.
// AND binds more tightly than OR. Parentheses may override that precedence.
export function parsePolicyText(input, attributes) {
  const text = String(input || '').replace(/（/g, '(').replace(/）/g, ')').replace(/：/g, ':').trim()
  if (!text) throw new Error('请输入访问策略，例如：科室:心血管内科 and 医院:青岚区人民医院')
  const tokens = []
  const separator = /\(|\)|(?<![^\s()])(?:and|or)(?![^\s()])|&&|\|\|/gi
  let start = 0
  for (const match of text.matchAll(separator)) {
    const value = text.slice(start, match.index).trim()
    if (value) tokens.push({ value, at: start + 1, attribute: true })
    tokens.push({ value: match[0].toLowerCase().replace('&&', 'and').replace('||', 'or'), at: match.index + 1 })
    start = match.index + match[0].length
  }
  if (text.slice(start).trim()) tokens.push({ value: text.slice(start).trim(), at: start + 1, attribute: true })
  let cursor = 0
  const fail = message => { throw new Error(`第 ${tokens[cursor]?.at || text.length + 1} 个字符附近：${message}`) }
  const combine = (operator, children) => children.length === 1 ? children[0] : { attributeId: operator, children }
  const primary = () => {
    const token = tokens[cursor]
    if (!token) return fail('缺少属性条件')
    if (token.value === '(') {
      cursor++
      const node = expression()
      if (tokens[cursor]?.value !== ')') return fail('缺少右括号 )')
      cursor++
      return node
    }
    if (!token.attribute) return fail('这里需要一个属性条件')
    cursor++
    const colon = token.value.indexOf(':')
    const dimension = token.value.slice(0, colon).trim(), value = token.value.slice(colon + 1).trim()
    const matches = attributes.filter(a => colon < 0
      ? String(a.attributeId) === token.value
      : a.attributeName === dimension && a.attributeValue === value)
    if (matches.length !== 1) {
      if (colon < 0) throw new Error(`“${token.value}”不是有效属性，请使用“属性维度:属性值”`)
      throw new Error(`未找到属性“${dimension}:${value}”，请核对属性字典中的名称和值`)
    }
    return { attributeId: String(matches[0].attributeId), children: [] }
  }
  const conjunction = () => {
    const children = [primary()]
    while (tokens[cursor]?.value === 'and') { cursor++; children.push(primary()) }
    return combine('and', children)
  }
  const expression = () => {
    const children = [conjunction()]
    while (tokens[cursor]?.value === 'or') { cursor++; children.push(conjunction()) }
    return combine('or', children)
  }
  const root = expression()
  if (cursor !== tokens.length) fail('多余的括号或缺少 AND / OR')
  return [root]
}
