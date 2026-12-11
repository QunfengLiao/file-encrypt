let nextId = 0
const id = () => `policy-${++nextId}`
export const createCondition = (dimension = '科室') => ({ id: id(), kind: 'condition', dimension, values: [] })
export const createGroup = () => ({ id: id(), kind: 'group', operator: 'and', children: [createCondition()] })

// Multi-value conditions are OR branches. Groups preserve AND/OR and child order.
export function policyToDirectory(group, attributes) {
  const catalog = new Map(attributes.map(item => [String(item.attributeId), item]))
  const visit = node => {
    if (node.kind === 'group') {
      if (!['and', 'or'].includes(node.operator)) throw new Error('请选择分组的匹配方式')
      if (!node.children?.length) throw new Error('条件分组不能为空，请添加条件或删除空分组')
      const children = node.children.map(visit)
      return children.length === 1 ? children[0] : { attributeId: node.operator, children }
    }
    if (!node.dimension || !node.values?.length) throw new Error(`请选择${node.dimension || '条件'}的属性值`)
    const values = [...new Set(node.values.map(String))]
    const children = values.map(value => {
      if (catalog.get(value)?.attributeName !== node.dimension) throw new Error(`${node.dimension}中有失效属性，请重新选择`)
      return { attributeId: value, children: [] }
    })
    return children.length === 1 ? children[0] : { attributeId: 'or', children }
  }
  return [visit(group)]
}

export function directoryToStrategy(directory) {
  const visit = node => {
    if (!node) throw new Error('请先配置访问条件')
    if (node.children?.length) {
      if (!['and', 'or'].includes(node.attributeId)) throw new Error('条件分组必须为 AND 或 OR')
      if (node.children.length === 1) return visit(node.children[0])
      return `( ${node.children.map(visit).join(` ${node.attributeId} `)} )`
    }
    if (!node.attributeId || ['and', 'or'].includes(node.attributeId)) throw new Error('请选择完整的属性条件')
    return node.attributeId
  }
  return encodeURIComponent(visit(directory?.[0]))
}

export function describePolicy(group, attributes) {
  const names = new Map(attributes.map(a => [String(a.attributeId), a.attributeValue]))
  const visit = node => node.kind === 'group'
    ? `（${node.children.map(visit).join(node.operator === 'and' ? ' 且 ' : ' 或 ')}）`
    : `${node.dimension || '未选条件'}：${node.values.length ? node.values.map(v => names.get(String(v)) || '失效属性').join(' / ') : '待选择'}`
  return visit(group)
}

export function graphToAccessTree(nodes = [], links = []) {
  if (!nodes.length) return null
  const children = new Map(), targets = new Set()
  links.forEach(link => {
    const source = String(link.source), target = String(link.target)
    if (!children.has(source)) children.set(source, [])
    children.get(source).push(target)
    targets.add(target)
  })
  const byId = new Map(nodes.map(node => [String(node.name), node]))
  const roots = nodes.filter(node => !targets.has(String(node.name)))
  if (roots.length !== 1) return null
  const visited = new Set()
  const visit = key => {
    if (visited.has(key) || !byId.has(key)) throw new Error('策略树结构无效')
    visited.add(key)
    const raw = byId.get(key)
    const info = String(raw.info || raw.name)
    const logic = info.toLowerCase()
    const match = info.match(/^(.+?)[(（](.*)[)）]$/)
    return {
      name: logic === 'and' ? '全部满足' : logic === 'or' ? '满足任一' : match ? match[2] : info,
      detail: ['and', 'or'].includes(logic) ? logic.toUpperCase() : match ? match[1] : '身份属性',
      kind: ['and', 'or'].includes(logic) ? 'logic' : 'attribute',
      children: (children.get(key) || []).map(visit),
    }
  }
  try { return visit(String(roots[0].name)) } catch { return null }
}

export function attributesToAccessTree(attributes, name) {
  const groups = new Map()
  attributes.forEach(attribute => {
    if (!groups.has(attribute.attributeName)) groups.set(attribute.attributeName, [])
    groups.get(attribute.attributeName).push({ name: attribute.attributeValue, detail: '已分配属性', kind: 'attribute' })
  })
  return { name: name || '我的身份', detail: `${attributes.length} 项身份属性`, kind: 'identity', children: [...groups].map(([dimension, children]) => ({ name: dimension, detail: '属性维度', kind: 'dimension', children })) }
}
