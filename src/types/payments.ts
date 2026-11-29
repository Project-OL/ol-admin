export type PaymentChannel = 'EPAY' | 'GOOGLE_PLAY' | 'APPLE'
export type PaymentTxnKind = 'PURCHASE' | 'REFUND' | 'PAYOUT' | 'PAYOUT_REVERSAL'

export type PaymentTxn = {
  id: string
  channel: PaymentChannel
  kind: PaymentTxnKind
  /** PURCHASE: SUCCEEDED | REFUNDED · REFUND: APPLIED · PAYOUT: SUCCEEDED | REVERSED */
  status: string
  externalId: string
  providerRef: string | null
  parentId: string | null
  userId: string
  user: { publicId: string | null; name: string | null; status: string } | null
  walletCurrency: 'COIN' | 'TRADING_COIN' | 'POINT' | string
  amount: string
  currency: string
  units: string | null
  sourceTable: string | null
  sourceId: string | null
  reason: string | null
  metadata: Record<string, unknown> | null
  occurredAt: string
  createdAt: string
}

export type PaymentTxnListQuery = {
  channel?: PaymentChannel
  kind?: PaymentTxnKind
  status?: string
  userId?: string
  externalId?: string
  from?: string
  to?: string
  cursor?: string
  limit?: number
}

export type PaymentTxnListResponse = { items: PaymentTxn[]; nextCursor: string | null }

export type SuspectIdentityType = 'PHONE' | 'EMAIL' | 'DEVICE' | 'USER'
export type SuspectStatus = 'ACTIVE' | 'CLEARED'

export type PaymentSuspect = {
  id: string
  identityType: SuspectIdentityType
  identityValue: string
  userId: string
  reason: string
  sourceTxnId: string | null
  status: SuspectStatus
  hitCount: number
  note: string | null
  lastFlaggedAt: string
  clearedAt: string | null
  clearedByAdminId: string | null
  createdAt: string
}

export type PaymentSuspectListQuery = {
  status?: SuspectStatus
  identityType?: SuspectIdentityType
  userId?: string
  q?: string
  page?: number
  limit?: number
}

export type PaymentSuspectListResponse = {
  items: PaymentSuspect[]
  total: number
  page: number
  limit: number
}

export type AttentionReviewPayin = {
  kind: 'PERSONAL_TOPUP' | 'TRADING_TOPUP'
  orderId: string
  userId: string
  merchantOrderNo: string | null
  orderAmount: string
  currency: string
  paidAmount: string | null
  paidCurrency: string | null
  units: string
  failureReason: string | null
  updatedAt: string
  payCurrency?: string
  /** Set once an admin decided; credit decisions wait for Epay's status 7. */
  decision?: string | null
  decisionUnits?: string | null
}

export type AttentionClosedUsdt = {
  orderId: string
  userId: string
  merchantOrderNo: string | null
  orderAmount: string
  units: string
  network: string
  depositAddress: string | null
  status: string
  failureReason: string | null
  updatedAt: string
}

export type ReviewDecision = 'CREDIT_PAID' | 'CREDIT_ORDER' | 'REJECT' | 'CREDIT_MANUAL'

export type AttentionPayout = {
  payoutId: string
  withdrawalId: string
  userId: string | null
  merchantOrderNo: string
  amount: string
  currency: string
  status: string
  problem: 'INSUFFICIENT_MERCHANT_BALANCE' | 'OUTCOME_UNKNOWN'
  failureReason: string | null
  createdAt: string
}

export type PaymentAttentionResponse = {
  counts: { reviewPayins: number; payouts: number }
  reviewPayins: AttentionReviewPayin[]
  payouts: AttentionPayout[]
  closedUsdt?: AttentionClosedUsdt[]
}

export type AutoPayoutConfig = {
  enabled: boolean
  maxSinglePayoutUsd: string
  userDailyCapUsd: string
  platformDailyCapUsd: string
  emailChangeHoldHours: number
  minBalanceBufferUsd: string
  feeReserveUsd: string
  updatedAt: string
}

export type AutoPayoutSkipReason =
  | 'ABOVE_SINGLE_LIMIT'
  | 'USER_DAILY_CAP'
  | 'EMAIL_RECENTLY_CHANGED'
  | 'USDT_ADDRESS_RECENTLY_CHANGED'
  | 'EARLIER_ATTEMPT_REFUSED'
  | 'ACCOUNT_NOT_ACTIVE'
  | 'POINTS_FROZEN'
  | 'SUSPECT_LIST'
  | 'NO_EPAY_ACCOUNT'

export type AutoPayoutRun = {
  at: string
  enabled: boolean
  stoppedBy:
    | null
    | 'DISABLED'
    | 'EPAY_PAYOUT_OFF'
    | 'PLATFORM_DAILY_CAP'
    | 'LOW_BALANCE'
    | 'BALANCE_UNAVAILABLE'
  balanceUsd: string | null
  balances?: Partial<Record<'USD' | 'USDT', string | null>>
  lowBalance?: ('USD' | 'USDT')[]
  balanceUnavailable?: ('USD' | 'USDT')[]
  paid: { withdrawalId: string; amountUsd: string; status: string; currency?: 'USD' | 'USDT' }[]
  skipped: { withdrawalId: string; amountUsd: string; reason: AutoPayoutSkipReason }[]
}

export type AutoPayoutConfigPatch = Partial<{
  enabled: boolean
  maxSinglePayoutUsd: number
  userDailyCapUsd: number
  platformDailyCapUsd: number
  emailChangeHoldHours: number
  minBalanceBufferUsd: number
  feeReserveUsd: number
}>

export type AdminPaymentRefundBody = {
  channel: PaymentChannel
  purchaseExternalId: string
  refundExternalId?: string
  /** Decimal string; omit for a full refund. */
  refundAmount?: string
  reason: string
}

export type AdminPaymentRefundResult =
  | { outcome: 'APPLIED'; refundTxnId: string; userId: string; clawedUnits: string }
  | { outcome: 'ALREADY_APPLIED'; refundTxnId: string; userId: string }
