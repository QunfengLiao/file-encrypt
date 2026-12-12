<template>
	<div class="attribute-container">
		<div v-for="(item, index) in selectedItems" :key="item.id" class="attribute-item">
			<!-- 第一个下拉框：选择属性名 -->
			<el-select v-model="item.selectedAttribute" placeholder="请选择属性名" class="attribute-select"
				@change="handleAttributeChange(item)">
				<el-option v-for="attr in availableAttributes" :key="attr.attributeId" :label="attr.attributeName"
					:value="attr.attributeName" />
			</el-select>

			<!-- 第二个下拉框：选择属性值 -->
			<el-select v-model="item.value" placeholder="请选择属性值" class="value-select"
				:disabled="!item.selectedAttribute" @change="handleValueChange(item)">
				<el-option v-for="val in getAttributeValues(item.selectedAttribute)" :key="val.attributeId"
					:label="val.attributeValue" :value="val.attributeValue" />
			</el-select>

			<div class="action-buttons">
				<el-button type="primary" aria-label="添加一项属性" circle plain :icon="Plus" @click="addItem" />
				<el-button v-show="selectedItems.length > 1" type="danger" aria-label="移除此项属性" circle plain :icon="Minus" @click="removeItem(index)" />
			</div>
		</div>
	</div>
</template>

<script setup>
import { Plus, Minus } from '@lucide/vue'
import { ref, computed, watch, onMounted } from 'vue'
import { ElSelect, ElOption, ElButton } from 'element-plus'

const props = defineProps({
	attributeList: {
		type: Array,
		required: true
	},
	modelValue: {
		type: Array,
		default: () => []
	}
})

const emit = defineEmits(['update:modelValue'])

// 计算属性：整理属性列表为 { 属性名: [{ attributeId, attributeValue }, ...] }
const attributes = computed(() => {
	const map = {};
	props.attributeList.forEach(({ attributeId, attributeName, attributeValue }) => {
		if (!map[attributeName]) {
			map[attributeName] = [];
		}
		map[attributeName].push({ attributeId, attributeValue });
	});
	return map;
});

// 获取所有属性名称
const availableAttributes = computed(() => {
	const uniqueAttrs = {};
	props.attributeList.forEach(({ attributeId, attributeName }) => {
		if (!uniqueAttrs[attributeName]) {
			uniqueAttrs[attributeName] = { attributeId, attributeName };
		}
	});
	return Object.values(uniqueAttrs);
})

// 选中的属性集合
const selectedItems = ref([
	{ id: Date.now(), selectedAttribute: '', value: '', attributeId: '' }
])

// 获取属性值列表
const getAttributeValues = (attributeName) => {
	return attributes.value[attributeName] || []
}

// 处理属性选择
const handleAttributeChange = (item) => {
	// 清除之前的值
	item.value = '';
	
	// 查找属性ID
	const attributeOptions = getAttributeValues(item.selectedAttribute);
	
	// 如果有可选值，选择第一个
	if (attributeOptions.length > 0) {
		item.value = attributeOptions[0].attributeValue;
		// 更新attributeId - 使用第一个选项的attributeId
		item.attributeId = attributeOptions[0].attributeId;
	} else {
		item.attributeId = '';
	}
	
	// 触发更新
	updateModelValue();
}

// 处理属性值变化
const handleValueChange = (item) => {
	// 从可用的属性值中找到选择的值，更新attributeId
	const valueOptions = getAttributeValues(item.selectedAttribute);
	const selectedValueOption = valueOptions.find(opt => opt.attributeValue === item.value);
	
	if (selectedValueOption) {
		item.attributeId = selectedValueOption.attributeId;
	} else {
		item.attributeId = '';
	}
	
	// 触发更新
	updateModelValue();
}

// 更新modelValue
const updateModelValue = () => {
	const ids = selectedItems.value
		.filter(item => item.attributeId)
		.map(item => item.attributeId);
	
	emit('update:modelValue', ids);
}

// 根据attributeId查找对应的属性名和属性值
const findAttributeInfo = (attributeId) => {
	const attribute = props.attributeList.find(attr => attr.attributeId === attributeId);
	if (!attribute) return { attributeName: '', attributeValue: '' };
	return {
		attributeName: attribute.attributeName,
		attributeValue: attribute.attributeValue
	};
}

// 初始化选中项
const initializeSelectedItems = () => {
	if (props.modelValue && props.modelValue.length) {
		// 清空默认项
		selectedItems.value = [];
		
		// 为每个attributeId创建一个项
		props.modelValue.forEach(attributeId => {
			const attribute = props.attributeList.find(attr => attr.attributeId === attributeId);
			if (attribute) {
				selectedItems.value.push({
					id: Date.now() + Math.random(),
					selectedAttribute: attribute.attributeName,
					value: attribute.attributeValue,
					attributeId: attributeId
				});
			}
		});
		
		// 如果没有有效项，则添加一个空项
		if (selectedItems.value.length === 0) {
			selectedItems.value = [{ 
				id: Date.now(), 
				selectedAttribute: '', 
				value: '', 
				attributeId: '' 
			}];
		}
	} else {
		// 如果modelValue为空，重置为一个空项
		selectedItems.value = [{ 
			id: Date.now(), 
			selectedAttribute: '', 
			value: '', 
			attributeId: '' 
		}];
	}
}

// 监听modelValue变化
watch(() => props.modelValue, (newValue, oldValue) => {
    // 只有当新值和旧值不同时才更新
    if (JSON.stringify(newValue) !== JSON.stringify(oldValue)) {
        initializeSelectedItems();
    }
}, { immediate: true });

// 增加新属性项
const addItem = () => {
	selectedItems.value.push({
		id: Date.now(),
		selectedAttribute: '',
		value: '',
		attributeId: ''
	});
}

// 删除属性项
const removeItem = (index) => {
	selectedItems.value.splice(index, 1);
	// 当删除项时更新modelValue
	updateModelValue();
}

// 重置方法
const reset = () => {
  selectedItems.value = [
	{
		id: Date.now(),
		selectedAttribute: '',
		value: '',
		attributeId: ''
	}
  ];
  // 重置时也要更新modelValue
  updateModelValue();
}

// 组件挂载时初始化
onMounted(() => {
	initializeSelectedItems();
});

defineExpose({ reset });
</script>
<style scoped>
.attribute-container {
	width: 100%;
	display: flex;
	flex-direction: column;
	gap: 10px;
}

.attribute-item {
	display: flex;
	align-items: center;
	gap: 10px;
}

.attribute-select,
.value-select {
	min-width: 0;
	flex: 1;
}

.action-buttons {
	display: flex;
	gap: 5px;
}

.action-buttons .el-button { margin: 0; }

@media (max-width: 500px) {
	.attribute-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; }
	.action-buttons { grid-area: 1 / 2 / 3 / 3; }
}
</style>
