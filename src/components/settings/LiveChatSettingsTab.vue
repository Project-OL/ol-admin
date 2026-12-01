<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { format, parseISO } from 'date-fns'
import { systemSettingsApi } from '@/api/systemSettings'
import type { LiveChatConfigDto } from '@/types/systemRates'
import { apiErrorMessage } from '@/utils/apiError'
import { showToast } from '@/utils/toast'

const MIN_COST = 1
const MAX_COST = 1_000_000

const saved = ref<LiveChatConfigDto | null>(null)
const costInput = ref<number | string>('')
const loading = ref(false)
const loadError = ref('')
const saving = ref(false)
const saveError = ref('')

const parsedCost = computed(() => {
  const n = Number(costInput.value)
  return Number.isInteger(n) ? n : NaN
})

const validationError = computed(() => {
  if (costInput.value === '' || Number.isNaN(parsedCost.value)) return 'Enter a whole number of coins.'
  if (parsedCost.value < MIN_COST || parsedCost.value > MAX_COST) {
    return `Must be between ${MIN_COST.toLocaleString()} and ${MAX_COST.toLocaleString()} coins.`
  }
  return ''
})

const unchanged = computed(() => saved.value?.globalMessageCostCoins === parsedCost.value)

function apply(data: LiveChatConfigDto) {
  saved.value = data
  costInput.value = data.globalMessageCostCoins
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const { data } = await systemSettingsApi.getLiveChatConfig()
    apply(data)
  } catch (e) {
    loadError.value = apiErrorMessage(e, 'Could not load live chat settings.')
  } finally {
    loading.value = false
  }
}

function formatDt(iso: string | null | undefined) {
  if (!iso) return '—'
  try {
    return format(parseISO(iso), 'dd MMM yyyy HH:mm')
  } catch {
    return iso
  }
}

async function save() {
  saveError.value = ''
  if (validationError.value) {
    saveError.value = validationError.value
    return
  }
  if (unchanged.value) return
  const from = saved.value?.globalMessageCostCoins
  const to = parsedCost.value
  const ok = window.confirm(
    `Change the global message price from ${from?.toLocaleString() ?? '?'} to ${to.toLocaleString()} coins?\n\n` +
      'It applies to the very next global message sent by any user.',
  )
  if (!ok) return
  saving.value = true
  try {
    const { data } = await systemSettingsApi.updateLiveChatConfig({ globalMessageCostCoins: to })
    apply(data)
    showToast(`Global message price set to ${data.globalMessageCostCoins.toLocaleString()} coins.`, 'success')
  } catch (e) {
    saveError.value = apiErrorMessage(e, 'Could not save live chat settings.')
    showToast(saveError.value, 'error')
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-if="loading" class="admin-card py-6 text-center text-xs text-admin-subtext">
    Loading live chat settings…
  </div>

  <div v-else-if="loadError" class="admin-card space-y-2">
    <p class="text-xs text-admin-danger">{{ loadError }}</p>
    <button type="button" class="admin-btn-secondary text-xs" @click="load">Retry</button>
  </div>

  <section v-else class="admin-card max-w-xl space-y-3">
    <div>
      <h2 class="text-sm font-semibold text-admin-text">Global message price</h2>
      <p class="mt-0.5 text-xs text-admin-subtext">
        Coins charged each time a user sends a global message from a live room (shown to every
        live room). The same amount counts toward the sender's wealth level. Changes apply to the
        next message.
      </p>
    </div>

    <form class="grid grid-cols-1 gap-2 sm:grid-cols-2" @submit.prevent="save">
      <div>
        <label for="global-msg-cost" class="mb-0.5 block text-[11px] text-admin-subtext">
          Price (coins)
        </label>
        <input
          id="global-msg-cost"
          v-model="costInput"
          type="number"
          class="admin-input"
          :min="MIN_COST"
          :max="MAX_COST"
          step="1"
          :disabled="saving"
        />
      </div>

      <dl
        class="grid grid-cols-1 gap-2 rounded-md bg-admin-bg px-2.5 py-2 text-xs sm:col-span-2 sm:grid-cols-2"
      >
        <div>
          <dt class="text-xs text-admin-subtext">Current price</dt>
          <dd class="font-medium text-admin-text">
            {{ saved ? `${saved.globalMessageCostCoins.toLocaleString()} coins` : '—' }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-admin-subtext">Last updated</dt>
          <dd class="font-medium text-admin-text">{{ formatDt(saved?.updatedAt ?? null) }}</dd>
        </div>
      </dl>

      <p class="text-xs text-admin-warn sm:col-span-2">
        The app's chat box hint text may still show the old price until the app reads this setting.
      </p>

      <p v-if="saveError" class="text-xs text-admin-danger sm:col-span-2">{{ saveError }}</p>

      <div class="sm:col-span-2">
        <button
          type="submit"
          class="admin-btn-primary"
          :disabled="saving || !!validationError || unchanged"
        >
          {{ saving ? 'Saving…' : 'Save price' }}
        </button>
      </div>
    </form>
  </section>
</template>
