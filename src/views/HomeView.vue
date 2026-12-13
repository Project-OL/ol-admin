<script setup lang="ts">
import MouseInteractiveHero from '@/components/home/MouseInteractiveHero.vue'
import AdminOverviewDashboard from '@/components/home/AdminOverviewDashboard.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
</script>

<template>
  <div>
    <MouseInteractiveHero :compact="auth.isSuperAdmin" />
    <!-- GET /admin/overview is SUPER_ADMIN-only -->
    <AdminOverviewDashboard v-if="auth.isSuperAdmin" />
  </div>
</template>
