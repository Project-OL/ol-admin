<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { format, parseISO } from 'date-fns'
import { hostInvitationApi } from '@/api/hostInvitation'
import { showToast } from '@/utils/toast'
import {
  HOST_INVITATION_TASK_LABELS,
  type HostInvitationAppEarningsColumn,
  type HostInvitationConfigDto,
} from '@/types/hostInvitation'

const REWARD_MIN = 1
const REWARD_MAX = 10_000_000

const saved = ref<HostInvitationConfigDto | null>(null)
const form = reactive<{
  enabled: boolean
  liveDailyCapMinutes: number
  rewards: Record<string, number>
  appEarningsColumn: HostInvitationAppEarningsColumn
}>({ enabled: false, liveDailyCapMinutes: 180, rewards: {}, appEarningsColumn: 'INVITEE_RECEIVED' })
const loading = ref(false)
const saving = ref(false)
const error = ref('')

function apply(cfg: HostInvitationConfigDto) {
  saved.value = cfg
  form.enabled = cfg.enabled
  form.liveDailyCapMinutes = cfg.liveDailyCapMinutes
  form.appEarningsColumn = cfg.appEarningsColumn ?? 'INVITEE_RECEIVED'
  form.rewards = Object.fromEntries(
    HOST_INVITATION_TASK_LABELS.map((t) => [t.key, Number(cfg.taskRewards?.[t.key] ?? 0)]),
  )
}

const totalPoints = computed(() =>
  HOST_INVITATION_TASK_LABELS.reduce((s, t) => s + (Number(form.rewards[t.key]) || 0), 0),
)

const changedRewards = computed(() => {
  const out: Record<string, number> = {}
  for (const t of HOST_INVITATION_TASK_LABELS) {
    const v = Number(form.rewards[t.key])
    if (String(v) !== (saved.value?.taskRewards?.[t.key] ?? '')) out[t.key] = v
  }
  return out
})

function fmtPoints(n: number | string) {
  return Number(n).toLocaleString('en-US')
}

function fmtUsd(points: number) {
  return `$${(points / 10_000).toLocaleString('en-US', { maximumFractionDigits: 2 })}`
}

function isDefault(key: string) {
  return String(Number(form.rewards[key])) === saved.value?.defaultTaskRewards?.[key]
}

function resetToDefaults() {
  if (!saved.value) return
  for (const t of HOST_INVITATION_TASK_LABELS) {
    form.rewards[t.key] = Number(saved.value.defaultTaskRewards[t.key] ?? 0)
  }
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
  for (const t of HOST_INVITATION_TASK_LABELS) {
    const v = Number(form.rewards[t.key])
    if (!Number.isInteger(v) || v < REWARD_MIN || v > REWARD_MAX) {
      error.value = `${t.label}: reward must be a whole number of points from ${REWARD_MIN} to ${fmtPoints(REWARD_MAX)}.`
      return
    }
  }
  const rewardChanges = changedRewards.value
  const confirmations: string[] = []
  if (saved.value && !saved.value.enabled && form.enabled) {
    confirmations.push(
      'Turn the Host Invitation Bonus on? Inviters start receiving points automatically, including for tasks their invited hosts already completed.',
    )
  }
  const earningsColumnChanged =
    form.appEarningsColumn !== (saved.value?.appEarningsColumn ?? 'INVITEE_RECEIVED')
  if (earningsColumnChanged) {
    confirmations.push(
      form.appEarningsColumn === 'INVITER_REWARD'
        ? 'Show inviters the rewards they earned from each invited host in the app\'s "Earning" column? (Instead of the host\'s own gift / call receiving.) Applies within 5 minutes, no app update.'
        : 'Show the invited host\'s own gift / call receiving in the app\'s "Earning" column again? Applies within 5 minutes, no app update.',
    )
  }
  if (Object.keys(rewardChanges).length > 0) {
    confirmations.push(
      `Change ${Object.keys(rewardChanges).length} task reward(s)? New amounts apply to every payout from now on, including invitations already in progress; tasks already paid keep their amount. Max per invited host becomes ${fmtPoints(totalPoints.value)} points (${fmtUsd(totalPoints.value)}).`,
    )
  }
  if (confirmations.length > 0 && !window.confirm(confirmations.join('\n\n'))) return

  saving.value = true
  error.value = ''
  try {
    const { data } = await hostInvitationApi.updateConfig({
      enabled: form.enabled,
      liveDailyCapMinutes: minutes,
      appEarningsColumn: form.appEarningsColumn,
      ...(Object.keys(rewardChanges).length > 0 ? { taskRewards: rewardChanges } : {}),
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
        Inviters earn points for each invited host: face verification, 14 / 60 / 180 live hours
        (video rooms only) and 100K → 3M receiving (each stage counts from zero after the previous
        one). Paid automatically. Off: invitations are still recorded at signup, nothing is paid;
        turning it back on pays whatever was reached meanwhile.
      </p>
    </div>

    <div v-if="loading" class="py-2 text-xs text-admin-subtext">Loading…</div>
    <template v-else>
      <div class="grid gap-2 sm:grid-cols-3">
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
        <div>
          <label class="mb-0.5 block text-[11px] text-admin-subtext">
            App "Earning" column shows
          </label>
          <select v-model="form.appEarningsColumn" class="admin-input w-full" :disabled="saving">
            <option value="INVITEE_RECEIVED">Invited host's own receiving</option>
            <option value="INVITER_REWARD">Inviter's reward from that host</option>
          </select>
        </div>
      </div>
      <p class="text-[11px] text-admin-subtext">
        The "Earning" column in the app's invitation list. Admin pages always show both values
        (Reward and Earnings) separately.
      </p>

      <div>
        <div class="mb-1 flex items-center justify-between">
          <h3 class="text-xs font-semibold text-admin-text">Reward per task (points)</h3>
          <button
            type="button"
            class="text-[11px] text-admin-accent hover:underline"
            :disabled="saving"
            @click="resetToDefaults"
          >
            Reset to defaults
          </button>
        </div>
        <table class="w-full text-xs">
          <thead>
            <tr class="text-left text-[11px] text-admin-subtext">
              <th class="py-1 font-normal">Task</th>
              <th class="py-1 font-normal">Reward</th>
              <th class="py-1 font-normal">Default</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="t in HOST_INVITATION_TASK_LABELS"
              :key="t.key"
              class="border-t border-admin-border"
            >
              <td class="py-1 pr-2 text-admin-text">{{ t.label }}</td>
              <td class="py-1 pr-2">
                <input
                  v-model.number="form.rewards[t.key]"
                  type="number"
                  :min="REWARD_MIN"
                  :max="REWARD_MAX"
                  step="1"
                  class="admin-input w-32"
                  :class="{ 'font-semibold': !isDefault(t.key) }"
                  :disabled="saving"
                />
              </td>
              <td class="py-1 text-admin-subtext">
                {{ fmtPoints(saved?.defaultTaskRewards?.[t.key] ?? 0) }}
              </td>
            </tr>
          </tbody>
        </table>
        <p class="mt-1 text-xs text-admin-text">
          Max per invited host: <strong>{{ fmtPoints(totalPoints) }}</strong> points ({{
            fmtUsd(totalPoints)
          }})
        </p>
        <p class="text-[11px] text-admin-subtext">
          A change applies to payouts from now on, also for invitations in progress. A task already
          paid keeps the amount it was paid. Targets (hours / receiving) are fixed.
        </p>
      </div>
    </template>

    <p class="text-xs text-admin-subtext">Last updated: {{ formatDt(saved?.updatedAt ?? null) }}</p>
    <p v-if="error" class="text-xs text-admin-danger">{{ error }}</p>

    <div>
      <button type="button" class="admin-btn-primary" :disabled="saving || loading" @click="save">
        {{ saving ? 'Saving…' : 'Save invitation bonus' }}
      </button>
    </div>
  </div>
</template>
