<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import type { SectionTab } from '@/constants/sectionTabs'

const props = defineProps<{ tabs: SectionTab[] }>()
const route = useRoute()
const auth = useAuthStore()

/** Only the sub-pages this admin may open (same rule as the router guard). */
const visible = computed(() => props.tabs.filter((t) => auth.canAccessView(t.viewName)))
</script>

<template>
  <nav v-if="visible.length > 1" class="mb-4 flex flex-wrap gap-1 rounded-xl border border-admin-border bg-admin-surface p-1">
    <RouterLink
      v-for="t in visible"
      :key="t.to"
      :to="t.to"
      :class="[
        'rounded-lg px-4 py-2 text-sm font-medium transition-colors',
        route.path === t.to || route.path.startsWith(`${t.to}/`)
          ? 'bg-admin-accent text-white shadow-sm'
          : 'text-admin-subtext hover:bg-admin-bg hover:text-admin-text',
      ]"
    >
      {{ t.label }}
    </RouterLink>
  </nav>
</template>
