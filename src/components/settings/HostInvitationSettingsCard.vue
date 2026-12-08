<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { format, parseISO } from 'date-fns'
import { hostInvitationApi } from '@/api/hostInvitation'
import { showToast } from '@/utils/toast'
import type { HostInvitationConfigDto } from '@/types/hostInvitation'

const saved = ref<HostInvitationConfigDto | null>(null)
const form = reactive({ enabled: false, liveDailyCapMinutes: 180 })
const loading = ref(false)
const saving = ref(false)
const error = ref('')

function apply(cfg: HostInvitationConfigDto) {
  saved.value = cfg
  form.enabled = cfg.enabled
  form.liveDailyCapMinutes = cfg.liveDailyCapMinutes
}

function formatDt(value: string | null | undefined) {
  if (!value) return '—'
  try {
    return format(parseISO(value), 'dd MMM yyyy HH:mm')
  } catch {
    return value
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await hostInvitationApi.getConfig()
    apply(data)
  } catch {
    error.value = 'Failed to load Host Invitation Bonus settings.'
  } finally {
    loading.value = false
  }
}

async function save() {
  const minutes = Number(form.liveDailyCapMinutes)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
    error.value = 'Live minutes per day must be a whole number from 1 to 1440.'
    return
  }
  if (saved.value && !saved.value.enabled && form.enabled) {
    const ok = window.confirm(
      'Turn the Host Invitation Bonus on? Inviters start receiving points automatically, including for tasks their invited hosts already completed.',
    )
    if (!ok) return
  }
  saving.value = true
  error.value = ''
  try {
    const { data } = await hostInvitationApi.updateConfig({
      enabled: form.enabled,
      liveDailyCapMinutes: minutes,
    })
    apply(data)
    showToast('Host Invitation Bonus settings saved.', 'success')
  } catch {
    error.value = 'Failed to save Host Invitation Bonus settings.'
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="admin-card max-w-3xl space-y-3">
    <div>
      <h2 class="text-sm font-semibold text-admin-text">Host Invitation Bonus</h2>
      <p class="mt-0.5 text-xs text-admin-subtext">
        Inviters earn up to 200,000 points per invited host: face verification, 14 / 60 / 180
        live hours, and 100K → 3M receiving (each stage counts from zero after the previous one).
        Paid automatically. Off: invitations are still recorded at signup, nothing is paid; turning
        it back on pays whatever was reached meanwhile.
      </p>
    </div>

    <div v-if="loading" class="py-2 text-xs text-admin-subtext">Loading…</div>
    <div v-else class="grid gap-2 sm:grid-cols-3">
      <label class="flex items-center gap-1.5 self-end pb-1 text-xs text-admin-text">
        <input
          v-model="form.enabled"
          type="checkbox"
          class="rounded border-admin-border"
          :disabled="saving"
        />
        Enabled
      </label>
      <div>
        <label class="mb-0.5 block text-[11px] text-admin-subtext">
          Live minutes counted per day (UTC)
        </label>
        <input
          v-model.number="form.liveDailyCapMinutes"
          type="number"
          min="1"
          max="1440"
          step="1"
          class="admin-input w-full"
          :disabled="saving"
        />
      </div>
    </div>

    <p class="text-xs text-admin-subtext">Last updated: {{ formatDt(saved?.updatedAt ?? null) }}</p>
    <p v-if="error" class="text-xs text-admin-danger">{{ error }}</p>

    <div>
      <button type="button" class="admin-btn-primary" :disabled="saving || loading" @click="save">
        {{ saving ? 'Saving…' : 'Save invitation bonus' }}
      </button>
    </div>
  </div>
</template>
