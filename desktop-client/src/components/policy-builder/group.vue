<template>
  <section class="policy-group" :class="{ 'nested-group': depth > 0 }">
    <header class="policy-group-heading"><span>{{ depth ? '条件分组' : '接收者需要' }}</span><div class="policy-match" aria-label="条件匹配方式"><button type="button" :class="{ active: modelValue.operator === 'and' }" :aria-pressed="modelValue.operator === 'and'" @click="update({ operator: 'and' })">满足全部 <small>AND</small></button><button type="button" :class="{ active: modelValue.operator === 'or' }" :aria-pressed="modelValue.operator === 'or'" @click="update({ operator: 'or' })">满足任一 <small>OR</small></button></div><button v-if="depth" type="button" class="policy-remove-group" @click="$emit('remove')">删除分组</button></header>
    <div class="policy-conditions">
      <template v-for="(child, index) in modelValue.children" :key="child.id">
        <policy-group v-if="child.kind === 'group'" :model-value="child" :attributes="attributes" :depth="depth + 1" @update:model-value="replace(index, $event)" @remove="remove(index)"/>
        <div v-else class="policy-condition">
          <el-select :model-value="child.dimension" filterable :aria-label="`第${index + 1}个条件的属性维度`" class="policy-dimension" @update:model-value="replace(index, { ...child, dimension: $event, values: [] })"><el-option v-for="dimension in dimensions" :key="dimension" :label="dimension" :value="dimension"/></el-select>
          <span class="policy-is">属于</span>
          <el-select :model-value="child.values" multiple filterable collapse-tags collapse-tags-tooltip :max-collapse-tags="2" :aria-label="`${child.dimension}属性值`" :placeholder="`选择${child.dimension}，可多选`" class="policy-values" @update:model-value="replace(index, { ...child, values: $event })"><el-option v-for="attribute in attributes.filter(a => a.attributeName === child.dimension)" :key="attribute.attributeId" :label="attribute.attributeValue" :value="String(attribute.attributeId)"/></el-select>
          <button type="button" class="policy-remove" :aria-label="`删除${child.dimension}条件`" @click="remove(index)"><el-icon><Close /></el-icon></button>
        </div>
      </template>
      <p v-if="!modelValue.children.length" class="policy-empty">暂无条件</p>
    </div>
    <footer class="policy-group-actions"><button type="button" @click="addCondition"><el-icon><Plus /></el-icon>添加条件</button><button v-if="depth < 3" type="button" @click="addGroup"><el-icon><FolderAdd /></el-icon>添加分组</button></footer>
  </section>
</template>
<script setup>
import { X as Close, Plus, FolderPlus as FolderAdd } from '@lucide/vue'
import { computed } from 'vue'
import { createCondition, createGroup } from '@/utils/cpabe/policy'
defineOptions({ name: 'PolicyGroup' })
const props = defineProps({ modelValue: { type: Object, required: true }, attributes: { type: Array, required: true }, depth: { type: Number, default: 0 } })
const emit = defineEmits(['update:modelValue', 'remove'])
const preferred = ['医院', '科室', '职称', '协作角色', '授权状态', '姓名']
const dimensions = computed(() => [...new Set(props.attributes.map(a => a.attributeName))].sort((a,b) => preferred.indexOf(a) - preferred.indexOf(b)))
const update = patch => emit('update:modelValue', { ...props.modelValue, ...patch })
const replace = (index, child) => update({ children: props.modelValue.children.map((item, i) => i === index ? child : item) })
const remove = index => update({ children: props.modelValue.children.filter((_, i) => i !== index) })
const addCondition = () => update({ children: [...props.modelValue.children, createCondition(dimensions.value.find(d => !props.modelValue.children.some(c => c.dimension === d)) || dimensions.value[0])] })
const addGroup = () => update({ children: [...props.modelValue.children, createGroup()] })
</script>
