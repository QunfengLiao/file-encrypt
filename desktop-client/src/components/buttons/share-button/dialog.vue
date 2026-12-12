<template>
	<ul class="directory-tree">
		<li v-for="(node, index) in tree" :key="node.id">
			<div class="node-container">
				<div class="node-content">
					<el-select v-model="selectedOptions[index]" placeholder="请选择" class="attribute-select"
						:disabled="hasChildren(node)" @change="handleAttributeChange(index, node)">
						<el-option v-for="attr in filteredAttributes(node)" :key="attr.attributeName"
							:label="attr.attributeName" :value="attr.attributeName" />
					</el-select>

					<el-select v-model="node.attributeId" placeholder="请选择" class="value-select"
						@change="emitValueChange(node)">
						<el-option v-for="child in getAttributeValues(selectedOptions[index])" :key="child.attributeId"
							:label="child.attributeValue" :value="child.attributeId" />
					</el-select>

					<el-button-group class="action-buttons">
						<el-button type="primary" :icon="Plus" @click="emitAddChild(node)" />
						<el-button v-show="node.name !== 'Node 1'" type="danger" :icon="Minus"
							@click="emitDeleteNode(node)" />
					</el-button-group>
				</div>

				<directory-tree v-if="node.children?.length" :tree="node.children" :treeData="treeData"
					class="child-tree" @update-node="(payload) => $emit('update-node', payload)"
					@add-child="(parentId) => $emit('add-child', parentId)"
					@delete-node="(nodeId) => $emit('delete-node', nodeId)" />
			</div>
		</li>
	</ul>
</template>

<script setup>
import { Plus, Minus } from '@lucide/vue'
defineOptions({
	name: 'DirectoryTree'
})

import { ref, watch, onMounted } from 'vue'
import { ElSelect, ElOption, ElButton, ElButtonGroup } from 'element-plus'

const props = defineProps({
	tree: {
		type: Array,
		required: true
	},
	treeData: {
		type: Object,
		required: true
	}
})

const emit = defineEmits(['update-node', 'add-child', 'delete-node'])

// 存储每个节点选中的属性名称
const selectedOptions = ref([])

// 通过attributeId查找对应的attributeName
const findAttributeNameById = (attributeId) => {
	if (!attributeId) return '';

	// 搜索所有属性及其数据
	for (const attribute of props.treeData) {
		const matchingValue = attribute.data.find(item => item.attributeId === attributeId);
		if (matchingValue) {
			return attribute.attributeName;
		}
	}
	return '';
};

// 获取属性值选项
const getAttributeValues = (attributeName) => {
	const attributeData = props.treeData.find(attr => attr.attributeName === attributeName)
	return attributeData ? attributeData.data : []
}

// 属性选择变化处理
const handleAttributeChange = (index, node) => {
	const selectedAttr = selectedOptions.value[index]
	const attributeData = props.treeData.find(attr => attr.attributeName === selectedAttr)

	if (attributeData?.data.length) {
		emit('update-node', {
			nodeId: node.id,
			attributeId: attributeData.data[0].attributeId
		})
	}
}

// 值选择变化处理
const emitValueChange = (node) => {
	emit('update-node', {
		nodeId: node.id,
		attributeId: node.attributeId
	})
}

// 触发添加子节点事件
const emitAddChild = (parentNode) => {
	emit('add-child', parentNode.id)
}

// 触发删除节点事件
const emitDeleteNode = (nodeToDelete) => {
	emit('delete-node', nodeToDelete.id)
}

// 辅助方法保持不变
const hasChildren = (node) => node.children?.length > 0
const filteredAttributes = (node) => props.treeData.filter(attr => true)

// 初始化selectedOptions并深度监听tree变化
watch(() => JSON.stringify(props.tree), () => {
	selectedOptions.value = props.tree.map(node => {
		// 如果节点有子节点，默认为'逻辑'
		if (node.children?.length) {
			return '逻辑';
		}
		// 否则，根据attributeId查找对应的attributeName
		return findAttributeNameById(node.attributeId);
	});
}, { immediate: true });

// 确保在组件挂载后初始化
onMounted(() => {
	// 遍历树并设置初始选择
	selectedOptions.value = props.tree.map(node => {
		if (node.children?.length) {
			return '逻辑';
		}
		return findAttributeNameById(node.attributeId);
	});
});
</script>

<style scoped>
.directory-tree {
	list-style: none;
	padding-left: 20px;
	margin: 0;
}

.node-container {
	margin: 8px 0;
}

.node-content {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 8px;
	background: var(--hover);
	border-radius: 4px;
}

.attribute-select,
.value-select {
	width: 140px;
}

.action-buttons {
	margin-left: auto;
}

.child-tree {
	margin-left: 24px;
	border-left: 2px solid var(--line);
	padding-left: 16px;
}

.node-label {
	font-weight: 500;
	color: var(--muted);
}
</style>
