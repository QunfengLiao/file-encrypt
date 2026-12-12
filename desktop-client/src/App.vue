<template>
  <MotionConfig reduced-motion="user" :skip-animations="reduce">
    <el-config-provider :locale="zhCn"><router-view /></el-config-provider>
  </MotionConfig>
</template>
<script setup>
import { MotionConfig, useReducedMotion } from 'motion-v'
import { RouterView } from 'vue-router'
import { ElConfigProvider } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'

const reduce = useReducedMotion()
</script>
