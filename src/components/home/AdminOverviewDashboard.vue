<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { formatDistanceToNow } from 'date-fns'
import { adminOverviewApi } from '@/api/adminOverview'
import type { AdminOverview } from '@/types/adminOverview'
import AnimatedNumber from './AnimatedNumber.vue'

const router = useRouter()
const data = ref<AdminOverview | null>(null)
const loading = ref(false)
const failed = ref<string | null>(null)
const gridRef = ref<HTMLElement | null>(null)
let timer: ReturnType<typeof setInterval> | null = null

async function load(refresh = false) {
  loading.value = true
  try {
    const res = await adminOverviewApi.get(refresh)
    data.value = res.data
    failed.value = null
  } catch (e) {
    failed.value = e instanceof Error ? e.message : 'Failed to load overview'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
  timer = setInterval(() => void load(), 60_000)
})
onUnmounted(() => {
  if (timer) clearInterval(timer)
})

/** Cursor spotlight + slight tilt on every card, driven by one pointer listener. */
function onPointerMove(e: PointerEvent) {
  const grid = gridRef.value
  if (!grid) return
  for (const card of grid.querySelectorAll<HTMLElement>('[data-card]')) {
    const r = card.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    card.style.setProperty('--mx', `${x * 100}%`)
    card.style.setProperty('--my', `${y * 100}%`)
    const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1
    card.style.setProperty('--rx', inside ? `${(0.5 - y) * 6}deg` : '0deg')
    card.style.setProperty('--ry', inside ? `${(x - 0.5) * 8}deg` : '0deg')
  }
}
function onPointerLeave() {
  for (const card of gridRef.value?.querySelectorAll<HTMLElement>('[data-card]') ?? []) {
    card.style.setProperty('--rx', '0deg')
    card.style.setProperty('--ry', '0deg')
  }
}

type Stat = { label: string; value: number | null; format?: 'int' | 'usd' | 'money'; currency?: string; hint?: string }
type Card = { key: string; title: string; to: string; accent: string; stats: Stat[]; error?: string; note?: string }

function ok<T extends object>(s: T | { error: string } | undefined): T | null {
  return s && !('error' in s) ? (s as T) : null
}
function err(s: object | undefined): string | undefined {
  return s && 'error' in s ? String((s as { error: string }).error) : undefined
}
const num = (v: string | number | null | undefined) => (v == null ? null : Number(v))

const cards = computed<Card[]>(() => {
  const d = data.value
  if (!d) return []
  const live = ok(d.live)
  const users = ok(d.users)
  const face = ok(d.face)
  const agency = ok(d.agency)
  const payroll = ok(d.payroll)
  const gifts = ok(d.gifts)
  const finance = ok(d.finance)
  const payments = ok(d.payments)
  const support = ok(d.support)
  const moderation = ok(d.moderation)
  const deletions = ok(d.deletions)
  const otp = ok(d.otp)
  const push = ok(d.push)
  const hi = ok(d.hostInvitations)
  const infra = ok(d.infra)
  return [
    {
      key: 'live', title: 'Live now', to: '/admin/traffic', accent: 'from-rose-500/30', error: err(d.live),
      stats: [
        { label: 'Online users', value: live?.onlineUsers ?? null },
        { label: 'Live rooms', value: live?.liveStreams ?? null },
        { label: 'Viewers', value: live?.viewers ?? null },
        { label: 'Calls', value: live?.callsActive ?? null },
      ],
    },
    {
      key: 'users', title: 'Users', to: '/admin/users', accent: 'from-sky-500/30', error: err(d.users), note: 'IST days',
      stats: [
        { label: 'Registered', value: users?.total ?? null },
        { label: 'New today', value: users?.registeredToday ?? null },
        { label: 'Yesterday', value: users?.registeredYesterday ?? null },
        { label: 'Last 7 days', value: users?.registered7d ?? null },
      ],
    },
    {
      key: 'face', title: 'Face verification', to: '/admin/face-verification-sessions', accent: 'from-violet-500/30', error: err(d.face),
      stats: [
        { label: 'Stuck sessions', value: face?.stuckSessions ?? null },
        { label: 'Duplicates pending', value: face?.pendingDuplicates ?? null },
        { label: 'Verified users', value: face?.verifiedUsers ?? null },
        { label: 'Failed profiles', value: face?.failedProfiles ?? null },
      ],
    },
    {
      key: 'agency', title: 'Agencies', to: '/admin/agency', accent: 'from-amber-500/30', error: err(d.agency),
      stats: [
        { label: 'Agencies', value: agency?.agencies ?? null },
        { label: 'Hosts', value: agency?.hosts ?? null },
        { label: 'Applications pending', value: agency?.pendingApplications ?? null },
        { label: 'Host points today (UTC)', value: num(agency?.todayEarningsPoints) },
      ],
    },
    {
      key: 'payroll', title: 'Payroll', to: '/admin/agency-payroll', accent: 'from-emerald-500/30', error: err(d.payroll),
      stats: [
        { label: 'Open withdrawals', value: payroll?.openWithdrawals ?? null },
        { label: 'Open points', value: num(payroll?.openPoints) },
        { label: 'Disputed', value: payroll?.disputed ?? null },
      ],
    },
    {
      key: 'gifts', title: 'Gifts today', to: '/admin/gifts', accent: 'from-pink-500/30', error: err(d.gifts), note: 'IST day, gross coins',
      stats: [
        { label: 'Gifts sent', value: gifts?.sentToday ?? null },
        { label: 'Coins spent', value: gifts?.coinsSpentToday ?? null },
        { label: 'of which lucky', value: gifts?.luckyCoinsToday ?? null },
      ],
    },
    {
      key: 'finance', title: 'Finance', to: '/admin/currency', accent: 'from-teal-500/30', error: err(d.finance), note: 'Operating profit, UTC days (as in Currency)',
      stats: [
        { label: 'Profit today', value: num(finance?.operatingProfitTodayUsd), format: 'usd' },
        { label: 'Profit this month', value: num(finance?.operatingProfitMonthUsd), format: 'usd' },
        { label: 'Open ledger flags', value: finance?.openLedgerFlags ?? null },
      ],
    },
    {
      key: 'payments', title: 'Payments', to: '/admin/payments', accent: 'from-lime-500/30', error: err(d.payments),
      stats: [
        { label: 'Pay-ins to review', value: payments?.reviewPayins ?? null },
        { label: 'Payouts needing action', value: payments?.payoutsNeedingAction ?? null },
      ],
    },
    {
      key: 'support', title: 'Support', to: '/admin/support', accent: 'from-orange-500/30', error: err(d.support),
      stats: [
        { label: 'Open tickets', value: support?.openTickets ?? null },
        { label: 'Unassigned', value: support?.unassigned ?? null },
      ],
    },
    {
      key: 'moderation', title: 'Moderation', to: '/admin/live-moderation', accent: 'from-red-500/30', error: err(d.moderation) ?? err(d.deletions),
      stats: [
        { label: 'Active restrictions', value: moderation?.activeRestrictions ?? null },
        { label: 'Deletions scheduled', value: deletions?.open ?? null },
        { label: 'Users deactivating', value: users?.scheduledDeletion ?? null },
      ],
    },
    {
      key: 'messaging', title: 'Messaging & OTP', to: '/admin/otp-audit', accent: 'from-cyan-500/30', error: err(d.otp) ?? err(d.push),
      stats: [
        { label: 'OTPs this month', value: otp?.monthCount ?? null },
        { label: 'OTP cost this month', value: otp ? otp.monthCostMinor / 100 : null, format: 'money', currency: otp?.currency },
        { label: 'Pushes sent today (UTC)', value: push?.sent ?? null },
        { label: 'Push failures', value: push?.failed ?? null },
      ],
    },
    {
      key: 'invites', title: 'Host invitations', to: '/admin/host-invitations', accent: 'from-fuchsia-500/30', error: err(d.hostInvitations),
      note: hi ? (hi.enabled ? 'Rewards ON' : 'Rewards OFF') : undefined,
      stats: [
        { label: 'Invitations', value: hi?.invitations ?? null },
        { label: 'Active', value: hi?.active ?? null },
        { label: 'Rewards paid', value: hi?.rewardsPaid ?? null },
        { label: 'Points paid', value: num(hi?.pointsPaid) },
      ],
    },
    {
      key: 'infra', title: 'Infrastructure', to: '/admin/gcp-infra', accent: 'from-indigo-500/30', error: err(d.infra), note: 'GCP net cost, invoice month',
      stats: [
        { label: 'GCP this month', value: infra?.gcpMonthNet ?? null, format: 'money', currency: infra?.currency ?? 'INR' },
        { label: 'Open infra flags', value: infra?.openInfraFlags ?? null },
      ],
    },
  ]
})

/** Things waiting on an admin, most urgent first; only non-zero ones are shown. */
const attention = computed(() => {
  const d = data.value
  if (!d) return []
  const face = ok(d.face)
  const agency = ok(d.agency)
  const payroll = ok(d.payroll)
  const finance = ok(d.finance)
  const payments = ok(d.payments)
  const support = ok(d.support)
  const infra = ok(d.infra)
  const items = [
    { label: 'payouts need action', n: payments?.payoutsNeedingAction ?? 0, to: '/admin/payments' },
    { label: 'pay-ins to review', n: payments?.reviewPayins ?? 0, to: '/admin/payments' },
    { label: 'disputed withdrawals', n: payroll?.disputed ?? 0, to: '/admin/agency-payroll' },
    { label: 'open ledger flags', n: finance?.openLedgerFlags ?? 0, to: '/admin/ledger-audit' },
    { label: 'open infra flags', n: infra?.openInfraFlags ?? 0, to: '/admin/gcp-infra' },
    { label: 'stuck face sessions', n: face?.stuckSessions ?? 0, to: '/admin/face-verification-sessions' },
    { label: 'face duplicates', n: face?.pendingDuplicates ?? 0, to: '/admin/face-duplicates' },
    { label: 'agency applications', n: agency?.pendingApplications ?? 0, to: '/admin/agency' },
    { label: 'unassigned tickets', n: support?.unassigned ?? 0, to: '/admin/support' },
  ]
  return items.filter((i) => i.n > 0)
})

const updated = computed(() =>
  data.value ? formatDistanceToNow(new Date(data.value.generatedAt), { addSuffix: true }) : '',
)
</script>

<template>
  <section class="relative mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6">
    <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.2em] text-admin-accent">Everything at a glance</p>
        <h2 class="mt-1 text-2xl font-bold tracking-tight text-admin-text">Platform overview</h2>
        <p v-if="data" class="mt-1 text-xs text-admin-muted">
          Updated {{ updated }} · refreshes every minute · each card opens its tab
        </p>
      </div>
      <button type="button" class="admin-btn-secondary px-4 py-2 text-sm" :disabled="loading" @click="load(true)">
        {{ loading ? 'Refreshing…' : 'Refresh' }}
      </button>
    </div>

    <p v-if="failed && !data" class="rounded-lg bg-admin-danger/10 p-3 text-sm text-admin-danger">{{ failed }}</p>

    <!-- Needs attention -->
    <div v-if="attention.length" class="overview-attention mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-admin-border p-3">
      <span class="mr-1 flex items-center gap-2 text-sm font-semibold text-admin-text">
        <span class="relative flex h-2.5 w-2.5">
          <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
          <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
        </span>
        Needs attention
      </span>
      <button
        v-for="a in attention"
        :key="a.label"
        type="button"
        class="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-admin-text transition hover:-translate-y-0.5 hover:bg-amber-500/20"
        @click="router.push(a.to)"
      >
        <span class="tabular-nums font-semibold">{{ a.n }}</span> {{ a.label }}
      </button>
    </div>
    <div v-else-if="data" class="mb-6 rounded-2xl border border-admin-border p-3 text-sm text-admin-subtext">
      ✓ Nothing waiting on an admin right now.
    </div>

    <div
      ref="gridRef"
      class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      @pointermove="onPointerMove"
      @pointerleave="onPointerLeave"
    >
      <template v-if="!data && loading">
        <div v-for="i in 9" :key="i" class="h-44 animate-pulse rounded-2xl border border-admin-border bg-admin-surface" />
      </template>
      <button
        v-for="(c, i) in cards"
        :key="c.key"
        data-card
        type="button"
        class="overview-card group relative overflow-hidden rounded-2xl border border-admin-border bg-admin-surface p-5 text-left"
        :style="{ animationDelay: `${i * 45}ms` }"
        @click="router.push(c.to)"
      >
        <div :class="['pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br to-transparent blur-2xl transition-opacity duration-500 group-hover:opacity-100', c.accent, 'opacity-60']" />
        <div class="overview-card__spot pointer-events-none absolute inset-0" />
        <div class="relative">
          <div class="mb-4 flex items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-admin-text">{{ c.title }}</h3>
            <span class="text-admin-muted transition-transform group-hover:translate-x-1">→</span>
          </div>
          <p v-if="c.error" class="text-xs text-admin-danger">Source unavailable: {{ c.error }}</p>
          <div v-else class="grid grid-cols-2 gap-x-4 gap-y-3">
            <div v-for="s in c.stats" :key="s.label">
              <p class="text-xl font-semibold tabular-nums text-admin-text">
                <AnimatedNumber :value="s.value" :format="s.format" :currency="s.currency" />
              </p>
              <p class="text-xs text-admin-subtext">{{ s.label }}</p>
            </div>
          </div>
          <p v-if="c.note" class="mt-3 text-[11px] text-admin-muted">{{ c.note }}</p>
        </div>
      </button>
    </div>
  </section>
</template>

<style scoped>
.overview-card {
  --mx: 50%;
  --my: 50%;
  --rx: 0deg;
  --ry: 0deg;
  transform: perspective(900px) rotateX(var(--rx)) rotateY(var(--ry));
  transition:
    transform 0.25s ease-out,
    border-color 0.3s,
    box-shadow 0.3s;
  animation: overview-rise 0.5s ease-out both;
  will-change: transform;
}
.overview-card:hover {
  border-color: color-mix(in srgb, theme('colors.admin.accent') 45%, transparent);
  box-shadow: 0 18px 40px -20px color-mix(in srgb, theme('colors.admin.accent') 55%, transparent);
}
.overview-card__spot {
  background: radial-gradient(
    260px circle at var(--mx) var(--my),
    color-mix(in srgb, theme('colors.admin.accent') 18%, transparent),
    transparent 70%
  );
  opacity: 0;
  transition: opacity 0.3s;
}
.overview-card:hover .overview-card__spot {
  opacity: 1;
}
.overview-attention {
  background: linear-gradient(90deg, rgb(245 158 11 / 0.08), transparent 60%);
}
@keyframes overview-rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
  to {
    opacity: 1;
    transform: perspective(900px) rotateX(var(--rx)) rotateY(var(--ry));
  }
}
@media (prefers-reduced-motion: reduce) {
  .overview-card {
    animation: none;
    transform: none;
  }
}
</style>
