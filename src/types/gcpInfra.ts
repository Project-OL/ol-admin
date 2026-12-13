export type GcpResourceType =
  | 'COMPUTE_VM'
  | 'CLOUD_SQL'
  | 'MEMORYSTORE_REDIS'
  | 'LOAD_BALANCER'
  | 'CLOUD_NAT'
  | 'GCS_BUCKET'

export type GcpFlagSeverity = 'WARNING' | 'CRITICAL'
export type GcpFlagStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'

export type GcpThresholds = {
  cpuWarn?: number
  cpuCrit?: number
  memWarn?: number
  memCrit?: number
  diskWarn?: number
  diskCrit?: number
  connectionsWarn?: number
  connectionsCrit?: number
  eventLoopLagWarnMs?: number
  eventLoopLagCritMs?: number
  /** INF-22: email a "consider downgrading" note when memory stays <= this % for memLowDays days. */
  memLowPct?: number
  memLowDays?: number
}

export type GcpUsageMetrics = {
  cpuPct?: number | null
  memPct?: number | null
  diskPct?: number | null
  connections?: number | null
  eventLoopLagMs?: number | null
  eventLoopLagP99Ms?: number | null
  error?: string
}

export type GcpResourceWithUsage = {
  resourceKey: string
  resourceType: GcpResourceType
  displayName: string
  currentTier: string
  currentSpecs: Record<string, unknown>
  targetTierFor2x: string | null
  suggestedNextTier: string | null
  estimatedMonthlyCostUsd: number | null
  thresholds: GcpThresholds
  runbookMarkdown: string | null
  latestUsage: GcpUsageMetrics | null
  latestCapturedAt: string | null
  headroomFor2x: 'OK' | 'AT_RISK' | 'UNKNOWN'
  /** Real billed net cost for this resource TYPE (billing export). Absent on older backends. */
  actualCost?: {
    currency: string
    lastMonth: number
    lastInvoiceMonth: string
    monthToDate: number
    invoiceMonth: string
    sharedWithTypeCount: number
  } | null
}

export type GcpResourceConfig = {
  id: string
  resourceKey: string
  resourceType: GcpResourceType
  displayName: string
  currentTier: string
  currentSpecsJson: Record<string, unknown>
  targetTierFor2x: string | null
  suggestedNextTier: string | null
  estimatedMonthlyCostUsd: number | null
  thresholdsJson: GcpThresholds
  runbookMarkdown: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type GcpResourceConfigUpdate = {
  targetTierFor2x?: string | null
  suggestedNextTier?: string | null
  estimatedMonthlyCostUsd?: number | null
  thresholds?: GcpThresholds
  runbookMarkdown?: string | null
}

export type GcpUsageHistoryPoint = { capturedAt: string; metrics: GcpUsageMetrics }

export type GcpInfraFlag = {
  id: string
  resourceKey: string
  metric: string
  value: number
  threshold: number
  severity: GcpFlagSeverity
  status: GcpFlagStatus
  message: string
  firstDetectedAt: string
  lastNotifiedAt: string | null
  resolvedAt: string | null
  resolvedByAdminId: string | null
}

export type FetchError = { error: string }

/** amount = net (gross + credits); gross/credits added 2026-12 (older backends omit them). */
export type GcpCostByServiceRow = {
  service: string
  amount: number
  unit: string
  gross?: number
  credits?: number
}

export type GcpCostByService = {
  fetchedAt: string
  year: number
  month: number
  from: string
  to: string
} & (
  | {
      total: number
      grossTotal?: number
      creditsTotal?: number
      taxTotal?: number
      invoiceMonth?: string
      currency: string
      byService: GcpCostByServiceRow[]
    }
  | FetchError
)

export type GcpCostByServiceParams = {
  year?: number
  month?: number
  refresh?: boolean
}

/** GET /admin/gcp-infra/livekit-bandwidth (LIVE-63). Bytes are plain numbers (< 2^53). */
export type LivekitBandwidth = {
  source: string
  monthlyQuotaBytes: number
  monthToDate: { from: string; incomingBytes: number; outgoingBytes: number; totalBytes: number; pctOfQuota: number }
  rolling30d: { incomingBytes: number; outgoingBytes: number; totalBytes: number; pctOfQuota: number }
  projectedMonthBytes: number
  currentMbps: { incoming: number; outgoing: number }
  peakMbps7d: number
  hourly7d: Array<{ t: string; incomingMbps: number; outgoingMbps: number }>
  thresholds: { warnPct: number; critPct: number; portMbps: number; portAlertMbps: number }
  generatedAt: string
}
