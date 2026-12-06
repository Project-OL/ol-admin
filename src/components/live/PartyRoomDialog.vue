<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import axios from 'axios'
import BaseDialog from '@/components/shared/BaseDialog.vue'
import { userAdminApi } from '@/api/userAdmin'
import { showToast } from '@/utils/toast'
import type { AdminPartyRoom, AdminPartySeat, AdminPartySeatAction } from '@/types/api'

/**
 * Party room monitor: the 12 seats (seat 1 host, 2-4 timed), who is counting timed-seat time now and
 * today's credited party seconds, the request queue and the audience size. Remove / mute / unmute are
 * queued to the live backend and show up on the next refresh (auto every 5 s while open).
 */
const props = defineProps<{ open: boolean; streamRef: string | null }>()
const emit = defineEmits<{ close: []; closeRoom: [streamRef: string] }>()

const room = ref<AdminPartyRoom | null>(null)
const loading = ref(false)
const error = ref('')
const acting = ref<string | null>(null)
let timer: ReturnType<typeof setInterval> | null = null

type SeatedSeat = Extract<AdminPartySeat, { empty: false }>
const isSeated = (s: AdminPartySeat): s is SeatedSeat => !s.empty

function errorMessage(err: unknown, fallback: string) {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as { message?: string } | undefined
    return body?.message || fallback
  }
  return fallback
}

async function load() {
  if (!props.streamRef) return
  loading.value = true
  try {
    const { data } = await userAdminApi.getPartyRoom(props.streamRef)
    room.value = data
    error.value = ''
  } catch (err) {
    error.value = errorMessage(err, 'Failed to load the party room')
  } finally {
    loading.value = false
  }
}

function stopPolling() {
  if (timer) clearInterval(timer)
  timer = null
}

watch(
  () => [props.open, props.streamRef] as const,
  ([open]) => {
    stopPolling()
    room.value = null
    error.value = ''
    if (open) {
      void load()
      timer = setInterval(() => void load(), 5000)
    }
  },
  { immediate: true },
)
onUnmounted(stopPolling)

async function act(seat: SeatedSeat, action: AdminPartySeatAction) {
  if (!props.streamRef) return
  if (action === 'REMOVE' && !window.confirm(`Remove ${seat.user.name || seat.user.userId} from seat ${seat.seat}?`)) return
  acting.value = `${seat.user.userId}:${action}`
  try {
    const { data } = await userAdminApi.partySeatAction(props.streamRef, { targetUserId: seat.user.userId, action })
    showToast(data.message || 'Queued', 'success')
    setTimeout(() => void load(), 2500)
  } catch (err) {
    showToast(errorMessage(err, 'Seat action failed'), 'error')
  } finally {
    acting.value = null
  }
}

function duration(sec: number) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s).padStart(2, '0')}s`
}

const title = computed(() => (room.value ? `Party: ${room.value.stream.title || room.value.stream.streamId}` : 'Party room'))
</script>

<template>
  <BaseDialog :open="open" :title="title" size="lg" @close="emit('close')">
    <template #body>
      <p v-if="error" class="mb-3 text-sm text-admin-danger">{{ error }}</p>
      <p v-else-if="!room" class="text-sm text-admin-muted">{{ loading ? 'Loading…' : '' }}</p>
      <div v-if="room" class="space-y-4">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-admin-subtext">
          <span>
            Host:
            <RouterLink class="text-admin-accent hover:underline" :to="`/admin/users/${room.stream.host.userId}`">
              {{ room.stream.host.name || room.stream.host.username || room.stream.host.userId.slice(0, 8) }}
            </RouterLink>
          </span>
          <span>Audience: <b class="tabular-nums">{{ room.audienceCount }}</b></span>
          <span>Requests: <b class="tabular-nums">{{ room.requests.length }}</b></span>
          <span v-if="room.seatVersion !== null">Seat version {{ room.seatVersion }}</span>
          <span v-if="!room.hasSeatState" class="text-admin-danger">No seat state (the live backend re-creates it within 15 s)</span>
          <span class="ml-auto">{{ loading ? 'Refreshing…' : 'Auto refresh 5 s' }}</span>
        </div>

        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div
            v-for="s in room.seats"
            :key="s.seat"
            class="rounded border p-2 text-xs"
            :class="s.timed ? 'border-admin-warn/60' : 'border-admin-border'"
          >
            <div class="mb-1 flex items-center justify-between">
              <span class="font-semibold">Seat {{ s.seat }}</span>
              <span v-if="s.isHost" class="rounded bg-admin-accent/15 px-1 text-admin-accent">Host</span>
              <span v-else-if="s.timed" class="rounded bg-admin-warn/15 px-1 text-admin-warn">Timed</span>
            </div>
            <template v-if="isSeated(s)">
              <RouterLink class="block truncate text-admin-accent hover:underline" :to="`/admin/users/${s.user.userId}`">
                {{ s.user.name || s.user.username || s.user.userId.slice(0, 8) }}
              </RouterLink>
              <p class="truncate text-admin-muted">{{ s.user.publicId || '—' }}<span v-if="s.user.gender"> · {{ s.user.gender }}</span></p>
              <p class="mt-1 flex flex-wrap gap-1">
                <span v-if="s.hostMuted" class="rounded bg-admin-danger/10 px-1 text-admin-danger">Host-muted</span>
                <span v-else-if="s.selfMuted" class="rounded bg-admin-border px-1">Self-muted</span>
                <span v-if="s.away" class="rounded bg-admin-border px-1">Away</span>
                <span v-if="s.timed && s.counting" class="rounded bg-admin-success/15 px-1 text-admin-success">Counting</span>
              </p>
              <p v-if="s.timed || s.partySecondsToday" class="mt-1 tabular-nums">
                Today: {{ duration(s.partySecondsToday) }}
              </p>
              <div class="mt-2 flex flex-wrap gap-1">
                <button
                  v-if="!s.hostMuted"
                  type="button"
                  class="admin-btn-secondary px-2 py-0.5 text-xs"
                  :disabled="acting !== null"
                  @click="act(s, 'MUTE')"
                >
                  Mute
                </button>
                <button
                  v-else
                  type="button"
                  class="admin-btn-secondary px-2 py-0.5 text-xs"
                  :disabled="acting !== null"
                  @click="act(s, 'UNMUTE')"
                >
                  Unmute
                </button>
                <button
                  v-if="!s.isHost"
                  type="button"
                  class="admin-btn-danger px-2 py-0.5 text-xs"
                  :disabled="acting !== null"
                  @click="act(s, 'REMOVE')"
                >
                  Remove
                </button>
              </div>
            </template>
            <p v-else class="text-admin-muted">Empty</p>
          </div>
        </div>

        <div v-if="room.requests.length">
          <p class="mb-1 text-xs font-medium text-admin-subtext">Seat requests (host / room admins approve in the app)</p>
          <ul class="space-y-0.5 text-xs">
            <li v-for="q in room.requests" :key="q.userId">
              <RouterLink class="text-admin-accent hover:underline" :to="`/admin/users/${q.userId}`">
                {{ q.name || q.username || q.userId.slice(0, 8) }}
              </RouterLink>
              <span class="text-admin-muted"> · {{ q.publicId || '—' }}</span>
            </li>
          </ul>
        </div>
        <p class="text-xs text-admin-muted">
          Timed seats (2–4) count toward the Normal Host basic reward only for face-verified female users with an
          unmuted mic. Mute lasts 30 minutes unless lifted.
        </p>
      </div>
    </template>
    <template #footer>
      <button type="button" class="admin-btn-secondary" :disabled="loading" @click="load">Refresh</button>
      <button
        v-if="streamRef"
        type="button"
        class="admin-btn-danger"
        @click="emit('closeRoom', streamRef)"
      >
        End party
      </button>
      <button type="button" class="admin-btn-secondary" @click="emit('close')">Close</button>
    </template>
  </BaseDialog>
</template>
