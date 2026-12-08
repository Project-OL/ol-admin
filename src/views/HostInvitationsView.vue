<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { format } from 'date-fns'
import { hostInvitationApi } from '@/api/hostInvitation'
import { showToast } from '@/utils/toast'
import type {
  HostInvitationAdminRow,
  HostInvitationOverview,
  HostInvitationStatus,
  HostInvitationTopInviterRow,
  HostInvitationTopSort,
} from '@/types/hostInvitation'

type Tab = 'overview' | 'invitations' | 'top'

const STATUS_OPTIONS: { value: HostInvitationStatus | ''; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'INELIGIBLE', label: 'Ineligible' },
  { value: 'VOID', label: 'Voided' },
]

const REASON_LABELS: Record<string, string> = {
  SHARED_DEVICE: 'Same device as inviter',
  DEVICE_ALREADY_INVITED: 'Device already used by another invitee',
  DEVICE_HAS_OTHER_ACCOUNT: 'Phone already has another account',
  NO_DEVICE_ID: 'Signed up without a device id',
  ADMIN_VOID: 'Voided by admin',
  ADMIN_REINSTATED: 'Reinstated by admin',
}

const REASON_OPTIONS = [
  { value: '', label: 'Any reason' },
  ...Object.entries(REASON_LABELS).map(([value, label]) => ({ value, label })),
]

const TOP_SORTS: { value: HostInvitationTopSort; label: string }[] = [
  { value: 'points', label: 'Most points earned' },
  { value: 'invited', label: 'Most invitees' },
  { value: 'ineligible', label: 'Most ineligible invitees (fraud check)' },
]

const tab = ref<Tab>('overview')
/** Date range shared by every tab (YYYY-MM-DD; `to` is inclusive in the UI). */
const range = reactive({ from: '', to: '' })

const overview = ref<HostInvitationOverview | null>(null)
const overviewLoading = ref(false)

const filters = reactive({
  status: '' as HostInvitationStatus | '',
  reason: '',
  inviter: '',
  invitee: '',
})
const rows = ref<HostInvitationAdminRow[]>([])
const nextCursor = ref<string | null>(null)
const listLoading = ref(false)
const busy = ref<string | null>(null)

const topSort = ref<HostInvitationTopSort>('points')
const topRows = ref<HostInvitationTopInviterRow[]>([])
const topLoading = ref(false)

const error = ref('')

/** API range: `from` at 00:00, `to` exclusive = the day after the picked end date. */
const apiRange = computed(() => {
  const out: { from?: string; to?: string } = {}
  if (range.from) out.from = range.from
  if (range.to) {
    const d = new Date(`${range.to}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + 1)
    out.to = d.toISOString().slice(0, 10)
  }
  return out
})

function points(value: string | number) {
  const n = Number(value)
  return Number.isFinite(n) ? n.toLocaleString('en-US') : String(value)
}

function usd(value: string | number) {
  const n = Number(value) / 10_000
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
}

function hours(seconds: string | number) {
  const n = Number(seconds) / 3600
  return `${Number.isInteger(n) ? n : n.toFixed(1)} h`
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—'
  try {
    return format(new Date(value), 'dd MMM yyyy HH:mm')
  } catch {
    return value
  }
}

function statusClass(status: HostInvitationStatus) {
  switch (status) {
    case 'ACTIVE':
      return 'bg-admin-accent/15 text-admin-accent'
    case 'COMPLETED':
      return 'bg-emerald-500/15 text-emerald-400'
    case 'INELIGIBLE':
      return 'bg-admin-warn/20 text-admin-warn'
    default:
      return 'bg-admin-muted/20 text-admin-subtext'
  }
}

function reasonLabel(reason: string | null) {
  if (!reason) return null
  return REASON_LABELS[reason] ?? reason
}

async function loadOverview() {
  overviewLoading.value = true
  error.value = ''
  try {
    const { data } = await hostInvitationApi.getOverview(apiRange.value)
    overview.value = data
  } catch {
    error.value = 'Failed to load the overview.'
  } finally {
    overviewLoading.value = false
  }
}

async function loadList(append = false) {
  listLoading.value = true
  error.value = ''
  try {
    const { data } = await hostInvitationApi.listAll({
      limit: 25,
      ...filters,
      ...apiRange.value,
      ...(append && nextCursor.value ? { cursor: nextCursor.value } : {}),
    })
    rows.value = append ? [...rows.value, ...data.items] : data.items
    nextCursor.value = data.nextCursor
  } catch {
    error.value = 'Failed to load invitations.'
  } finally {
    listLoading.value = false
  }
}

async function loadTop() {
  topLoading.value = true
  error.value = ''
  try {
    const { data } = await hostInvitationApi.getTopInviters({
      sort: topSort.value,
      limit: 50,
      ...apiRange.value,
    })
    topRows.value = data.items
  } catch {
    error.value = 'Failed to load top inviters.'
  } finally {
    topLoading.value = false
  }
}

function refresh() {
  if (tab.value === 'overview') void loadOverview()
  else if (tab.value === 'invitations') void loadList()
  else void loadTop()
}

function setTab(next: Tab) {
  tab.value = next
  refresh()
}

function resetFilters() {
  filters.status = ''
  filters.reason = ''
  filters.inviter = ''
  filters.invitee = ''
  void loadList()
}

/** Overview → Invitations tab with a preset filter. */
function showList(preset: { status?: HostInvitationStatus | ''; reason?: string; inviter?: string }) {
  filters.status = preset.status ?? ''
  filters.reason = preset.reason ?? ''
  filters.inviter = preset.inviter ?? ''
  filters.invitee = ''
  setTab('invitations')
}

async function runAction(row: HostInvitationAdminRow, action: 'void' | 'reinstate' | 'evaluate') {
  const id = row.invitee.userId
  let reason = ''
  if (action !== 'evaluate') {
    const text =
      action === 'void'
        ? 'Void this invitation? No further rewards are paid; rewards already paid stay. Reason:'
        : 'Reinstate this invitation? This overrides the same-device rule for it and pays any task already reached. Reason:'
    reason = (window.prompt(text) ?? '').trim()
    if (reason.length < 3) {
      if (reason) showToast('Please give a reason (3+ characters).', 'error')
      return
    }
  }
  busy.value = `${id}:${action}`
  try {
    if (action === 'void') await hostInvitationApi.voidInvitation(id, reason)
    else if (action === 'reinstate') await hostInvitationApi.reinstateInvitation(id, reason)
    else {
      const { data } = await hostInvitationApi.evaluateNow(id)
      showToast(
        data.paidTasks?.length
          ? `Paid: ${data.paidTasks.join(', ')}`
          : `Evaluated: ${data.outcome}`,
        'success',
      )
    }
    if (action !== 'evaluate') showToast('Invitation updated.', 'success')
    await loadList()
  } catch {
    showToast('Action failed.', 'error')
  } finally {
    busy.value = null
  }
}

onMounted(loadOverview)
</script>

<template>
  <div class="admin-page">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold sm:text-2xl">Host Invitations</h1>
        <p class="mt-1 text-sm text-admin-subtext">
          Every invitation across the platform, top inviters, and invitations flagged by the
          same-device rule
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <input v-model="range.from" type="date" class="admin-input w-auto" title="From" />
        <input v-model="range.to" type="date" class="admin-input w-auto" title="To (inclusive)" />
        <button
          type="button"
          class="admin-btn-secondary text-sm"
          :disabled="overviewLoading || listLoading || topLoading"
          @click="refresh"
        >
          Apply / refresh
        </button>
      </div>
    </div>

    <div class="flex w-fit gap-1 rounded-lg border border-admin-border bg-admin-surface p-1">
      <button
        v-for="t in [
          { value: 'overview', label: 'Overview' },
          { value: 'invitations', label: 'Invitations' },
          { value: 'top', label: 'Top inviters' },
        ] as const"
        :key="t.value"
        type="button"
        :class="[
          'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
          tab === t.value
            ? 'bg-admin-accent/15 text-admin-accent'
            : 'text-admin-subtext hover:text-admin-text',
        ]"
        @click="setTab(t.value)"
      >
        {{ t.label }}
      </button>
    </div>

    <p v-if="error" class="text-sm text-admin-danger">{{ error }}</p>

    <!-- Overview -->
    <section v-if="tab === 'overview'" class="space-y-4">
      <div v-if="overviewLoading && !overview" class="admin-card text-sm text-admin-subtext">
        Loading…
      </div>
      <template v-else-if="overview">
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="admin-card">
            <p class="text-xs text-admin-subtext">Invitations</p>
            <p class="mt-1 text-2xl font-semibold tabular-nums">
              {{ points(overview.invitations.total) }}
            </p>
            <p class="text-xs text-admin-muted">
              by {{ points(overview.invitations.inviters) }} inviters
            </p>
          </div>
          <div class="admin-card">
            <p class="text-xs text-admin-subtext">Active / completed</p>
            <p class="mt-1 text-2xl font-semibold tabular-nums">
              {{ points(overview.invitations.byStatus.ACTIVE) }} /
              {{ points(overview.invitations.byStatus.COMPLETED) }}
            </p>
          </div>
          <button
            type="button"
            class="admin-card text-left hover:border-admin-warn"
            @click="showList({ status: 'INELIGIBLE' })"
          >
            <p class="text-xs text-admin-subtext">Ineligible / voided</p>
            <p class="mt-1 text-2xl font-semibold tabular-nums text-admin-warn">
              {{ points(overview.invitations.byStatus.INELIGIBLE) }} /
              {{ points(overview.invitations.byStatus.VOID) }}
            </p>
            <p class="text-xs text-admin-muted">click to list</p>
          </button>
          <div class="admin-card">
            <p class="text-xs text-admin-subtext">Points paid to inviters</p>
            <p class="mt-1 text-2xl font-semibold tabular-nums">
              {{ points(overview.paid.inRange.points) }}
            </p>
            <p class="text-xs text-admin-muted">
              {{ usd(overview.paid.inRange.points) }} · {{ overview.paid.inRange.rewards }} rewards
              <template v-if="overview.range.from || overview.range.to">
                (all time {{ points(overview.paid.allTime.points) }})
              </template>
            </p>
          </div>
        </div>

        <div class="grid gap-3 lg:grid-cols-2">
          <div class="admin-card">
            <h2 class="mb-2 text-sm font-semibold">Flagged invitations by reason</h2>
            <p v-if="overview.flaggedByReason.length === 0" class="text-xs text-admin-muted">
              None in this range.
            </p>
            <ul v-else class="space-y-1 text-sm">
              <li
                v-for="r in overview.flaggedByReason"
                :key="r.reason"
                class="flex items-center justify-between"
              >
                <button
                  type="button"
                  class="text-admin-accent hover:underline"
                  @click="showList({ reason: r.reason })"
                >
                  {{ reasonLabel(r.reason) }}
                </button>
                <span class="tabular-nums">{{ points(r.count) }}</span>
              </li>
            </ul>
          </div>
          <div class="admin-card">
            <h2 class="mb-2 text-sm font-semibold">Current settings</h2>
            <p class="text-sm">
              Status:
              <strong :class="overview.config.enabled ? 'text-emerald-400' : 'text-admin-warn'">
                {{ overview.config.enabled ? 'On (paying)' : 'Off (recording only)' }}
              </strong>
            </p>
            <p class="text-sm">
              Max per invited host: {{ points(overview.config.maxRewardPointsPerInvite) }} points
              ({{ usd(overview.config.maxRewardPointsPerInvite) }})
            </p>
            <p class="text-sm">
              Live minutes counted per day: {{ overview.config.liveDailyCapMinutes }}
            </p>
            <RouterLink
              to="/admin/system-settings"
              class="mt-2 inline-block text-xs text-admin-accent hover:underline"
            >
              Edit in System Settings → Platform rewards
            </RouterLink>
          </div>
        </div>
      </template>
    </section>

    <!-- All invitations -->
    <section v-else-if="tab === 'invitations'" class="admin-card">
      <div class="mb-4 flex flex-wrap gap-2">
        <select v-model="filters.status" class="admin-input w-auto">
          <option v-for="o in STATUS_OPTIONS" :key="o.value || 'all'" :value="o.value">
            {{ o.label }}
          </option>
        </select>
        <select v-model="filters.reason" class="admin-input w-auto">
          <option v-for="o in REASON_OPTIONS" :key="o.value || 'any'" :value="o.value">
            {{ o.label }}
          </option>
        </select>
        <input
          v-model="filters.inviter"
          type="text"
          class="admin-input min-w-0 w-full flex-1 sm:min-w-[160px]"
          placeholder="Inviter public ID / UUID"
          @keydown.enter="loadList()"
        />
        <input
          v-model="filters.invitee"
          type="text"
          class="admin-input min-w-0 w-full flex-1 sm:min-w-[160px]"
          placeholder="Invitee public ID / UUID"
          @keydown.enter="loadList()"
        />
        <button type="button" class="admin-btn-primary" :disabled="listLoading" @click="loadList()">
          {{ listLoading ? 'Loading…' : 'Search' }}
        </button>
        <button type="button" class="admin-btn-secondary" :disabled="listLoading" @click="resetFilters">
          Reset
        </button>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Joined</th>
              <th>Invited user</th>
              <th>Inviter</th>
              <th>Status</th>
              <th title="Face / live hours (video, capped) / receiving toward the tasks">Progress</th>
              <th title="The invited user's own receiving since joining">Earnings</th>
              <th title="Rewards paid to the inviter for this user">Rewards earned</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.invitee.userId">
              <td class="whitespace-nowrap text-xs">{{ formatDate(r.boundAt) }}</td>
              <td>
                <RouterLink
                  :to="`/admin/users/${r.invitee.userId}`"
                  class="text-sm font-medium text-admin-accent hover:underline"
                >
                  {{ r.invitee.displayName || r.invitee.publicId }}
                </RouterLink>
                <p class="font-mono text-xs text-admin-subtext">
                  {{ r.invitee.publicId }}
                  <span v-if="r.invitee.accountStatus !== 'active'" class="text-admin-danger">
                    · {{ r.invitee.accountStatus }}
                  </span>
                </p>
              </td>
              <td>
                <RouterLink
                  :to="`/admin/users/${r.inviter.userId}`"
                  class="text-sm text-admin-accent hover:underline"
                >
                  {{ r.inviter.displayName || r.inviter.publicId }}
                </RouterLink>
                <p class="font-mono text-xs text-admin-subtext">{{ r.inviter.publicId }}</p>
              </td>
              <td>
                <span
                  :class="[
                    'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
                    statusClass(r.status),
                  ]"
                >
                  {{ r.status }}
                </span>
                <p v-if="r.statusReason" class="mt-0.5 text-xs text-admin-muted">
                  {{ reasonLabel(r.statusReason) }}
                </p>
              </td>
              <td class="whitespace-nowrap text-xs">
                <p>Face: {{ r.progress.faceVerified ? 'yes' : 'no' }}</p>
                <p>Live: {{ hours(r.progress.liveSecondsCapped) }}</p>
                <p>Recv: {{ points(r.progress.receivedPoints) }}</p>
              </td>
              <td class="tabular-nums text-sm">{{ points(r.earnings) }}</td>
              <td class="tabular-nums text-sm">
                {{ points(r.pointsPaid) }}
                <p class="text-xs text-admin-muted">{{ r.rewardsPaidCount }}/10 tasks</p>
              </td>
              <td>
                <div class="flex flex-wrap gap-1">
                  <button
                    v-if="r.status === 'ACTIVE'"
                    type="button"
                    class="admin-btn-secondary px-2 py-1 text-xs"
                    :disabled="busy !== null"
                    @click="runAction(r, 'evaluate')"
                  >
                    Evaluate
                  </button>
                  <button
                    v-if="r.status === 'ACTIVE' || r.status === 'INELIGIBLE'"
                    type="button"
                    class="admin-btn-warn px-2 py-1 text-xs"
                    :disabled="busy !== null"
                    @click="runAction(r, 'void')"
                  >
                    Void
                  </button>
                  <button
                    v-if="r.status === 'VOID' || r.status === 'INELIGIBLE'"
                    type="button"
                    class="admin-btn-secondary px-2 py-1 text-xs"
                    :disabled="busy !== null"
                    @click="runAction(r, 'reinstate')"
                  >
                    Reinstate
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!listLoading && rows.length === 0">
              <td colspan="8" class="py-8 text-center text-admin-muted">No invitations found.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="nextCursor" class="mt-3">
        <button
          type="button"
          class="admin-btn-secondary text-sm"
          :disabled="listLoading"
          @click="loadList(true)"
        >
          {{ listLoading ? 'Loading…' : 'Load more' }}
        </button>
      </div>
    </section>

    <!-- Top inviters -->
    <section v-else class="admin-card">
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <select v-model="topSort" class="admin-input w-auto" @change="loadTop">
          <option v-for="o in TOP_SORTS" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <p class="text-xs text-admin-muted">
          Invitee counts use invitations made in the date range; points use rewards paid in it.
        </p>
      </div>
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Inviter</th>
              <th>Invited</th>
              <th>Active</th>
              <th>Completed</th>
              <th>Ineligible</th>
              <th>Voided</th>
              <th>Points earned</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in topRows" :key="t.inviter.userId">
              <td class="tabular-nums text-sm">{{ t.rank }}</td>
              <td>
                <RouterLink
                  :to="`/admin/users/${t.inviter.userId}`"
                  class="text-sm font-medium text-admin-accent hover:underline"
                >
                  {{ t.inviter.displayName || t.inviter.publicId }}
                </RouterLink>
                <p class="font-mono text-xs text-admin-subtext">
                  {{ t.inviter.publicId }}
                  <span
                    v-if="t.inviter.accountStatus && t.inviter.accountStatus !== 'active'"
                    class="text-admin-danger"
                  >
                    · {{ t.inviter.accountStatus }}
                  </span>
                </p>
              </td>
              <td class="tabular-nums text-sm">{{ points(t.invited) }}</td>
              <td class="tabular-nums text-sm">{{ points(t.active) }}</td>
              <td class="tabular-nums text-sm">{{ points(t.completed) }}</td>
              <td class="tabular-nums text-sm" :class="{ 'text-admin-warn': t.ineligible > 0 }">
                {{ points(t.ineligible) }}
                <span v-if="t.invited > 0" class="text-xs text-admin-muted">
                  ({{ t.ineligiblePercent }}%)
                </span>
              </td>
              <td class="tabular-nums text-sm">{{ points(t.voided) }}</td>
              <td class="tabular-nums text-sm">
                {{ points(t.pointsPaid) }}
                <p class="text-xs text-admin-muted">{{ usd(t.pointsPaid) }}</p>
              </td>
              <td>
                <button
                  type="button"
                  class="text-xs text-admin-accent hover:underline"
                  @click="showList({ inviter: t.inviter.publicId })"
                >
                  View invitees
                </button>
              </td>
            </tr>
            <tr v-if="!topLoading && topRows.length === 0">
              <td colspan="9" class="py-8 text-center text-admin-muted">No inviters in this range.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
