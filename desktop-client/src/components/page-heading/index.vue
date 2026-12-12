<template>
  <header class="page-heading">
    <h1>{{ title }}</h1>
    <slot />
  </header>
</template>

<script setup>
defineProps({ title: { type: String, required: true } })
</script>
