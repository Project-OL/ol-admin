<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { format } from 'date-fns'
import { hostInvitationApi } from '@/api/hostInvitation'
import { showToast } from '@/utils/toast'
import type {
  AdminUserHostInvitations,
  HostInvitationInviteeView,
  HostInvitationStatus,
  HostInvitationTaskView,
} from '@/types/hostInvitation'

const props = defineProps<{ userId: string }>()

const data = ref<AdminUserHostInvitations | null>(null)
const invitees = ref<HostInvitationInviteeView[]>([])
const nextCursor = ref<string | null>(null)
const loading = ref(false)
const loadingMore = ref(false)
const expanded = ref<Set<string>>(new Set())
const busy = ref<string | null>(null)

const summary = computed(() => data.value?.summary ?? null)

const REASON_LABELS: Record<string, string> = {
  SHARED_DEVICE: 'Same device as inviter',
  DEVICE_ALREADY_INVITED: 'Device already used by another invitee',
  DEVICE_HAS_OTHER_ACCOUNT: 'Phone already has another account',
  NO_DEVICE_ID: 'Signed up without a device id',
  ADMIN_VOID: 'Voided by admin',
  ADMIN_REINSTATED: 'Reinstated by admin',
}

function points(value: string | number) {
  const n = Number(value)
  return Number.isFinite(n) ? n.toLocaleString('en-US') : String(value)
}

function hours(seconds: string | number) {
  const n = Number(seconds) / 3600
  return `${Number.isInteger(n) ? n : n.toFixed(1)} h`
}

function amount(task: HostInvitationTaskView, value: string) {
  if (task.unit === 'seconds') return hours(value)
  if (task.unit === 'points') return points(value)
  return value === '1' ? 'Done' : 'Not yet'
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

function toggle(id: string) {
  const s = new Set(expanded.value)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  expanded.value = s
}

async function load() {
  if (!props.userId) return
  loading.value = true
  expanded.value = new Set()
  try {
    const res = await hostInvitationApi.getUserInvitations(props.userId, { limit: 20 })
    data.value = res.data
    invitees.value = res.data.invitees
    nextCursor.value = res.data.nextCursor
  } catch {
    data.value = null
    invitees.value = []
    showToast('Failed to load invitations', 'error')
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (!nextCursor.value) return
  loadingMore.value = true
  try {
    const res = await hostInvitationApi.getUserInvitations(props.userId, {
      limit: 20,
      cursor: nextCursor.value,
    })
    invitees.value = [...invitees.value, ...res.data.invitees]
    nextCursor.value = res.data.nextCursor
  } catch {
    showToast('Failed to load more invitations', 'error')
  } finally {
    loadingMore.value = false
  }
}

async function runAction(row: HostInvitationInviteeView, action: 'void' | 'reinstate' | 'evaluate') {
  let reason = ''
  if (action !== 'evaluate') {
    const label = action === 'void' ? 'Void (stop all future payouts)' : 'Reinstate (pay again)'
    reason = window.prompt(`${label} for ${row.displayName}. Reason:`)?.trim() ?? ''
    if (reason.length < 3) {
      if (reason) showToast('Reason must be at least 3 characters', 'error')
      return
    }
  }
  busy.value = row.inviteeUserId
  try {
    if (action === 'void') {
      await hostInvitationApi.voidInvitation(row.inviteeUserId, reason)
      showToast('Invitation voided', 'success')
    } else if (action === 'reinstate') {
      await hostInvitationApi.reinstateInvitation(row.inviteeUserId, reason)
      showToast('Invitation reinstated', 'success')
    } else {
      const { data: r } = await hostInvitationApi.evaluateNow(row.inviteeUserId)
      const paid = r.paidTasks?.length ? `paid ${r.paidTasks.join(', ')}` : 'nothing new to pay'
      showToast(`Evaluated: ${r.outcome}, ${paid}`, 'success')
    }
    await load()
  } catch (err: unknown) {
    const msg =
      (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
      'Action failed'
    showToast(msg, 'error')
  } finally {
    busy.value = null
  }
}

onMounted(load)
watch(() => props.userId, load)
</script>

<template>
  <div class="space-y-4 sm:space-y-6">
    <div v-if="loading && !data" class="admin-card flex justify-center py-12">
      <div class="h-8 w-8 animate-spin rounded-full border-2 border-admin-accent border-t-transparent" />
    </div>

    <template v-else-if="data && summary">
      <!-- Invited by -->
      <div class="admin-card">
        <h2 class="text-base font-semibold">Invited by</h2>
        <div v-if="data.invitedBy" class="mt-3 flex flex-wrap items-center gap-4 text-sm">
          <div v-if="data.invitedBy.inviter" class="flex items-center gap-2">
            <img
              v-if="data.invitedBy.inviter.avatarUrl"
              :src="data.invitedBy.inviter.avatarUrl"
              alt=""
              class="h-8 w-8 rounded-full object-cover"
            />
            <div>
              <RouterLink
                :to="`/admin/users/${data.invitedBy.inviter.userId}`"
                class="font-medium text-admin-accent hover:underline"
              >
                {{ data.invitedBy.inviter.displayName || data.invitedBy.inviter.publicId }}
              </RouterLink>
              <p class="font-mono text-xs text-admin-subtext">{{ data.invitedBy.inviter.publicId }}</p>
            </div>
          </div>
          <span
            :class="['rounded-full px-2 py-0.5 text-xs font-medium', statusClass(data.invitedBy.status)]"
          >
            {{ data.invitedBy.status }}
          </span>
          <span v-if="reasonLabel(data.invitedBy.statusReason)" class="text-xs text-admin-subtext">
            {{ reasonLabel(data.invitedBy.statusReason) }}
          </span>
          <span class="text-xs text-admin-subtext">
            Code <span class="font-mono text-admin-text">{{ data.invitedBy.inviteCode }}</span> ·
            joined {{ formatDate(data.invitedBy.boundAt) }} · paid to inviter
            <strong class="text-admin-text">{{ points(data.invitedBy.pointsPaid) }}</strong>
            ({{ data.invitedBy.rewardsPaidCount }}/10 tasks)
          </span>
          <span v-if="data.invitedBy.inviteeDeviceId" class="font-mono text-xs text-admin-muted">
            Signup device {{ data.invitedBy.inviteeDeviceId }}
          </span>
          <span
            v-if="data.invitedBy.inviteeStableDeviceId"
            class="font-mono text-xs text-admin-muted"
          >
            Phone {{ data.invitedBy.inviteeStableDeviceId }}
          </span>
        </div>
        <p v-else class="mt-2 text-sm text-admin-muted">Not invited by anyone.</p>
      </div>

      <!-- People this user invited -->
      <div class="admin-card">
        <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 class="text-base font-semibold">People invited</h2>
            <p class="mt-0.5 text-xs text-admin-subtext">
              Host Invitation Bonus: up to {{ points(summary.maxRewardPointsPerInvite) }} points
              per invited host, credited automatically when each task is reached.
            </p>
          </div>
          <div class="flex flex-wrap gap-3 text-xs text-admin-subtext">
            <span>Invited <strong class="text-admin-text">{{ summary.invited }}</strong></span>
            <span>Active <strong class="text-admin-text">{{ summary.byStatus.ACTIVE }}</strong></span>
            <span>
              Completed <strong class="text-admin-text">{{ summary.byStatus.COMPLETED }}</strong>
            </span>
            <span>
              Ineligible / void
              <strong class="text-admin-text">
                {{ summary.byStatus.INELIGIBLE + summary.byStatus.VOID }}
              </strong>
            </span>
            <span>
              Points earned
              <strong class="text-admin-text">{{ points(summary.pointsEarned) }}</strong>
              ({{ summary.rewardsPaid }} tasks)
            </span>
          </div>
        </div>

        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th></th>
                <th>Invited user</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Tasks</th>
                <th title="Rewards the inviter earned from this user">Rewards earned</th>
                <th>Pending</th>
                <th title="This user's own receiving since joining (gifts + call minutes)">
                  Earnings
                </th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="row in invitees" :key="row.inviteeUserId">
                <tr>
                  <td>
                    <button
                      type="button"
                      class="text-admin-subtext hover:text-admin-text"
                      :aria-label="expanded.has(row.inviteeUserId) ? 'Collapse' : 'Expand'"
                      @click="toggle(row.inviteeUserId)"
                    >
                      {{ expanded.has(row.inviteeUserId) ? '▾' : '▸' }}
                    </button>
                  </td>
                  <td>
                    <div class="flex items-center gap-2">
                      <img
                        v-if="row.avatarUrl"
                        :src="row.avatarUrl"
                        alt=""
                        class="h-7 w-7 rounded-full object-cover"
                      />
                      <div class="min-w-0">
                        <RouterLink
                          :to="`/admin/users/${row.inviteeUserId}`"
                          class="truncate font-medium text-admin-accent hover:underline"
                        >
                          {{ row.displayName || row.publicId }}
                        </RouterLink>
                        <p class="truncate font-mono text-xs text-admin-subtext">{{ row.publicId }}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span
                      :class="['inline-flex rounded-full px-2 py-0.5 text-xs font-medium', statusClass(row.status)]"
                    >
                      {{ row.status }}
                    </span>
                    <span v-if="reasonLabel(row.statusReason)" class="block text-xs text-admin-muted">
                      {{ reasonLabel(row.statusReason) }}
                    </span>
                  </td>
                  <td class="whitespace-nowrap text-xs">{{ formatDate(row.boundAt) }}</td>
                  <td class="tabular-nums text-sm">{{ row.rewardsPaidCount }}/10</td>
                  <td class="tabular-nums text-sm font-medium">{{ points(row.pointsCredited) }}</td>
                  <td class="tabular-nums text-sm">{{ points(row.pointsPending) }}</td>
                  <td class="tabular-nums text-sm">{{ points(row.earnings ?? '0') }}</td>
                  <td>
                    <div class="flex flex-wrap gap-1">
                      <button
                        v-if="row.status === 'ACTIVE'"
                        type="button"
                        class="admin-btn-secondary px-2 py-1 text-xs"
                        :disabled="busy === row.inviteeUserId"
                        @click="runAction(row, 'evaluate')"
                      >
                        Evaluate now
                      </button>
                      <button
                        v-if="row.status === 'ACTIVE' || row.status === 'INELIGIBLE'"
                        type="button"
                        class="admin-btn-danger px-2 py-1 text-xs"
                        :disabled="busy === row.inviteeUserId"
                        @click="runAction(row, 'void')"
                      >
                        Void
                      </button>
                      <button
                        v-if="row.status === 'VOID' || row.status === 'INELIGIBLE'"
                        type="button"
                        class="admin-btn-warn px-2 py-1 text-xs"
                        :disabled="busy === row.inviteeUserId"
                        @click="runAction(row, 'reinstate')"
                      >
                        Reinstate
                      </button>
                    </div>
                  </td>
                </tr>
                <tr v-if="expanded.has(row.inviteeUserId)">
                  <td></td>
                  <td colspan="8">
                    <p class="mb-2 text-xs text-admin-subtext">
                      Live (camera on, capped per day): {{ hours(row.progress.liveSecondsCapped) }} ·
                      Received: {{ points(row.progress.receivedPoints) }} · Face verified:
                      {{ row.progress.faceVerified ? 'yes' : 'no' }} · Last evaluated
                      {{ formatDate(row.evaluatedAt) }}
                    </p>
                    <table class="admin-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Task</th>
                          <th>Stage target</th>
                          <th>Progress</th>
                          <th>Remaining</th>
                          <th>Reward</th>
                          <th>Credited</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="t in row.tasks" :key="t.task">
                          <td class="text-xs text-admin-subtext">{{ t.order }}</td>
                          <td class="text-sm">{{ t.label }}</td>
                          <td class="tabular-nums text-xs">{{ amount(t, t.stageSize) }}</td>
                          <td class="tabular-nums text-xs">
                            {{ amount(t, t.stageProgress) }}
                            <span class="text-admin-muted">({{ t.progressPercent }}%)</span>
                          </td>
                          <td class="tabular-nums text-xs">
                            {{ t.achieved ? '—' : amount(t, t.remaining) }}
                          </td>
                          <td class="tabular-nums text-xs">{{ points(t.rewardPoints) }}</td>
                          <td class="text-xs">
                            <span v-if="t.credited" class="text-emerald-400">
                              {{ formatDate(t.creditedAt) }}
                            </span>
                            <span v-else-if="t.achieved" class="text-admin-warn">Reached, not yet credited</span>
                            <span v-else class="text-admin-muted">Pending</span>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </template>
              <tr v-if="!invitees.length">
                <td colspan="9" class="py-8 text-center text-admin-muted">
                  This user has not invited anyone
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="nextCursor" class="mt-3 flex justify-center">
          <button
            type="button"
            class="admin-btn-secondary"
            :disabled="loadingMore"
            @click="loadMore"
          >
            {{ loadingMore ? 'Loading…' : 'Load more' }}
          </button>
        </div>
      </div>
    </template>

    <div v-else class="admin-card py-10 text-center text-admin-muted">Invitations unavailable</div>
  </div>
</template>
