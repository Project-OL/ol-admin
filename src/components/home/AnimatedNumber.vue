<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'

const props = defineProps<{
  value: number | null
  format?: 'int' | 'usd' | 'money'
  currency?: string
}>()

const shown = ref(0)
let raf = 0

/** Ease from the current number to the new one (count-up on load and on refresh). */
watch(
  () => props.value,
  (to) => {
    cancelAnimationFrame(raf)
    if (to == null || !Number.isFinite(to)) return
    const from = shown.value
    const start = performance.now()
    const dur = 900
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / dur)
      const eased = 1 - Math.pow(1 - p, 3)
      shown.value = from + (to - from) * eased
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
  },
  { immediate: true },
)
onUnmounted(() => cancelAnimationFrame(raf))

const text = computed(() => {
  if (props.value == null || !Number.isFinite(props.value)) return '—'
  const v = shown.value
  if (props.format === 'usd') {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)
  }
  if (props.format === 'money') {
    const c = props.currency ?? 'INR'
    return new Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: c,
      maximumFractionDigits: 0,
    }).format(v)
  }
  return new Intl.NumberFormat('en-IN').format(Math.round(v))
})
</script>

<template>
  <span>{{ text }}</span>
</template>
