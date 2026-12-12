<template>
  <el-radio-group v-model="current">
    <el-radio-button v-for="item in options" :key="item.value" :value="item.value">
      <motion.span v-if="current === item.value" class="tab-indicator" :layoutId="indicator" :transition="slide" aria-hidden="true" />
      {{ item.label }}<span v-if="item.count != null">（{{ item.count }}）</span>
    </el-radio-button>
  </el-radio-group>
</template>

<script setup>
import { useId } from 'vue'
import { motion } from 'motion-v'
import { slide } from '@/utils/workspace/motion'

const current = defineModel({ required: true })
defineProps({ options: { type: Array, required: true } })
const indicator = useId()
</script>
