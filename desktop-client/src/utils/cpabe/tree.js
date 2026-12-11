// Keep child order: CP-ABE ciphertext rows depend on it, not just on the policy.
export function toCryptoTree(source) {
    if (!source || !Array.isArray(source.nodes) || !Number.isInteger(source.root)) {
        throw new Error('访问策略树格式无效')
    }
    const nodes = []
    const visited = new Set()
    const visit = (index) => {
        if (!Number.isInteger(index) || !source.nodes[index] || visited.has(index)) {
            throw new Error('访问策略树包含无效索引或重复节点')
        }
        visited.add(index)
        const node = source.nodes[index]
        const target = nodes.length
        const result = { __type: 'com.example.Node' }
        nodes.push(result)
        if (node.children?.length) {
            const count = node.children.length
            if (!node.gate || node.gate[1] !== count || ![1, count].includes(node.gate[0])) {
                throw new Error('访问策略仅支持有效的 AND / OR 条件')
            }
            result.gate = [...node.gate]
            result.children = node.children.map(visit)
        } else {
            if (typeof node.att !== 'string' || !node.att.trim()) {
                throw new Error('访问策略包含空属性')
            }
            result.att = encodeURIComponent(node.att)
        }
        return target
    }
    visit(source.root)
    return { __type: 'com.example.Tree', root: 0, nodes }
}

export function directoryToCryptoTree(directory) {
    const nodes = []
    const visit = (entry) => {
        if (!entry) throw new Error('请先配置访问策略')
        const index = nodes.length
        const node = {}
        nodes.push(node)
        if (entry.children?.length) {
            if (!['and', 'or'].includes(entry.attributeId)) throw new Error('请选择 AND 或 OR 条件')
            node.children = entry.children.map(visit)
            node.gate = [entry.attributeId === 'and' ? node.children.length : 1, node.children.length]
        } else {
            node.att = entry.attributeId
        }
        return index
    }
    return toCryptoTree({ root: visit(directory?.[0]), nodes })
}
