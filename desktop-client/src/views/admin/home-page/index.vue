<template>
  <section>
    <PageHeading :title="workspacePageTitle('AdminHome', user.isHospitalAdmin)" />
    <AppointmentHistory v-if="user.isHospitalAdmin" admin />
  </section>
</template>
<script setup>
import PageHeading from '@/components/page-heading/index.vue'
import { workspacePageTitle } from '@/utils/workspace'
import { useUserStore } from '@/stores/user'
import AppointmentHistory from '@/components/appointments/AppointmentHistory.vue'
const user = useUserStore()
</script>
