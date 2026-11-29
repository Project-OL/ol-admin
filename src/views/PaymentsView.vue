<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { format, parseISO } from 'date-fns'
import axios from 'axios'
import { paymentsApi } from '@/api/payments'
import BaseDialog from '@/components/shared/BaseDialog.vue'
import type {
  AttentionPayout,
  AutoPayoutConfig,
  AutoPayoutRun,
  AutoPayoutSkipReason,
  PaymentAttentionResponse,
  PaymentChannel,
  ReviewDecision,
  PaymentSuspect,
  PaymentTxn,
  PaymentTxnKind,
  SuspectIdentityType,
  SuspectStatus,
} from '@/types/payments'
import { formatNumber } from '@/utils/format'
import { showToast } from '@/utils/toast'

type Tab = 'transactions' | 'attention' | 'auto' | 'suspects'

const CHANNEL_OPTIONS: { value: PaymentChannel | ''; label: string }[] = [
  { value: '', label: 'All channels' },
  { value: 'EPAY', label: 'Epay' },
  { value: 'GOOGLE_PLAY', label: 'Google Play' },
  { value: 'APPLE', label: 'Apple' },
]
const KIND_OPTIONS: { value: PaymentTxnKind | ''; label: string }[] = [
  { value: '', label: 'All types' },
  { value: 'PURCHASE', label: 'Purchases' },
  { value: 'REFUND', label: 'Refunds' },
  { value: 'PAYOUT', label: 'Payouts' },
  { value: 'PAYOUT_REVERSAL', label: 'Payout reversals' },
]
const IDENTITY_OPTIONS: { value: SuspectIdentityType | ''; label: string }[] = [
  { value: '', label: 'All identities' },
  { value: 'PHONE', label: 'Phone' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'DEVICE', label: 'Device' },
  { value: 'USER', label: 'User' },
]
const LIMIT = 50

const tab = ref<Tab>('transactions')

// ── Transactions ─────────────────────────────────────────────────────────────
const txns = ref<PaymentTxn[]>([])
const txnCursors = ref<(string | undefined)[]>([undefined])
const txnPage = ref(0)
const txnNext = ref<string | null>(null)
const txnLoading = ref(false)
const txnFilters = reactive({
  channel: '' as PaymentChannel | '',
  kind: '' as PaymentTxnKind | '',
  externalId: '',
  userId: '',
  from: '',
  to: '',
})

async function loadTxns(pageIndex = 0) {
  txnLoading.value = true
  try {
    const { data } = await paymentsApi.listTransactions({
      channel: txnFilters.channel || undefined,
      kind: txnFilters.kind || undefined,
      externalId: txnFilters.externalId.trim() || undefined,
      userId: txnFilters.userId.trim() || undefined,
      from: txnFilters.from ? new Date(txnFilters.from).toISOString() : undefined,
      to: txnFilters.to ? new Date(`${txnFilters.to}T23:59:59.999`).toISOString() : undefined,
      cursor: txnCursors.value[pageIndex],
      limit: LIMIT,
    })
    txns.value = data.items ?? []
    txnNext.value = data.nextCursor
    txnPage.value = pageIndex
    if (data.nextCursor) txnCursors.value[pageIndex + 1] = data.nextCursor
  } catch (err) {
    showToast(errorMessage(err, 'Could not load payment transactions'), 'error')
  } finally {
    txnLoading.value = false
  }
}

function searchTxns() {
  txnCursors.value = [undefined]
  void loadTxns(0)
}

function resetTxns() {
  Object.assign(txnFilters, { channel: '', kind: '', externalId: '', userId: '', from: '', to: '' })
  searchTxns()
}

// ── Needs attention ──────────────────────────────────────────────────────────
const attention = ref<PaymentAttentionResponse | null>(null)
const attentionLoading = ref(false)
const attentionCount = computed(() =>
  attention.value ? attention.value.counts.reviewPayins + attention.value.counts.payouts : 0,
)

async function loadAttention() {
  attentionLoading.value = true
  try {
    const { data } = await paymentsApi.attention()
    attention.value = data
  } catch (err) {
    showToast(errorMessage(err, 'Could not load payments that need attention'), 'error')
  } finally {
    attentionLoading.value = false
  }
}

// Decision on a held trading top-up (or a manual credit of a closed USDT order).
const decisionDialog = reactive({
  open: false,
  orderId: '',
  merchantOrderNo: '',
  decision: 'CREDIT_PAID' as ReviewDecision,
  paidUsd: '',
  orderAmount: '',
  currency: 'USD',
  note: '',
  saving: false,
})

function openDecision(
  row: { orderId: string; merchantOrderNo: string | null; orderAmount: string; currency?: string; paidAmount?: string | null },
  decision: ReviewDecision,
) {
  Object.assign(decisionDialog, {
    open: true,
    orderId: row.orderId,
    merchantOrderNo: row.merchantOrderNo ?? row.orderId,
    decision,
    paidUsd: row.paidAmount ?? (decision === 'CREDIT_MANUAL' ? row.orderAmount : ''),
    orderAmount: row.orderAmount,
    currency: row.currency ?? 'USD',
    note: '',
    saving: false,
  })
}

const DECISION_TEXT: Record<ReviewDecision, string> = {
  CREDIT_PAID:
    'Credit trading coins for what was actually received, at the order’s rate. Then confirm the order in the Epay client: coins are added when Epay reports it received.',
  CREDIT_ORDER:
    'Credit the full order. Then confirm the order in the Epay client: coins are added when Epay reports it received.',
  REJECT:
    'Close the order with no coins. Do NOT confirm it in the Epay client; ask Epay to return the money to the payer.',
  CREDIT_MANUAL:
    'Only after Epay’s account manager has adjusted this late payment into our balance. Coins are added right away. Super admin only.',
}

const decisionValid = computed(() => {
  const d = decisionDialog.decision
  if ((d === 'CREDIT_PAID' || d === 'CREDIT_MANUAL') && !/^\d+(\.\d{1,2})?$/.test(decisionDialog.paidUsd.trim())) {
    return false
  }
  if (d === 'CREDIT_MANUAL' && decisionDialog.note.trim().length < 3) return false
  return true
})

async function confirmDecision() {
  if (!decisionValid.value) return
  decisionDialog.saving = true
  try {
    const needsPaid = decisionDialog.decision === 'CREDIT_PAID' || decisionDialog.decision === 'CREDIT_MANUAL'
    const { data } = await paymentsApi.decideTradingTopup(decisionDialog.orderId, {
      decision: decisionDialog.decision,
      ...(needsPaid && { paidUsd: decisionDialog.paidUsd.trim() }),
      ...(decisionDialog.note.trim() && { note: decisionDialog.note.trim() }),
    })
    showToast(
      data.status === 'COMPLETED'
        ? `Credited ${formatNumber(Number(data.units))} trading coins`
        : data.status === 'FAILED'
          ? 'Order rejected'
          : `Saved. Now confirm ${decisionDialog.merchantOrderNo} in the Epay client; ${formatNumber(Number(data.units))} trading coins are added when Epay reports it.`,
      'success',
    )
    decisionDialog.open = false
    await loadAttention()
  } catch (err) {
    showToast(errorMessage(err, 'Could not save the decision'), 'error')
  } finally {
    decisionDialog.saving = false
  }
}

function decisionLabel(d: string | null | undefined) {
  if (d === 'CREDIT_PAID') return 'Credit what was paid · waiting for Epay'
  if (d === 'CREDIT_ORDER') return 'Credit the order · waiting for Epay'
  return null
}

function payoutProblemLabel(p: AttentionPayout) {
  return p.problem === 'INSUFFICIENT_MERCHANT_BALANCE'
    ? 'Our Epay balance was too low: top up, then pay again'
    : 'Outcome unknown: re-checked every 2 min, do not pay by hand'
}

// ── Automatic payouts ────────────────────────────────────────────────────────
const autoLoading = ref(false)
const autoSaving = ref(false)
const autoRun = ref<AutoPayoutRun | null>(null)
const autoSaved = ref<AutoPayoutConfig | null>(null)
const autoForm = reactive({
  enabled: false,
  maxSinglePayoutUsd: 5000,
  userDailyCapUsd: 10000,
  platformDailyCapUsd: 50000,
  emailChangeHoldHours: 48,
  minBalanceBufferUsd: 0,
  feeReserveUsd: 1,
})

const SKIP_LABELS: Record<AutoPayoutSkipReason, string> = {
  ABOVE_SINGLE_LIMIT: 'Above the single-payout limit',
  USER_DAILY_CAP: 'User daily cap reached',
  EMAIL_RECENTLY_CHANGED: 'Epay email changed recently',
  USDT_ADDRESS_RECENTLY_CHANGED: 'USDT address changed recently',
  EARLIER_ATTEMPT_REFUSED: 'Epay refused an earlier attempt: check the payee, pay by hand',
  ACCOUNT_NOT_ACTIVE: 'Account not active',
  POINTS_FROZEN: 'Points frozen',
  SUSPECT_LIST: 'On the suspect list',
  NO_EPAY_ACCOUNT: 'No Epay email',
}
const STOP_LABELS: Record<string, string> = {
  DISABLED: 'Automatic payouts are off',
  EPAY_PAYOUT_OFF: 'Epay payouts are switched off on the server',
  PLATFORM_DAILY_CAP: 'Platform daily cap reached',
  LOW_BALANCE: 'Epay balance too low: top up the merchant account',
  BALANCE_UNAVAILABLE: 'Could not read the Epay balance',
}

function applyAuto(cfg: AutoPayoutConfig) {
  autoSaved.value = cfg
  autoForm.enabled = cfg.enabled
  autoForm.maxSinglePayoutUsd = Number(cfg.maxSinglePayoutUsd)
  autoForm.userDailyCapUsd = Number(cfg.userDailyCapUsd)
  autoForm.platformDailyCapUsd = Number(cfg.platformDailyCapUsd)
  autoForm.emailChangeHoldHours = cfg.emailChangeHoldHours
  autoForm.minBalanceBufferUsd = Number(cfg.minBalanceBufferUsd)
  autoForm.feeReserveUsd = Number(cfg.feeReserveUsd)
}

async function loadAuto() {
  autoLoading.value = true
  try {
    const { data } = await paymentsApi.getAutoPayout()
    applyAuto(data.config)
    autoRun.value = data.lastRun
  } catch (err) {
    showToast(errorMessage(err, 'Could not load automatic payout settings'), 'error')
  } finally {
    autoLoading.value = false
  }
}

async function saveAuto() {
  const turningOn = autoForm.enabled && !autoSaved.value?.enabled
  if (
    turningOn &&
    !window.confirm(
      'Turn ON automatic Epay payouts? Eligible EPAY withdrawals will be paid from the Epay balance every minute without an admin click.',
    )
  ) {
    return
  }
  autoSaving.value = true
  try {
    const { data } = await paymentsApi.updateAutoPayout({ ...autoForm })
    applyAuto(data.config)
    showToast('Automatic payout settings saved', 'success')
  } catch (err) {
    showToast(errorMessage(err, 'Could not save the settings'), 'error')
  } finally {
    autoSaving.value = false
  }
}

// ── Suspects ─────────────────────────────────────────────────────────────────
const suspects = ref<PaymentSuspect[]>([])
const suspectTotal = ref(0)
const suspectPage = ref(1)
const suspectLoading = ref(false)
const suspectFilters = reactive({
  status: 'ACTIVE' as SuspectStatus | '',
  identityType: '' as SuspectIdentityType | '',
  q: '',
})

async function loadSuspects(p = 1) {
  suspectLoading.value = true
  try {
    const { data } = await paymentsApi.listSuspects({
      status: suspectFilters.status || undefined,
      identityType: suspectFilters.identityType || undefined,
      q: suspectFilters.q.trim() || undefined,
      page: p,
      limit: LIMIT,
    })
    suspects.value = data.items ?? []
    suspectTotal.value = data.total ?? 0
    suspectPage.value = p
  } catch (err) {
    showToast(errorMessage(err, 'Could not load the suspect list'), 'error')
  } finally {
    suspectLoading.value = false
  }
}

const suspectPages = computed(() => Math.max(1, Math.ceil(suspectTotal.value / LIMIT)))

const statusDialog = reactive({
  open: false,
  row: null as PaymentSuspect | null,
  note: '',
  saving: false,
})

function openStatusDialog(row: PaymentSuspect) {
  statusDialog.row = row
  statusDialog.note = row.note ?? ''
  statusDialog.open = true
}

async function confirmStatus() {
  const row = statusDialog.row
  if (!row) return
  statusDialog.saving = true
  try {
    const next: SuspectStatus = row.status === 'ACTIVE' ? 'CLEARED' : 'ACTIVE'
    await paymentsApi.setSuspectStatus(row.id, {
      status: next,
      note: statusDialog.note.trim() || undefined,
    })
    showToast(next === 'CLEARED' ? 'Entry cleared' : 'Entry re-activated', 'success')
    statusDialog.open = false
    await loadSuspects(suspectPage.value)
  } catch (err) {
    showToast(errorMessage(err, 'Could not update the entry'), 'error')
  } finally {
    statusDialog.saving = false
  }
}

// ── Manual refund ────────────────────────────────────────────────────────────
const refundDialog = reactive({
  open: false,
  channel: 'GOOGLE_PLAY' as PaymentChannel,
  purchaseExternalId: '',
  refundExternalId: '',
  refundAmount: '',
  reason: '',
  saving: false,
})

function openRefund(txn?: PaymentTxn) {
  refundDialog.channel = txn?.channel ?? 'GOOGLE_PLAY'
  refundDialog.purchaseExternalId = txn?.externalId ?? ''
  refundDialog.refundExternalId = ''
  refundDialog.refundAmount = ''
  refundDialog.reason = ''
  refundDialog.open = true
}

const refundValid = computed(
  () =>
    refundDialog.purchaseExternalId.trim().length > 0 &&
    refundDialog.reason.trim().length >= 3 &&
    (refundDialog.refundAmount.trim() === '' ||
      /^\d+(\.\d{1,6})?$/.test(refundDialog.refundAmount.trim())),
)

async function confirmRefund() {
  if (!refundValid.value) return
  refundDialog.saving = true
  try {
    const { data } = await paymentsApi.applyRefund({
      channel: refundDialog.channel,
      purchaseExternalId: refundDialog.purchaseExternalId.trim(),
      refundExternalId: refundDialog.refundExternalId.trim() || undefined,
      refundAmount: refundDialog.refundAmount.trim() || undefined,
      reason: refundDialog.reason.trim(),
    })
    showToast(
      data.outcome === 'APPLIED'
        ? `Refund applied: ${formatNumber(Number(data.clawedUnits))} coins taken back, account suspended`
        : 'This refund was already applied',
      'success',
    )
    refundDialog.open = false
    await loadTxns(txnPage.value)
  } catch (err) {
    showToast(errorMessage(err, 'Could not apply the refund'), 'error')
  } finally {
    refundDialog.saving = false
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function errorMessage(err: unknown, fallback: string) {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as { code?: string; message?: string } | undefined
    if (body?.code === 'PURCHASE_NOT_FOUND') return 'No recorded purchase with that id'
    if (body?.message) return body.message
  }
  return fallback
}

function formatDt(iso: string | null | undefined) {
  if (!iso) return '—'
  try {
    return format(parseISO(iso), 'dd MMM yyyy HH:mm')
  } catch {
    return iso
  }
}

function channelLabel(c: string) {
  return c === 'GOOGLE_PLAY' ? 'Google Play' : c === 'APPLE' ? 'Apple' : c === 'EPAY' ? 'Epay' : c
}

function kindClass(kind: string) {
  if (kind === 'REFUND' || kind === 'PAYOUT_REVERSAL') return 'bg-admin-danger/20 text-admin-danger'
  if (kind === 'PAYOUT') return 'bg-admin-warn/20 text-admin-warn'
  return 'bg-admin-accent/15 text-admin-accent'
}

function unitsLabel(t: PaymentTxn) {
  if (!t.units) return '—'
  const unit =
    t.walletCurrency === 'TRADING_COIN'
      ? 'trading coins'
      : t.walletCurrency === 'POINT'
        ? 'points'
        : 'coins'
  return `${formatNumber(Number(t.units))} ${unit}`
}

function setTab(next: Tab) {
  tab.value = next
  if (next === 'suspects' && !suspects.value.length) void loadSuspects(1)
  if (next === 'attention') void loadAttention()
  if (next === 'auto') void loadAuto()
}

function refreshTab() {
  if (tab.value === 'transactions') void loadTxns(txnPage.value)
  else if (tab.value === 'attention') void loadAttention()
  else if (tab.value === 'auto') void loadAuto()
  else void loadSuspects(suspectPage.value)
}

onMounted(() => {
  void loadTxns(0)
  void loadAttention()
})
</script>

<template>
  <div class="admin-page">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold sm:text-2xl">Payments</h1>
        <p class="mt-1 text-sm text-admin-subtext">
          Every purchase, refund and payout with Epay, Google Play and Apple, and the payment
          suspect list
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="admin-btn-secondary text-sm"
          :disabled="txnLoading || suspectLoading || attentionLoading"
          @click="refreshTab"
        >
          Refresh
        </button>
        <button type="button" class="admin-btn-warn text-sm" @click="openRefund()">
          Record a refund
        </button>
      </div>
    </div>

    <div class="flex w-fit gap-1 rounded-lg border border-admin-border bg-admin-surface p-1">
      <button
        v-for="t in [
          { value: 'transactions', label: 'Transactions' },
          {
            value: 'attention',
            label: attentionCount ? `Needs attention (${attentionCount})` : 'Needs attention',
          },
          { value: 'auto', label: 'Automatic payouts' },
          { value: 'suspects', label: 'Suspect list' },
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

    <!-- Transactions -->
    <section v-if="tab === 'transactions'" class="admin-card">
      <div class="mb-4 flex flex-wrap gap-2">
        <select v-model="txnFilters.channel" class="admin-input w-auto">
          <option v-for="o in CHANNEL_OPTIONS" :key="o.value || 'all'" :value="o.value">
            {{ o.label }}
          </option>
        </select>
        <select v-model="txnFilters.kind" class="admin-input w-auto">
          <option v-for="o in KIND_OPTIONS" :key="o.value || 'all'" :value="o.value">
            {{ o.label }}
          </option>
        </select>
        <input
          v-model="txnFilters.externalId"
          type="text"
          class="admin-input min-w-0 w-full flex-1 sm:min-w-[180px]"
          placeholder="Order / transaction id…"
          @keydown.enter="searchTxns"
        />
        <input
          v-model="txnFilters.userId"
          type="text"
          class="admin-input min-w-0 w-full flex-1 sm:min-w-[180px]"
          placeholder="User UUID…"
          @keydown.enter="searchTxns"
        />
        <input v-model="txnFilters.from" type="date" class="admin-input w-auto" title="From" />
        <input v-model="txnFilters.to" type="date" class="admin-input w-auto" title="To" />
        <button type="button" class="admin-btn-primary" :disabled="txnLoading" @click="searchTxns">
          {{ txnLoading ? 'Loading…' : 'Search' }}
        </button>
        <button type="button" class="admin-btn-secondary" :disabled="txnLoading" @click="resetTxns">
          Reset
        </button>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Type</th>
              <th>User</th>
              <th>Amount</th>
              <th>Coins / points</th>
              <th>Id</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in txns" :key="t.id">
              <td class="whitespace-nowrap text-xs">{{ formatDt(t.occurredAt) }}</td>
              <td>
                <span
                  :class="[
                    'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
                    kindClass(t.kind),
                  ]"
                >
                  {{ t.kind }}
                </span>
                <p class="mt-0.5 text-xs text-admin-muted">{{ channelLabel(t.channel) }}</p>
              </td>
              <td>
                <RouterLink
                  :to="`/admin/users/${t.userId}`"
                  class="text-sm font-medium text-admin-accent hover:underline"
                >
                  {{ t.user?.name ?? t.user?.publicId ?? t.userId.slice(0, 8) }}
                </RouterLink>
                <p class="font-mono text-xs text-admin-subtext">
                  {{ t.user?.publicId ?? '—' }}
                  <span v-if="t.user && t.user.status !== 'active'" class="text-admin-danger">
                    · {{ t.user.status }}
                  </span>
                </p>
              </td>
              <td class="whitespace-nowrap font-mono text-sm">{{ t.amount }} {{ t.currency }}</td>
              <td class="whitespace-nowrap text-sm">{{ unitsLabel(t) }}</td>
              <td>
                <p class="font-mono text-xs">{{ t.externalId }}</p>
                <p v-if="t.providerRef" class="font-mono text-xs text-admin-muted">
                  {{ t.providerRef }}
                </p>
              </td>
              <td class="text-xs">
                {{ t.status }}
                <p v-if="t.reason" class="max-w-[220px] truncate text-admin-muted" :title="t.reason">
                  {{ t.reason }}
                </p>
              </td>
              <td>
                <button
                  v-if="t.kind === 'PURCHASE' && t.status === 'SUCCEEDED'"
                  type="button"
                  class="admin-btn-secondary text-xs"
                  @click="openRefund(t)"
                >
                  Refund…
                </button>
              </td>
            </tr>
            <tr v-if="txnLoading && !txns.length">
              <td colspan="8" class="py-10 text-center text-admin-muted">Loading…</td>
            </tr>
            <tr v-else-if="!txns.length">
              <td colspan="8" class="py-10 text-center text-admin-muted">
                No payment transactions found
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="admin-pagination mt-4">
        <span>Page {{ txnPage + 1 }}</span>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="admin-btn-secondary text-xs"
            :disabled="txnPage === 0 || txnLoading"
            @click="loadTxns(txnPage - 1)"
          >
            Previous
          </button>
          <button
            type="button"
            class="admin-btn-secondary text-xs"
            :disabled="!txnNext || txnLoading"
            @click="loadTxns(txnPage + 1)"
          >
            Next
          </button>
        </div>
      </div>
    </section>

    <!-- Needs attention -->
    <section v-else-if="tab === 'attention'" class="admin-card space-y-6">
      <div>
        <h2 class="mb-1 text-base font-semibold">Paid, but held for review</h2>
        <p class="mb-3 text-sm text-admin-subtext">
          Epay confirmed the payment but the amount or currency does not match the order, so no
          coins were added. Check the order in the Epay portal.
        </p>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Updated</th>
                <th>Order</th>
                <th>User</th>
                <th>Order amount</th>
                <th>Paid</th>
                <th>Reason</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in attention?.reviewPayins ?? []" :key="r.orderId">
                <td class="whitespace-nowrap text-xs">{{ formatDt(r.updatedAt) }}</td>
                <td>
                  <p class="font-mono text-xs">{{ r.merchantOrderNo ?? r.orderId }}</p>
                  <p class="text-xs text-admin-muted">
                    {{ r.kind === 'TRADING_TOPUP' ? 'Trading top-up' : 'Personal top-up' }}
                  </p>
                </td>
                <td>
                  <RouterLink
                    :to="`/admin/users/${r.userId}`"
                    class="font-mono text-xs text-admin-accent hover:underline"
                  >
                    {{ r.userId.slice(0, 8) }}…
                  </RouterLink>
                </td>
                <td class="whitespace-nowrap font-mono text-sm">{{ r.orderAmount }} {{ r.currency }}</td>
                <td class="whitespace-nowrap font-mono text-sm">
                  {{ r.paidAmount ?? '—' }} {{ r.paidCurrency ?? '' }}
                </td>
                <td class="font-mono text-xs">{{ r.failureReason }}</td>
                <td>
                  <p v-if="decisionLabel(r.decision)" class="text-xs text-admin-warn">
                    {{ decisionLabel(r.decision) }} ({{ formatNumber(Number(r.decisionUnits ?? 0)) }} coins)
                  </p>
                  <div v-else-if="r.kind === 'TRADING_TOPUP'" class="flex flex-wrap gap-1">
                    <button type="button" class="admin-btn-secondary text-xs" @click="openDecision(r, 'CREDIT_PAID')">
                      Credit paid
                    </button>
                    <button type="button" class="admin-btn-secondary text-xs" @click="openDecision(r, 'CREDIT_ORDER')">
                      Credit order
                    </button>
                    <button type="button" class="admin-btn-warn text-xs" @click="openDecision(r, 'REJECT')">
                      Reject
                    </button>
                  </div>
                  <span v-else class="text-xs text-admin-muted">Personal top-up: handle in Epay</span>
                </td>
              </tr>
              <tr v-if="!attentionLoading && !(attention?.reviewPayins.length)">
                <td colspan="7" class="py-6 text-center text-admin-muted">Nothing held</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h2 class="mb-1 text-base font-semibold">Epay payouts</h2>
        <p class="mb-3 text-sm text-admin-subtext">
          Payouts whose outcome is not known after 10 minutes, and payouts Epay refused because our
          balance was too low (while the withdrawal is still unpaid).
        </p>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Created</th>
                <th>Payout</th>
                <th>Amount</th>
                <th>Problem</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in attention?.payouts ?? []" :key="p.payoutId">
                <td class="whitespace-nowrap text-xs">{{ formatDt(p.createdAt) }}</td>
                <td>
                  <p class="font-mono text-xs">{{ p.merchantOrderNo }}</p>
                  <p class="text-xs text-admin-muted">{{ p.status }}</p>
                </td>
                <td class="whitespace-nowrap font-mono text-sm">{{ p.amount }} {{ p.currency }}</td>
                <td class="text-sm">{{ payoutProblemLabel(p) }}</td>
                <td>
                  <RouterLink
                    :to="`/admin/agency-payroll/w/${p.withdrawalId}`"
                    class="admin-btn-secondary text-xs"
                  >
                    Open withdrawal
                  </RouterLink>
                </td>
              </tr>
              <tr v-if="!attentionLoading && !(attention?.payouts.length)">
                <td colspan="5" class="py-6 text-center text-admin-muted">Nothing to look at</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h2 class="mb-1 text-base font-semibold">USDT orders closed unpaid (last 7 days)</h2>
        <p class="mb-3 text-sm text-admin-subtext">
          A USDT payment that arrives after an order closed is adjusted by Epay’s account manager by
          hand, with no callback. Once Epay confirms the adjustment, credit it here (super admin).
        </p>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Closed</th>
                <th>Order</th>
                <th>Amount</th>
                <th>Network / address</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="o in attention?.closedUsdt ?? []" :key="o.orderId">
                <td class="whitespace-nowrap text-xs">{{ formatDt(o.updatedAt) }}</td>
                <td>
                  <p class="font-mono text-xs">{{ o.merchantOrderNo ?? o.orderId }}</p>
                  <p class="text-xs text-admin-muted">{{ o.status }} · {{ o.failureReason }}</p>
                </td>
                <td class="whitespace-nowrap font-mono text-sm">{{ o.orderAmount }} USDT</td>
                <td class="font-mono text-xs">
                  {{ o.network }} · <span class="break-all">{{ o.depositAddress ?? '—' }}</span>
                </td>
                <td>
                  <button
                    type="button"
                    class="admin-btn-secondary text-xs"
                    @click="openDecision({ ...o, currency: 'USDT' }, 'CREDIT_MANUAL')"
                  >
                    Credit manually…
                  </button>
                </td>
              </tr>
              <tr v-if="!attentionLoading && !(attention?.closedUsdt?.length)">
                <td colspan="5" class="py-6 text-center text-admin-muted">None</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Automatic payouts -->
    <section v-else-if="tab === 'auto'" class="admin-card space-y-6">
      <div>
        <h2 class="mb-1 text-base font-semibold">Automatic Epay payouts</h2>
        <p class="text-sm text-admin-subtext">
          When on, eligible EPAY withdrawals are paid every minute, oldest first, from the Epay
          balance. Anything a rule holds back stays in Payroll for an admin to pay by hand.
        </p>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="flex items-center gap-2 text-sm font-medium sm:col-span-2">
          <input v-model="autoForm.enabled" type="checkbox" class="rounded border-admin-border" />
          Automatic payouts on
        </label>
        <label class="block text-sm">
          Largest single payout (USD)
          <input v-model.number="autoForm.maxSinglePayoutUsd" type="number" min="1" class="admin-input mt-1" />
        </label>
        <label class="block text-sm">
          Per user, last 24 h (USD)
          <input v-model.number="autoForm.userDailyCapUsd" type="number" min="1" class="admin-input mt-1" />
        </label>
        <label class="block text-sm">
          Whole platform, last 24 h (USD)
          <input v-model.number="autoForm.platformDailyCapUsd" type="number" min="1" class="admin-input mt-1" />
        </label>
        <label class="block text-sm">
          Wait after an Epay email change (hours)
          <input v-model.number="autoForm.emailChangeHoldHours" type="number" min="0" class="admin-input mt-1" />
        </label>
        <label class="block text-sm">
          Keep at least this in the Epay balance (USD)
          <input v-model.number="autoForm.minBalanceBufferUsd" type="number" min="0" class="admin-input mt-1" />
        </label>
        <label class="block text-sm">
          Fee reserve per payout (USD)
          <input v-model.number="autoForm.feeReserveUsd" type="number" min="0" step="0.01" class="admin-input mt-1" />
        </label>
      </div>
      <p class="text-xs text-admin-subtext">
        Always held back for an admin: suspended or frozen accounts, the suspect list, and an
        Epay email changed within the wait above.
      </p>
      <div>
        <button type="button" class="admin-btn-primary" :disabled="autoSaving || autoLoading" @click="saveAuto">
          {{ autoSaving ? 'Saving…' : 'Save' }}
        </button>
      </div>

      <div>
        <h3 class="mb-2 text-sm font-semibold">Last run</h3>
        <p v-if="!autoRun" class="text-sm text-admin-muted">No run recorded yet.</p>
        <template v-else>
          <p class="text-sm">
            {{ formatDt(autoRun.at) }}
            <span v-if="autoRun.balances?.USD ?? autoRun.balanceUsd">
              · USD balance ${{ autoRun.balances?.USD ?? autoRun.balanceUsd }}</span>
            <span v-if="autoRun.balances?.USDT"> · USDT balance {{ autoRun.balances.USDT }}</span>
            · paid {{ autoRun.paid.length }} · held back {{ autoRun.skipped.length }}
          </p>
          <p v-if="autoRun.lowBalance?.length" class="mt-1 text-sm text-admin-warn">
            Paused for a low balance: {{ autoRun.lowBalance.join(', ') }}. Top it up; payouts resume
            oldest first.
          </p>
          <p v-else-if="autoRun.stoppedBy" class="mt-1 text-sm text-admin-warn">
            {{ STOP_LABELS[autoRun.stoppedBy] ?? autoRun.stoppedBy }}
          </p>
          <ul v-if="autoRun.skipped.length" class="mt-2 space-y-1 text-sm">
            <li v-for="s in autoRun.skipped" :key="s.withdrawalId">
              <RouterLink
                :to="`/admin/agency-payroll/w/${s.withdrawalId}`"
                class="font-mono text-xs text-admin-accent hover:underline"
              >
                {{ s.withdrawalId.slice(0, 8) }}…
              </RouterLink>
              ${{ s.amountUsd }}: {{ SKIP_LABELS[s.reason] ?? s.reason }}
            </li>
          </ul>
        </template>
      </div>
    </section>

    <!-- Suspects -->
    <section v-else class="admin-card">
      <p class="mb-3 text-sm text-admin-subtext">
        Added automatically when a purchase is refunded: the buyer's phone, email, devices and
        account. Clearing an entry does not lift the account suspension; reactivate the user on
        their page.
      </p>
      <div class="mb-4 flex flex-wrap gap-2">
        <select v-model="suspectFilters.status" class="admin-input w-auto">
          <option value="ACTIVE">Active</option>
          <option value="CLEARED">Cleared</option>
          <option value="">All</option>
        </select>
        <select v-model="suspectFilters.identityType" class="admin-input w-auto">
          <option v-for="o in IDENTITY_OPTIONS" :key="o.value || 'all'" :value="o.value">
            {{ o.label }}
          </option>
        </select>
        <input
          v-model="suspectFilters.q"
          type="text"
          class="admin-input min-w-0 w-full flex-1 sm:min-w-[180px]"
          placeholder="Phone, email, device id…"
          @keydown.enter="loadSuspects(1)"
        />
        <button
          type="button"
          class="admin-btn-primary"
          :disabled="suspectLoading"
          @click="loadSuspects(1)"
        >
          {{ suspectLoading ? 'Loading…' : 'Search' }}
        </button>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Identity</th>
              <th>User</th>
              <th>Reason</th>
              <th>Hits</th>
              <th>Last flagged</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in suspects" :key="s.id">
              <td>
                <p class="text-xs text-admin-muted">{{ s.identityType }}</p>
                <p class="max-w-[260px] truncate font-mono text-sm" :title="s.identityValue">
                  {{ s.identityValue }}
                </p>
              </td>
              <td>
                <RouterLink
                  :to="`/admin/users/${s.userId}`"
                  class="font-mono text-xs text-admin-accent hover:underline"
                >
                  {{ s.userId.slice(0, 8) }}…
                </RouterLink>
              </td>
              <td class="text-xs">{{ s.reason }}</td>
              <td class="text-sm">{{ s.hitCount }}</td>
              <td class="whitespace-nowrap text-xs">{{ formatDt(s.lastFlaggedAt) }}</td>
              <td class="text-xs">
                <span :class="s.status === 'ACTIVE' ? 'text-admin-danger' : 'text-admin-muted'">
                  {{ s.status }}
                </span>
                <p v-if="s.note" class="max-w-[200px] truncate text-admin-muted" :title="s.note">
                  {{ s.note }}
                </p>
              </td>
              <td>
                <button
                  type="button"
                  class="admin-btn-secondary text-xs"
                  @click="openStatusDialog(s)"
                >
                  {{ s.status === 'ACTIVE' ? 'Clear…' : 'Re-activate…' }}
                </button>
              </td>
            </tr>
            <tr v-if="suspectLoading && !suspects.length">
              <td colspan="7" class="py-10 text-center text-admin-muted">Loading…</td>
            </tr>
            <tr v-else-if="!suspects.length">
              <td colspan="7" class="py-10 text-center text-admin-muted">No entries found</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="admin-pagination mt-4">
        <span>{{ formatNumber(suspectTotal) }} total</span>
        <div class="flex items-center gap-2">
          <span class="text-xs">Page {{ suspectPage }} / {{ suspectPages }}</span>
          <button
            type="button"
            class="admin-btn-secondary text-xs"
            :disabled="suspectPage <= 1 || suspectLoading"
            @click="loadSuspects(suspectPage - 1)"
          >
            Previous
          </button>
          <button
            type="button"
            class="admin-btn-secondary text-xs"
            :disabled="suspectPage >= suspectPages || suspectLoading"
            @click="loadSuspects(suspectPage + 1)"
          >
            Next
          </button>
        </div>
      </div>
    </section>

    <!-- Clear / re-activate a suspect entry -->
    <BaseDialog
      :open="statusDialog.open"
      :title="statusDialog.row?.status === 'ACTIVE' ? 'Clear suspect entry' : 'Re-activate entry'"
      size="sm"
      @close="statusDialog.open = false"
    >
      <template #body>
        <p class="mb-3 text-sm text-admin-subtext">
          <span class="font-mono text-admin-text">{{ statusDialog.row?.identityValue }}</span>
          · optional note
        </p>
        <textarea
          v-model="statusDialog.note"
          rows="3"
          maxlength="2000"
          class="admin-input resize-none"
          placeholder="Why…"
        />
      </template>
      <template #footer>
        <button type="button" class="admin-btn-secondary" @click="statusDialog.open = false">
          Cancel
        </button>
        <button
          type="button"
          class="admin-btn-primary"
          :disabled="statusDialog.saving"
          @click="confirmStatus"
        >
          {{ statusDialog.saving ? 'Saving…' : 'Confirm' }}
        </button>
      </template>
    </BaseDialog>

    <!-- Decide a held / late-paid trading top-up -->
    <BaseDialog
      :open="decisionDialog.open"
      :title="`Order ${decisionDialog.merchantOrderNo}`"
      size="md"
      @close="decisionDialog.open = false"
    >
      <template #body>
        <div class="space-y-3">
          <p class="rounded-md border border-admin-warn/40 bg-admin-warn/10 p-3 text-sm">
            {{ DECISION_TEXT[decisionDialog.decision] }}
          </p>
          <p class="text-sm text-admin-subtext">
            Order amount {{ decisionDialog.orderAmount }} {{ decisionDialog.currency }}
          </p>
          <label
            v-if="decisionDialog.decision === 'CREDIT_PAID' || decisionDialog.decision === 'CREDIT_MANUAL'"
            class="block text-sm"
          >
            Amount actually received ({{ decisionDialog.currency }})
            <input v-model="decisionDialog.paidUsd" type="text" inputmode="decimal" class="admin-input mt-1" />
          </label>
          <label class="block text-sm">
            Note{{ decisionDialog.decision === 'CREDIT_MANUAL' ? ' (required)' : '' }}
            <textarea v-model="decisionDialog.note" rows="2" maxlength="2000" class="admin-input mt-1 resize-none" />
          </label>
        </div>
      </template>
      <template #footer>
        <button type="button" class="admin-btn-secondary" @click="decisionDialog.open = false">Cancel</button>
        <button
          type="button"
          :class="decisionDialog.decision === 'REJECT' ? 'admin-btn-warn' : 'admin-btn-primary'"
          :disabled="!decisionValid || decisionDialog.saving"
          @click="confirmDecision"
        >
          {{ decisionDialog.saving ? 'Saving…' : 'Confirm' }}
        </button>
      </template>
    </BaseDialog>

    <!-- Record a refund -->
    <BaseDialog
      :open="refundDialog.open"
      title="Record a refund"
      size="md"
      @close="refundDialog.open = false"
    >
      <template #body>
        <div class="space-y-3">
          <p class="rounded-md border border-admin-danger/40 bg-admin-danger/10 p-3 text-sm">
            This takes the purchased coins back (the balance may go negative),
            <strong>suspends the account indefinitely</strong>, freezes all of its wallets,
            cancels open withdrawals and adds the buyer to the suspect list.
          </p>
          <label class="block text-sm">
            Channel
            <select v-model="refundDialog.channel" class="admin-input mt-1">
              <option value="GOOGLE_PLAY">Google Play</option>
              <option value="APPLE">Apple</option>
              <option value="EPAY">Epay</option>
            </select>
          </label>
          <label class="block text-sm">
            Purchase id (order / transaction id)
            <input v-model="refundDialog.purchaseExternalId" type="text" class="admin-input mt-1" />
          </label>
          <label class="block text-sm">
            Refund id from the provider (optional)
            <input v-model="refundDialog.refundExternalId" type="text" class="admin-input mt-1" />
          </label>
          <label class="block text-sm">
            Refunded amount (optional; empty = full refund)
            <input
              v-model="refundDialog.refundAmount"
              type="text"
              inputmode="decimal"
              class="admin-input mt-1"
              placeholder="e.g. 9.99"
            />
          </label>
          <label class="block text-sm">
            Reason
            <textarea
              v-model="refundDialog.reason"
              rows="2"
              maxlength="500"
              class="admin-input mt-1 resize-none"
              placeholder="e.g. Refund seen in Play Console, order GPA.1234…"
            />
          </label>
        </div>
      </template>
      <template #footer>
        <button type="button" class="admin-btn-secondary" @click="refundDialog.open = false">
          Cancel
        </button>
        <button
          type="button"
          class="admin-btn-warn"
          :disabled="!refundValid || refundDialog.saving"
          @click="confirmRefund"
        >
          {{ refundDialog.saving ? 'Applying…' : 'Apply refund' }}
        </button>
      </template>
    </BaseDialog>
  </div>
</template>
